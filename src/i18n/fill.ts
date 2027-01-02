// Puts values in a text of ui.ts: "{count} adresses". Alone in its file, so that a page's script does not carry
// every text of the site.
import type { ui } from './ui.ts'

export type Key = keyof (typeof ui)['fr']
type Values = Record<string, string | number>
/** Gives a text of the page's language. */
export type Say = (key: Key, values?: Values) => string

export const fill = (text: string, values: Values = {}) =>
  Object.entries(values).reduce<string>((filled, [name, value]) => filled.replaceAll(`{${name}}`, () => String(value)), text)
