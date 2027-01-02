// Unit tests for the texts of the calendar and the map. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fill } from '../src/i18n/fill.ts'
import { LANGUAGE_TAGS, sayIn } from '../src/i18n/say.ts'
import { ui } from '../src/i18n/ui.ts'
import { AGENDA_PATHS } from '../src/lib/agenda/path.ts'
import { MAP_PATHS } from '../src/lib/map/path.ts'

const textsOf = (lang: string) => Object.entries((ui as Record<string, Record<string, string>>)[lang]).filter(([key]) => /^(agenda|event|map)\./.test(key))
const values = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([value]) => value).sort()

test('every language has every text of the calendar and the map, with the same values in it', () => {
  const french = new Map(textsOf('fr'))
  for (const lang of Object.keys(ui)) {
    const texts = new Map(textsOf(lang))
    assert.deepEqual([...texts.keys()].sort(), [...french.keys()].sort(), lang)
    for (const [key, text] of texts) assert.deepEqual(values(text), values(french.get(key)!), `${lang} ${key}`)
  }
})

test('every language has an address for both pages', () => {
  for (const paths of [AGENDA_PATHS, MAP_PATHS, LANGUAGE_TAGS]) assert.deepEqual(Object.keys(paths).sort(), Object.keys(ui).sort())
})

test('a missing text stops the build instead of showing French', () => {
  assert.throws(() => sayIn('de')('agenda.all'), /agenda\.all/)
  assert.equal(fill('{a} $& {a}', { a: '$&' }), '$& $& $&')
})
