// The short texts beside an event's name.
import { sayIn } from '../../i18n/say.ts'
import type { AgendaEvent } from './data.ts'
import { addDays, dayNumber, hour, shortWeekday, weekdayName } from './dates.ts'

/** "Entre le port et les remparts, Saint-Malo" */
export const whereIs = ({ place, town }: AgendaEvent) => (place && !place.includes(town) ? `${place}, ${town}` : (place ?? town))

export const hoursOf = ({ start, end, startTime, endTime }: AgendaEvent, lang: string) =>
  start === end && startTime ? { from: hour(startTime, lang), to: endTime && hour(endTime, lang) } : null

/** The day in a list: "13 mercredi", "→ 12 mardi" for an event under way, "19–21 ven. au dim." */
export function dayLabel({ start, end }: AgendaEvent, today: string, lang: string) {
  const on = (day: string) => ({ day: dayNumber(day, lang), weekday: weekdayName(day, lang), shortWeekday: shortWeekday(day, lang) })
  if (start === end) return { until: false, ...on(start) }
  if (start < today) return { until: true, ...on(end) }
  const weekdays = sayIn(lang)(addDays(start, 1) === end ? 'event.days.and' : 'event.days.between', { from: shortWeekday(start, lang), to: shortWeekday(end, lang) })
  return { until: false, day: `${Number(start.slice(8))}–${Number(end.slice(8))}`, weekday: weekdays, shortWeekday: weekdays }
}

const NBSP = '\u00a0'
/** Keeps "dimanche 10 janvier" and "2 et 3 janvier" on one line. */
export const datesTogether = (text: string) =>
  text
    .replace(/(\d(?:er)?) (et|and) (?=\d)/g, `$1${NBSP}$2${NBSP}`)
    .replace(/ (?=\d)/g, NBSP)
    .replace(/(\d(?:er)?) (?!and )(?=\p{L}{3})/gu, `$1${NBSP}`)
