// The calendar in another language. Sarah writes in French; Edito gives the approved translations (`i18n`).
// Without one, a name stays French and says so (`nameLang`), and any other text is left out.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import type { Key } from '../../i18n/fill.ts'
import { sayIn, SOURCE } from '../../i18n/say.ts'
import type { Agenda, AgendaEvent } from './data.ts'

/** The usual names of a price. Edito does not have to translate them. */
const LABELS: Record<string, Key> = {
  adulte: 'event.label.adult',
  adultes: 'event.label.adults',
  enfant: 'event.label.child',
  enfants: 'event.label.children',
  réduit: 'event.label.reduced'
}

export function eventIn(event: AgendaEvent, lang: string): AgendaEvent {
  if (lang === SOURCE) return event
  const texts = event.i18n?.[lang]
  const labels = (event.prices ?? []).map(({ label }, index) => {
    const usual = label && LABELS[label.toLowerCase()]
    return texts?.priceLabels?.[index] ?? (usual ? sayIn(lang)(usual) : null)
  })
  // Two prices of which only one says who pays it would mislead: then none does.
  const complete = !!event.prices?.every(({ label }, index) => !label || labels[index])
  return {
    ...event,
    name: texts?.name ?? event.name,
    nameLang: texts?.name ? undefined : SOURCE,
    words: texts?.words ?? null,
    priceNote: texts?.priceNote ?? null,
    prices: event.prices && event.prices.map(({ amount }, index) => ({ label: complete ? labels[index] : null, amount }))
  }
}

/** `exists` tells which articles can be read in this language: the others are no idea for a quiet weekend. */
export function agendaIn(agenda: Agenda, lang: string, exists: (path: string) => boolean): Agenda {
  const { rain, dry, chosen } = agenda.quiet
  return {
    ...agenda,
    phrase: lang === SOURCE ? agenda.phrase : (agenda.i18n?.[lang]?.phrase ?? ''),
    quiet: { rain: rain.filter(exists), dry: dry.filter(exists), chosen: chosen.filter(({ path }) => exists(path)) },
    events: agenda.events.map((event) => eventIn(event, lang))
  }
}
