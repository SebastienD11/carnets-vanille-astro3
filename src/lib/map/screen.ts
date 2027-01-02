// The map on the screen: Leaflet moves it, canvas.ts draws it, layout.ts says what fits. Loaded after the page.
import { DivIcon, LatLngBounds, Map as LeafletMap, Marker, Point } from 'leaflet/dist/leaflet-src.esm.js'
import type { Say } from '../../i18n/fill.ts'
import { parisDay } from '../agenda/dates.ts'
import type { ListedEvent, ListedPlace } from './app.ts'
import { CanvasTiles } from './canvas.ts'
import { arrange, arrangeEvents, datesOf, isCut, labelOf, type Box, type EventMark, type Label, type Spot } from './layout.ts'
import { distance } from './places.ts'
import { TOWNS } from './towns.ts'

type Position = { lat: number; lon: number }
type Shown = { places: ListedPlace[]; events: ListedEvent[]; open: ListedPlace | null; /** The event the address names. */ event: string }
type Calls = { lang: string; say: Say; open: (id: string) => void; tell: (text: string) => void; ready: () => void; failed: (error: unknown) => void }

/** What the map shows first: the walled town and the beach. */
const START = new LatLngBounds([48.6447, -2.0335], [48.6555, -2.0125])
/** The widest view: the coast and the towns behind it. */
const LIMITS = new LatLngBounds([48.22, -2.9], [48.97, -1.0])
/** How far the map itself can go: more, because the list covers a part of it. */
const PAN_LIMITS = new LatLngBounds([47.85, -3.6], [49.2, -0.6])
const CLOSE = 16.5
/** From here on, small icons get their names too. */
const NAMES_FROM = 16.5

export type MapScreen = ReturnType<typeof makeScreen>

export function makeScreen(root: HTMLElement, places: ListedPlace[], calls: Calls) {
  const one = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const stage = one('.mp-stage')
  const panel = one('.mp-panel')
  const holder = one('[data-map]')
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const isSheet = () => matchMedia('(max-width: 1023px)').matches

  const map = new LeafletMap(holder, {
    zoomControl: false,
    attributionControl: false,
    // The page keeps scrolling when the pointer is over the map: see `wheel` below.
    scrollWheelZoom: false,
    zoomSnap: 0.5,
    zoomDelta: 1,
    maxZoom: 18.5,
    maxBounds: PAN_LIMITS,
    maxBoundsViscosity: 1,
    zoomAnimation: !calm.matches,
    markerZoomAnimation: !calm.matches,
    fadeAnimation: !calm.matches
  })
  let ready = false
  map.whenReady(() => (ready = true))
  const setLimits = () => map.setMinZoom(Math.ceil(map.getBoundsZoom(LIMITS, true) * 2) / 2)
  setLimits()

  // ---- The drawing ----

  const tiles = new CanvasTiles()
  let [drawn, missed] = [0, 0]
  tiles.on('tileload', () => {
    drawn++
    calls.ready()
  })
  tiles.on('tileerror', (event) => {
    missed++
    if (drawn === 0 && missed === 1) calls.failed((event as { error?: unknown }).error)
  })
  tiles.addTo(map)
  new MutationObserver(() => tiles.redraw()).observe(document.documentElement, { attributeFilter: ['class'] })

  // ---- What is on it ----

  const mark = (position: Position, html: string, className: string) => {
    const marker = new Marker([position.lat, position.lon], {
      icon: new DivIcon({ className: `mp-pin ${className}`, iconSize: [0, 0], html }),
      keyboard: false
    })
    return marker
  }
  const write = (element: HTMLElement | null | undefined, text: string) => element && (element.textContent = text)
  const iconOf = (type: string) => root.querySelector(`[data-filter="${type}"] svg`)?.outerHTML ?? ''

  // Measured with the page's own font: a name must never touch its neighbour.
  const pen = document.createElement('canvas').getContext('2d')!
  const widthOf = (text: string, size: number) => {
    pen.font = `800 ${size}px ${getComputedStyle(root).fontFamily}`
    return pen.measureText(text).width
  }

  const pins = new Map(
    places.map((place) => {
      const marker = mark(place, `<span class="mp-dot mp-${place.type}">${iconOf(place.type)}</span><span class="mp-pin-name"></span>`, 'mp-pin-place')
      marker.on('add', () => write(marker.getElement()?.querySelector<HTMLElement>('.mp-pin-name'), place.name))
      marker.on('click', () => {
        calls.open(place.id)
        // Only when the card would hide it: a pin that was pressed is already in view.
        keepInView(place)
      })
      return [place.id, { place, marker, width: 0 }] as [string, { place: ListedPlace; marker: Marker; width: number }]
    })
  )
  // Two places at the same address stand side by side once the map is close enough to see streets.
  const aside = new Map<string, number>()
  for (const [index, place] of places.entries()) {
    const same = places.slice(0, index).filter((other) => distance(place, other) < 4).length
    if (same > 0) aside.set(place.id, same * 38)
  }

  const towns = TOWNS.map((town) => {
    const name = 'key' in town ? calls.say(town.key) : town.name
    return { town, name, marker: mark(town, `<span class="mp-town${town.sea ? ' mp-sea' : ''}">${name}</span>`, 'mp-pin-town'), width: 0 }
  })
  let labels: Marker[] = []
  let current: Shown = { places: [], events: [], open: null, event: '' }
  let pointed: string | null = null

  function draw() {
    const zoom = map.getZoom()
    const at = (position: Position) => map.project([position.lat, position.lon], zoom)
    const today = parisDay(new Date())
    const wanted = new Set(current.places)
    if (current.open) wanted.add(current.open)
    const marks = places
      .filter((place) => wanted.has(place))
      .map((place) => {
        const pin = pins.get(place.id)!
        pin.width ||= widthOf(place.name, 13) + 6
        const { x, y } = at(place)
        return { id: place.id, x: x + (zoom >= CLOSE ? (aside.get(place.id) ?? 0) : 0), y, hasPhoto: !!place.photo, nameWidth: pin.width }
      })
    const label = current.open ? labelOf(current.open.name, (text) => widthOf(text, 15), Math.min(260, stage.clientWidth - 24)) : undefined
    const covers = covered()
    const spots = arrange(marks, current.open?.id ?? null, zoom >= NAMES_FROM, label, covers)
    for (const { place, marker } of pins.values()) setPin(place, marker, spots.get(place.id) ?? { level: 'hidden', name: null }, zoom, label)

    for (const label of labels) label.remove()
    const dated: EventMark[] = current.events.flatMap(({ id, start, end, position }) => (position ? [{ id, start, end, ...position, ...pointAt(at(position)) }] : []))
    const arranged = arrangeEvents(dated, (events) => datesOf(events, today, calls.lang, calls.say), (text) => widthOf(text, 15) + 36, covers)
    labels = arranged.map(({ events, text, dx, dy, x, y }) => {
      const moved = dx !== 0 || dy !== 0
      const label = mark(events[0], `${moved ? '<span class="mp-spot"></span>' : ''}<span class="mp-date" style="translate:calc(-50% + ${dx}px) calc(-50% + ${dy}px)"></span>`, 'mp-pin-date')
      label.on('add', () => {
        write(label.getElement()?.querySelector<HTMLElement>('.mp-date'), text)
        label.getElement()!.dataset.ids = events.map(({ id }) => id).join(' ')
        label.getElement()!.toggleAttribute('data-chosen', events.some(({ id }) => id === current.event))
      })
      label.on('click', () => {
        const apart = events.some((event) => Math.hypot(event.x - x, event.y - y) > 4)
        // Several places under one label: closer, they come apart.
        if (apart && map.getZoom() < 15) fit(events, 15.5, true, 90)
        else location.assign(current.events.find(({ id }) => id === events[0].id)!.href)
      })
      return label.addTo(map)
    })

    // Names of towns and of the sea go where nothing else is.
    const taken = [
      ...marks.flatMap(({ id, x, y }) => {
        const level = spots.get(id)?.level ?? 'hidden'
        const half = { open: 45, photo: 52, icon: 19, dot: 8, hidden: 0 }[level]
        return half ? [{ left: x - half, right: x + half, top: y - (level === 'open' ? 62 : half), bottom: y + half }] : []
      }),
      ...arranged.map(({ x, y, dx, dy, width }) => ({ left: x + dx - width / 2, right: x + dx + width / 2, top: y + dy - 19, bottom: y + dy + 19 }))
    ]
    for (const { town, name, marker, width } of towns) {
      let shift: number | undefined
      if (zoom >= town.from && zoom <= town.to) {
        const { x, y } = at(town)
        const half = (width || widthOf(name, town.sea ? 19 : 16)) / 2 + 4
        shift = [0, 26, -26, 44, -44].find((dy) => {
          const box = { left: x - half, right: x + half, top: y + dy - 12, bottom: y + dy + 12 }
          if (isCut(box, { x, y: y + dy }, covers)) return false
          if (taken.some((other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom)) return false
          taken.push(box)
          return true
        })
      }
      if (shift === undefined) marker.remove()
      else {
        marker.addTo(map)
        marker.getElement()!.style.setProperty('--dy', `${shift}px`)
      }
    }
    setPointed()
  }
  const pointAt = ({ x, y }: Point) => ({ x, y })

  function setPin(place: ListedPlace, marker: Marker, { level, name, shift = 0 }: Spot, zoom: number, label?: Label) {
    if (level === 'hidden') {
      marker.remove()
      return
    }
    marker.addTo(map)
    marker.setZIndexOffset({ open: 20_000, photo: 4000, icon: 2000, dot: 0 }[level])
    const element = marker.getElement()!
    element.dataset.id = place.id
    element.dataset.level = level
    element.dataset.name = name ?? ''
    element.style.setProperty('--aside', `${zoom >= CLOSE ? (aside.get(place.id) ?? 0) : 0}px`)
    if (level === 'open') {
      element.style.setProperty('--shift', `${shift}px`)
      element.style.setProperty('--label', `${label!.width}px`)
    }
    const circle = element.querySelector('.mp-dot')!
    // The same small file as in the list, asked for only when it shows.
    if (level === 'photo' && !circle.querySelector('img')) {
      const photo = document.createElement('img')
      photo.alt = ''
      photo.draggable = false
      photo.src = place.photo!.currentSrc || place.photo!.src
      circle.append(photo)
    }
  }

  function setPointed() {
    for (const element of holder.querySelectorAll<HTMLElement>('.mp-pin')) {
      const ids = element.dataset.id ?? element.dataset.ids ?? ''
      element.toggleAttribute('data-pointed', !!pointed && ids.split(' ').includes(pointed))
    }
  }

  // ---- Moving it ----

  /** What stands over the map, and what is past its edges, in the same points as the marks. */
  function covered(): Box[] {
    const [stageBox, corner] = [stage.getBoundingClientRect(), map.getPixelBounds().min!]
    const [x, y] = [corner.x - stageBox.left, corner.y - stageBox.top]
    const over = [...(isSheet() ? [] : [panel]), ...stage.querySelectorAll('.mp-chip, .mp-tool, .mp-credit')].map((element) => element.getBoundingClientRect())
    const { clientWidth: width, clientHeight: height } = stage
    const far = 1e5
    const bottom = corner.y + (isSheet() ? height + parseFloat(getComputedStyle(panel).marginTop) : height)
    return [
      ...over.map((box) => ({ left: x + box.left, right: x + box.right, top: y + box.top, bottom: y + box.bottom })),
      { left: corner.x - far, right: corner.x + far, top: bottom, bottom: bottom + far },
      { left: corner.x - far, right: corner.x + far, top: corner.y - far, bottom: corner.y },
      { left: corner.x - far, right: corner.x, top: corner.y - far, bottom: corner.y + far },
      { left: corner.x + width, right: corner.x + width + far, top: corner.y - far, bottom: corner.y + far }
    ]
  }

  /** The part of the map that nothing covers, in points from its top left corner. */
  function free() {
    const [box, chips, side] = [stage, one('.mp-filters'), panel].map((element) => element.getBoundingClientRect())
    const top = chips.bottom - box.top + 12
    if (isSheet()) {
      // Where the sheet rests, even when the page has been scrolled.
      const rest = stage.clientHeight + parseFloat(getComputedStyle(panel).marginTop)
      return { left: 12, top, right: box.width - 12, bottom: Math.max(top + 80, rest) }
    }
    return { left: side.right - box.left + 20, top, right: box.width - 84, bottom: box.height - 24 }
  }

  const still = { animate: false }
  /** Puts a place in the middle of what is free. */
  function center(position: Position, zoom: number, animate = true) {
    const { left, top, right, bottom } = free()
    const size = map.getSize()
    const target = map.project([position.lat, position.lon], zoom).subtract([(left + right) / 2 - size.x / 2, (top + bottom) / 2 + 14 - size.y / 2])
    map.setView(map.unproject(target, zoom), zoom, animate && !calm.matches ? {} : still)
  }

  /** `side` is the room that what stands on each place needs beside it. */
  function fit(positions: Position[], maxZoom: number, animate = true, side = 40) {
    if (positions.length === 0) return
    const { left, top, right, bottom } = free()
    const size = map.getSize()
    const bounds = new LatLngBounds(positions.map(({ lat, lon }) => [lat, lon] as [number, number]))
    map.fitBounds(bounds, {
      paddingTopLeft: [left + side, top + 30],
      // On phones, the button and the credit are at the bottom.
      paddingBottomRight: [size.x - right + side, size.y - bottom + (isSheet() ? 64 : 30)],
      maxZoom,
      ...(animate && !calm.matches ? {} : still)
    })
  }

  const inFree = (position: Position, margin: number) => {
    const { x, y } = map.latLngToContainerPoint([position.lat, position.lon])
    const { left, top, right, bottom } = free()
    return x > left + margin && x < right - margin && y > top + margin && y < bottom - margin / 2
  }

  function keepInView(place: Position) {
    if (!inFree(place, 50)) center(place, map.getZoom())
  }

  /** From the list: goes to the place, closer when the map is far. */
  function lookAt(place: ListedPlace | null) {
    if (!place) return
    const zoom = map.getZoom()
    if (zoom >= 15 && inFree(place, 60)) return
    center(place, zoom >= 15 ? zoom : CLOSE)
  }

  /** After a filter or a search: stays where it is when there is enough to see. */
  function frame(first = false) {
    if (first) {
      const corners = [START.getSouthWest(), START.getNorthEast()].map(({ lat, lng }) => ({ lat, lon: lng }))
      fit(corners, CLOSE, false)
    }
    const { events } = current
    const placed = events.flatMap(({ position }) => position ?? [])
    const chosen = events.find(({ id }) => id === current.event)?.position
    if (chosen) return center(chosen, 15.5, !first)
    if (events.length > 0) return fit(placed, 14.5, !first, isSheet() ? 68 : 90)
    // The places of an article are always shown from as close as they can be.
    if (root.querySelector('[data-article]:not([hidden])')) return fit(current.places, CLOSE, !first)
    const near = current.places.filter((place) => inFree(place, 0))
    // One hidden behind another does not count: closer, they come apart.
    const shown = near.filter(({ id }) => map.hasLayer(pins.get(id)!.marker))
    if (shown.length < Math.min(current.places.length, 3)) fit(near.length >= 3 ? near : current.places, CLOSE, !first)
  }

  // Names go to the side that has room.
  map.on('moveend', draw)
  map.on('resize', () => {
    setLimits()
    if (ready) draw()
  })

  // Ctrl or ⌘ with the wheel zooms, and so does a pinch on a trackpad. The wheel alone scrolls the page.
  let [turned, told] = [0, false]
  holder.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        turned -= event.deltaY * (event.deltaMode === 1 ? 20 : 1)
        const steps = Math.trunc(turned / 40)
        if (steps === 0) return
        turned -= steps * 40
        map.setZoomAround(map.mouseEventToContainerPoint(event), map.getZoom() + Math.sign(steps) * Math.min(Math.abs(steps), 2) * 0.5)
      } else if (!told) {
        told = true
        calls.tell(calls.say('map.screen.wheel', { key: /Mac/.test(navigator.userAgent) ? '⌘' : 'Ctrl' }))
      }
    },
    { passive: false }
  )

  holder.setAttribute('role', 'region')
  holder.setAttribute('aria-label', calls.say('map.screen.region'))
  // The list beside the map says the same, in words.
  map.getPane('mapPane')!.setAttribute('aria-hidden', 'true')
  // Names are measured with the page's font, which may arrive after the map.
  document.fonts?.ready.then(() => {
    for (const pin of pins.values()) pin.width = 0
    if (ready) draw()
  })

  let me: Marker | null = null
  return {
    show(next: Shown) {
      current = next
      if (ready) draw()
    },
    point(id: string | null) {
      pointed = id
      setPointed()
    },
    covers: ({ lat, lon }: Position) => LIMITS.contains([lat, lon]),
    standAt(position: Position) {
      me?.remove()
      me = mark(position, '<span class="mp-me"></span>', 'mp-pin-me').setZIndexOffset(25_000).addTo(map)
      center(position, Math.max(map.getZoom(), 15.5))
    },
    zoomBy(steps: number) {
      const { left, top, right, bottom } = free()
      map.setZoomAround(new Point((left + right) / 2, (top + bottom) / 2), map.getZoom() + steps)
    },
    lookAt,
    frame
  }
}
