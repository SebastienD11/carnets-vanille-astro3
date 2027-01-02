// The photo of each event. Edito gives one of the blog's own. When it has none, or when the page already shows it,
// another one of the same town is used.
import type { Photo } from '../content'
import type { AgendaEvent } from './data.ts'

/** WordPress keeps several sizes of a photo: "port-scaled.jpg" and "port-1024x683.jpg" are "port.jpg". */
const nameOf = ({ src }: Photo) => decodeURI(src).replace(/(-scaled|-\d+x\d+)?\.\w+$/, '').normalize()

/** The photo of the card that leads to the events article: its first one that no event and no idea on the page has. */
export function articlePhoto(own: Photo[], events: AgendaEvent[], shown: Photo[]): Photo | undefined {
  const used = new Set([...shown, ...events.flatMap(({ photo }) => photo ?? [])].map(nameOf))
  return own.find((photo) => !used.has(nameOf(photo))) ?? own[0]
}

/** "cathedrale-dol-de-bretagne.jpg" and "Vue de Dol de Bretagne" both name Dol-de-Bretagne. */
const plain = (text: string) => ` ${text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ')} `.replaceAll(' st ', ' saint ')
export const sameTown = (a: string, b: string) => plain(a).replace(/^ le /, ' ') === plain(b).replace(/^ le /, ' ')

/** The photos of an article that are surely of this town: their file or their description names it. */
export const photosOfTown = (photos: Photo[], town: string) =>
  photos.filter((photo) => photo.width >= 800 && `${plain(nameOf(photo).split('/').at(-1)!)}${plain(photo.alt)}`.includes(plain(town)))

/** `events` are in the order of the page. `ofTown` gives the blog's photos of a town, the best first, and `shown` the
 *  photos already on the page. An event never shows another town: without a photo left of its own, its photo shows
 *  twice, and an event that has none stays without. */
export function choosePhotos(events: AgendaEvent[], ofTown: (town: string) => Photo[], shown: Photo[] = []): Map<string, Photo> {
  const chosen = new Map<string, Photo>()
  const used = new Set(shown.map(nameOf))
  const own = new Set(events.flatMap(({ photo }) => (photo ? [nameOf(photo)] : [])))
  const isFree = (photo: Photo) => !used.has(nameOf(photo))
  for (const event of events) {
    const mine = event.photo
    const spare = ofTown(event.town)
    const photo = mine && isFree(mine) ? mine : (spare.find((photo) => isFree(photo) && !own.has(nameOf(photo))) ?? mine ?? spare[0])
    if (!photo) continue
    chosen.set(event.slug, photo)
    used.add(nameOf(photo))
  }
  return chosen
}
