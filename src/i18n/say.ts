// The texts of ui.ts in one language. A missing one stops the build: French never shows on another page by accident.
import { fill, type Key, type Say } from './fill.ts'
import { ui } from './ui.ts'

/** The language Sarah writes in: Edito's lists and the first version of every article. */
export const SOURCE = 'fr'

const texts: Record<string, Partial<Record<Key, string>>> = ui

export const sayIn =
  (lang: string): Say =>
  (key, values) => {
    const text = texts[lang]?.[key]
    if (text === undefined) throw new Error(`src/i18n/ui.ts has no "${key}" in "${lang}"`)
    return fill(text, values)
  }

/** The texts whose key starts with `prefix`, for a script in the page. */
export const textsFor = (lang: string, prefix: string) => Object.fromEntries(Object.entries(texts[lang]).filter(([key]) => key.startsWith(prefix)))

/** For the browser's own formats, and for search engines. A new language is a new entry here. */
export const LANGUAGE_TAGS: Record<string, string> = { fr: 'fr-FR', en: 'en-GB' }
/** For the HTML of a text that stays in Sarah's language on a page in another one, so that screen readers read it well. */
export const langOfSource = (lang: string) => (lang === SOURCE ? undefined : SOURCE)
