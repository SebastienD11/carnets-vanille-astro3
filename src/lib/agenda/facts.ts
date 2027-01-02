// What is known of an event, in words, for each line of an opened event: its hours, place, price, age, and whether
// it is inside. Edito gives every one of them in its own field. What is unknown has no line.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import { ui } from '../../i18n/ui.ts'
import { WEEK, type AgendaEvent, type EventHours, type Weekday } from './data.ts'
import { capital, dayAndShortMonth, dayNumber, fullDay, hour, hours, monthOf, weekdayNameAt } from './dates.ts'

type Key = keyof typeof ui.fr
const say = (lang: string, key: Key, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce<string>((text, [name, value]) => text.replace(`{${name}}`, String(value)), ui[lang as 'fr'][key])

/** "mercredi, jeudi et dimanche" */
const listed = (items: string[], lang: string) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${say(lang, 'event.and')} ${items.at(-1)}`

/** "Mercredi et dimanche", "Du mardi au samedi", "Tous les jours" */
function daysOf(days: Weekday[], lang: string) {
  const ranks = days.map((day) => WEEK.indexOf(day))
  const names = ranks.map((rank) => weekdayNameAt(rank, lang))
  if (ranks.length === 7) return say(lang, 'event.days.all')
  const inARow = ranks.length > 2 && ranks.at(-1)! - ranks[0] === ranks.length - 1
  return capital(inARow ? say(lang, 'event.days.range', { from: names[0], to: names.at(-1)! }) : listed(names, lang))
}

/** "24 et 31 déc., 2 janv." */
function datesOf(dates: string[], lang: string) {
  const months = [...new Set(dates.map(monthOf))]
  return months
    .map((month) => {
      const inMonth = dates.filter((day) => monthOf(day) === month)
      return listed([...inMonth.slice(0, -1).map((day) => dayNumber(day, lang)), dayAndShortMonth(inMonth.at(-1)!, lang)], lang)
    })
    .join(', ')
}

const daysIn = (row: EventHours, lang: string) => ('days' in row ? daysOf(row.days, lang) : datesOf(row.dates, lang))
const at = (day: string, from: string, to: string | null, lang: string) =>
  say(lang, to ? 'event.when.range' : 'event.when.from', { day, from: hour(from, lang), ...(to && { to: hour(to, lang) }) })

export type When = { text: string } | { rows: { days: string; hours: string }[] }
/** Null when only the day is known: the page already says it beside the name. */
export function whenOf({ start, end, startTime, endTime, hours: table }: AgendaEvent, lang: string): When | null {
  if (startTime && start === end) return { text: at(capital(fullDay(start, lang)), startTime, endTime, lang) }
  if (!table) return null
  if (table.length === 1) return { text: at(daysIn(table[0], lang), table[0].from, table[0].to, lang) }
  return { rows: table.map((row) => ({ days: daysIn(row, lang), hours: hours(row.from, row.to, lang) })) }
}

/** "2 rue Nicolas Bouvier, Saint-Malo": the postcode is for letters. */
const withoutPostcode = (address: string) => address.replace(/\b\d{5}\s+/, '')
/** The venue, then its address. Null when neither is known. */
export function venueOf({ place, address }: AgendaEvent): { name: string; address: string | null } | null {
  const short = address && withoutPostcode(address)
  if (place) return { name: place, address: short }
  return short ? { name: short, address: null } : null
}

const LANGUAGE_TAGS: Record<string, string> = { fr: 'fr-FR', en: 'en-GB' }
/** "9 €", "7,50 €", "€7.50" */
export const euros = (amount: number, lang: string) =>
  new Intl.NumberFormat(LANGUAGE_TAGS[lang], { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount)

/** The price first, then what comes with it. Null when nothing is known. */
export function priceOf({ price, prices, priceNote, booking }: AgendaEvent, lang: string): { main: string[]; notes: string[] } | null {
  const book = booking && say(lang, booking === 'required' && price === 'free' ? 'event.booking.signup' : `event.booking.${booking}`)
  const note = priceNote ? [priceNote] : []
  if (prices) {
    const main = prices.map(({ label, amount }) => [label, amount === 0 ? say(lang, 'event.price.free').toLowerCase() : euros(amount, lang)].filter(Boolean).join(' '))
    return { main, notes: [...(book ? [capital(book)] : []), ...note] }
  }
  const words = [price && say(lang, `event.price.${price}`), book].filter((word) => word !== null)
  if (words.length > 0) return { main: [capital(words.join(', '))], notes: note }
  return note.length > 0 ? { main: note, notes: [] } : null
}

export function ageOf({ age }: AgendaEvent, lang: string): string | null {
  if (!age) return null
  const { min, max } = age
  if (max === null) return min ? say(lang, min === 1 ? 'event.age.from1' : 'event.age.from', { min }) : say(lang, 'event.age.all')
  return min === null ? say(lang, max === 1 ? 'event.age.to1' : 'event.age.to', { max }) : say(lang, 'event.age.range', { min, max })
}

export const settingOf = ({ setting }: AgendaEvent, lang: string) => setting && say(lang, `event.setting.${setting}`)
