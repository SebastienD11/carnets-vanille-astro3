// The small map of one article: its places, and the article's own text with the numbers in it.
import { afterIntroduction, type Segment } from '../content'
import type { Post } from '../wordpress/types'
import { numberPlaces, writeNumbers } from './article'
import { getPlaces, type PlaceWithPhoto } from './source'

export type ArticleMap = { slug: string; places: PlaceWithPhoto[]; /** Those a heading of the article names. */ inHeadings: Set<string> }

const htmlOf = (segments: Segment[]) => segments.map((segment) => (segment.type === 'html' ? segment.html : '')).join('')

/** An article with fewer than three places on the map stays exactly as it is. */
export async function withMap(post: Post, segments: Segment[]): Promise<{ segments: Segment[]; map: ArticleMap | null }> {
  const numbered = numberPlaces(`/${post.slug}/`, htmlOf(segments), await getPlaces())
  if (!numbered) return { segments, map: null }
  let before = 0
  const written = segments.map((segment) => {
    if (segment.type !== 'html') return segment
    const piece = writeNumbers(segment.html, numbered, before)
    before = piece.before
    return { ...segment, html: piece.html }
  })
  const { places, headings } = numbered
  const inHeadings = new Set([...headings.values()].map((number) => places[number - 1].id))
  return { segments: afterIntroduction(written, { type: 'map' }), map: { slug: post.slug, places, inHeadings } }
}
