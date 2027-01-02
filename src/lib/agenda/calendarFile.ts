// The .ics file behind "Ajouter à mon calendrier" (RFC 5545).
import type { AgendaEvent } from './data.ts'
import { sayIn } from '../../i18n/say.ts'
import { addDays, capital } from './dates.ts'
import { ageOf, priceOf, whenOf } from './facts.ts'
import { agendaUrl } from './path.ts'

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

/** Lines are 75 bytes at most. The next ones start with a space, and an accent is never cut in two. */
function fold(line: string) {
  const lines = ['']
  let size = 0
  for (const character of line) {
    const bytes = new TextEncoder().encode(character).length
    if (size + bytes > 75) {
      lines.push(' ')
      size = 1
    }
    lines[lines.length - 1] += character
    size += bytes
  }
  return lines.join('\r\n')
}

const compact = (value: string) => value.replace(/[-:]/g, '')

/** "20270109T093000Z" for 10:30 in Paris. Written in UTC, it is right in every calendar. */
export function parisInstant(day: string, time: string): Date {
  const asUtc = Date.parse(`${day}T${time}:00Z`)
  // What the clock in Paris shows at that UTC time gives the difference. The day of a time change, one more
  // pass settles it.
  const offsetAt = (instant: number) => {
    const shown = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'medium' }).format(instant)
    return Date.parse(`${shown.replace(' ', 'T')}Z`) - instant
  }
  return new Date(asUtc - offsetAt(asUtc - offsetAt(asUtc)))
}

const stamp = (date: Date) => `${compact(date.toISOString().slice(0, 19))}Z`

/** What the calendar has no field for: the hours that change with the day, the price, the age. */
function factLines(event: AgendaEvent, lang: string) {
  const when = event.hours && !(event.startTime && event.start === event.end) ? whenOf(event, lang) : null
  const price = priceOf(event, lang)
  return [
    ...(when ? ('rows' in when ? when.rows.map((row) => sayIn(lang)('event.when.row', row)) : [when.text]) : []),
    ...(price ? [price.main.join(', '), ...price.notes] : []),
    ageOf(event, lang)
  ]
}

export function calendarFile(event: AgendaEvent, updatedAt: string, lang: string) {
  const link = `${agendaUrl(lang)}#${event.slug}`
  const timed = event.startTime !== null && event.start === event.end
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//Carnets Vanille//Agenda//${lang.toUpperCase()}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT']
  lines.push(`UID:${event.slug}-${event.start}@carnetsvanille.com`, `DTSTAMP:${stamp(new Date(updatedAt))}`)
  if (timed) {
    lines.push(`DTSTART:${stamp(parisInstant(event.start, event.startTime!))}`)
    // An end before the start is after midnight. Without a known end there is none: nothing is made up.
    if (event.endTime) {
      const lastDay = event.endTime <= event.startTime! ? addDays(event.end, 1) : event.end
      lines.push(`DTEND:${stamp(parisInstant(lastDay, event.endTime))}`)
    }
  } else {
    // Whole days: the end is the day after the last one. They do not make the reader look busy.
    lines.push(`DTSTART;VALUE=DATE:${compact(event.start)}`, `DTEND;VALUE=DATE:${compact(addDays(event.end, 1))}`, 'TRANSP:TRANSPARENT')
  }
  lines.push(
    `SUMMARY:${escape(event.name)}`,
    `LOCATION:${escape(event.address ? [event.place, event.address].filter(Boolean).join(', ') : [event.place, event.town].filter(Boolean).join(', '))}`,
    ...(event.lat !== null ? [`GEO:${event.lat};${event.lon}`] : []),
    `DESCRIPTION:${escape([event.soldOut && `${capital(sayIn(lang)('event.soldOut'))}.`, event.words, ...factLines(event, lang), event.url, link].filter(Boolean).join('\n'))}`,
    `URL:${link}`,
    'END:VEVENT',
    'END:VCALENDAR'
  )
  return `${lines.map(fold).join('\r\n')}\r\n`
}
