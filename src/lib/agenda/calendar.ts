// What the calendar shows in one language, for its page and for the block in the events article.
import { SOURCE } from '../../i18n/say'
import { featuredPhoto, headingsOf } from '../content'
import { articlesAt, versionOf } from '../pairing'
import { EVENTS_POST_ID } from '../site'
import { getSnapshot } from '../wordpress'
import { bigEventsIn } from './bigEvents'
import { buildDay, getAgenda } from './source'
import { AGENDA_PATHS } from './path'
import { agendaIn } from './translate'
import { stagesFrom } from './view'

async function load(lang: string) {
  const given = await getAgenda()
  const { quiet } = given
  const ideas = await articlesAt([...quiet.rain, ...quiet.dry, ...quiet.chosen.map(({ path }) => path)], lang)
  const agenda = agendaIn(given, lang, (path) => ideas.has(path))
  // The article on the year's events, as Sarah wrote it: it names the big festivals, in the events' own names.
  const original = (await getSnapshot(SOURCE)).postsById.get(EVENTS_POST_ID) ?? null
  const isBig = bigEventsIn(headingsOf(original?.content.rendered ?? ''))
  const big = new Set(given.events.filter(isBig).map(({ slug }) => slug))
  const today = buildDay()
  return {
    agenda,
    today,
    stages: stagesFrom(today, agenda, ({ slug }) => big.has(slug)),
    /** The articles of a quiet weekend, by their address in Edito. */
    ideas,
    original,
    /** The same article in this language, or null. */
    article: (original && (await versionOf(original, lang))) ?? null
  }
}

const calendars = new Map<string, ReturnType<typeof load>>()
export function getCalendar(lang: string) {
  if (!calendars.has(lang)) calendars.set(lang, load(lang))
  return calendars.get(lang)!
}

/** The photos of the articles of a quiet weekend, in every language: an event then has the same photo in all. */
export async function ideaPhotosOn(today: string) {
  const calendars = await Promise.all(Object.keys(AGENDA_PATHS).map(getCalendar))
  return calendars.flatMap(({ stages, ideas }) => {
    const { quiet } = stages.find(({ view }) => view.today === today)?.view ?? {}
    return (quiet ?? []).flatMap((path) => {
      const post = ideas.get(path)
      return (post && featuredPhoto(post)) || []
    })
  })
}
