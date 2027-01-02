// Unit tests for the map of places. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from './places-sample.json' with { type: 'json' }
import stored from '../src/data/places.json' with { type: 'json' }
import { parseAgenda } from '../src/lib/agenda/data.ts'
import agendaSample from './agenda-sample.json' with { type: 'json' }
import { sayIn } from '../src/i18n/say.ts'
import { numberPlaces, numbersIn, titleOf, writeNumbers } from '../src/lib/map/article.ts'
import { findPlaces, searchable } from '../src/lib/map/find.ts'
import { CREDIT, frameFor, FRAMES } from '../src/lib/map/frame.ts'
import { arrange, arrangeEvents, labelOf, datesOf, RADIUS, type Box, type Mark } from '../src/lib/map/layout.ts'
import { ENOUGH, hasEnough, listToShow, parsePlaces, wayTo, type Place } from '../src/lib/map/places.ts'
import { readState, writeState } from '../src/lib/map/state.ts'
import { placeIn } from '../src/lib/map/translate.ts'
import { decodeTile, encodeTile, hasTile, tileFor } from '../src/lib/map/tile.ts'

const list = parsePlaces(sample)!
const [fr, en] = [sayIn('fr'), sayIn('en')]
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
  assert.equal(titleOf(article.map((item) => ({ ...item, type: 'manger', sub: 'Crêperie' })), fr), 'Les 3 crêperies')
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

test('the date of an event moves out from under the panel', () => {
  const event = { id: 'a', start: '2027-01-17', end: '2027-01-17', x: 220, y: 200, lat: 48.65, lon: -2.02 }
  const [label] = arrangeEvents([event], () => '17 janv.', () => 100, [{ left: 0, right: 200, top: 0, bottom: 400 }])
  assert.ok(label.x + label.dx - label.width / 2 > 200)
  assert.equal(arrangeEvents([event], () => '17 janv.', () => 100)[0].dx, 0)
})

test('names find a place in any crowd of numbers', () => {
  const names = ['La Bergamote', 'Ti Nevez', 'Crêperie Les Lutins', 'Le Cap Horn', 'La Buvette des Bains', 'Doma']
  for (let round = 0; round < 2000; round++) {
    const places = Array.from({ length: 5 + (round % 11) }, (_, index) => ({
      id: String(index),
      name: names[(index * 5 + round) % names.length],
      lat: 48.65 + (((index * 37 + round * 13) % 29) / 29) * 0.003 * (1 + (round % 5)),
      lon: -2.025 + (((index * 53 + round * 7) % 31) / 31) * 0.004 * (1 + (round % 3))
    }))
    for (const name of ['wide', 'narrow'] as const) assert.equal(frameFor(places, name).pins.length, places.length)
  }
})

test('no number and no arrow covers the credit of a small map, at any width', () => {
  // One place down in the right corner, near the others or far from them.
  const near = [[48.65, -2.03], [48.652, -2.02], [48.645, -2.028], [48.64, -2.005], [48.6402, -2.0055], [48.6404, -2.006]]
  const sets = [near, [...near.slice(0, 4), [48.45, -1.6]], [...near.slice(0, 4), [48.5, -1.5], [48.51, -1.52]], [...near.slice(0, 4), [48.3, -2]]]
  const samples = sets.map((set, index) => set.map(([lat, lon], at) => ({ id: `${index}-${at}`, name: 'Tour Solidor', lat, lon })))
  const articles = [...new Set(list.places.flatMap(({ articles }) => articles))].map((path) => list.places.filter(({ articles }) => articles.includes(path)).slice(0, 16)).filter(({ length }) => length >= 3)
  for (const places of [...samples, ...articles]) {
    for (const name of ['wide', 'narrow'] as const) {
      const { width, height, least } = FRAMES[name]
      for (const shown of [least, least * 1.2, least * 1.9]) {
        for (const { left, top, dx, dy, away, number } of frameFor(places, name).pins) {
          const [x, y] = [(left * shown) / 100 + dx, (top * height * shown) / width / 100 + dy]
          const angle = ((away ?? 0) * Math.PI) / 180
          const [right, bottom] = away === null ? [x + 14, y + 14] : [Math.max(x + 14, x + Math.cos(angle) * 26), Math.max(y + 14, y + Math.sin(angle) * 26)]
          assert.ok(right <= shown - CREDIT.width || bottom <= (height * shown) / width - CREDIT.height, `${places[0].id} ${name} ${shown}: ${number}`)
        }
      }
    }
  }
})

test('an example list never shows in production, nor once the real one is long enough', () => {
  const real = (count: number) => ({ ...list, places: list.places.slice(0, count) })
  const [few, enough] = [real(ENOUGH - 1), real(ENOUGH)]
  assert.equal(listToShow(few, list, true), few)
  assert.equal(listToShow(few, list, false), list)
  assert.equal(listToShow(enough, list, false), enough)
  assert.equal(listToShow(few, null, false), few)
})

test('a name is never cut by what stands over the map', () => {
  const mark = (x: number): Mark => ({ id: 'a', x, y: 100, hasPhoto: true, nameWidth: 90 })
  const panel = { left: 0, right: 200, top: 0, bottom: 400 }
  const above = { left: 200, right: 400, top: 0, bottom: 75 }
  const below = { left: 200, right: 400, top: 130, bottom: 400 }
  const nameAt = (x: number, covers: Box[]) => arrange([mark(x)], null, true, undefined, covers).get('a')!.name
  assert.equal(nameAt(240, [panel]), 'right')
  assert.equal(nameAt(300, [panel]), 'below')
  assert.equal(nameAt(300, [panel, below]), 'above')
  assert.equal(nameAt(240, [panel, above, below, { left: 300, right: 400, top: 0, bottom: 400 }]), null)
})

test('the name of the open place is never cut, whatever it is, on the narrowest phone', () => {
  const widthOf = (text: string) => text.length * 8.6
  const names = ['Le Môle', 'La Buvette des Bains', 'Hôtel-restaurant de la Pointe du Grouin', 'Le petit restaurant de la plage de l’Éventail au pied des remparts de Saint-Malo']
  for (const [width, height] of [[320, 180], [390, 330], [1000, 800]]) {
    const edges = [
      { left: -1e5, right: 0, top: -1e5, bottom: 1e5 },
      { left: width, right: 1e5, top: -1e5, bottom: 1e5 },
      { left: -1e5, right: 1e5, top: height, bottom: 1e5 }
    ]
    for (const name of names) {
      const label = labelOf(name, widthOf, Math.min(260, width - 24))
      assert.ok(label.width <= Math.min(260, width - 24), name)
      // Every word has its place on the lines that were counted.
      assert.ok(((label.height - 14) / 20) * (label.width - 31) >= widthOf(name.replaceAll(' ', '')), name)
      for (const x of [40, width / 2, width - 40]) {
        const spot = arrange([{ id: 'a', x, y: 150, hasPhoto: false, nameWidth: 90 }], 'a', true, label, edges).get('a')!
        const half = label.width / 2
        const [left, right] = spot.name === 'right' ? [x + 29, x + 29 + label.width] : spot.name === 'left' ? [x - 29 - label.width, x - 29] : [x - half + spot.shift!, x + half + spot.shift!]
        assert.ok(left >= 0 && right <= width, `${name}: ${spot.name}, ${width}px, at ${x}`)
      }
    }
  }
  assert.equal(labelOf('Le Môle', widthOf, 260).height, 34)
})

test('on a small map, a name takes any free side before it is left out', () => {
  // Two numbers side by side, near the left edge: there is room under and over them.
  const places = ['La Bergamote', 'Crêperie Les Lutins', 'Le Tournesol', 'Ti Nevez'].map((name, index) => ({ id: String(index), name, lat: 48.65 + (index % 2) * 0.0002, lon: -2.025 + index * 0.0004 }))
  for (const name of ['wide', 'narrow'] as const) assert.ok(frameFor(places, name).pins.every((pin) => pin.name && pin.roomyName), name)
})

test('the dates on the map: one label for a place, and labels never touch', () => {
  const on = (id: string, start: string, end = start) => ({ id, start, end })
  assert.equal(datesOf([on('a', '2027-01-17')], '2027-01-02', 'fr', fr), '17 janv.')
  assert.equal(datesOf([on('a', '2027-01-06', '2027-01-12')], '2027-01-02', 'fr', fr), 'Du 6 au 12 janv.')
  assert.equal(datesOf([on('a', '2026-11-27', '2027-01-06')], '2027-01-02', 'fr', fr), 'Jusqu’au 6 janv.')
  assert.equal(datesOf([on('a', '2027-01-09'), on('b', '2027-01-24'), on('c', '2027-01-29')], '2027-01-02', 'fr', fr), '9, 24 et 29 janv.')
  const events = Array.from({ length: 12 }, (_, index) => ({ ...on(String(index), `2027-01-${10 + index}`), x: index * 9, y: (index % 3) * 8, lat: 48, lon: -2 }))
  const labels = arrangeEvents(events, (group) => datesOf(group, '2027-01-02', 'fr', fr), (text) => text.length * 8)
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
  const places = [searchable('a', 'Crêperie Gallo Saint-Malo', 'fr'), searchable('b', 'Plage du Sillon', 'fr')]
  for (const query of ['gallo', 'galette', 'galete', 'CREPERIE', 'crêp']) assert.deepEqual([...findPlaces(places, query, 'fr')!], ['a'], query)
  assert.equal(findPlaces(places, ' ', 'fr'), null)
  assert.equal(findPlaces(places, 'zzzz', 'fr')!.size, 0)
  assert.equal(findPlaces(places, 'plage gallo', 'fr')!.size, 0)
})

test('distances are said the way one would', () => {
  assert.equal(wayTo(40, fr), '1 min à pied')
  assert.match(wayTo(12_000, fr), /^à \d+\skm$/)
})

test('a tile comes back as it was written, and past the edge a wider one is used', () => {
  const tile = { extent: 4096, shapes: { road: [[0, 0, 100, -20, 4096, 4100]], ocean: [[5, 5, 10, 5, 10, 10]] } }
  const back = decodeTile(encodeTile(tile as Parameters<typeof encodeTile>[0]))
  assert.deepEqual(Object.entries(back.shapes).map(([kind, lines]) => [kind, lines!.map((line) => [...line])]).sort(), Object.entries(tile.shapes).sort())
  assert.equal(hasTile(14, 0, 0), false)
  assert.equal(tileFor(14, 0, 0), null)
})

test('a translated article keeps the numbers of the original, in the headings that name the same places', () => {
  const names = { solidor: 'Tour Solidor', national: 'Fort National', sillon: 'Plage du Sillon', port: 'Le port' }
  const places = Object.entries(names).map(([id, name]) => place({ id, name, articles: ['/forts/'] }))
  const numbered = numberPlaces('/forts/', '<h2>Fort National</h2><h2>La tour Solidor</h2><h2>Plage du Sillon</h2>', places)!
  const html = '<h2>Solidor Tower</h2><h3>The National Fort</h3><h3>The harbour</h3><h3>Sillon Beach or the National Fort?</h3><h3>Near the Sillon</h3>'
  assert.deepEqual([...numbersIn(html, numbered, 'en').headings], [[1, 1], [0, 2]])
  // Nothing is known of how this language names the kinds of places: only the names that stay the same.
  assert.deepEqual([...numbersIn('<h2>Fort National</h2><h2>Solidor Turm</h2>', numbered, 'de').headings], [[0, 1]])
})

test('a place in English keeps its name, and shows only translated texts', () => {
  const given = { ...sample.places[0], sub: 'crêperie', words: 'Ma préférée.' }
  const read = (i18n?: object) => placeIn(parsePlaces({ ...sample, places: [{ ...given, i18n }] })!.places[0], 'en')
  assert.deepEqual([read().name, read().sub, read().words], [given.name, null, null])
  const { sub, words } = read({ en: { sub: 'crêperie', words: 'My favourite.' } })
  assert.deepEqual([sub, words], ['crêperie', 'My favourite.'])
})

test('the texts of the map in English', () => {
  const on = (id: string, start: string, end = start) => ({ id, start, end })
  const dates = (...events: ReturnType<typeof on>[]) => datesOf(events, '2027-01-02', 'en', en)
  assert.equal(dates(on('a', '2027-01-06', '2027-01-12')), '6 to 12 Jan')
  assert.equal(dates(on('a', '2027-01-09'), on('b', '2027-01-24'), on('c', '2027-01-29')), '9, 24 and 29 Jan')
  assert.equal(wayTo(40, en), '1 min walk')
  assert.equal(titleOf(article.map((item) => ({ ...item, type: 'plage', sub: 'plage' })), en), 'The 3 beaches')
  assert.deepEqual([...findPlaces([searchable('a', 'Plage du Sillon Beach', 'en')], 'beaches', 'en')!], ['a'])
})
