// Gets the places, once per build. Same rules as the calendar (agenda/source.ts): without a good answer from
// Edito, the last good list is used, from the site already online or from the code.
import { inferRemoteSize } from 'astro:assets'
import stored from '../../data/places.json'
import type { Photo } from '../content'
import { fromEdito, fromFile, fromSite, SITE_ONLINE } from '../edito'
import { hasEnough, inOrder, listToShow, parsePlaces, type Place, type PlaceList } from './places'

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
