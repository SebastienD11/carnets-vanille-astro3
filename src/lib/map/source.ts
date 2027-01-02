// Gets the places, once per build. Same rules as the calendar (agenda/source.ts): without a good answer from
// Edito, the last good list is used, from the site already online or from the code.
import { inferRemoteSize } from 'astro:assets'
import { decode } from 'html-entities'
import stored from '../../data/places.json'
import { SOURCE } from '../../i18n/say'
import type { Photo } from '../content'
import { fromEdito, fromFile, fromSite, SITE_ONLINE } from '../edito'
import { addressOf, articlesAt } from '../pairing'
import { hasEnough, inOrder, listToShow, parsePlaces, type Place, type PlaceList } from './places'
import { placeIn } from './translate'

async function load(): Promise<PlaceList> {
  const given = await fromFile('PLACES_FILE', parsePlaces)
  if (given) return given
  const live = await fromEdito('places', parsePlaces)
  if (live && live.places.length > 0) {
    console.log(`[places] ${live.places.length} places from Edito, updated ${live.updatedAt}`)
    return live
  }
  const inCode = parsePlaces(stored)!
  const published = await fromSite('places', parsePlaces)
  const last = published && published.updatedAt > inCode.updatedAt && published.places.length > 0 ? published : inCode
  console.warn(`[places] ${last.places.length} places from ${last === inCode ? 'the code' : SITE_ONLINE}, updated ${last.updatedAt}`)
  return last
}

let list: Promise<PlaceList> | undefined
/** As Edito gives it. The next builds use it when Edito does not answer. */
export const getPlaceList = () => (list ??= load())

let shown: Promise<PlaceList> | undefined
/** PLACES_EXAMPLE names a list for a review site, see docs/CARTE.md. Never published as the last good one. */
const getShownList = () =>
  (shown ??= (async () => {
    const real = await getPlaceList()
    const list = listToShow(real, await fromFile('PLACES_EXAMPLE', parsePlaces), import.meta.env.CUSTOM_ENV === 'production')
    if (list !== real) console.warn(`[places] the map shows ${list.places.length} EXAMPLE places`)
    return list
  })())

export type PlaceWithPhoto = Omit<Place, 'photo'> & { photo: Photo | null }

/** The build stops on a photo it cannot fetch. One that is gone is dropped here instead. */
async function withSize(place: Place): Promise<PlaceWithPhoto> {
  if (!place.photo) return { ...place, photo: null }
  const { url, alt } = place.photo
  const size = await inferRemoteSize(url).catch(() => null)
  if (!size) console.warn(`[places] photo left out: ${url}`)
  return { ...place, photo: size && { src: url, width: size.width, height: size.height, alt } }
}

let places: Promise<PlaceWithPhoto[]> | undefined
/** The places of the map, the best first. Empty when there are too few: then there is no map at all. */
export const getPlaces = () =>
  (places ??= getShownList().then((list) => (hasEnough(list) ? Promise.all(inOrder(list.places).map(withSize)) : [])))

export const hasMap = async () => hasEnough(await getShownList())

/** A place as one language shows it. */
export type PlaceShown = PlaceWithPhoto & {
  /** The names of its articles in an address, as in /carte/?article=creperies-saint-malo. */
  slugs: string[]
  /** Her main article on the place, when it is online. In French when there is none in this language. */
  article: { href: string; lang: string } | null
}

export async function getPlacesIn(lang: string): Promise<{ places: PlaceShown[]; /** By the articles' names. */ titles: Record<string, string> }> {
  const all = await getPlaces()
  const paths = [...new Set(all.flatMap(({ articles }) => articles))]
  const [own, originals] = await Promise.all([articlesAt(paths, lang), articlesAt(paths, SOURCE)])
  const places = all.map((place) => {
    const first = (posts: typeof own, lang: string) => {
      const post = place.articles.flatMap((path) => posts.get(path) ?? [])[0]
      return post && { href: addressOf(post, lang), lang }
    }
    return { ...placeIn(place, lang), slugs: place.articles.flatMap((path) => own.get(path)?.slug ?? []), article: first(own, lang) ?? first(originals, SOURCE) ?? null }
  })
  return { places, titles: Object.fromEntries([...own.values()].map(({ slug, title }) => [slug, decode(title.rendered)])) }
}
