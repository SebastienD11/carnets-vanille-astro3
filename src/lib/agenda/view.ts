// What the calendar shows on a given day: this weekend, the long events, the months, the big festivals.
//
// The site is rebuilt at night, but a build can be late. So the build prepares the page for the next days too
// (`stagesFrom`), and a small script in the page picks the right one. See AgendaStages.astro.
//
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import { sayIn } from '../../i18n/say.ts'
import type { Agenda, AgendaEvent } from './data.ts'
import { addDays, capital, dayAndMonth, dayNumber, fullDay, hour, lengthInDays, monthOf, weekdayName, weekdayOf } from './dates.ts'

/** From this length on, an event goes to "Sur plusieurs semaines". */
const LONG_DAYS = 15
const LONG = (event: AgendaEvent) => lengthInDays(event.start, event.end) >= LONG_DAYS
const SATURDAY = 5
const SUNDAY = 6

export type Weekend = {
  saturday: string
  sunday: string
  /** Only Sunday is left. */
  sundayOnly: boolean
}

/** The weekend of this week, until Sunday evening. */
export function weekendOf(today: string): Weekend {
  const saturday = addDays(today, SATURDAY - weekdayOf(today))
  return { saturday, sunday: addDays(saturday, 1), sundayOnly: weekdayOf(today) === SUNDAY }
}

export type Sky = 'rain' | 'dry' | null

/** What is known of the weekend's weather. `mm` is the wettest day's. */
export function skyOf({ saturday, sunday, sundayOnly }: Weekend, weather: Agenda['weather']): { sky: Sky; mm: number } {
  const dates = sundayOnly ? [sunday] : [saturday, sunday]
  const known = (weather?.days ?? []).filter(({ date }) => dates.includes(date))
  const wet = known.filter(({ rain }) => rain)
  if (wet.length > 0) return { sky: 'rain', mm: Math.max(...wet.map(({ mm }) => mm)) }
  // One dry day says nothing about the other.
  return { sky: known.length === dates.length ? 'dry' : null, mm: 0 }
}

export type Month = {
  /** "2027-01" */
  month: string
  events: AgendaEvent[]
  /** Days to mark in the small calendar, and the event each one opens. */
  marks: Map<string, string>
}

export type View = {
  today: string
  weekend: Weekend
  sky: Sky
  mm: number
  /** Nothing this weekend: the articles to read instead, the large one first. */
  quiet: string[] | null
  /** This weekend's events, the most worth showing first. */
  thisWeekend: AgendaEvent[]
  /** On a quiet weekend only: the next ones. */
  soon: AgendaEvent[]
  long: AgendaEvent[]
  months: Month[]
  big: AgendaEvent[]
}

/** Events that take place mostly around these days come before the ones that run for weeks; sold-out ones last. */
const interest = (event: AgendaEvent) => (event.soldOut ? 2 : LONG(event) ? 1 : 0)
const QUIET_ARTICLES = 3
const SOON = 3

/** `isBig` tells the big festivals apart (see bigEvents.ts). Each event is in one place only. */
export function viewOn(today: string, agenda: Agenda, isBig: (event: AgendaEvent) => boolean): View {
  const events = agenda.events.filter(({ end }) => end >= today)
  const weekend = weekendOf(today)
  const firstDay = weekend.sundayOnly ? weekend.sunday : weekend.saturday
  const { sky, mm } = skyOf(weekend, agenda.weather)

  const thisWeekend = events
    .filter(({ start, end }) => start <= weekend.sunday && end >= firstDay)
    .sort((a, b) => interest(a) - interest(b))
  const isQuiet = thisWeekend.length === 0
  const later = events.filter((event) => !thisWeekend.includes(event))
  const soon = isQuiet ? later.filter((event) => !event.soldOut && !LONG(event)).slice(0, SOON) : []
  const rest = later.filter((event) => !soon.includes(event))
  const long = rest.filter(LONG)
  const big = rest.filter((event) => !LONG(event) && isBig(event))

  const months = new Map<string, Month>()
  const monthFor = (day: string) => {
    const month = monthOf(day)
    if (!months.has(month)) months.set(month, { month, events: [], marks: new Map() })
    return months.get(month)!
  }
  for (const event of rest) {
    if (long.includes(event) || big.includes(event)) continue
    // An event under way is in the current month.
    monthFor(event.start < today ? today : event.start).events.push(event)
  }
  // The small calendars mark every day left of an event, wherever the page shows it, except what runs for weeks.
  // When two share a day, the shorter one has it: the other has more days.
  const byLength = [...events].sort((a, b) => lengthInDays(a.start, a.end) - lengthInDays(b.start, b.end))
  for (const event of byLength) {
    if (LONG(event)) continue
    for (let day = event.start < today ? today : event.start; day <= event.end; day = addDays(day, 1)) {
      const marks = months.get(monthOf(day))?.marks
      if (marks && !marks.has(day)) marks.set(day, event.slug)
    }
  }

  const chosen = agenda.quiet.chosen.find(({ weekend: saturday }) => saturday === weekend.saturday)
  const articles = sky === 'rain' ? agenda.quiet.rain : agenda.quiet.dry
  return {
    today,
    weekend,
    sky,
    mm,
    quiet: isQuiet ? [...new Set([...(chosen ? [chosen.path] : []), ...articles])].slice(0, QUIET_ARTICLES) : null,
    thisWeekend,
    soon,
    long,
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    big
  }
}

export type Stage = { from: string; until: string; view: View }

/** The page from today until the end of next weekend, at least. It changes on Sunday, then on Monday. */
export function stagesFrom(today: string, agenda: Agenda, isBig: (event: AgendaEvent) => boolean): Stage[] {
  const stages: Stage[] = []
  let from = today
  while (stages.length < 3) {
    const until = weekdayOf(from) === SUNDAY ? from : addDays(from, SATURDAY - weekdayOf(from))
    stages.push({ from, until, view: viewOn(from, agenda, isBig) })
    from = addDays(until, 1)
  }
  return stages
}

// ---- Words ----

/** "Samedi 9 et dimanche 10 janvier", or "Dimanche 10 janvier" on the day itself. */
export function weekendDates({ saturday, sunday, sundayOnly }: Weekend, lang: string) {
  if (sundayOnly) return capital(fullDay(sunday, lang))
  return capital(sayIn(lang)('event.days.and', { from: `${weekdayName(saturday, lang)} ${firstDay(saturday, sunday, lang)}`, to: fullDay(sunday, lang) }))
}
/** "9", or "31 juillet" when the next day is in another month. */
const firstDay = (day: string, next: string, lang: string) => (monthOf(day) === monthOf(next) ? dayNumber(day, lang) : dayAndMonth(day, lang))

const HEAVY_MM = 5
const rainIs = (mm: number) => (mm >= HEAVY_MM ? 'showers' : 'rain')

/** "un peu de pluie", or an empty text when nothing is known. */
export const skyWords = ({ sky, mm }: Pick<View, 'sky' | 'mm'>, lang: string) =>
  sky === null ? '' : sayIn(lang)(sky === 'dry' ? 'agenda.sky.dry' : `agenda.sky.${rainIs(mm)}`)

/** "Rien de prévu les 2 et 3 janvier, et des averses annoncées" */
export function quietWords(view: Pick<View, 'weekend' | 'sky' | 'mm'>, lang: string) {
  const say = sayIn(lang)
  const { saturday, sunday, sundayOnly } = view.weekend
  const sky = view.sky === null ? '' : say(view.sky === 'dry' ? 'agenda.quiet.dry' : `agenda.quiet.${rainIs(view.mm)}`)
  if (sundayOnly) return say('agenda.quiet.sunday', { day: dayAndMonth(sunday, lang), sky })
  return say('agenda.quiet.dates', { days: say('event.days.and', { from: firstDay(saturday, sunday, lang), to: dayAndMonth(sunday, lang) }), sky })
}

const dayAndHour = ({ startTime }: AgendaEvent, day: string, lang: string) => (startTime ? `${day}, ${hour(startTime, lang)}` : day)

/** When an event of this weekend takes place: "samedi 9 janvier, 10h30", "jusqu’au mardi 12 janvier". */
export function weekendWhen(event: AgendaEvent, { weekend, today }: Pick<View, 'weekend' | 'today'>, lang: string) {
  const say = sayIn(lang)
  const { saturday, sunday } = weekend
  const { start, end } = event
  if (start === end) return dayAndHour(event, fullDay(start, lang), lang)
  if (start >= saturday && start > today) {
    const from = weekdayName(start, lang)
    return end === sunday ? say('event.days.and', { from, to: weekdayName(end, lang) }) : say('event.days.from', { from, to: fullDay(end, lang) })
  }
  return end === sunday ? say('agenda.until.sunday') : say('agenda.until', { day: fullDay(end, lang) })
}

/** When an event takes place, on any day: "samedi 9 janvier, 10h30", "du 6 au 12 janvier", "du 28 janvier au 1er février". */
export function when(event: AgendaEvent, today: string, lang: string) {
  const say = sayIn(lang)
  const { start, end } = event
  if (start === end) return dayAndHour(event, fullDay(start, lang), lang)
  if (start < today) return say('agenda.until', { day: dayAndMonth(end, lang) })
  return say('event.days.range', { from: firstDay(start, end, lang), to: dayAndMonth(end, lang) })
}
