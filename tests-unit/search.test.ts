// Unit tests for the search: what matches, and in which order. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSearchFile, type SearchSource } from '../src/lib/search/build.ts'
import { mistakes, openIndex, search, stem, usefulWords, wordsOf } from '../src/lib/search/engine.ts'

const page = (title: string, more: Partial<SearchSource> = {}): SearchSource => ({
  title,
  href: `/${title}/`,
  topic: '',
  boost: 1,
  headings: [],
  labels: [],
  text: '',
  ...more
})
const finder = (sources: SearchSource[], lang = 'fr') => {
  const index = openIndex(JSON.parse(JSON.stringify(buildSearchFile(sources, lang))))
  return (query: string) => search(index, query)?.map(({ title }) => title) ?? null
}

const french = finder([
  page('Que faire à Saint-Malo quand il pleut ?', { headings: ['Manger une galette', 'Voir un musée'], text: 'galette parking plage' }),
  page('Les meilleures crêperies de Saint-Malo', { text: 'galette '.repeat(40) }),
  page('Saint-Malo en famille : mes conseils pour divertir les enfants', { headings: ['Où se garer ?'], text: 'parking' }),
  page('Où se garer à Saint-Malo ? Mes recommandations de parking', { text: 'plage' }),
  page('Découvrir les plages de Saint-Malo', { boost: 1.15, text: 'marée' }),
  page('Top 5 des plages de La Réunion'),
  page('Comment profiter des grandes marées à Saint-Malo ?', { text: 'œuvre' }),
  page('Visite du Mont Saint-Michel', { text: 'Le mont Dol. saint suliac.' }),
  page('Que faire à Dol-de-Bretagne et au Mont Dol ?', { text: 'saint michel' }),
  page("L'Hôtel des Abers", { labels: ['Où dormir'] })
])

test('the title comes before headings and topics, and those before the text', () => {
  const find = finder([
    page('En passant', { text: 'phare' }),
    page('Souvent', { text: 'phare '.repeat(60), boost: 1.3 }),
    page('Rubrique', { labels: ['Phare'] }),
    page('Partie', { headings: ['Le phare'] }),
    page('Le phare du bout')
  ])
  assert.deepEqual(find('phare'), ['Le phare du bout', 'Partie', 'Rubrique', 'Souvent'])
})

test('the pages about the searched thing come first', () => {
  assert.equal(french('galette')![0], 'Les meilleures crêperies de Saint-Malo')
  assert.equal(french('parking')![0], 'Où se garer à Saint-Malo ? Mes recommandations de parking')
  assert.equal(french('me garer')![0], 'Où se garer à Saint-Malo ? Mes recommandations de parking')
  assert.equal(french('pluie')![0], 'Que faire à Saint-Malo quand il pleut ?')
  assert.equal(french('hébergement')![0], "L'Hôtel des Abers")
  assert.equal(french('mont saint-michel')![0], 'Visite du Mont Saint-Michel')
})

test('at equal relevance, Saint-Malo comes before the rest of the world', () => {
  assert.deepEqual(french('plage')!.slice(0, 2), ['Découvrir les plages de Saint-Malo', 'Top 5 des plages de La Réunion'])
})

test('accents, capitals and plurals make no difference', () => {
  for (const query of ['crêperie', 'creperie', 'CRÊPERIES', 'creperies']) {
    assert.equal(french(query)![0], 'Les meilleures crêperies de Saint-Malo', query)
  }
  assert.deepEqual(french('marée'), french('marees'))
  assert.equal(french('oeuvres')![0], 'Comment profiter des grandes marées à Saint-Malo ?')
  assert.equal(french('st malo plage')![0], 'Découvrir les plages de Saint-Malo')
  assert.equal(stem('beaches', 'en'), 'beach')
  assert.equal(stem('activities', 'en'), 'activity')
  assert.equal(stem('chateaux', 'fr'), 'chateau')
})

test('small typing mistakes still find the page', () => {
  assert.equal(french('paking')![0], french('parking')![0])
  assert.equal(french('galete')![0], french('galette')![0])
  assert.equal(french('crepreie')![0], french('crêperie')![0])
  assert.equal(mistakes('plage', 'palge', 1), 1)
  assert.equal(mistakes('plage', 'marche', 1), 2)
})

test('results come while the last word is being typed', () => {
  assert.equal(french('crep')![0], 'Les meilleures crêperies de Saint-Malo')
  assert.equal(french('mont saint-mi')![0], 'Visite du Mont Saint-Michel')
})

test('nothing to look for, or nothing found', () => {
  for (const query of ['', ' ', 'p', 'où', 'à la', '?!']) assert.equal(french(query), null, query)
  assert.deepEqual(french('sushi volant'), [])
  assert.deepEqual(french('plage sushi'), [])
  assert.deepEqual(french('constructor'), [])
  assert.equal(french('<b>"\\'), null)
})

test('in a long question, one unknown word does not hide the answer', () => {
  assert.equal(french('où trouver une plage à saint-malo pour bronzer')![0], 'Découvrir les plages de Saint-Malo')
})

test('small words are left out, in each language', () => {
  assert.deepEqual(usefulWords("Où se garer à l'entrée de Saint-Malo ?", 'fr'), ['garer', 'entree', 'saint', 'malo'])
  assert.deepEqual(usefulWords('Where to park in St-Malo', 'en'), ['park', 'saint', 'malo'])
  assert.deepEqual(wordsOf('Les Crêperies', 'fr'), ['les', 'creperie'])
})

test('the list survives its trip: every page comes back for its own words', () => {
  const sources = Array.from({ length: 90 }, (_, i) => page(`Commun mot${i} gr${i}`, { text: `lieu${i}x lieu${i % 7}y` }))
  const index = openIndex(buildSearchFile(sources, 'fr'))
  for (const i of [0, 1, 35, 36, 37, 71, 72, 89]) assert.equal(search(index, `mot${i} commun`)![0].title, sources[i].title)
  assert.deepEqual(index.words.get('lieu3y')!.map((place) => place.page), Array.from({ length: 13 }, (_, i) => 3 + i * 7).filter((n) => n < 90))
  assert.equal(index.words.get('commun')!.length, 90)
})
