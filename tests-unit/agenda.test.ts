// Unit tests for the calendar of events. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from './agenda-sample.json' with { type: 'json' }
import stored from '../src/data/agenda.json' with { type: 'json' }
import { bigEventsIn } from '../src/lib/agenda/bigEvents.ts'
import { calendarFile } from '../src/lib/agenda/calendarFile.ts'
import { hasEventsToCome, parseAgenda, type Agenda, type AgendaEvent } from '../src/lib/agenda/data.ts'
import { hour, isDay, parisDay } from '../src/lib/agenda/dates.ts'
import { ageOf, priceOf, settingOf, venueOf, whenOf } from '../src/lib/agenda/facts.ts'
import { articlePhoto, choosePhotos, photosOfTown, sameTown } from '../src/lib/agenda/photos.ts'
import { eventSchema } from '../src/lib/agenda/schema.ts'
import { quietWords, skyOf, stagesFrom, viewOn, weekendDates, weekendOf, weekendWhen, when } from '../src/lib/agenda/view.ts'
import { agendaIn, eventIn } from '../src/lib/agenda/translate.ts'
import { dayLabel, datesTogether, whereIs } from '../src/lib/agenda/words.ts'

const agenda = parseAgenda(sample)!
const isBig = bigEventsIn(['Du 16 au 19 avril 2026 : Salon Nautique de Saint-Malo', 'Du vendredi 23 au dimanche 25 mai 2026 : Festival Étonnants Voyageurs', 'Que faire en mai à Saint-Malo ?'])
const slugs = (events: AgendaEvent[]) => events.map(({ slug }) => slug)
const event = (fields: Partial<AgendaEvent>) => ({ ...agenda.events[1], ...fields })
const withEvents = (...events: AgendaEvent[]): Agenda => ({ ...agenda, events })

test('the example and the list stored with the code are read whole', () => {
  for (const given of [sample, stored]) {
    const left: string[] = []
    assert.equal(parseAgenda(given, left)?.events.length, given.events.length)
    assert.deepEqual(left, [])
  }
})

test('something else than a list is refused', () => {
  for (const wrong of [null, [], '<html>', {}, { ...sample, version: 2 }, { ...sample, events: null }, { ...sample, updatedAt: 'soon' }, { ...sample, events: [{}, {}] }]) {
    assert.equal(parseAgenda(wrong), null)
  }
  assert.deepEqual(parseAgenda({ ...sample, events: [] })?.events, [])
})

test('a wrong event is left out, a wrong field is emptied, an unknown one is ignored', () => {
  const good = sample.events[0]
  const left: string[] = []
  const list = parseAgenda({
    ...sample,
    weather: { source: 'MET Norway', checkedAt: 'x' },
    quiet: null,
    phrase: undefined,
    events: [
      { ...good, slug: 'kept', kind: 'circus', url: 'javascript:alert(1)', articles: ['/ok/', 'https://x.y/', '//evil.test/', 4], price: 3, startTime: '25:00', endTime: '11:00', secret: 'x', photo: { src: 'https://example.com/a.jpg', width: 1, height: 1 } },
      { ...good, slug: 'kept' },
      { ...good, slug: 'No Slug' },
      { ...good, slug: 'no-date', start: '2027-02-30' },
      { ...good, slug: 'backwards', start: '2027-02-10', end: '2027-02-09' }
    ]
  }, left)!
  assert.deepEqual(left, ['kept', 'No Slug', 'no-date', 'backwards'])
  const [kept] = list.events
  assert.deepEqual([kept.kind, kept.url, kept.articles, kept.price, kept.startTime, kept.endTime, kept.photo, 'secret' in kept], ['other', null, ['/ok/'], null, null, null, null, false])
  assert.deepEqual([list.weather, list.quiet, list.phrase], [null, { rain: [], dry: [], chosen: [] }, ''])
})

test('a photo of the WordPress library is kept', () => {
  const photo = { src: 'https://content.carnetsvanille.com/wp-content/uploads/a.jpg', width: 1200, height: 800, alt: 'Les remparts' }
  assert.deepEqual(parseAgenda({ ...sample, events: [{ ...sample.events[0], photo }] })!.events[0].photo, photo)
})

test('the day is the one in Saint-Malo', () => {
  assert.equal(parisDay(new Date('2027-01-01T22:59:00Z')), '2027-01-01')
  assert.equal(parisDay(new Date('2027-01-01T23:00:00Z')), '2027-01-02')
  assert.equal(parisDay(new Date('2027-07-01T22:00:00Z')), '2027-07-02')
  assert.deepEqual(['2028-02-29', '2027-02-29', '2027-1-1'].map(isDay), [true, false, false])
})

test('the weekend is the coming one from Monday, the current one on Saturday and Sunday', () => {
  for (const day of ['04', '05', '08', '09']) assert.deepEqual(weekendOf(`2027-01-${day}`), { saturday: '2027-01-09', sunday: '2027-01-10', sundayOnly: false })
  assert.deepEqual(weekendOf('2027-01-10'), { saturday: '2027-01-09', sunday: '2027-01-10', sundayOnly: true })
})

test('it rains when one of the days is wet, and a single dry day says nothing', () => {
  const sky = (...days: [string, boolean, number][]) =>
    skyOf(weekendOf('2027-01-07'), { source: 'x', checkedAt: 'x', days: days.map(([date, rain, mm]) => ({ date, rain, mm })) }).sky
  assert.equal(sky(['2027-01-09', false, 0], ['2027-01-10', true, 2]), 'rain')
  assert.equal(sky(['2027-01-10', true, 2]), 'rain')
  assert.equal(sky(['2027-01-09', false, 0], ['2027-01-10', false, 0]), 'dry')
  assert.equal(sky(['2027-01-09', false, 0]), null)
  assert.equal(skyOf(weekendOf('2027-01-07'), null).sky, null)
})

test('7 January: everything is in one place, as on the drawing', () => {
  const view = viewOn('2027-01-07', agenda, isBig)
  assert.deepEqual(slugs(view.thisWeekend), ['festival-cinema-japonais-contemporain', 'concert-de-noel-aux-bougies', 'course-du-petit-gue', 'les-petites-oreilles'])
  assert.equal(view.quiet, null)
  assert.deepEqual(slugs(view.long), ['villes-imaginaires-de-bretagne', 'sainte-ouine'])
  assert.deepEqual(view.months.map(({ month, events }) => [month, events.length]), [['2027-01', 6], ['2027-02', 1]])
  assert.deepEqual([...view.months[0].marks.keys()].sort().map((day) => day.slice(8)), ['07', '08', '09', '10', '11', '12', '13', '15', '24', '29'])
  // The 9th goes to an event of that day, the 10th to the festival.
  assert.equal(view.months[0].marks.get('2027-01-09'), 'concert-de-noel-aux-bougies')
  assert.equal(view.months[0].marks.get('2027-01-10'), 'festival-cinema-japonais-contemporain')
  assert.deepEqual(slugs(view.big), ['le-nautique-de-saint-malo', 'etonnants-voyageurs'])
})

test('a quiet rainy weekend has its articles and the next events', () => {
  const view = viewOn('2027-01-01', agenda, isBig)
  assert.deepEqual(view.quiet, agenda.quiet.rain)
  assert.equal(quietWords(view, 'fr'), 'Rien de prévu les 2 et 3 janvier, et des averses annoncées')
  assert.equal(view.soon.length, 3)
  const shown = [...view.soon, ...view.long, ...view.big, ...view.months.flatMap(({ events }) => events)]
  assert.equal(new Set(shown).size, agenda.events.length)
  assert.equal(shown.length, agenda.events.length)
})

test("Sarah's own choice comes first, without appearing twice", () => {
  const chosen = [{ weekend: '2027-01-02', path: '/creperies-saint-malo/' }]
  const view = viewOn('2027-01-01', { ...agenda, quiet: { ...agenda.quiet, chosen } }, isBig)
  assert.deepEqual(view.quiet, ['/creperies-saint-malo/', '/saint-malo-quand-il-pleut/', '/activites-interieures-enfants-saint-malo/'])
})

test('without a forecast, nothing is said of the weather and the dry list is used', () => {
  const view = viewOn('2027-03-09', { ...agenda, events: [] }, isBig)
  assert.equal(quietWords(view, 'fr'), 'Rien de prévu les 13 et 14 mars')
  assert.deepEqual(view.quiet, agenda.quiet.dry)
  assert.deepEqual([view.soon, view.long, view.months, view.big], [[], [], [], []])
})

test('the prepared stages follow one another over at least the next weekend', () => {
  const spans = (today: string) => stagesFrom(today, agenda, isBig).map(({ from, until }) => `${from.slice(5)} ${until.slice(5)}`)
  assert.deepEqual(spans('2027-01-07'), ['01-07 01-09', '01-10 01-10', '01-11 01-16'])
  assert.deepEqual(spans('2027-01-10'), ['01-10 01-10', '01-11 01-16', '01-17 01-17'])
  const sunday = stagesFrom('2027-01-07', agenda, isBig)[1].view
  assert.deepEqual(slugs(sunday.thisWeekend), ['festival-cinema-japonais-contemporain'])
  assert.equal(weekendDates(sunday.weekend, 'fr'), 'Dimanche 10 janvier')
})

test('dates are written as people say them', () => {
  const view = { weekend: weekendOf('2027-01-07'), today: '2027-01-07' }
  const words = (start: string, end: string, startTime: string | null = null) => weekendWhen(event({ start, end, startTime }), view, 'fr')
  assert.equal(words('2027-01-09', '2027-01-09', '10:30'), 'samedi 9 janvier, 10h30')
  assert.equal(words('2027-01-06', '2027-01-12'), 'jusqu’au mardi 12 janvier')
  assert.equal(words('2027-01-09', '2027-01-10'), 'samedi et dimanche')
  assert.equal(words('2027-01-10', '2027-02-08'), 'dès dimanche, jusqu’au lundi 8 février')
  assert.equal(words('2027-01-05', '2027-01-10'), 'jusqu’à dimanche')
  assert.equal(when(event({ start: '2027-01-06', end: '2027-01-12' }), '2027-01-01', 'fr'), 'du 6 au 12 janvier')
  assert.equal(when(event({ start: '2027-01-28', end: '2027-02-01' }), '2027-01-01', 'fr'), 'du 28 janvier au 1er février')
  assert.equal(weekendDates(weekendOf('2027-07-31'), 'fr'), 'Samedi 31 juillet et dimanche 1er août')
  assert.deepEqual(['14:00', '09:05'].map((time) => hour(time, 'fr')), ['14h', '9h05'])
})

test('the calendar file is right for hours, whole days and nights', () => {
  const file = (fields: Partial<AgendaEvent>) => calendarFile(event(fields), agenda.updatedAt, 'fr')
  const winter = file({ start: '2027-01-09', end: '2027-01-09', startTime: '10:30', endTime: null })
  assert.match(winter, /\r\nDTSTART:20270109T093000Z\r\n/)
  assert.doesNotMatch(winter, /DTEND/)
  assert.match(file({ start: '2027-07-09', end: '2027-07-09', startTime: '20:00', endTime: '01:30' }), /DTSTART:20270709T180000Z\r\nDTEND:20270709T233000Z/)
  // The clocks change on 28 March 2027 at 2:00.
  assert.match(file({ start: '2027-03-28', end: '2027-03-28', startTime: '01:30', endTime: '03:30' }), /DTSTART:20270328T003000Z\r\nDTEND:20270328T013000Z/)
  assert.match(file({ start: '2027-01-17', end: '2027-02-08', startTime: '14:00' }), /DTSTART;VALUE=DATE:20270117\r\nDTEND;VALUE=DATE:20270209/)
  const long = file({ name: 'Fête, « crêpes » ; et tout\\ce qui suit '.repeat(4).trim(), words: 'Une ligne\nDeux' })
  for (const line of long.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line)
  assert.match(long.replaceAll('\r\n ', ''), /SUMMARY:Fête\\, « crêpes » \\; et tout\\\\ce/)
  assert.match(long.replaceAll('\r\n ', ''), /Une ligne\\nDeux/)
  assert.ok(long.startsWith('BEGIN:VCALENDAR\r\n') && long.endsWith('END:VCALENDAR\r\n'))
})

test('search engines only get what is known', () => {
  const known = eventSchema(event({ start: '2027-07-09', end: '2027-07-09', startTime: '10:30', endTime: null, price: null, prices: null, url: null }), 'fr')
  assert.equal(known.startDate, '2027-07-09T10:30:00+02:00')
  assert.ok(!('endDate' in known) && !('isAccessibleForFree' in known) && !('offers' in known) && !('description' in known))
  const { offers } = eventSchema(event({ soldOut: true, prices: null }), 'fr')
  assert.ok(offers && 'availability' in offers && offers.availability === 'https://schema.org/SoldOut')
})

test('big festivals are the ones named in the article', () => {
  assert.deepEqual(slugs(agenda.events.filter(isBig)), ['le-nautique-de-saint-malo', 'etonnants-voyageurs'])
  assert.deepEqual(slugs(parseAgenda(stored)!.events.filter(isBig)), ['le-nautique-de-saint-malo', 'festival-etonnants-voyageurs'])
  assert.equal(isBig(event({ name: 'Festival de Saint-Malo', start: '2027-01-09', end: '2027-01-10' })), false)
})

test('several events on one day, and only one event', () => {
  const day = { start: '2027-02-10', end: '2027-02-10' }
  const view = viewOn('2027-02-01', withEvents(event({ ...day, slug: 'a' }), event({ ...day, slug: 'b' })), isBig)
  assert.deepEqual(slugs(view.soon), ['a', 'b'])
  const one = viewOn('2027-02-08', withEvents(event({ start: '2027-02-13', end: '2027-02-13' })), isBig)
  assert.equal(one.thisWeekend.length, 1)
  assert.deepEqual([one.soon, one.months], [[], []])
})

const photoAt = (name: string, alt = '') => ({ src: `https://x.y/${name}`, width: 1200, height: 800, alt })
const namesOf = (chosen: Map<string, { src: string }>) => [...chosen.values()].map(({ src }) => src.split('/').at(-1))

test('an event never shows a photo of another town', () => {
  const blog: Record<string, ReturnType<typeof photoAt>[]> = { Dinard: [photoAt('beach-dinard.jpg')], 'Cap Fréhel': [photoAt('cape.jpg')] }
  const ofTown = (town: string) => blog[town] ?? []
  const [a, b, c] = ['a', 'b', 'c'].map((slug) => event({ slug, town: 'Dinard', photo: photoAt('villa.jpg') }))
  // Its own, another one of the town, then its own again.
  assert.deepEqual(namesOf(choosePhotos([a, b, c], ofTown)), ['villa.jpg', 'beach-dinard.jpg', 'villa.jpg'])
  // Nothing else of the town: its own again. No photo at all: none, rather than another town's.
  const [d, e, f] = [event({ slug: 'd', town: 'Cancale', photo: photoAt('port.jpg') }), event({ slug: 'e', town: 'Cancale', photo: photoAt('port.jpg') }), event({ slug: 'f', town: 'Cancale', photo: null })]
  assert.deepEqual(namesOf(choosePhotos([d, e, f], ofTown)), ['port.jpg', 'port.jpg'])
})

test('a photo already on the page is not shown again when the town has another', () => {
  const [a, b] = [event({ slug: 'a', photo: photoAt('rain.jpg') }), event({ slug: 'b', photo: photoAt('port.jpg') })]
  const ofTown = () => [photoAt('port-1024x683.jpg'), photoAt('walls.jpg')]
  assert.deepEqual(namesOf(choosePhotos([a, b], ofTown, [photoAt('rain-scaled.jpg')])), ['walls.jpg', 'port.jpg'])
  assert.deepEqual(namesOf(choosePhotos([a], () => [], [photoAt('rain.jpg')])), ['rain.jpg'])
})

test('a photo is of a town when its file or its description names it', () => {
  const photos = [photoAt('rue-dol-de-bretagne3.jpg'), photoAt('x.jpg', 'La cathédrale de Dol-de-Bretagne'), photoAt('port-st-malo.jpg'), photoAt('dolmen.jpg'), { ...photoAt('dol-de-bretagne.jpg'), width: 300 }]
  assert.deepEqual(photosOfTown(photos, 'Dol-de-Bretagne'), photos.slice(0, 2))
  assert.deepEqual(photosOfTown(photos, 'Saint-Malo'), [photos[2]])
  assert.ok(sameTown('Le Mont-Saint-Michel', 'Mont-Saint-Michel') && !sameTown('Dinan', 'Dinard'))
  assert.deepEqual(photosOfTown([photoAt('plage-dinard.jpg')], 'Dinan'), [])
})

test('the card of the events article takes a photo that shows nowhere else', () => {
  const photo = (src: string) => ({ src: `https://x.y/${src}`, width: 1200, height: 800, alt: '' })
  const own = [photo('rhum.jpg'), photo('port.jpg'), photo('cape.jpg')]
  assert.equal(articlePhoto(own, [], [])!.src, 'https://x.y/rhum.jpg')
  assert.equal(articlePhoto(own, [event({ photo: photo('rhum-1024x683.jpg') })], [photo('port-scaled.jpg')])!.src, 'https://x.y/cape.jpg')
  assert.equal(articlePhoto(own.slice(0, 1), [], own)!.src, 'https://x.y/rhum.jpg')
  assert.equal(articlePhoto([], [], []), undefined)
})

test('the short texts beside a name', () => {
  assert.equal(whereIs(event({ place: 'Le Grand Large', town: 'Saint-Malo' })), 'Le Grand Large, Saint-Malo')
  assert.equal(whereIs(event({ place: 'Port de Saint-Malo', town: 'Saint-Malo' })), 'Port de Saint-Malo')
  assert.equal(whereIs(event({ place: null, town: 'Dinard' })), 'Dinard')
  assert.equal(dayLabel(event({ start: '2027-02-19', end: '2027-02-21' }), '2027-02-01', 'fr').day, '19–21')
  assert.deepEqual(dayLabel(event({ start: '2027-01-06', end: '2027-01-12' }), '2027-01-09', 'fr'), { until: true, day: '12', weekday: 'mardi', shortWeekday: 'mar.' })
  assert.equal(datesTogether('Rien de prévu les 2 et 3 janvier, et').replaceAll('\u00a0', '_'), 'Rien de prévu les_2_et_3_janvier, et')
})

test('a list counts while it has an event to come', () => {
  const last = event({ start: '2027-02-01', end: '2027-02-03' })
  assert.equal(hasEventsToCome(withEvents(last), '2027-02-03'), true)
  assert.equal(hasEventsToCome(withEvents(last), '2027-02-04'), false)
  assert.equal(hasEventsToCome(withEvents(), '2027-02-01'), false)
})

const open = (fields: object) => parseAgenda({ ...sample, events: [{ ...sample.events[1], hours: null, prices: null, priceNote: null, booking: null, age: null, place: null, address: null, ...fields }] })!.events[0]
const night = { start: '2026-11-27', end: '2027-01-02', startTime: null }

test('the new fields are checked one by one, and a list without them still works', () => {
  const { hours, prices, priceNote, booking, age } = parseAgenda({ ...sample, events: [{ slug: 'a', name: 'A', town: 'Dinard', start: '2027-01-09' }] })!.events[0]
  assert.deepEqual([hours, prices, priceNote, booking, age], [null, null, null, null, null])
  const wrong = open({ hours: [{ days: ['lundi'], from: '11:00', to: null }, { days: ['wed'], from: '25:00' }, 3], prices: [{ label: 'Adulte', amount: '9' }], booking: 'maybe', age: { min: 12, max: 3 } })
  assert.deepEqual([wrong.hours, wrong.prices, wrong.booking, wrong.age], [null, null, null, null])
  assert.deepEqual(open({ hours: [{ days: ['sun', 'wed'], from: '11:00', to: null }] }).hours, [{ days: ['wed', 'sun'], from: '11:00', to: null }])
})

test('hours that change with the day, in both languages', () => {
  const market = open({ ...night, hours: [{ days: ['wed', 'sun'], from: '11:00', to: '20:00' }, { days: ['tue', 'wed', 'thu'], from: '14:00', to: null }, { dates: ['2026-12-24', '2026-12-31', '2027-01-02'], from: '11:00', to: '18:00' }] })
  assert.deepEqual(whenOf(market, 'fr'), { rows: [{ days: 'Mercredi et dimanche', hours: '11h à 20h' }, { days: 'Du mardi au jeudi', hours: '14h' }, { days: '24 et 31 déc., 2 janv.', hours: '11h à 18h' }] })
  assert.deepEqual(whenOf(market, 'en'), { rows: [{ days: 'Wednesday and Sunday', hours: '11am to 8pm' }, { days: 'Tuesday to Thursday', hours: '2pm' }, { days: '24 and 31 Dec, 2 Jan', hours: '11am to 6pm' }] })
  assert.deepEqual(whenOf(open({ ...night, hours: [{ days: ['wed'], from: '14:00', to: null }] }), 'fr'), { text: 'Mercredi à 14h' })
  const day = open({ start: '2027-01-09', end: '2027-01-09', startTime: '10:30', endTime: '11:15' })
  assert.deepEqual([whenOf(day, 'fr'), whenOf(day, 'en')], [{ text: 'Samedi 9 janvier, de 10h30 à 11h15' }, { text: 'Saturday 9 January, 10:30am to 11:15am' }])
  assert.equal(whenOf(open({ startTime: null }), 'fr'), null)
  // On a card, the yellow label already says "Samedi 9 janvier, 10h30".
  assert.deepEqual([whenOf(day, 'fr', true), whenOf(day, 'en', true)], [{ text: 'De 10h30 à 11h15' }, { text: '10:30am to 11:15am' }])
  assert.equal(whenOf({ ...day, endTime: null }, 'fr', true), null)
  assert.deepEqual(whenOf(market, 'fr', true), whenOf(market, 'fr'))
})

test('price, booking, age and venue: what is unknown has no line', () => {
  const nothing = open({ price: null, setting: null })
  assert.deepEqual([priceOf(nothing, 'fr'), ageOf(nothing, 'fr'), venueOf(nothing), settingOf(nothing, 'fr')], [null, null, null, null])
  assert.deepEqual(priceOf(open({ price: 'free', booking: 'required' }), 'fr')?.main, ['Gratuit, sur inscription'])
  assert.deepEqual(priceOf(open({ price: 'free', booking: 'required' }), 'en')?.main, ['Free, booking required'])
  const paid = open({ price: 'paid', booking: 'advised', prices: [{ label: 'Adulte', amount: 9 }, { label: 'Enfant', amount: 7.5 }], priceNote: 'Sur place' })
  assert.deepEqual(priceOf(paid, 'fr'), { main: ['Adulte 9\u00a0€', 'Enfant 7,50\u00a0€'], notes: ['Réservation conseillée', 'Sur place'] })
  const ages = [[null, null], [3, null], [1, null], [null, 12], [0, 3]].map(([min, max]) => open({ age: { min, max } }))
  assert.deepEqual(ages.map((event) => ageOf(event, 'fr')), ['Tout public', 'Dès 3 ans', 'Dès 1 an', 'Jusqu’à 12 ans', 'De 0 à 3 ans'])
  assert.equal(ageOf(ages[0], 'en'), 'All ages')
  assert.deepEqual(venueOf(open({ place: 'Médiathèque', address: '2 rue Nicolas Bouvier, 35400 Saint-Malo' })), { name: 'Médiathèque', address: '2 rue Nicolas Bouvier, Saint-Malo' })
})

test('search engines and the calendar file get the venue, the hours and the prices', () => {
  const market = open({ ...night, place: 'Esplanade Saint-Vincent', address: '1 esplanade Saint-Vincent, 35400 Saint-Malo', lat: 48.65, lon: -2.02, price: 'paid', prices: [{ label: 'Adulte', amount: 9 }], age: { min: 3, max: null }, hours: [{ days: ['wed'], from: '14:00', to: null }, { dates: ['2026-12-24'], from: '11:00', to: '18:00' }] })
  const schema = JSON.parse(JSON.stringify(eventSchema(market, 'fr')))
  assert.deepEqual(schema.location.address, { '@type': 'PostalAddress', streetAddress: '1 esplanade Saint-Vincent', postalCode: '35400', addressLocality: 'Saint-Malo', addressCountry: 'FR' })
  assert.deepEqual(schema.eventSchedule.map(({ startTime, endTime }: { startTime: string; endTime?: string }) => [startTime, endTime]), [['14:00', undefined], ['11:00', '18:00']])
  assert.deepEqual(schema.offers, [{ '@type': 'Offer', url: market.url, name: 'Adulte', price: 9, priceCurrency: 'EUR' }].map((offer) => JSON.parse(JSON.stringify(offer))))
  assert.equal(schema.typicalAgeRange, '3-')
  const file = calendarFile(market, agenda.updatedAt, 'fr').replaceAll('\r\n ', '')
  assert.match(file, /LOCATION:Esplanade Saint-Vincent\\, 1 esplanade Saint-Vincent\\, 35400 Saint-Malo\r\nGEO:48\.65;-2\.02/)
  assert.match(file, /Mercredi : 14h\\n24 déc\. : 11h à 18h\\nAdulte 9\u00a0€\\nDès 3 ans/)
})

// ---- In another language ----

const translated = { name: 'Christmas market', words: 'Go at nightfall.', priceNote: null, priceLabels: [null, 'Students', null] }
const fair = { name: 'Marché de Noël', words: 'Allez-y à la tombée de la nuit.', price: 'paid', priceNote: 'Gratuit le mercredi', prices: [{ label: 'Adulte', amount: 7.5 }, { label: 'Étudiant', amount: 6 }, { label: 'Enfant', amount: 5 }] }

test('another language only shows what is translated, and a French name says so', () => {
  const before = open(fair)
  assert.equal(eventIn(before, 'fr'), before)
  const plain = eventIn(before, 'en')
  assert.deepEqual([plain.name, plain.nameLang, plain.words, plain.priceNote], ['Marché de Noël', 'fr', null, null])
  const approved = eventIn(open({ ...fair, i18n: { en: translated } }), 'en')
  assert.deepEqual([approved.name, approved.nameLang, approved.words, approved.priceNote], ['Christmas market', undefined, 'Go at nightfall.', null])
  // A language nobody has translated yet.
  assert.equal(eventIn(open({ ...fair, prices: null, i18n: { en: translated } }), 'de').nameLang, 'fr')
})

test('usual price names translate by themselves, and prices without a name become a range', () => {
  const main = (fields: object) => priceOf(eventIn(open({ ...fair, ...fields }), 'en'), 'en')!.main
  assert.deepEqual(main({ i18n: { en: translated } }), ['Adult €7.50', 'Students €6', 'Child €5'])
  assert.deepEqual(main({}), ['€5 to €7.50'])
  assert.deepEqual(main({ prices: [{ label: 'Étudiant', amount: 6 }] }), ['€6'])
  // A price that is left out does not move the names of the others.
  assert.deepEqual(main({ prices: [{ label: 'Adulte', amount: 'x' }, ...fair.prices.slice(1)], i18n: { en: translated } }), ['Students €6', 'Child €5'])
  assert.deepEqual(priceOf(open({ ...fair, prices: [{ label: null, amount: 6 }, { label: null, amount: 9 }] }), 'fr')!.main, ['6\u00a0€', '9\u00a0€'])
})

test('the list in another language leaves out the phrase and the articles it has no version of', () => {
  const given = parseAgenda({ ...sample, i18n: { en: { phrase: 'I keep what is worth the trip.' } } })!
  assert.equal(agendaIn(given, 'en', () => true).phrase, 'I keep what is worth the trip.')
  assert.equal(agendaIn({ ...agenda, i18n: null }, 'en', () => true).phrase, '')
  assert.deepEqual(agendaIn(agenda, 'en', (path) => path === agenda.quiet.rain[1]).quiet.rain, [agenda.quiet.rain[1]])
  // The published list is read again when Edito does not answer.
  assert.deepEqual(parseAgenda(JSON.parse(JSON.stringify(given))), given)
})

test('one approved example: the English calendar says its name, its price words and its sentence in English', () => {
  // As Edito sends it: every event has `i18n.en`, empty until Sarah approves it.
  const empty = { name: null, words: null, priceNote: null, priceLabels: null }
  const waiting = eventIn(open({ ...fair, i18n: { en: empty } }), 'en')
  assert.deepEqual([waiting.name, waiting.nameLang, waiting.words], ['Marché de Noël', 'fr', null])
  const approved = eventIn(open({ ...fair, i18n: { en: { ...translated, priceNote: 'Free on Wednesdays' } } }), 'en')
  assert.deepEqual([approved.name, approved.nameLang, approved.words, approved.priceNote], ['Christmas market', undefined, 'Go at nightfall.', 'Free on Wednesdays'])
  assert.deepEqual(priceOf(approved, 'en')!.main, ['Adult €7.50', 'Students €6', 'Child €5'])
})

test('a wrong translation is ignored', () => {
  for (const i18n of [null, [], 'x', { en: null }, { en: { name: 3, words: '', priceLabels: 'x' } }, { '../x': translated }]) {
    const { name, nameLang } = eventIn(open({ ...fair, i18n }), 'en')
    assert.deepEqual([name, nameLang], ['Marché de Noël', 'fr'])
  }
})

test('dates and hours in English', () => {
  const view = { weekend: weekendOf('2027-01-07'), today: '2027-01-07' }
  const words = (start: string, end: string, startTime: string | null = null) => weekendWhen(event({ start, end, startTime }), view, 'en')
  assert.equal(weekendDates(view.weekend, 'en'), 'Saturday 9 and Sunday 10 January')
  assert.equal(weekendDates(weekendOf('2027-07-31'), 'en'), 'Saturday 31 July and Sunday 1 August')
  assert.equal(words('2027-01-09', '2027-01-09', '10:30'), 'Saturday 9 January, 10:30am')
  assert.equal(words('2027-01-06', '2027-01-12'), 'until Tuesday 12 January')
  assert.equal(words('2027-01-09', '2027-01-10'), 'Saturday and Sunday')
  assert.equal(when(event({ start: '2027-01-06', end: '2027-01-12' }), '2027-01-01', 'en'), '6 to 12 January')
  assert.equal(quietWords({ weekend: weekendOf('2027-01-01'), sky: 'rain', mm: 9 }, 'en'), 'Nothing planned for 2 and 3 January, with showers forecast')
  assert.equal(dayLabel(event({ start: '2027-02-19', end: '2027-02-21' }), '2027-02-01', 'en').weekday, 'Fri to Sun')
  assert.equal(datesTogether('Saturday 9 and Sunday 10 January').replaceAll('\u00a0', '_'), 'Saturday_9 and Sunday_10_January')
})

test('search engines and the calendar file in English', () => {
  const market = eventIn(open({ ...night, ...fair, age: { min: 3, max: null }, soldOut: true, hours: [{ days: ['wed'], from: '14:00', to: null }, { dates: ['2026-12-24'], from: '11:00', to: '18:00' }], i18n: { en: translated } }), 'en')
  const schema = JSON.parse(JSON.stringify(eventSchema(market, 'en')))
  assert.deepEqual([schema.name, schema.description, schema.url, schema.offers[0].name], ['Christmas market', 'Go at nightfall.', `https://carnetsvanille.com/en/events/#${market.slug}`, 'Adult'])
  const file = calendarFile(market, agenda.updatedAt, 'en').replaceAll('\r\n ', '')
  assert.match(file, /SUMMARY:Christmas market\r\n/)
  assert.match(file, /DESCRIPTION:Sold out\.\\nGo at nightfall\.\\nWednesday: 2pm\\n24 Dec: 11am to 6pm\\nAdult €7\.50\\, Students €6\\, Child €5\\nAges 3 and over/)
})
