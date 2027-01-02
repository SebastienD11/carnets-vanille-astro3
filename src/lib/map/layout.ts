// What fits on the map: which places get their photo, which a small icon or a dot, and where the names go so
// that nothing overlaps. Everything is in points on the screen.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import type { Say } from '../../i18n/fill.ts'
import { dayAndShortMonth, dayNumber, monthOf } from '../agenda/dates.ts'

export type Box = { left: number; top: number; right: number; bottom: number }
const overlap = (a: Box, b: Box, gap = 0) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap

export type Level = 'open' | 'photo' | 'icon' | 'dot' | 'hidden'
export type Side = 'below' | 'right' | 'left' | 'above'
export type Mark = { id: string; x: number; y: number; hasPhoto: boolean; nameWidth: number }
export type Spot = { level: Level; name: Side | null }

/** Half the width of each kind of mark, its outline included. The size itself is in styles/map.css. */
export const RADIUS = { open: 25, photo: 29, icon: 17, dot: 7 }
/** The open place stands on a point: its circle is this much higher than the place itself. */
export const OPEN_LIFT = 31
/** Photos are for a few places, far from each other. */
const PHOTO_SPACING = 150
const NAME_HEIGHT = 20

const nameBox = ({ x, y, nameWidth }: Mark, radius: number, side: Side): Box => {
  if (side === 'below' || side === 'above') {
    const top = side === 'below' ? y + radius + 2 : y - radius - 2 - NAME_HEIGHT
    return { left: x - nameWidth / 2, right: x + nameWidth / 2, top, bottom: top + NAME_HEIGHT }
  }
  const left = side === 'right' ? x + radius + 4 : x - radius - 4 - nameWidth
  return { left, right: left + nameWidth, top: y - NAME_HEIGHT / 2, bottom: y + NAME_HEIGHT / 2 }
}

/** The name of the open place, a pill beside its circle. Its padding and outline are in styles/map.css. */
const openName = ({ x, y, nameWidth }: Mark, side: 'left' | 'right'): Box => {
  const width = Math.min(220, nameWidth * 1.16 + 31)
  const left = side === 'right' ? x + RADIUS.open + 4 : x - RADIUS.open - 4 - width
  return { left, right: left + width, top: y - OPEN_LIFT - 17, bottom: y - OPEN_LIFT + 17 }
}

/** True when a part of `box` is under what stands over the map. Nobody sees what is under it with its own mark. */
export const isCut = (box: Box, { x, y }: { x: number; y: number }, covers: Box[]) =>
  covers.some((cover) => overlap(box, cover, 4) && !(x > cover.left && x < cover.right && y > cover.top && y < cover.bottom && box.left >= cover.left && box.right <= cover.right && box.top >= cover.top && box.bottom <= cover.bottom))

/** `marks` are in the order of the list, the best first. `names` also names the places that only have an icon.
 *  `covers` is what stands over the map: the panel, the buttons. */
export function arrange(marks: Mark[], open: string | null, names: boolean, openSide: 'left' | 'right' = 'right', covers: Box[] = []): Map<string, Spot> {
  const opened = marks.find(({ id }) => id === open)
  const pill = opened && openName(opened, openSide)
  const placed: { mark: Mark; level: Exclude<Level, 'hidden'>; x: number; y: number; radius: number }[] = []
  const free = (x: number, y: number, radius: number, gap: number) =>
    placed.every((other) => Math.hypot(other.x - x, other.y - y) >= other.radius + radius + gap) &&
    !(pill && overlap({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius }, pill, gap))

  // A photo takes the room of the places around it. With many on the map a few may wait for a closer view; when a
  // filter leaves only a handful, each of them shows.
  const spare = Math.floor(marks.length / 12)
  const hides = ({ x, y }: Mark) => marks.filter((other) => Math.hypot(other.x - x, other.y - y) < RADIUS.photo + RADIUS.dot + 1).length - 1

  for (const mark of [...marks].sort((a, b) => Number(b.id === open) - Number(a.id === open))) {
    const { x, y } = mark
    if (mark.id === open) {
      placed.push({ mark, level: 'open', x, y: y - OPEN_LIFT, radius: RADIUS.open })
      continue
    }
    const nearPhoto = placed.some((other) => other.level === 'photo' && Math.hypot(other.x - x, other.y - y) < PHOTO_SPACING)
    if (mark.hasPhoto && !open && !nearPhoto && hides(mark) <= spare && free(x, y, RADIUS.photo, 4)) placed.push({ mark, level: 'photo', x, y, radius: RADIUS.photo })
    else if (free(x, y, RADIUS.icon, 3)) placed.push({ mark, level: 'icon', x, y, radius: RADIUS.icon })
    else if (free(x, y, RADIUS.dot, 1)) placed.push({ mark, level: 'dot', x, y, radius: RADIUS.dot })
  }

  const circles = placed.map(({ x, y, radius }) => ({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius }))
  const written: Box[] = pill ? [pill] : []
  const spots = new Map<string, Spot>(marks.map(({ id }) => [id, { level: 'hidden', name: null }]))
  placed.forEach(({ mark, level, radius }, index) => {
    const spot: Spot = { level, name: level === 'open' ? openSide : null }
    const sides: Side[] = level === 'photo' ? ['below', 'above', 'right', 'left'] : level === 'icon' && names ? ['right', 'left', 'below', 'above'] : []
    for (const side of sides) {
      const box = nameBox(mark, radius, side)
      if (circles.some((circle, other) => other !== index && overlap(box, circle, 1)) || written.some((other) => overlap(box, other, 3)) || isCut(box, mark, covers)) continue
      spot.name = side
      written.push(box)
      break
    }
    spots.set(mark.id, spot)
  })
  return spots
}

// ---- Events ----

export type DatedEvent = { id: string; start: string; end: string }
export type EventMark = DatedEvent & { x: number; y: number; lat: number; lon: number }
export type EventLabel = { events: EventMark[]; text: string; x: number; y: number; dx: number; dy: number; width: number }

/** "17 janv.", "Du 6 au 12 janv.", "9, 24 et 29 janv.", "5 dates dès le 9 janv." */
export function datesOf(events: DatedEvent[], today: string, lang: string, say: Say): string {
  const short = (day: string) => dayAndShortMonth(day, lang)
  if (events.length === 1) {
    const [{ start, end }] = events
    if (start === end) return short(start)
    if (start < today) return say('map.screen.dates.until', { day: short(end) })
    return monthOf(start) === monthOf(end) ? say('map.screen.dates.between', { from: dayNumber(start, lang), to: short(end) }) : say('map.screen.dates.from', { day: short(start) })
  }
  const days = [...new Set(events.map(({ start }) => (start < today ? today : start)))].sort()
  const last = days.at(-1)!
  if (days.length === 1) return short(last)
  if (days.length > 3 || monthOf(days[0]) !== monthOf(last)) return say('map.screen.dates.many', { count: days.length, day: short(days[0]) })
  return say('map.screen.dates.and', { days: days.slice(0, -1).map((day) => dayNumber(day, lang)).join(', '), last: short(last) })
}

const LABEL_HEIGHT = 34
/** Each label stands on its place when it can, or beside it, also when the panel would cut it. Those that still
 *  touch share one label. `textOf` writes the dates of one label. */
export function arrangeEvents(events: EventMark[], textOf: (events: DatedEvent[]) => string, widthOf: (text: string) => number, covers: Box[] = []): EventLabel[] {
  const groups: EventMark[][] = []
  for (const event of [...events].sort((a, b) => a.start.localeCompare(b.start))) {
    const same = groups.find(([first]) => Math.hypot(first.x - event.x, first.y - event.y) < 4)
    if (same) same.push(event)
    else groups.push([event])
  }
  for (;;) {
    const labels: EventLabel[] = []
    const boxes: Box[] = []
    let crowded: EventMark[] | null = null
    for (const group of groups) {
      const [{ x, y }] = group
      const text = textOf(group)
      const width = widthOf(text)
      const [side, up] = [width / 2 + 10, LABEL_HEIGHT / 2 + 10]
      const boxAt = ([dx, dy]: number[]) => ({ left: x + dx - width / 2, right: x + dx + width / 2, top: y + dy - LABEL_HEIGHT / 2, bottom: y + dy + LABEL_HEIGHT / 2 })
      const free = [[0, 0], [0, -up], [0, up], [side, 0], [-side, 0], [side, -up], [-side, -up], [side, up], [-side, up]].filter((spot) => !boxes.some((other) => overlap(boxAt(spot), other, 4)))
      const spot = free.find((spot) => !isCut(boxAt(spot), group[0], covers)) ?? free[0]
      if (!spot) {
        crowded = group
        break
      }
      boxes.push(boxAt(spot))
      labels.push({ events: group, text, x, y, dx: spot[0], dy: spot[1], width })
    }
    if (!crowded) return labels
    const [from] = crowded
    const nearest = groups.filter((group) => group !== crowded).reduce((best, group) => (Math.hypot(group[0].x - from.x, group[0].y - from.y) < Math.hypot(best[0].x - from.x, best[0].y - from.y) ? group : best))
    nearest.push(...crowded)
    nearest.sort((a, b) => a.start.localeCompare(b.start))
    groups.splice(groups.indexOf(crowded), 1)
  }
}
