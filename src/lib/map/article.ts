// The small map in an article: which places it shows, their numbers, and the headings that get the same number.
// Nothing is written in WordPress: this reads the article as it is.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import type { Key, Say } from '../../i18n/fill.ts'
import type { Place } from './places.ts'

type Named = Pick<Place, 'id' | 'name' | 'type' | 'articles'>

/** From this many places on, an article has its map. */
export const MIN_IN_ARTICLE = 3
/** With more than this, only the places that have their own heading are shown. */
const MANY = 12

export const plainWords = (text: string): string[] =>
  text
    .replace(/œ/gi, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? []

/** What makes a name that name: "Crêperie Gallo" and "Gallo", "La plage du Môle" and "Plage du Môle". A name made
 *  of one common word keeps all its words. */
function keyOf(name: string) {
  const words = plainWords(name)
  const key = words.slice(['la', 'le', 'les', 'l'].includes(words[0] ?? '') ? 1 : 0)
  return key[0] === 'creperie' && key.length > 1 ? key.slice(1) : key
}

/** Where the words of `key` are in `words`, even when one is cut in two: "Aqua Malo" and "Aquamalo". */
function find(key: string[], words: string[]) {
  const whole = key.join('')
  for (let from = 0; from < words.length; from++) {
    let joined = ''
    for (let to = from; to < words.length && joined.length < whole.length; to++) {
      joined += words[to]
      if (joined === whole) return { from, to }
    }
  }
  return null
}

/** The only place a heading names, or null when it names none or several, or asks a question. */
function placeIn(heading: string, places: Named[]): Named | null {
  if (heading.includes('?')) return null
  const words = plainWords(heading)
  const found = places.flatMap((place) => {
    const at = find(keyOf(place.name), words)
    return at ? [{ place, ...at }] : []
  })
  // "Le Grand Bé – Golden Tulip" also holds "Grand Bé": the longer name is the one meant.
  const meant = found.filter((a) => !found.some((b) => b !== a && b.from <= a.from && b.to >= a.to && b.to - b.from > a.to - a.from))
  return meant.length === 1 ? meant[0].place : null
}

const HEADING = /<h([2-4])([^>]*)>([\s\S]*?)<\/h\1>/g
const textOf = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&(?:#8217|#039|rsquo);/g, '’')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .trim()

export type Numbered<Item extends Named> = {
  /** In the order of their numbers, from 1. */
  places: Item[]
  /** The number each heading gets, by its rank among the article's h2 to h4. */
  headings: Map<number, number>
}

/** Null when the article has no map. */
export function numberPlaces<Item extends Named>(path: string, html: string, all: Item[]): Numbered<Item> | null {
  const mine = all.filter(({ articles }) => articles.includes(path))
  if (mine.length < MIN_IN_ARTICLE) return null

  const named = [...html.matchAll(HEADING)].map(([, , , inner]) => placeIn(textOf(inner), mine)?.id)
  const count = (id: string) => named.filter((other) => other === id).length
  // A place named in three headings or more is what the whole article is about, not one of its stops.
  const ranks = new Map<string, number>()
  named.forEach((id, rank) => {
    if (id && count(id) < 3 && !ranks.has(id)) ranks.set(id, rank)
  })

  const words = plainWords(textOf(html))
  const firstMention = (place: Named) => find(keyOf(place.name), words)?.from ?? Infinity
  const inHeadings = mine.filter(({ id }) => ranks.has(id)).sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!)
  const others = mine
    .filter(({ id }) => !ranks.has(id))
    .map((place) => ({ place, at: firstMention(place) }))
    .sort((a, b) => a.at - b.at || 0)
    .map(({ place }) => place)
  const places = mine.length > MANY && inHeadings.length >= MIN_IN_ARTICLE ? inHeadings : [...inHeadings, ...others]
  return { places, headings: new Map(inHeadings.map(({ id }, index) => [ranks.get(id)!, index + 1])) }
}

// ---- The same article in another language ----

/** What a kind of place is called in the headings of a translated article. The rest of a name stays as it is. */
const KIND_WORDS: Record<string, Record<string, string>> = {
  en: {
    abbaye: 'abbey',
    aquarium: 'aquarium',
    cap: 'cape',
    cathedrale: 'cathedral',
    chapelle: 'chapel',
    chateau: 'castle',
    creperie: 'creperie',
    eglise: 'church',
    fort: 'fort',
    hotel: 'hotel',
    ile: 'island',
    jardin: 'garden',
    jardins: 'gardens',
    manoir: 'manor',
    marche: 'market',
    musee: 'museum',
    national: 'national',
    parc: 'park',
    parking: 'parking',
    phare: 'lighthouse',
    plage: 'beach',
    pointe: 'pointe',
    port: 'harbour',
    remparts: 'ramparts',
    tour: 'tower'
  }
}
const SMALL_WORDS = new Set(['a', 'au', 'aux', 'd', 'de', 'des', 'du', 'et', 'l', 'la', 'le', 'les'])

/** The only place a translated heading names: "Solidor Tower" is "La tour Solidor". Every word of the name has to be
 *  there, and a name made of common words only ("Le port") is never sure enough. */
function placeInTranslated(heading: string, places: Named[], lang: string): Named | null {
  if (heading.includes('?')) return null
  const kinds = KIND_WORDS[lang] ?? {}
  const words = plainWords(heading)
  const found = places.flatMap((place) => {
    const key = plainWords(place.name).filter((word) => !SMALL_WORDS.has(word))
    const isNamed = key.some((word) => !(word in kinds)) || key.length > 1
    const isWhole = key.every((word) => words.includes(word) || words.includes(kinds[word] ?? word))
    return isNamed && isWhole ? [{ place, key }] : []
  })
  const meant = found.filter((a) => !found.some((b) => b !== a && b.key.length > a.key.length && a.key.every((word) => b.key.includes(word))))
  return meant.length === 1 ? meant[0].place : null
}

/** The translated article keeps the map of the original: same places, same numbers. Only the headings are its own. */
export function numbersIn<Item extends Named>(html: string, { places }: Numbered<Item>, lang: string): Numbered<Item> {
  const named = [...html.matchAll(HEADING)].map(([, , , inner]) => placeInTranslated(textOf(inner), places, lang)?.id)
  const headings = new Map<number, number>()
  places.forEach(({ id }, index) => {
    const ranks = named.flatMap((other, rank) => (other === id ? [rank] : []))
    if (ranks.length > 0 && ranks.length < 3) headings.set(ranks[0], index + 1)
  })
  return { places, headings }
}

/** The address of a place inside an article, for the numbers of the small map. */
export const anchorOf = (id: string) => `lieu-${id}`

/** Writes the numbers in the headings. `html` may be one piece of the article: `before` counts the headings of
 *  the pieces above it. */
export function writeNumbers(html: string, { places, headings }: Numbered<Named>, before = 0) {
  let rank = before
  const output = html.replace(HEADING, (whole, level: string, attrs: string, inner: string) => {
    const number = headings.get(rank++)
    if (!number) return whole
    // An anchor the article already has is kept: links may rely on it. So the number carries the map's.
    return `<h${level}${attrs}><span class="cv-number cv-number-${places[number - 1].type}" id="${anchorOf(places[number - 1].id)}">${number}</span> ${inner}</h${level}>`
  })
  return { html: output, before: rank }
}

// ---- The picture and what stands on it ----

/** Edito's own words for a kind of place, when several of them have a name of their own. */
const KINDS: Record<string, Key> = {
  crêperie: 'map.places.crêperie',
  restaurant: 'map.places.restaurant',
  plage: 'map.places.plage',
  hôtel: 'map.places.hôtel',
  parking: 'map.places.parking',
  fort: 'map.places.fort',
  malouinière: 'map.places.malouinière'
}
/** "Les 8 crêperies", or "adresses" when they are not all the same. `places` are as Edito gives them. */
export function titleOf(places: Pick<Place, 'sub' | 'type'>[], say: Say) {
  const subs = new Set(places.map(({ sub }) => sub?.toLowerCase() ?? ''))
  const kind = subs.size === 1 ? KINDS[[...subs][0]] : undefined
  const sights = places.every(({ type }) => type === 'voir' || type === 'plage')
  return say('map.block.title', { count: places.length, kind: say(kind ?? (sights ? 'map.places.sights' : 'map.places.any')) })
}
