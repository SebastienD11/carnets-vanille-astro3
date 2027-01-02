// Unit tests for the map of places. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from './places-sample.json' with { type: 'json' }
import stored from '../src/data/places.json' with { type: 'json' }
import { parseAgenda } from '../src/lib/agenda/data.ts'
import agendaSample from './agenda-sample.json' with { type: 'json' }
import { numberPlaces, titleOf, writeNumbers } from '../src/lib/map/article.ts'
import { findPlaces, searchable } from '../src/lib/map/find.ts'
import { frameFor, FRAMES } from '../src/lib/map/frame.ts'
import { arrange, arrangeEvents, datesOf, RADIUS, type Mark } from '../src/lib/map/layout.ts'
import { ENOUGH, hasEnough, parsePlaces, wayTo, type Place } from '../src/lib/map/places.ts'
import { readState, writeState } from '../src/lib/map/state.ts'
import { decodeTile, encodeTile, hasTile, tileFor } from '../src/lib/map/tile.ts'

const list = parsePlaces(sample)!
const place = (fields: Partial<Place>): Place => ({ ...list.places[0], ...fields })
const many = (count: number) => ({ ...sample, places: sample.places.slice(0, count) })

test('the example and the list stored with the code are read whole', () => {
  for (const given of [sample, stored]) {
    const left: string[] = []
    assert.equal(parsePlaces(given, left)?.places.length, given.places.length)
    assert.deepEqual(left, [])
  }
})

test('something else than a list is refused', () => {
  for (const wrong of [null, [], '<html>', {}, { ...sample, version: 2 }, { ...sample, places: null }]) assert.equal(parsePlaces(wrong), null)
})

test('a place without a position or a known type is left out, a wrong field is emptied', () => {
  const [first, second] = sample.places
  const left: string[] = []
  const { places } = parsePlaces({ ...sample, places: [{ ...first, words: 12 }, { ...second, lat: null }, { ...second, id: 'x', type: 'bar' }] }, left)!
  assert.deepEqual(places.map(({ id }) => id), [first.id])
  assert.equal(places[0].words, null)
  assert.equal(left.length, 2)
})

test('an empty or a short list has no map', () => {
  assert.equal(hasEnough(parsePlaces(many(0))!), false)
  assert.equal(hasEnough(parsePlaces(many(ENOUGH - 1))!), false)
  assert.equal(hasEnough(parsePlaces(many(ENOUGH))!), true)
})

test('an event keeps its position only when both numbers are right', () => {
  const [event] = agendaSample.events
  const read = (fields: object) => parseAgenda({ ...agendaSample, events: [{ ...event, ...fields }] })!.events[0]
  assert.deepEqual([read({ lat: 48.6, lon: -2 }).lat, read({ lat: 48.6, lon: -2 }).lon], [48.6, -2])
  for (const wrong of [{ lat: 48.6, lon: null }, { lat: 'x', lon: -2 }, { lat: 0, lon: 0 }, {}]) {
    const { lat, lon } = read({ lat: undefined, lon: undefined, ...wrong })
    assert.deepEqual([lat, lon], [null, null])
  }
})

const article = [place({ id: 'gallo', name: 'Crêperie Gallo' }), place({ id: 'touline', name: 'La Touline' }), place({ id: 'noir', name: 'Grain Noir' })].map((item) => ({ ...item, articles: ['/creperies/'] }))

test('the numbers follow the headings that name one place, and the others come after', () => {
  const html = '<h2 id="a">Mes crêperies</h2><p>Gallo, La Touline</p><h3 class="x">Grain Noir</h3><h3>La Touline ou Gallo ?</h3><h3>La Touline</h3>'
  const numbered = numberPlaces('/creperies/', html, article)!
  assert.deepEqual(numbered.places.map(({ id }) => id), ['noir', 'touline', 'gallo'])
  const { html: written } = writeNumbers(html, numbered)
  assert.match(written, /<h3 class="x"><span class="cv-number [^"]*" id="lieu-noir">1<\/span> Grain Noir<\/h3>/)
  assert.match(written, /id="lieu-touline">2<\/span> La Touline<\/h3>/)
  assert.equal(written.match(/cv-number /g)!.length, 2)
  assert.ok(written.startsWith('<h2 id="a">Mes crêperies</h2>'))
})

test('the numbers are the same when the article is cut in pieces', () => {
  const pieces = ['<h2>Mes crêperies</h2><h3>Grain Noir</h3>', '<h3>La Touline</h3><p>Gallo</p>']
  const numbered = numberPlaces('/creperies/', pieces.join(''), article)!
  let before = 0
  const written = pieces.map((piece) => {
    const { html, before: next } = writeNumbers(piece, numbered, before)
    before = next
    return html
  })
  assert.equal(written.join(''), writeNumbers(pieces.join(''), numbered).html)
})

test('an article with fewer than three places has no map', () => {
  assert.equal(numberPlaces('/creperies/', '<h2>Gallo</h2>', article.slice(0, 2)), null)
  assert.equal(numberPlaces('/autre/', '<h2>Gallo</h2>', article), null)
  assert.equal(titleOf(article.map((item) => ({ ...item, type: 'manger', sub: 'Crêperie' }))), 'Les 3 crêperies')
})

test('on every small map the numbers are on the picture, apart from each other', () => {
  const paths = new Set(list.places.flatMap(({ articles }) => articles))
  for (const path of paths) {
    const places = list.places.filter(({ articles }) => articles.includes(path)).slice(0, 12)
    if (places.length < 3) continue
    for (const name of ['wide', 'narrow'] as const) {
      const { width, height, least } = FRAMES[name]
      const at = frameFor(places, name).pins.map(({ left, top, dx, dy }) => ({ x: (left * least) / 100 + dx, y: (top * height * least) / width / 100 + dy }))
      for (const [index, { x, y }] of at.entries()) {
        assert.ok(x > 10 && x < least - 10 && y > 10 && y < (height * least) / width - 10, `${path} ${name} ${index + 1}`)
        for (const other of at.slice(0, index)) assert.ok(Math.hypot(other.x - x, other.y - y) > 24, `${path} ${name}: ${index + 1} touches another`)
      }
    }
  }
})

const marks = (count: number, size: number): Mark[] =>
  Array.from({ length: count }, (_, index) => ({ id: String(index), x: (index * 137) % size, y: (index * 89) % size, hasPhoto: index % 2 === 0, nameWidth: 90 }))

test('pins never overlap, and a small choice of places is shown whole', () => {
  const crowd = marks(150, 700)
  const shown = [...arrange(crowd, '7', true)].filter(([, { level }]) => level !== 'hidden' && level !== 'open')
  for (const [index, [id, { level }]] of shown.entries()) {
    const a = crowd[Number(id)]
    for (const [otherId, other] of shown.slice(0, index)) {
      const b = crowd[Number(otherId)]
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= RADIUS[level as 'icon'] + RADIUS[other.level as 'icon'])
    }
  }
  const close = [0, 30, 60].map((x, index): Mark => ({ id: String(index), x, y: 0, hasPhoto: true, nameWidth: 60 }))
  assert.ok([...arrange(close, null, false).values()].every(({ level }) => level !== 'hidden' && level !== 'photo'))
})

test('the dates on the map: one label for a place, and labels never touch', () => {
  const on = (id: string, start: string, end = start) => ({ id, start, end })
  assert.equal(datesOf([on('a', '2027-01-17')], '2027-01-02'), '17 janv.')
  assert.equal(datesOf([on('a', '2027-01-06', '2027-01-12')], '2027-01-02'), 'Du 6 au 12 janv.')
  assert.equal(datesOf([on('a', '2026-11-27', '2027-01-06')], '2027-01-02'), 'Jusqu’au 6 janv.')
  assert.equal(datesOf([on('a', '2027-01-09'), on('b', '2027-01-24'), on('c', '2027-01-29')], '2027-01-02'), '9, 24 et 29 janv.')
  const events = Array.from({ length: 12 }, (_, index) => ({ ...on(String(index), `2027-01-${10 + index}`), x: index * 9, y: (index % 3) * 8, lat: 48, lon: -2 }))
  const labels = arrangeEvents(events, '2027-01-02', (text) => text.length * 8)
  assert.equal(labels.flatMap(({ events }) => events).length, 12)
  labels.forEach((a, index) => labels.slice(0, index).forEach((b) => assert.ok(Math.abs(a.x + a.dx - b.x - b.dx) >= (a.width + b.width) / 2 || Math.abs(a.y + a.dy - b.y - b.dy) >= 34)))
})

test('the address keeps the filters, and forgets what does not exist', () => {
  const known = { type: (value: string) => value === 'manger' }
  const state = readState('?type=manger&q=galette%20saucisse&lieu=x', known)
  assert.deepEqual(state, { type: 'manger', q: 'galette saucisse', lieu: 'x', mois: '', article: '', sortie: '' })
  assert.deepEqual(readState(writeState(state), known), state)
  assert.equal(readState('?type=licorne', known).type, '')
  assert.equal(writeState(readState('', known)), '')
})

test('the search knows related words and small mistakes', () => {
  const places = [searchable('a', 'Crêperie Gallo Saint-Malo'), searchable('b', 'Plage du Sillon')]
  for (const query of ['gallo', 'galette', 'galete', 'CREPERIE', 'crêp']) assert.deepEqual([...findPlaces(places, query)!], ['a'], query)
  assert.equal(findPlaces(places, ' '), null)
  assert.equal(findPlaces(places, 'zzzz')!.size, 0)
  assert.equal(findPlaces(places, 'plage gallo')!.size, 0)
})

test('distances are said the way one would', () => {
  assert.equal(wayTo(40), '1 min à pied')
  assert.match(wayTo(12_000), /^à \d+\skm$/)
})

test('a tile comes back as it was written, and past the edge a wider one is used', () => {
  const tile = { extent: 4096, shapes: { road: [[0, 0, 100, -20, 4096, 4100]], ocean: [[5, 5, 10, 5, 10, 10]] } }
  const back = decodeTile(encodeTile(tile as Parameters<typeof encodeTile>[0]))
  assert.deepEqual(Object.entries(back.shapes).map(([kind, lines]) => [kind, lines!.map((line) => [...line])]).sort(), Object.entries(tile.shapes).sort())
  assert.equal(hasTile(14, 0, 0), false)
  assert.equal(tileFor(14, 0, 0), null)
})
