// A place in another language. Sarah writes in French; Edito gives the approved translations (`i18n`). Without one,
// her sentence is left out and the kind of place takes the place of `sub`. Names and addresses never change.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import { SOURCE } from '../../i18n/say.ts'
import type { Place } from './places.ts'

type Texts = Pick<Place, 'sub' | 'words' | 'i18n'>

export function placeIn<Given extends Texts>(place: Given, lang: string): Given {
  if (lang === SOURCE) return place
  const texts = place.i18n?.[lang]
  return { ...place, sub: texts?.sub ?? null, words: texts?.words ?? null }
}
