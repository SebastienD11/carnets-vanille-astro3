// Prepares the list the browser searches in. Runs at build time only.
import { LEVEL, usefulWords, type Place, type SearchFile, type SearchPage } from './engine.ts'

export type SearchSource = SearchPage & { headings: string[]; labels: string[]; text: string }

/** A word on more pages than this says little about the ones that hold it only once. Leaving those out saves 10%. */
const COMMON = 20

export function buildSearchFile(sources: SearchSource[], lang: string): SearchFile {
  const words = new Map<string, Place[]>()
  sources.forEach(({ title, headings, labels, text }, page) => {
    const levels = new Map<string, number>()
    const raise = (word: string, level: number) => levels.set(word, Math.max(levels.get(word) ?? 0, level))

    const counts = new Map<string, number>()
    for (const word of usefulWords(text, lang)) counts.set(word, (counts.get(word) ?? 0) + 1)
    for (const [word, count] of counts) raise(word, Math.min(LEVEL.text + Math.floor(Math.log2(count)), LEVEL.textMax))
    for (const label of labels) for (const word of usefulWords(label, lang)) raise(word, LEVEL.topic)
    for (const heading of headings) {
      for (const word of new Set(usefulWords(heading, lang))) raise(word, (levels.get(word) ?? 0) >= LEVEL.heading ? LEVEL.headings : LEVEL.heading)
    }
    for (const word of usefulWords(title, lang)) raise(word, LEVEL.title)

    for (const [word, level] of levels) {
      // A single letter, or a number read in passing, is never searched for.
      if (word.length < 2 || (/^\d+$/.test(word) && level < LEVEL.heading)) continue
      if (!words.has(word)) words.set(word, [])
      words.get(word)!.push({ page, level })
    }
  })
  return {
    lang,
    pages: sources.map(({ title, href, topic, thumb, photo, boost }) => ({ title, href, topic, thumb, photo, boost })),
    words: writeWords(words)
  }
}

/** The format is described on SearchFile. */
function writeWords(words: Map<string, Place[]>): string {
  let before = ''
  return [...words]
    .map(([word, places]) => [word, places.length > COMMON ? places.filter(({ level }) => level > LEVEL.text) : places] as const)
    .filter(([, places]) => places.length > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([word, places]) => {
      let shared = 0
      while (shared < 9 && shared < word.length && word[shared] === before[shared]) shared++
      before = word
      let last = -1
      const written = places.map(({ page, level }) => {
        const skipped = page - last - 1
        last = page
        return `${skipped ? skipped.toString(36) : ''}${String.fromCharCode(64 + level)}`
      })
      return `${shared}${word.slice(shared)} ${written.join('')}`
    })
    .join('\n')
}
