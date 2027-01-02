// The events for search engines (schema.org). Only what is known: no price, hour or organiser is made up.
import { parisInstant } from './calendarFile.ts'
import type { AgendaEvent } from './data.ts'
import { addDays } from './dates.ts'

const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }

export const AGENDA_URL = 'https://carnetsvanille.com/agenda/'

/** "2027-01-09T10:30:00+01:00" */
function parisTime(day: string, time: string) {
  const offset = Math.round((Date.parse(`${day}T${time}:00Z`) - parisInstant(day, time).getTime()) / 3_600_000)
  return `${day}T${time}:00+0${offset}:00`
}

/** The hours that change with the day. The dates named one by one are left out of the weekly ones. */
function schedules({ start, end, hours }: AgendaEvent) {
  const named = (hours ?? []).flatMap((row) => ('dates' in row ? row.dates : []))
  const zone = { scheduleTimezone: 'Europe/Paris' }
  return (hours ?? []).flatMap((row) => {
    const times = { startTime: row.from, ...(row.to && { endTime: row.to }), ...zone }
    if ('dates' in row) return row.dates.map((day) => ({ '@type': 'Schedule', startDate: day, endDate: day, ...times }))
    return [{ '@type': 'Schedule', repeatFrequency: 'P1W', byDay: row.days.map((day) => `https://schema.org/${DAYS[day]}`), startDate: start, endDate: end, ...times, ...(named.length > 0 && { exceptDate: named }) }]
  })
}

/** "2 rue Nicolas Bouvier, 35400 Saint-Malo" in its parts. */
function postalAddress({ address, town }: AgendaEvent) {
  const [, street, postcode, locality] = address?.match(/^(.*?),?\s*\b(\d{5})\s+(.+)$/) ?? []
  const streetAddress = postcode ? street : address
  return { '@type': 'PostalAddress', ...(streetAddress && { streetAddress }), ...(postcode && { postalCode: postcode }), addressLocality: locality ?? town, addressCountry: 'FR' }
}

const ageRange = ({ age }: AgendaEvent) => (age && (age.min !== null || age.max !== null) ? `${age.min ?? 0}-${age.max ?? ''}` : null)

function offers({ prices, soldOut, url }: AgendaEvent) {
  const shared = { '@type': 'Offer', ...(soldOut && { availability: 'https://schema.org/SoldOut' }), ...(url && { url }) }
  if (prices) return prices.map(({ label, amount }) => ({ ...shared, ...(label && { name: label }), price: amount, priceCurrency: 'EUR' }))
  return soldOut ? shared : null
}

export function eventSchema(event: AgendaEvent) {
  const timed = event.startTime !== null && event.start === event.end
  const endDay = timed && event.endTime && event.endTime <= event.startTime! ? addDays(event.end, 1) : event.end
  const eventSchedule = timed ? [] : schedules(event)
  const range = ageRange(event)
  const offered = offers(event)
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
      address: postalAddress(event),
      ...(event.lat !== null && { geo: { '@type': 'GeoCoordinates', latitude: event.lat, longitude: event.lon } })
    },
    ...(eventSchedule.length > 0 && { eventSchedule }),
    ...(range && { typicalAgeRange: range }),
    ...(event.words && { description: event.words }),
    ...(event.photo && { image: event.photo.src }),
    ...(event.url && { sameAs: event.url }),
    ...(event.price && { isAccessibleForFree: event.price === 'free' }),
    ...(offered && { offers: offered })
  }
}
