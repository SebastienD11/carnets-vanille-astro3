// Unit tests for the calendar of events. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from './agenda-sample.json' with { type: 'json' }
import stored from '../src/data/agenda.json' with { type: 'json' }
import { bigEventsIn } from '../src/lib/agenda/bigEvents.ts'
import { calendarFile } from '../src/lib/agenda/calendarFile.ts'
import { hasEventsToCome, parseAgenda, type Agenda, type AgendaEvent } from '../src/lib/agenda/data.ts'
import { hour, isDay, parisDay, range } from '../src/lib/agenda/dates.ts'
import { articlePhoto, choosePhotos } from '../src/lib/agenda/photos.ts'
import { eventSchema } from '../src/lib/agenda/schema.ts'
import { quietWords, skyOf, stagesFrom, viewOn, weekendDates, weekendOf, weekendWhen, when } from '../src/lib/agenda/view.ts'
import { dayLabel, datesTogether, extraFacts, whereIs } from '../src/lib/agenda/words.ts'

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
  assert.equal(quietWords(view), 'Rien de prévu les 2 et 3 janvier, et des averses annoncées')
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
  assert.equal(quietWords(view), 'Rien de prévu les 13 et 14 mars')
  assert.deepEqual(view.quiet, agenda.quiet.dry)
  assert.deepEqual([view.soon, view.long, view.months, view.big], [[], [], [], []])
})

test('the prepared stages follow one another over at least the next weekend', () => {
  const spans = (today: string) => stagesFrom(today, agenda, isBig).map(({ from, until }) => `${from.slice(5)} ${until.slice(5)}`)
  assert.deepEqual(spans('2027-01-07'), ['01-07 01-09', '01-10 01-10', '01-11 01-16'])
  assert.deepEqual(spans('2027-01-10'), ['01-10 01-10', '01-11 01-16', '01-17 01-17'])
  const sunday = stagesFrom('2027-01-07', agenda, isBig)[1].view
  assert.deepEqual(slugs(sunday.thisWeekend), ['festival-cinema-japonais-contemporain'])
  assert.equal(weekendDates(sunday.weekend), 'Dimanche 10 janvier')
})

test('dates are written as people say them', () => {
  const view = { weekend: weekendOf('2027-01-07'), today: '2027-01-07' }
  const words = (start: string, end: string, startTime: string | null = null) => weekendWhen(event({ start, end, startTime }), view, hour)
  assert.equal(words('2027-01-09', '2027-01-09', '10:30'), 'samedi, 10h30')
  assert.equal(words('2027-01-06', '2027-01-12'), 'jusqu’au mardi 12 janvier')
  assert.equal(words('2027-01-09', '2027-01-10'), 'samedi et dimanche')
  assert.equal(words('2027-01-10', '2027-02-08'), 'dès dimanche, jusqu’au lundi 8 février')
  assert.equal(words('2027-01-05', '2027-01-10'), 'jusqu’à dimanche')
  assert.equal(when(event({ start: '2027-01-06', end: '2027-01-12' }), '2027-01-01', hour, true), 'du mercredi 6 au mardi 12 janvier')
  assert.equal(range('2027-01-28', '2027-02-01'), '28 janvier au 1er février')
  assert.equal(weekendDates(weekendOf('2027-07-31')), 'Samedi 31 juillet et dimanche 1er août')
  assert.deepEqual(['14:00', '09:05'].map(hour), ['14h', '9h05'])
})

test('the calendar file is right for hours, whole days and nights', () => {
  const file = (fields: Partial<AgendaEvent>) => calendarFile(event(fields), agenda.updatedAt)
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
  const known = eventSchema(event({ start: '2027-07-09', end: '2027-07-09', startTime: '10:30', endTime: null, price: null, url: null }))
  assert.equal(known.startDate, '2027-07-09T10:30:00+02:00')
  assert.ok(!('endDate' in known) && !('isAccessibleForFree' in known) && !('offers' in known) && !('description' in known))
  assert.equal(eventSchema(event({ soldOut: true })).offers?.availability, 'https://schema.org/SoldOut')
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

test('two events next to each other do not show the same photo when another is available', () => {
  const photo = (src: string) => ({ src, width: 1200, height: 800, alt: '' })
  const [a, b, c] = ['a', 'b', 'c'].map((slug) => event({ slug, photo: photo('same') }))
  const chosen = choosePhotos([a, b, c, event({ slug: 'd', photo: null })], [photo('spare')])
  assert.deepEqual([...chosen.values()].map(({ src }) => src), ['same', 'spare', 'same', 'spare'])
  assert.equal(choosePhotos([a, b], [])!.get('b')!.src, 'same')
  assert.equal(choosePhotos([event({ photo: null })], []).size, 0)
})

test('a photo already on the page is not shown again when another is available', () => {
  const photo = (src: string) => ({ src: `https://x.y/${src}`, width: 1200, height: 800, alt: '' })
  const [a, b] = [event({ slug: 'a', photo: photo('rain.jpg') }), event({ slug: 'b', photo: photo('port.jpg') })]
  const chosen = choosePhotos([a, b], [photo('port-1024x683.jpg'), photo('cape.jpg')], [photo('rain-scaled.jpg')])
  assert.deepEqual([...chosen.values()].map(({ src }) => src), ['https://x.y/cape.jpg', 'https://x.y/port.jpg'])
  assert.equal(choosePhotos([a], [], [photo('rain.jpg')]).get('a')!.src, 'https://x.y/rain.jpg')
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
  assert.deepEqual(extraFacts(event({ price: 'free', setting: 'outside' })), ['gratuit', 'en extérieur'])
  assert.deepEqual(extraFacts(event({ price: null, setting: null })), [])
  assert.equal(dayLabel(event({ start: '2027-02-19', end: '2027-02-21' }), '2027-02-01').day, '19–21')
  assert.deepEqual(dayLabel(event({ start: '2027-01-06', end: '2027-01-12' }), '2027-01-09'), { until: true, day: '12', weekday: 'mardi', shortWeekday: 'mar.' })
  assert.equal(datesTogether('Rien de prévu les 2 et 3 janvier, et').replaceAll('\u00a0', '_'), 'Rien de prévu les_2_et_3_janvier, et')
})

test('a list counts while it has an event to come', () => {
  const last = event({ start: '2027-02-01', end: '2027-02-03' })
  assert.equal(hasEventsToCome(withEvents(last), '2027-02-03'), true)
  assert.equal(hasEventsToCome(withEvents(last), '2027-02-04'), false)
  assert.equal(hasEventsToCome(withEvents(), '2027-02-01'), false)
})
