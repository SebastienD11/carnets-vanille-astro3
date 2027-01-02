// What Edito gives the blog: the calendar of events (agenda/source.ts) and the places of the map
// (map/source.ts). A build never fails because of it: every build publishes the lists it used, and the next
// one falls back on them.
const EDITO = 'https://edito.carnetsvanille.com'
export const TIMEOUT_MS = 8_000
const REVIEW_SITES: Record<string, string> = {
  preview: 'https://build.carnetsvanille.com',
  'preview-2027': 'https://2027.carnetsvanille.com'
}

/** Gives the list ready to use, or null when this is not one. `left` names what was left out. */
type Parse<List> = (value: unknown, left: string[]) => List | null

async function read<List>(url: string, name: string, parse: Parse<List>): Promise<List> {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const left: string[] = []
  const list = parse(await response.json(), left)
  if (!list) throw new Error('this is not the list')
  if (left.length > 0) console.warn(`[${name}] left out of ${url}: ${left.join(', ')}`)
  return list
}

/** `name` is the file's: "agenda" for /agenda.json. Null when Edito has no good answer. */
export const fromEdito = <List>(name: string, parse: Parse<List>): Promise<List | null> =>
  read(`${EDITO}/${name}.json`, name, parse).catch((error) => {
    console.warn(`[${name}] no list from Edito (${String(error)}), using the last good one`)
    return null
  })

/** The list of the site already online (pages/data/[name].json.ts). */
export const SITE_ONLINE = REVIEW_SITES[process.env.CLOUDFLARE_ENV ?? ''] ?? import.meta.env.BUILD_URL
export const fromSite = <List>(name: string, parse: Parse<List>): Promise<List | null> =>
  read(`${SITE_ONLINE}/data/${name}.json`, name, parse).catch(() => null)

/** Another list to look at, outside production builds only. See docs/AGENDA.md and docs/CARTE.md. */
export async function fromFile<List>(variable: string, parse: Parse<List>): Promise<List | null> {
  const path = process.env[variable]
  if (import.meta.env.CUSTOM_ENV === 'production' || !path) return null
  const { readFile } = await import('node:fs/promises')
  const list = parse(JSON.parse(await readFile(path, 'utf8')), [])
  if (!list) throw new Error(`${variable}: ${path} is not the list`)
  return list
}
