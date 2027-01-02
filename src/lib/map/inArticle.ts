// The small map of one article: its places, and the article's own text with the numbers in it.
import { SOURCE } from '../../i18n/say'
import { afterIntroduction, processContent, type Segment } from '../content'
import { originalOf } from '../pairing'
import type { Post } from '../wordpress/types'
import { numberPlaces, numbersIn, writeNumbers } from './article'
import { getPlaces, type PlaceWithPhoto } from './source'

export type ArticleMap = {
  slug: string
  /** Names the two pictures. A translation shows those of the original. */
  picture: string
  places: PlaceWithPhoto[]
  /** Those a heading of the article names. */
  inHeadings: Set<string>
}

const htmlOf = (segments: Segment[]) => segments.map((segment) => (segment.type === 'html' ? segment.html : '')).join('')

/** An article with fewer than three places on the map stays exactly as it is. */
export async function withMap(post: Post, segments: Segment[], lang: string): Promise<{ segments: Segment[]; map: ArticleMap | null }> {
  const without = { segments, map: null }
  const places = await getPlaces()
  // Edito names every article by its French address.
  const original = lang === SOURCE ? post : places.length > 0 && (await originalOf(post))
  if (!original) return without
  const html = htmlOf(segments)
  const own = numberPlaces(`/${original.slug}/`, original === post ? html : htmlOf(processContent(original.content.rendered).segments), places)
  if (!own) return without
  const numbered = original === post ? own : numbersIn(html, own, lang)
  let before = 0
  const written = segments.map((segment) => {
    if (segment.type !== 'html') return segment
    const piece = writeNumbers(segment.html, numbered, before)
    before = piece.before
    return { ...segment, html: piece.html }
  })
  const inHeadings = new Set([...numbered.headings.values()].map((number) => numbered.places[number - 1].id))
  return { segments: afterIntroduction(written, { type: 'map' }), map: { slug: post.slug, picture: original.slug, places: numbered.places, inHeadings } }
}
