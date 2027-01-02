// Search in the browser. The list of words is prepared at build time by build.ts and served as one file per
// language. No imports, so this stays small in the browser and Node can run the unit tests without a build.

export type SearchPage = {
  title: string
  href: string
  /** "Où manger", "Autour de Saint-Malo"... */
  topic: string
  /** Small photo for the rows, large one for the best match. */
  thumb?: string
  photo?: string
  /** Above 1 for the main guides and the pages about Saint-Malo, which win at equal relevance. */
  boost: number
}

/** The file the browser downloads. build.ts writes `words`, openIndex() reads it. */
export type SearchFile = {
  lang: string
  pages: SearchPage[]
  /**
   * One line per word, in alphabetical order: how many letters it shares with the word before, its other
   * letters, a space, then its pages. A page is the number of pages skipped since the last one (nothing for
   * none, otherwise base 36), then a capital letter: A for level 1, B for level 2...
   */
  words: string
}

export type Place = { page: number; level: number }
export type SearchIndex = { lang: string; pages: SearchPage[]; words: Map<string, Place[]> }

/** What a word is worth, by where it is: 1 to 5 in the text (more often is better), then topic, heading, title. */
export const LEVELS = [0, 3, 5, 8, 12, 16, 30, 40, 50, 100]
export const LEVEL = { text: 1, textMax: 5, topic: 6, heading: 7, headings: 8, title: 9 }

const STOP_WORDS: Record<string, string> = {
  fr: 'a au aux avec c ce ces cet cette comment d dans de des du elle en est et etre faire il ils j je l la le les leur m ma me mes moi mon n ne nos notre nous on ou par pas pour qu que quel quelle quels quelles qui quoi s sa se ses son sont sur t te toi ton trouver tu un une vers voir vos votre vous y',
  en: 'a an and are as at be by can do does find for from get go how i in is it me my near of on or our s see some that the there this to us we what when where which with you your'
}

// Words readers use for something Sarah calls otherwise. Each group works both ways.
const RELATED: Record<string, string[]> = {
  fr: [
    'galette crepe creperie',
    'garer stationner stationnement parking',
    'hotel hebergement dormir logement chambre auberge',
    'pluie pleut pleuvoir pluvieux interieur interieure',
    'enfant famille bebe bambin',
    'resto restaurant manger diner',
    'balade randonnee promenade sentier gr34',
    'noel hiver',
    'shopping boutique magasin',
    'bus train transport'
  ],
  en: [
    'hotel accommodation stay lodging room',
    'parking park car',
    'restaurant eat food dinner lunch',
    'kid child children family',
    'rain rainy',
    'walk hike hiking trail',
    'tide tides',
    'christmas winter',
    'autumn fall foliage',
    'shopping shop'
  ]
}

const RELATED_SHARE = 0.85
const FUZZY_SHARE = 0.7
/** Results far below the best one only mention the word in passing. */
const CUTOFF = 0.1
const MAX_RESULTS = 20

const plain = (text: string) =>
  text
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export function openIndex({ lang, pages, words }: SearchFile): SearchIndex {
  const opened = new Map<string, Place[]>()
  let word = ''
  for (const line of words.split('\n')) {
    const [letters, places] = line.split(' ')
    word = word.slice(0, Number(letters[0])) + letters.slice(1)
    let page = -1
    opened.set(
      word,
      [...places.matchAll(/([0-9a-z]*)([A-Z])/g)].map(([, skipped, level]) => {
        page += 1 + (skipped ? parseInt(skipped, 36) : 0)
        return { page, level: level.charCodeAt(0) - 64 }
      })
    )
  }
  return { lang, pages, words: opened }
}

/** Same form for singular and plural. */
export function stem(word: string, lang: string): string {
  if (word === 'st' || word === 'ste' || word === 'sainte') return 'saint'
  if (word.length < 4 || /\d/.test(word)) return word
  if (lang === 'en') {
    if (/[^aeiou]ies$/.test(word) && word.length > 4) return `${word.slice(0, -3)}y`
    if (/(ch|sh|ss|x|z)es$/.test(word)) return word.slice(0, -2)
    return /[^su]s$/.test(word) ? word.slice(0, -1) : word
  }
  return /[^s]s$|[ae]ux$/.test(word) ? word.slice(0, -1) : word
}

/** Every word of a text, without accents, capitals or plurals. */
export const wordsOf = (text: string, lang: string): string[] =>
  (plain(text).match(/[a-z0-9]+/g) ?? []).map((word) => stem(word, lang))

/** The same, without the small words that every text has. */
export const usefulWords = (text: string, lang: string): string[] => {
  const stop = new Set(STOP_WORDS[lang].split(' '))
  return (plain(text).match(/[a-z0-9]+/g) ?? []).filter((word) => !stop.has(word)).map((word) => stem(word, lang))
}

/** Typing mistakes between two words (letters missing, added, wrong or swapped), or more than `max`. */
export function mistakes(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = []
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > max) return max + 1
    before = previous
    previous = row
  }
  return previous[b.length]
}

/** What readers may also mean by a word: "galette" for "crêperie". */
export const related = (word: string, lang: string): string[] =>
  RELATED[lang].map((group) => group.split(' ').map((entry) => stem(entry, lang))).find((group) => group.includes(word)) ?? []

/** All the words above, to forgive a typing mistake in one that no page holds. */
export const relatedWords = (lang: string): string[] => RELATED[lang].flatMap((group) => group.split(' ').map((entry) => stem(entry, lang)))

/** The words of the index a searched word stands for, with what each is worth. */
function matching(word: string, index: SearchIndex, unfinished: boolean): Map<string, number> {
  const found = new Map<string, number>()
  const add = (candidate: string, share: number) => {
    if (index.words.has(candidate) && (found.get(candidate) ?? 0) < share) found.set(candidate, share)
  }
  add(word, 1)
  // The last word may still be being typed.
  if (unfinished && word.length > 1) {
    for (const candidate of index.words.keys()) {
      if (candidate !== word && candidate.startsWith(word)) add(candidate, found.has(word) ? 0.5 * (word.length / candidate.length) : 0.9)
    }
  }
  const addRelated = (from: string, share: number) => related(from, index.lang).forEach((entry) => add(entry, share * RELATED_SHARE))
  addRelated(word, 1)
  if (found.size === 0 && word.length > 3 && !/\d/.test(word)) {
    const allowed = word.length > 7 ? 2 : 1
    let best = allowed
    let closest: string[] = []
    for (const candidate of index.words.keys()) {
      if (candidate.length < 4) continue
      const count = mistakes(word, candidate, best)
      if (count > best) continue
      if (count < best) closest = []
      best = count
      closest.push(candidate)
    }
    for (const candidate of closest) {
      add(candidate, FUZZY_SHARE)
      addRelated(candidate, FUZZY_SHARE)
    }
  }
  return found
}

/** Pages for a search, best first. Null when there is nothing to look for yet. */
export function search(index: SearchIndex, query: string): SearchPage[] | null {
  const words = [...new Set(usefulWords(query, index.lang))]
  if (words.join('').length < 2) return null
  const unfinished = /[\p{L}\p{N}]$/u.test(query)

  const scores = new Map<number, { score: number; words: number }>()
  words.forEach((word, position) => {
    const best = new Map<number, number>()
    for (const [match, share] of matching(word, index, unfinished && position === words.length - 1)) {
      for (const { page, level } of index.words.get(match)!) {
        best.set(page, Math.max(best.get(page) ?? 0, LEVELS[level] * share))
      }
    }
    // Of several words, the rare one says more about what the reader wants.
    const rarity = Math.log(1 + index.pages.length / (best.size || 1))
    for (const [page, value] of best) {
      const total = scores.get(page) ?? { score: 0, words: 0 }
      scores.set(page, { score: total.score + value * rarity, words: total.words + 1 })
    }
  })

  // Every word must be there. In a long question, one may be missing.
  const needed = words.length > 2 ? words.length - 1 : words.length
  const phrase = wordsOf(query, index.lang).join(' ')
  const ranked = [...scores]
    .filter(([, total]) => total.words >= needed)
    .map(([number, total]) => {
      const page = index.pages[number]
      const title = wordsOf(page.title, index.lang)
      const exact = words.length > 1 && ` ${title.join(' ')} `.includes(` ${phrase} `) ? 1.2 : 1
      // At equal relevance, a short title is more about the word than a long one.
      return { page, score: total.score * (total.words / words.length) * exact * page.boost * (1 + 0.5 / (title.length + 3)) }
    })
    .sort((a, b) => b.score - a.score)
  return ranked
    .filter(({ score }) => score >= ranked[0].score * CUTOFF)
    .slice(0, MAX_RESULTS)
    .map(({ page }) => page)
}
