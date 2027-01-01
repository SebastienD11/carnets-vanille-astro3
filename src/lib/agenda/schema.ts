// The events for search engines (schema.org). Only what is known: no price, hour or organiser is made up.
import { parisInstant } from './calendarFile.ts'
import type { AgendaEvent } from './data.ts'
import { addDays } from './dates.ts'

export const AGENDA_URL = 'https://carnetsvanille.com/agenda/'

/** "2027-01-09T10:30:00+01:00" */
function parisTime(day: string, time: string) {
  const offset = Math.round((Date.parse(`${day}T${time}:00Z`) - parisInstant(day, time).getTime()) / 3_600_000)
  return `${day}T${time}:00+0${offset}:00`
}

export function eventSchema(event: AgendaEvent) {
  const timed = event.startTime !== null && event.start === event.end
  const endDay = timed && event.endTime && event.endTime <= event.startTime! ? addDays(event.end, 1) : event.end
  return {
    '@type': 'Event',
    '@id': `${AGENDA_URL}#${event.slug}`,
    url: `${AGENDA_URL}#${event.slug}`,
    name: event.name,
    startDate: timed ? parisTime(event.start, event.startTime!) : event.start,
    ...(timed ? event.endTime && { endDate: parisTime(endDay, event.endTime) } : { endDate: event.end }),
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: event.place ?? event.town,
      address: { '@type': 'PostalAddress', addressLocality: event.town, addressCountry: 'FR' }
    },
    ...(event.words && { description: event.words }),
    ...(event.photo && { image: event.photo.src }),
    ...(event.url && { sameAs: event.url }),
    ...(event.price && { isAccessibleForFree: event.price === 'free' }),
    ...(event.soldOut && { offers: { '@type': 'Offer', availability: 'https://schema.org/SoldOut', ...(event.url && { url: event.url }) } })
  }
}
