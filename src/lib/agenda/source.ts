// Gets the list of events, once per build. A build never fails because of Edito: without a good answer it
// uses the last good list, from the site already online or from the code, whichever is newer.
import stored from '../../data/agenda.json'
import { hasEventsToCome, parseAgenda, type Agenda } from './data'
import { parisDay } from './dates'

const EDITO = 'https://edito.carnetsvanille.com/agenda.json'
const TIMEOUT_MS = 8_000
/** Every build publishes its list here (pages/data/[name].json.ts). */
const PUBLISHED = '/data/agenda.json'
const REVIEW_SITES: Record<string, string> = {
  preview: 'https://build.carnetsvanille.com',
  'preview-2027': 'https://2027.carnetsvanille.com'
}

async function read(url: string): Promise<Agenda> {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const left: string[] = []
  const agenda = parseAgenda(await response.json(), left)
  if (!agenda) throw new Error('this is not a list of events')
  if (left.length > 0) console.warn(`[agenda] left out of ${url}: ${left.join(', ')}`)
  return agenda
}

async function load(): Promise<Agenda> {
  const inCode = parseAgenda(stored)!
  // To look at the page on another day or with another list, see docs/AGENDA.md. Never in production.
  if (import.meta.env.CUSTOM_ENV !== 'production' && process.env.AGENDA_FILE) {
    const { readFile } = await import('node:fs/promises')
    return parseAgenda(JSON.parse(await readFile(process.env.AGENDA_FILE, 'utf8')))!
  }
  const live = await read(EDITO).catch((error) => {
    console.warn(`[agenda] no list from Edito (${String(error)}), using the last good one`)
    return null
  })
  if (live && hasEventsToCome(live, buildDay())) {
    console.log(`[agenda] ${live.events.length} events from Edito, updated ${live.updatedAt}`)
    return withQuietArticles(live, inCode)
  }
  const site = REVIEW_SITES[process.env.CLOUDFLARE_ENV ?? ''] ?? import.meta.env.BUILD_URL
  const published = await read(site + PUBLISHED).catch(() => null)
  const isNewer = published && published.updatedAt > inCode.updatedAt && hasEventsToCome(published, buildDay())
  const agenda = isNewer ? published : inCode
  // Edito gave an empty list. That is a fault on its side as long as the last good one has events to come.
  if (live) {
    if (!hasEventsToCome(agenda, buildDay())) {
      console.warn('[agenda] no event to come from Edito, nor in the last good list')
      return withQuietArticles(live, inCode)
    }
    console.warn('[agenda] the list from Edito is empty, using the last good one')
  }
  console.warn(`[agenda] ${agenda.events.length} events from ${agenda === inCode ? 'the code' : site}, updated ${agenda.updatedAt}`)
  return withQuietArticles(agenda, inCode)
}

/** The build stops on a photo it cannot fetch. One that is gone is dropped here instead. */
async function withRealPhotos(agenda: Agenda): Promise<Agenda> {
  const addresses = [...new Set(agenda.events.flatMap(({ photo }) => photo?.src ?? []))]
  const checks = await Promise.all(
    addresses.map(async (src) => {
      const response = await fetch(src, { method: 'HEAD', signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null)
      const works = !!response?.ok && !!response.headers.get('content-type')?.startsWith('image/')
      if (!works) console.warn(`[agenda] photo left out: ${src}`)
      return [src, works] as const
    })
  )
  const works = new Map(checks)
  return { ...agenda, events: agenda.events.map((event) => ({ ...event, photo: event.photo && works.get(event.photo.src) ? event.photo : null })) }
}

/** A quiet weekend always has something to read. */
const withQuietArticles = (agenda: Agenda, spare: Agenda): Agenda => ({
  ...agenda,
  quiet: {
    ...agenda.quiet,
    rain: agenda.quiet.rain.length > 0 ? agenda.quiet.rain : spare.quiet.rain,
    dry: agenda.quiet.dry.length > 0 ? agenda.quiet.dry : spare.quiet.dry
  }
})

let agenda: Promise<Agenda> | undefined
export const getAgenda = () => (agenda ??= load().then(withRealPhotos))

/** The day the page is made for: today in Saint-Malo. */
export const buildDay = () =>
  (import.meta.env.CUSTOM_ENV !== 'production' && process.env.AGENDA_TODAY) || parisDay(new Date())
