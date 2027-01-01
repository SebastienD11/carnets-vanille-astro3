// The photo of each event. Edito gives one of the blog's own; when it has none, the events article's is used.
// No photo appears twice on the page while another is available, or at least not side by side.
import type { Photo } from '../content'
import type { AgendaEvent } from './data.ts'

/** WordPress keeps several sizes of a photo: "port-scaled.jpg" and "port-1024x683.jpg" are "port.jpg". */
const nameOf = ({ src }: Photo) => decodeURI(src).replace(/(-scaled|-\d+x\d+)?\.\w+$/, '').normalize()

/** `events` are in the order of the page, `spare` the photos to fall back on, the best first, and `shown` those
 *  of the articles on the same page. */
export function choosePhotos(events: AgendaEvent[], spare: Photo[], shown: Photo[] = []): Map<string, Photo> {
  const chosen = new Map<string, Photo>()
  const used = new Set(shown.map(nameOf))
  const own = new Set(events.flatMap(({ photo }) => (photo ? [nameOf(photo)] : [])))
  let before = ''
  for (const event of events) {
    const mine = event.photo ? [event.photo] : []
    const all = [...mine, ...spare]
    const photo =
      mine.find((photo) => !used.has(nameOf(photo))) ??
      spare.find((photo) => !used.has(nameOf(photo)) && !own.has(nameOf(photo))) ??
      all.find((photo) => nameOf(photo) !== before) ??
      all[0]
    if (!photo) continue
    chosen.set(event.slug, photo)
    before = nameOf(photo)
    used.add(before)
  }
  return chosen
}
