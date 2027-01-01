// The short texts beside an event's name.
import type { AgendaEvent } from './data.ts'
import { addDays, dayNumber, hour, shortWeekday, weekdayName } from './dates.ts'

/** "Entre le port et les remparts, Saint-Malo" */
export const whereIs = ({ place, town }: AgendaEvent) => (place && !place.includes(town) ? `${place}, ${town}` : (place ?? town))

/** What is only said once the event is open. `line` already says some of it. */
export const extraFacts = ({ price, setting }: AgendaEvent, line: string[] = []) =>
  [
    price === 'paid' ? 'payant' : price === 'free' && !line.includes('gratuit') ? 'gratuit' : null,
    setting === 'inside' ? 'en intérieur' : setting === 'outside' ? 'en extérieur' : null
  ].filter((fact) => fact !== null)

export const hoursOf = ({ start, end, startTime, endTime }: AgendaEvent) =>
  start === end && startTime ? { from: hour(startTime), to: endTime && hour(endTime) } : null

/** The day in a list: "13 mercredi", "→ 12 mardi" for an event under way, "19–21 ven. au dim." */
export function dayLabel({ start, end }: AgendaEvent, today: string) {
  if (start === end) return { until: false, day: dayNumber(start), weekday: weekdayName(start), shortWeekday: shortWeekday(start) }
  if (start < today) return { until: true, day: dayNumber(end), weekday: weekdayName(end), shortWeekday: shortWeekday(end) }
  const weekdays = `${shortWeekday(start)} ${addDays(start, 1) === end ? 'et' : 'au'} ${shortWeekday(end)}`
  return { until: false, day: `${Number(start.slice(8))}–${Number(end.slice(8))}`, weekday: weekdays, shortWeekday: weekdays }
}


const NBSP = '\u00a0'
/** Keeps "dimanche 10 janvier" and "2 et 3 janvier" on one line. */
export const datesTogether = (text: string) =>
  text
    .replace(/(\d(?:er)?) et (?=\d)/g, `$1${NBSP}et${NBSP}`)
    .replace(/ (?=\d)/g, NBSP)
    .replace(/(\d(?:er)?) (?=\p{L}{3})/gu, `$1${NBSP}`)
