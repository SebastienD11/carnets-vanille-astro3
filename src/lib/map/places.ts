// The places Sarah keeps, as Edito gives them (https://edito.carnetsvanille.com/places.json), checked field by
// field: a wrong place is left out, a wrong list is refused. What the map can do with them is here too.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import type { Say } from '../../i18n/fill.ts'
import { COVER } from './tile.ts'

export const TYPES = ['manger', 'voir', 'plage', 'enfants', 'boutique', 'dormir', 'garer'] as const
export type PlaceType = (typeof TYPES)[number]

export type Place = {
  /** Names the place in /carte/?lieu=id. */
  id: string
  name: string
  type: PlaceType
  /** "crêperie", "fort"... */
  sub: string | null
  town: string
  address: string | null
  lat: number
  lon: number
  /** Sarah's own sentence. */
  words: string | null
  /** Paths of her articles, the main one first. */
  articles: string[]
  photo: { url: string; alt: string } | null
  /** Approved translations of the free texts, by language. Null when there are none. See translate.ts. */
  i18n: Record<string, PlaceTexts> | null
}

/** Null for a text that has no translation. */
export type PlaceTexts = { sub: string | null; words: string | null }

export type PlaceList = { version: 1; updatedAt: string; places: Place[] }

/** With fewer places than this there is no map: no page, no small map in the articles, no link. */
export const ENOUGH = 12
export const hasEnough = ({ places }: PlaceList) => places.length >= ENOUGH

/** What the map shows. An example stands in for a list that is still too short, on a review site only: in production
 *  there is no map until the real list is long enough. */
export const listToShow = (real: PlaceList, example: PlaceList | null, isProduction: boolean) =>
  !isProduction && example && !hasEnough(real) ? example : real

type Fields = Record<string, unknown>
const record = (value: unknown): Fields | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : null)
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
const path = (value: unknown) => (typeof value === 'string' && /^\/[a-z0-9][a-z0-9/-]*$/.test(value) ? value.replace(/\/*$/, '/') : null)

const [WEST, SOUTH, EAST, NORTH] = COVER.at(-1)!.box
/** A position on the map, from Cap Fréhel to the Mont-Saint-Michel. Null for anything else: nothing is guessed. */
export function positionOf({ lat, lon }: Fields): { lat: number; lon: number } | null {
  if (typeof lat !== 'number' || typeof lon !== 'number') return null
  return lat > SOUTH && lat < NORTH && lon > WEST && lon < EAST ? { lat, lon } : null
}

/** Photos come from the blog's WordPress library only: the build would have to fetch any other address. */
function photo(value: unknown): Place['photo'] {
  const given = record(value)
  const url = given && text(given.url)
  if (!url || !URL.canParse(url) || new URL(url).origin !== 'https://content.carnetsvanille.com') return null
  return { url, alt: text(given.alt) ?? '' }
}

/** What Edito gives as `i18n`: the texts of each language, read with `of`. */
export function translations<T>(value: unknown, of: (texts: Fields) => T): Record<string, T> | null {
  const languages = Object.entries(record(value) ?? {}).flatMap(([lang, texts]) => {
    const given = record(texts)
    return /^[a-z]{2}$/.test(lang) && given ? [[lang, of(given)] as const] : []
  })
  return languages.length > 0 ? Object.fromEntries(languages) : null
}

function place(value: unknown): Place | null {
  const given = record(value)
  if (!given) return null
  const [id, name, town] = [text(given.id), text(given.name), text(given.town)]
  const position = positionOf(given)
  const type = TYPES.find((type) => type === given.type)
  if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || !name || !town || !type || !position) return null
  return {
    id,
    name,
    type,
    sub: text(given.sub),
    town,
    address: text(given.address),
    ...position,
    words: text(given.words),
    articles: Array.isArray(given.articles) ? [...new Set(given.articles.flatMap((item) => path(item) ?? []))] : [],
    photo: photo(given.photo),
    i18n: translations(given.i18n, ({ sub, words }) => ({ sub: text(sub), words: text(words) }))
  }
}

/** The list ready to use, or null when this is not one. `left` names the places that were left out. */
export function parsePlaces(value: unknown, left: string[] = []): PlaceList | null {
  const given = record(value)
  if (!given || given.version !== 1 || typeof given.updatedAt !== 'string' || Number.isNaN(Date.parse(given.updatedAt)) || !Array.isArray(given.places)) return null
  const places = new Map<string, Place>()
  for (const item of given.places) {
    const checked = place(item)
    if (checked && !places.has(checked.id)) places.set(checked.id, checked)
    else left.push(String(record(item)?.id ?? record(item)?.name ?? 'unnamed'))
  }
  // Not one good place in a full list: something else is wrong.
  if (given.places.length > 0 && places.size === 0) return null
  return { version: 1, updatedAt: new Date(given.updatedAt).toISOString(), places: [...places.values()] }
}

type Position = { lat: number; lon: number }
export const INTRA_MUROS: Position = { lat: 48.6495, lon: -2.0255 }

/** The list's order, which is also who is drawn large on the map: what Sarah writes about most comes first, and
 *  what is near Intra-Muros, where the map opens. Two places of the same kind are kept apart as long as there
 *  are others. */
export function inOrder(places: Place[]): Place[] {
  const worth = (place: Place) =>
    Math.min(place.articles.length, 5) +
    (place.photo ? 2 : 0) +
    (place.words ? 1 : 0) +
    (distance(place, INTRA_MUROS) < 2500 ? 2 : 0) -
    (place.type === 'garer' || place.type === 'dormir' ? 2 : 0)
  const left = [...places].sort((a, b) => worth(b) - worth(a) || a.name.localeCompare(b.name, 'fr'))
  const ordered: Place[] = []
  while (left.length > 0) {
    const recent = ordered.slice(-2).map(({ type }) => type)
    const score = (place: Place) => worth(place) - 3 * recent.filter((type) => type === place.type).length
    const best = left.reduce((best, place) => (score(place) > score(best) ? place : best))
    ordered.push(best)
    left.splice(left.indexOf(best), 1)
  }
  return ordered
}

/** In metres, as the crow flies. */
export function distance(a: Position, b: Position) {
  const rad = Math.PI / 180
  const [x, y] = [(b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), (b.lat - a.lat) * rad]
  return Math.hypot(x, y) * 6_371_000
}

/** "4 min à pied", or "à 12 km" when nobody would walk. Streets make the way about a third longer. */
export function wayTo(metres: number, say: Say) {
  const minutes = Math.max(1, Math.round((metres * 1.3) / 80))
  return minutes <= 45 ? say('map.screen.walk', { minutes }) : say('map.screen.far', { km: Math.round((metres * 1.3) / 1000) })
}

/** "Crêperie · Saint-Malo" */
export const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** Opens the reader's own map application, with the way from where they are. */
export const directionsTo = ({ lat, lon }: Position) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
