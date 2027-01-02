// Calendar days as "YYYY-MM-DD", and how they are written. No time zone gets in the way: a day is
// only ever turned into a Date at midnight UTC, to count with it.
// No runtime imports, so Node can run the unit tests without a build.

const DAY_MS = 86_400_000
type Words = { months: string[]; shortMonths: string[]; weekdays: string[]; shortWeekday: (name: string) => string; first: string; hour: (time: string) => string; to: string }
const hourAndMinutes = (time: string) => [Number(time.slice(0, 2)), time.slice(3) === '00' ? '' : time.slice(3)] as const
/** How each language writes them. A new language is a new entry here. */
const WORDS: Record<string, Words> = {
  fr: {
    months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    shortMonths: ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    weekdays: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
    shortWeekday: (name) => `${name.slice(0, 3)}.`,
    first: '1er',
    hour: (time) => hourAndMinutes(time).join('h'),
    to: 'à'
  },
  en: {
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    shortMonths: ['Jan', 'Feb', 'March', 'April', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'],
    weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    shortWeekday: (name) => name.slice(0, 3),
    first: '1',
    hour: (time) => {
      if (time === '00:00') return 'midnight'
      if (time === '12:00') return 'noon'
      const [hour, minutes] = hourAndMinutes(time)
      return `${hour % 12 || 12}${minutes && `:${minutes}`}${hour < 12 ? 'am' : 'pm'}`
    },
    to: 'to'
  }
}

const utc = (day: string) => Date.parse(`${day}T00:00:00Z`)
const fromUtc = (time: number) => new Date(time).toISOString().slice(0, 10)

/** True for a day that exists: 2027-02-30 does not. */
export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(utc(value)) && fromUtc(utc(value)) === value

export const addDays = (day: string, count: number) => fromUtc(utc(day) + count * DAY_MS)
/** 1 for an event that starts and ends the same day. */
export const lengthInDays = (start: string, end: string) => Math.round((utc(end) - utc(start)) / DAY_MS) + 1
/** 0 is Monday, 6 is Sunday. */
export const weekdayOf = (day: string) => (new Date(utc(day)).getUTCDay() + 6) % 7
export const monthOf = (day: string) => day.slice(0, 7)

/** The day it is in Saint-Malo. */
export const parisDay = (now: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

const number = (day: string) => Number(day.slice(8))
const monthIndex = (day: string) => Number(day.slice(5, 7)) - 1

export const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
/** 0 is Monday. */
export const weekdayNameAt = (rank: number, lang = 'fr') => WORDS[lang].weekdays[rank]
export const weekdayName = (day: string, lang = 'fr') => weekdayNameAt(weekdayOf(day), lang)
export const shortWeekday = (day: string, lang = 'fr') => WORDS[lang].shortWeekday(weekdayName(day, lang))
export const monthName = (month: string, lang = 'fr') => WORDS[lang].months[Number(month.slice(5, 7)) - 1]
/** "9", and "1er" for the first. */
export const dayNumber = (day: string, lang = 'fr') => (number(day) === 1 ? WORDS[lang].first : String(number(day)))
/** "9 janvier" */
export const dayAndMonth = (day: string, lang = 'fr') => `${dayNumber(day, lang)} ${WORDS[lang].months[monthIndex(day)]}`
/** "9 janv." */
export const dayAndShortMonth = (day: string, lang = 'fr') => `${dayNumber(day, lang)} ${WORDS[lang].shortMonths[monthIndex(day)]}`
/** "samedi 9 janvier" */
export const fullDay = (day: string, lang = 'fr') => `${weekdayName(day, lang)} ${dayAndMonth(day, lang)}`

/** "14h", "10h30", "2pm", "10:30am" */
export const hour = (time: string, lang = 'fr') => WORDS[lang].hour(time)
/** "14h", or "14h à 18h" */
export const hours = (from: string, to: string | null, lang = 'fr') => (to ? `${hour(from, lang)} ${WORDS[lang].to} ${hour(to, lang)}` : hour(from, lang))

/** "6 au 12 janvier", "28 janvier au 3 février" */
export function range(start: string, end: string, weekdays = false) {
  const from = weekdays ? `${weekdayName(start)} ` : ''
  const to = weekdays ? `${weekdayName(end)} ` : ''
  const first = monthOf(start) === monthOf(end) ? dayNumber(start) : dayAndMonth(start)
  return `${from}${first} au ${to}${dayAndMonth(end)}`
}
