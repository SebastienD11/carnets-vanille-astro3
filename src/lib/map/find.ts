// The search of the map's list. It knows the same related words as the site's search (galette and crêperie), and
// forgives a small typing mistake.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import { mistakes, related, relatedWords, usefulWords } from '../search/engine.ts'

export type Searchable = { id: string; words: Set<string> }
export const searchable = (id: string, text: string, lang: string): Searchable => ({ id, words: new Set(usefulWords(text, lang)) })

/** The places that hold every word of the search. Null when there is nothing to look for yet. */
export function findPlaces(places: Searchable[], query: string, lang: string): Set<string> | null {
  const asked = usefulWords(query, lang)
  if (asked.join('').length < 2) return null
  const holds = (test: (word: string) => boolean) => new Set(places.filter(({ words }) => [...words].some(test)).map(({ id }) => id))
  const perWord = asked.map((word) => {
    const meant = [word, ...related(word, lang)]
    const exact = holds((other) => other.startsWith(word) || meant.includes(other))
    if (exact.size > 0 || word.length < 4) return exact
    const close = (other: string) => other.length > 3 && mistakes(word, other, 1) <= 1
    const corrected = new Set(relatedWords(lang).filter(close).flatMap((other) => [other, ...related(other, lang)]))
    return holds((other) => close(other) || corrected.has(other))
  })
  return perWord.reduce((found, ids) => new Set([...found].filter((id) => ids.has(id))))
}
