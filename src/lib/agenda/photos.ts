// The photo of each event. Edito gives one of the blog's own; when it has none, the events article's is used.
// Two events next to each other do not show the same one while another is available.
import type { Photo } from '../content'
import type { AgendaEvent } from './data.ts'

/** `spare` are the photos to fall back on, the best first. `events` are in the order of the page. */
export function choosePhotos(events: AgendaEvent[], spare: Photo[]): Map<string, Photo> {
  const chosen = new Map<string, Photo>()
  let before = ''
  for (const event of events) {
    const candidates = [...(event.photo ? [event.photo] : []), ...spare]
    const photo = candidates.find(({ src }) => src !== before) ?? candidates[0]
    if (!photo) continue
    chosen.set(event.slug, photo)
    before = photo.src
  }
  return chosen
}
