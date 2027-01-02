// The list of events as Edito gives it (https://edito.carnetsvanille.com/agenda.json), checked field by field.
// What Edito sends never reaches a page unchecked: a wrong event is left out, a wrong list is refused.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import { positionOf, translations } from '../map/places.ts'
import { isDay } from './dates.ts'

export const KINDS = ['cinema', 'concert', 'theatre', 'exhibition', 'fair', 'race', 'sea', 'games', 'book', 'visit', 'other'] as const
export type Kind = (typeof KINDS)[number]

export const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEK)[number]
/** Hours that change with the day. `to` is null when only the start is known. */
export type EventHours = ({ days: Weekday[] } | { dates: string[] }) & { from: string; to: string | null }

export type AgendaPhoto = { src: string; width: number; height: number; alt: string }

export type AgendaEvent = {
  /** Names the event in /agenda/#slug and in its calendar file. */
  slug: string
  name: string
  kind: Kind
  start: string
  /** Same as `start` for one day. */
  end: string
  startTime: string | null
  endTime: string | null
  town: string
  /** The name of the venue. */
  place: string | null
  address: string | null
  /** Where the map shows it (see docs/CARTE.md). Both are null when Edito does not know. */
  lat: number | null
  lon: number | null
  hours: EventHours[] | null
  price: 'free' | 'paid' | null
  prices: { label: string | null; amount: number }[] | null
  priceNote: string | null
  booking: 'none' | 'advised' | 'required' | null
  /** Null is unknown. Without a `min` or a `max` it is open to all. */
  age: { min: number | null; max: number | null } | null
  setting: 'inside' | 'outside' | null
  soldOut: boolean
  url: string | null
  /** Sarah's own words. */
  words: string | null
  /** Paths of her articles. */
  articles: string[]
  photo: AgendaPhoto | null
  /** Approved translations of the free texts, by language. Null when there are none. See translate.ts. */
  i18n: Record<string, EventTexts> | null
  /** The language of `name`, when it is not the page's. */
  nameLang?: string
}

/** Null for a text that has no translation. `priceLabels` has one for each of `prices`. */
export type EventTexts = { name: string | null; words: string | null; priceNote: string | null; priceLabels: (string | null)[] | null }

export type WeatherDay = { date: string; rain: boolean; mm: number }

export type Agenda = {
  version: 1
  updatedAt: string
  phrase: string
  weather: { source: string; checkedAt: string; days: WeatherDay[] } | null
  quiet: { rain: string[]; dry: string[]; chosen: { weekend: string; path: string }[] }
  events: AgendaEvent[]
  i18n: Record<string, { phrase: string | null }> | null
}

type Fields = Record<string, unknown>
const record = (value: unknown): Fields | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : null)
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
const time = (value: unknown) => (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null)
const oneOf = <T extends string>(value: unknown, values: readonly T[]) => (values.includes(value as T) ? (value as T) : null)
/** A page of this blog: "/cap-frehel/". */
const path = (value: unknown) => (typeof value === 'string' && /^\/[a-z0-9][a-z0-9/-]*$/.test(value) ? value.replace(/\/*$/, '/') : null)
const paths = (value: unknown) => [...new Set(list(value).flatMap((item) => path(item) ?? []))]
const instant = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null)

function address(value: unknown) {
  try {
    const url = new URL(value as string)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

const orNull = <T,>(items: T[]) => (items.length > 0 ? items : null)

const openingHours = (value: unknown) =>
  orNull(
    list(value).flatMap((item): EventHours[] => {
      const row = record(item)
      const from = row && time(row.from)
      if (!from) return []
      const when = { from, to: time(row.to) }
      const days = WEEK.filter((day) => list(row.days).includes(day))
      if (days.length > 0) return [{ days, ...when }]
      const dates = [...new Set(list(row.dates).filter(isDay))].sort()
      return dates.length > 0 ? [{ dates, ...when }] : []
    })
  )

/** `rank` is the price's place in what Edito gave: its translated labels are in the same order. */
const amounts = (value: unknown) =>
  list(value).flatMap((item, rank) => {
    const given = record(item)
    return given && typeof given.amount === 'number' && given.amount >= 0 && Number.isFinite(given.amount) ? [{ label: text(given.label), amount: given.amount, rank }] : []
  })

function ages(value: unknown): AgendaEvent['age'] {
  const given = record(value)
  const known = (age: unknown): age is number | null => age === null || (Number.isInteger(age) && (age as number) >= 0 && (age as number) < 120)
  if (!given || !known(given.min) || !known(given.max)) return null
  const { min, max } = given
  return min !== null && max !== null && min > max ? null : { min, max }
}

/** Photos come from the blog's WordPress library only: the build would have to fetch any other address. */
function photo(value: unknown): AgendaPhoto | null {
  const given = record(value)
  const src = given && address(given.src)
  const size = (side: unknown): side is number => Number.isInteger(side) && (side as number) > 0
  if (!given || !src || new URL(src).origin !== 'https://content.carnetsvanille.com' || !size(given.width) || !size(given.height)) return null
  return { src, width: given.width, height: given.height, alt: text(given.alt) ?? '' }
}

function event(value: unknown): AgendaEvent | null {
  const given = record(value)
  const slug = given && text(given.slug)
  const name = given && text(given.name)
  const town = given && text(given.town)
  if (!given || !slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !name || !town || !isDay(given.start)) return null
  const end = given.end ?? given.start
  if (!isDay(end) || end < given.start) return null
  const startTime = time(given.startTime)
  const position = positionOf(given)
  const prices = amounts(given.prices)
  return {
    slug,
    name,
    kind: oneOf(given.kind, KINDS) ?? 'other',
    start: given.start,
    end,
    startTime,
    endTime: startTime && time(given.endTime),
    town,
    place: text(given.place),
    address: text(given.address),
    lat: position?.lat ?? null,
    lon: position?.lon ?? null,
    hours: openingHours(given.hours),
    price: oneOf(given.price, ['free', 'paid']),
    prices: orNull(prices.map(({ label, amount }) => ({ label, amount }))),
    priceNote: text(given.priceNote),
    booking: oneOf(given.booking, ['none', 'advised', 'required']),
    age: ages(given.age),
    setting: oneOf(given.setting, ['inside', 'outside']),
    soldOut: given.soldOut === true,
    url: address(given.url),
    words: text(given.words),
    articles: paths(given.articles),
    photo: photo(given.photo),
    i18n: translations(given.i18n, (texts) => ({
      name: text(texts.name),
      words: text(texts.words),
      priceNote: text(texts.priceNote),
      priceLabels: Array.isArray(texts.priceLabels) ? prices.map(({ rank }) => text(list(texts.priceLabels)[rank])) : null
    }))
  }
}

function weather(value: unknown): Agenda['weather'] {
  const given = record(value)
  const source = given && text(given.source)
  const checkedAt = given && instant(given.checkedAt)
  const days = list(given?.days).flatMap((item) => {
    const day = record(item)
    if (!day || !isDay(day.date) || typeof day.rain !== 'boolean') return []
    return [{ date: day.date, rain: day.rain, mm: typeof day.mm === 'number' && day.mm >= 0 ? day.mm : 0 }]
  })
  return source && checkedAt && days.length > 0 ? { source, checkedAt, days } : null
}

const byDate = (a: AgendaEvent, b: AgendaEvent) =>
  a.start.localeCompare(b.start) || (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.name.localeCompare(b.name, 'fr')

/** The list ready to use, or null when this is not one. `left` names the events that were left out. */
export function parseAgenda(value: unknown, left: string[] = []): Agenda | null {
  const given = record(value)
  const updatedAt = given && instant(given.updatedAt)
  if (!given || given.version !== 1 || !updatedAt || !Array.isArray(given.events)) return null

  const events = new Map<string, AgendaEvent>()
  for (const item of given.events) {
    const checked = event(item)
    if (checked && !events.has(checked.slug)) events.set(checked.slug, checked)
    else left.push(String(record(item)?.slug ?? record(item)?.name ?? 'unnamed'))
  }
  // Not one good event in a full list: something else is wrong.
  if (given.events.length > 0 && events.size === 0) return null

  const quiet = record(given.quiet)
  return {
    version: 1,
    updatedAt,
    phrase: text(given.phrase) ?? '',
    weather: weather(given.weather),
    quiet: {
      rain: paths(quiet?.rain),
      dry: paths(quiet?.dry),
      chosen: list(quiet?.chosen).flatMap((item) => {
        const choice = record(item)
        const chosen = path(choice?.path)
        return choice && isDay(choice.weekend) && chosen ? [{ weekend: choice.weekend, path: chosen }] : []
      })
    },
    events: [...events.values()].sort(byDate),
    i18n: translations(given.i18n, ({ phrase }) => ({ phrase: text(phrase) }))
  }
}

export const hasEventsToCome = ({ events }: Agenda, today: string) => events.some(({ end }) => end >= today)
