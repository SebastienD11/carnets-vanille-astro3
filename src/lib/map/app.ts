// The map page in the browser. The address says what is shown (?type, ?lieu, ?q, ?mois, ?article): everything a
// reader presses changes the address, then the page follows it. So refresh, back and sharing just work.
//
// The list is already in the page. Leaflet and the map's drawing come after it, and the list does not need them.
import { fill, type Say } from '../../i18n/fill.ts'
import { distance, wayTo } from './places.ts'
import { findPlaces, searchable } from './find.ts'
import type { MapScreen } from './screen.ts'
import { readState, writeState, type State } from './state.ts'

const root = document.querySelector<HTMLElement>('.mp')!
const one = <E extends HTMLElement>(selector: string, within: ParentNode = root) => within.querySelector<E>(selector)!
const all = <E extends HTMLElement>(selector: string, within: ParentNode = root) => [...within.querySelectorAll<E>(selector)]

const list = one('[data-places]')
const items = all('.mp-place')
const scroller = one('[data-scroll]')
const field = one<HTMLInputElement>('[data-search]')
/** The names of the articles, and the texts of ui.ts this script needs. */
const given: { titles: Record<string, string>; texts: Record<string, string> } = JSON.parse(one('[data-given]').textContent!)
const { titles } = given
const lang = document.documentElement.lang
const say: Say = (key, values) => fill(given.texts[key], values)
const filters = all('[data-filter]')
const months = all('[data-month-chip]')

const places = items.map((item, rank) => ({
  id: item.dataset.id!,
  item,
  rank,
  type: item.dataset.type!,
  name: one('.mp-name', item).textContent!.trim(),
  lat: Number(item.dataset.lat),
  lon: Number(item.dataset.lon),
  photo: item.querySelector<HTMLImageElement>('img.mp-thumb'),
  articles: item.dataset.articles!.split(' ')
}))
export type ListedPlace = (typeof places)[number]
const byId = new Map(places.map((place) => [place.id, place]))
const index = places.map(({ id, item, type }) => {
  const label = filters.find(({ dataset }) => dataset.filter === type)?.textContent ?? ''
  const text = ['.mp-name', '.mp-line', '.mp-card-body > p', '.mp-words p'].flatMap((selector) => all(selector, item).map((element) => element.textContent))
  return searchable(id, [label, ...text].join(' '), lang)
})

const events = all('.mp-event').map((item) => ({
  id: item.dataset.id!,
  item,
  start: item.dataset.start!,
  end: item.dataset.end!,
  month: item.dataset.month!,
  href: one<HTMLAnchorElement>('a', item).href,
  position: item.dataset.lat && item.dataset.lon ? { lat: Number(item.dataset.lat), lon: Number(item.dataset.lon) } : null
}))
export type ListedEvent = (typeof events)[number]

const known = {
  type: (value: string) => filters.some(({ dataset }) => dataset.filter === value),
  lieu: (value: string) => byId.has(value),
  article: (value: string) => value in titles,
  sortie: (value: string) => events.some(({ id, position }) => id === value && position),
  mois: (value: string) => months.some(({ dataset }) => dataset.monthChip === value)
}

/** The address of one event says all by itself: it is shown among those of its month. */
function read(): State {
  const asked = readState(location.search, known)
  const event = events.find(({ id }) => id === asked.sortie)
  return event ? { ...asked, type: 'evenements', mois: event.month } : asked
}
let state: State = read()
let here: { lat: number; lon: number } | null = null
let screen: MapScreen | null = null
/** Where the list was when a place was opened, to come back to it. */
let back = { list: 0, page: 0, from: null as HTMLElement | null }
const isSheet = () => matchMedia('(max-width: 1023px)').matches

// ---- What the address asks for ----

function shown(): ListedPlace[] {
  const found = findPlaces(index, state.q, lang)
  return places.filter(
    ({ id, type, articles }) => (!state.type || state.type === type) && (!state.article || articles.includes(state.article)) && (!found || found.has(id))
  )
}

const many = (count: number) => say(count === 0 ? 'map.screen.places.none' : count === 1 ? 'map.screen.place' : 'map.screen.places', { count })

function render(before: State | null) {
  const visible = shown()
  const isVisible = new Set(visible)
  root.toggleAttribute('data-open', !!state.lieu)
  if (state.type) root.dataset.type = state.type
  else delete root.dataset.type
  for (const chip of filters) chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.type))
  for (const place of places) {
    const isOpen = place.id === state.lieu
    place.item.hidden = !isVisible.has(place) && !isOpen
    place.item.toggleAttribute('data-current', isOpen)
    const details = place.item.firstElementChild as HTMLDetailsElement
    if (details.open !== isOpen) details.open = isOpen
    if (isOpen) fillNear(place)
  }
  if (document.activeElement !== field || !before) field.value = state.q

  const empty = one('[data-empty]')
  empty.hidden = visible.length > 0 || state.type === 'evenements'
  one('p', empty).textContent = state.q ? say('map.screen.empty.search', { query: state.q.trim() }) : say('map.screen.empty')
  one('[data-clear]', empty).textContent = say(state.type && state.q ? 'map.screen.everywhere' : 'map.screen.everything')

  const article = one('[data-article]')
  article.hidden = !state.article
  one('span', article).textContent = state.article ? say('map.screen.article', { count: many(visible.length), title: titles[state.article] }) : ''

  const month = state.mois || months[0]?.dataset.monthChip
  for (const chip of months) chip.setAttribute('aria-pressed', String(chip.dataset.monthChip === month))
  for (const event of events) {
    event.item.hidden = event.month !== month
    event.item.toggleAttribute('data-chosen', event.id === state.sortie)
  }
  const onMap = events.filter((event) => event.month === month)

  one('[data-count]').textContent = state.lieu
    ? ''
    : state.type === 'evenements'
      ? say(onMap.length > 1 ? 'map.screen.events' : 'map.screen.event', { count: onMap.length })
      : many(visible.length)

  screen?.show({ places: state.type === 'evenements' ? [] : visible, events: state.type === 'evenements' ? onMap : [], open: byId.get(state.lieu) ?? null, event: state.sortie })
}

/** The three nearest places of any kind, made from the list's own rows. */
function fillNear(place: ListedPlace) {
  const box = one('[data-near]', place.item)
  if (box.childElementCount > 0) return
  const near = places
    .filter((other) => other !== place)
    .map((other) => ({ other, metres: distance(place, other) }))
    .filter(({ metres }) => metres < 2500)
    .sort((a, b) => a.metres - b.metres)
    .slice(0, 3)
  if (near.length === 0) return
  const title = document.createElement('h3')
  title.className = 'mp-near-title'
  title.textContent = say('map.screen.close')
  const rows = document.createElement('ul')
  for (const { other, metres } of near) {
    const row = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'mp-near'
    button.dataset.place = other.id
    const thumb = one('.mp-thumb', other.item).cloneNode(true) as HTMLElement
    const text = one('.mp-text', other.item).cloneNode(true) as HTMLElement
    const name = document.createElement('strong')
    name.className = 'mp-name'
    name.textContent = other.name
    const title = one('h3', text)
    if (title.lang) name.lang = title.lang
    title.replaceWith(name)
    const parts = all('.cv-dots > *', text)
    parts.slice(1).forEach((part) => part.remove())
    parts[0].after(Object.assign(document.createElement('span'), { textContent: wayTo(metres, say) }))
    button.append(thumb, text)
    row.append(button)
    rows.append(row)
  }
  box.append(title, rows)
}

// ---- Going somewhere ----

function go(next: Partial<State>, { push = false } = {}) {
  const before = state
  state = { ...state, ...next }
  const url = location.pathname + writeState(state)
  if (push) history.pushState({ map: true }, '', url)
  else history.replaceState(history.state, '', url)
  render(before)
  return before
}

function openPlace(id: string, from: HTMLElement | null) {
  if (state.lieu === id) return
  if (!state.lieu) back = { list: scroller.scrollTop, page: scrollY, from }
  // From one place to the next, the back button still goes to the list.
  go({ lieu: id }, { push: !state.lieu })
  arrive()
}

/** The card starts at its top, with the map still in view on phones. */
function arrive() {
  scroller.scrollTop = 0
  if (isSheet()) scrollTo({ top: 0, behavior: 'instant' })
  one('.mp-title', byId.get(state.lieu)!.item).focus({ preventScroll: true })
}

function closePlace() {
  if (history.state?.map) history.back()
  else {
    go({ lieu: '' })
    comeBack()
  }
}

function comeBack() {
  scroller.scrollTop = back.list
  if (isSheet()) scrollTo({ top: back.page, behavior: 'instant' })
  back.from?.focus({ preventScroll: true })
}

addEventListener('popstate', () => {
  const before = state
  state = read()
  render(before)
  if (state.lieu) arrive()
  else if (before.lieu) comeBack()
  screen?.lookAt(state.lieu ? byId.get(state.lieu)! : null)
})

function toTop() {
  scroller.scrollTop = 0
  if (isSheet() && scrollY > 0) scrollTo({ top: 0, behavior: 'instant' })
}

root.addEventListener('click', (event) => {
  const target = event.target as HTMLElement
  const button = target.closest<HTMLElement>('button, summary')
  if (!button) return
  const { filter, monthChip, place, zoom } = button.dataset

  if (button.matches('.mp-place summary')) {
    event.preventDefault()
    const { id } = button.closest<HTMLElement>('.mp-place')!.dataset
    openPlace(id!, button)
    screen?.lookAt(byId.get(id!)!)
  } else if (place) {
    openPlace(place, null)
    screen?.lookAt(byId.get(place)!)
  } else if (filter !== undefined) {
    // Pressed again, a filter is taken off.
    go({ type: filter === state.type ? '' : filter, lieu: '', article: '', mois: '', sortie: '' })
    toTop()
    button.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
    screen?.frame()
  } else if (monthChip) {
    go({ mois: monthChip, sortie: '' })
    screen?.frame()
  } else if (zoom) screen?.zoomBy(Number(zoom))
  else if (button.matches('[data-back]')) closePlace()
  else if (button.matches('[data-all]')) {
    go({ article: '' })
    screen?.frame()
  } else if (button.matches('[data-clear]')) {
    go(state.type && state.q ? { type: '', article: '' } : { type: '', q: '', article: '' })
    field.value = state.q
    screen?.frame()
  } else if (button.matches('[data-locate]')) locate(button)
  else if (button.matches('[data-retry]')) start()
})

document.addEventListener('keydown', (event) => {
  // The menu and the site's search close with the same key.
  if (event.key === 'Escape' && state.lieu && !document.querySelector('dialog[open]')) closePlace()
})

let typing = 0
field.addEventListener('input', () => {
  go({ q: field.value })
  clearTimeout(typing)
  typing = window.setTimeout(() => screen?.frame(), 350)
})

// A row under the pointer shows where its place is.
for (const type of ['pointerover', 'focusin'] as const) {
  list.parentElement!.parentElement!.addEventListener(type, (event) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>('.mp-place, .mp-event, [data-place]')
    screen?.point(row?.dataset.place ?? row?.dataset.id ?? null)
  })
}
scroller.addEventListener('pointerleave', () => screen?.point(null))

// ---- Near me ----

const note = one('[data-note]')
let noteTimer = 0
function tell(text: string) {
  note.textContent = text
  clearTimeout(noteTimer)
  noteTimer = window.setTimeout(() => (note.textContent = ''), 5000)
}

function locate(button: HTMLElement) {
  if (!('geolocation' in navigator)) return tell(say('map.screen.noPosition'))
  button.setAttribute('aria-busy', 'true')
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      button.removeAttribute('aria-busy')
      const position = { lat: coords.latitude, lon: coords.longitude }
      if (!screen?.covers(position)) return tell(say('map.screen.outside'))
      here = position
      button.setAttribute('aria-pressed', 'true')
      sortByDistance()
      screen.standAt(position)
    },
    ({ code }) => {
      button.removeAttribute('aria-busy')
      tell(say(code === 1 ? 'map.screen.allow' : 'map.screen.noPosition'))
    },
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
  )
}

/** Your position stays in your browser: only the order of the list changes. */
function sortByDistance() {
  const sorted = [...places].sort((a, b) => distance(here!, a) - distance(here!, b))
  list.append(...sorted.map(({ item }) => item))
  for (const place of places) {
    const way = one('[data-way]', place.item)
    way.textContent = wayTo(distance(here!, place), say)
    way.hidden = false
    // In the place of the town, so every row keeps its height.
    ;(way.previousElementSibling as HTMLElement).hidden = true
  }
  one('[data-near-me]').hidden = false
  toTop()
}

// ---- The map itself ----

async function start() {
  const [wait, failed] = [one('[data-wait]'), one('[data-failed]')]
  wait.hidden = false
  failed.hidden = true
  const giveUp = (error: unknown) => {
    console.error(error)
    wait.hidden = true
    failed.hidden = false
  }
  try {
    const { makeScreen } = await import('./screen.ts')
    screen ??= makeScreen(root, places, {
      open: (id) => openPlace(id, null),
      lang,
      say,
      tell,
      ready: () => (wait.hidden = true),
      failed: giveUp
    })
    render(state)
    if (state.lieu) screen.lookAt(byId.get(state.lieu)!)
    else screen.frame(true)
  } catch (error) {
    giveUp(error)
  }
}

render(null)
if (state.type) filters.find(({ dataset }) => dataset.filter === state.type)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
// The row of the event the address names is in view in the panel. On phones the map stays in view instead.
if (state.sortie && !state.lieu) {
  const { item } = events.find(({ id }) => id === state.sortie)!
  scroller.scrollTop += item.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight / 2
}
start()
