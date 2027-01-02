// The small map's picture and the numbers on it. There are two: one for phones, one for wider columns.
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import type { Box, Side } from './layout.ts'
import { project, unproject } from './project.ts'
import type { Place } from './places.ts'

/** `width` and `height` are the picture's shape. `least` is the narrowest the page ever shows it: numbers and
 *  names keep their size, so this is where they have the least room. */
export const FRAMES = {
  wide: { width: 760, height: 440, least: 560 },
  narrow: { width: 380, height: 352, least: 284 }
} as const
export type FrameName = keyof typeof FRAMES

const BADGE = 28
const MARGIN = { side: 30, top: 24, bottom: 40 }
/** Close enough to read the streets, far enough to see where they are. */
const CLOSEST = 15.2
const NAME_HEIGHT = 18

/** In percent of the picture. `dx` and `dy` are in points: how far a number was moved to leave room for another.
 *  `away` is the direction, in degrees, of a place too far to be on the picture: its number stands at the edge. */
export type Pin = { id: string; number: number; left: number; top: number; dx: number; dy: number; name: Side | null; away: number | null }
export type Frame = { lat: number; lon: number; zoom: number; pins: Pin[] }

/** Mulish 800 at 13px, a little wide on purpose: a name must never touch its neighbour. */
export const nameWidth = (name: string, size = 13) => name.length * size * 0.6 + 4

const touch = (a: Box, b: Box, gap: number) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap

/** A number further than this from its place says little. */
const FARTHEST = 24

/** The view that holds every place, or most of them when one or two far away would squeeze the others. */
export function frameFor(places: Pick<Place, 'id' | 'name' | 'lat' | 'lon'>[], name: FrameName): Frame {
  const flat = places.map(({ lat, lon }) => project(lat, lon, 0))
  const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
  const [x, y] = [middle(flat.map(({ x }) => x)), middle(flat.map(({ y }) => y))]
  const nearest = places.map((_, index) => index).sort((a, b) => Math.hypot(flat[a].x - x, flat[a].y - y) - Math.hypot(flat[b].x - x, flat[b].y - y))
  const moved = ({ pins }: Frame) => Math.max(...pins.filter(({ away }) => away === null).map(({ dx, dy }) => Math.hypot(dx, dy)))

  const whole = frameOn(places, nearest, name)
  if (moved(whole) <= FARTHEST) return whole
  let best = whole
  for (let count = places.length - 1; count >= Math.max(3, Math.ceil(places.length * 0.6)); count--) {
    const frame = frameOn(places, nearest.slice(0, count), name)
    if (moved(frame) < moved(best) - 4) best = frame
    if (moved(best) <= FARTHEST) break
  }
  return best
}

/** `inside` are the places the view is made for, by their index. */
function frameOn(places: Pick<Place, 'id' | 'name' | 'lat' | 'lon'>[], inside: number[], name: FrameName): Frame {
  const { width, height, least } = FRAMES[name]
  const scale = least / width
  const flat = places.map(({ lat, lon }) => project(lat, lon, 0))
  const [xs, ys] = [inside.map((index) => flat[index].x), inside.map((index) => flat[index].y)]
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const room = { x: least - 2 * MARGIN.side, y: height * scale - MARGIN.top - MARGIN.bottom }
  // The zoom at the narrowest width; the picture itself is drawn larger.
  const zoom = Math.min(Math.log2(room.x / Math.max(right - left, 1e-9)), Math.log2(room.y / Math.max(bottom - top, 1e-9)), CLOSEST)
  const size = 2 ** zoom
  const center = { x: ((left + right) / 2) * size, y: ((top + bottom) / 2) * size + (MARGIN.bottom - MARGIN.top) / 2 }
  const real = flat.map(({ x, y }) => ({ x: x * size - center.x + least / 2, y: y * size - center.y + (height * scale) / 2 }))
  const [halfX, halfY] = [least / 2 - BADGE / 2 - 12, (height * scale) / 2 - BADGE / 2 - 12]
  // From the middle towards the place, up to the edge.
  const at = real.map(({ x, y }, index) => {
    if (inside.includes(index)) return { x, y, away: null }
    const [dx, dy] = [x - least / 2, y - (height * scale) / 2]
    const reach = Math.min(1, halfX / Math.abs(dx), halfY / Math.abs(dy))
    return { x: least / 2 + dx * reach, y: (height * scale) / 2 + dy * reach, away: reach < 1 ? Math.round((Math.atan2(dy, dx) * 180) / Math.PI) : null }
  })

  // Numbers that touch push each other away, a little at a time.
  const spots = at.map((point) => ({ ...point }))
  for (let round = 0; round < 200; round++) {
    let moved = false
    spots.forEach((a, i) => {
      spots.slice(i + 1).forEach((b, j) => {
        const [dx, dy] = [b.x - a.x, b.y - a.y]
        const away = Math.hypot(dx, dy)
        if (away >= BADGE + 1) return
        moved = true
        // Two places at the same point go apart sideways.
        const angle = away > 0.01 ? Math.atan2(dy, dx) : j
        const push = (BADGE + 1.5 - away) / 2
        a.x -= Math.cos(angle) * push
        a.y -= Math.sin(angle) * push
        b.x += Math.cos(angle) * push
        b.y += Math.sin(angle) * push
      })
    })
    for (const spot of spots) {
      spot.x = Math.min(Math.max(spot.x, BADGE / 2 + 4), least - BADGE / 2 - 4)
      spot.y = Math.min(Math.max(spot.y, BADGE / 2 + 4), height * scale - BADGE / 2 - 4)
    }
    if (!moved) break
  }

  const badges = spots.map(({ x, y }) => ({ left: x - BADGE / 2, right: x + BADGE / 2, top: y - BADGE / 2, bottom: y + BADGE / 2 }))
  // The credit, at the bottom right.
  const written: Box[] = [{ left: least - 124, right: least, top: height * scale - 28, bottom: height * scale }]
  const pins = places.map((place, index): Pin => {
    const spot = spots[index]
    const long = nameWidth(place.name)
    const side = (['right', 'left'] as const).find((side) => {
      const from = side === 'right' ? spot.x + BADGE / 2 + 5 : spot.x - BADGE / 2 - 5 - long
      const box = { left: from, right: from + long, top: spot.y - NAME_HEIGHT / 2, bottom: spot.y + NAME_HEIGHT / 2 }
      if (box.left < 4 || box.right > least - 4) return false
      if (badges.some((badge, other) => other !== index && touch(box, badge, 2)) || written.some((other) => touch(box, other, 3))) return false
      written.push(box)
      return true
    })
    return {
      id: place.id,
      number: index + 1,
      left: (at[index].x / least) * 100,
      top: (at[index].y / (height * scale)) * 100,
      dx: Math.round(spot.x - at[index].x),
      dy: Math.round(spot.y - at[index].y),
      name: side ?? null,
      away: at[index].away
    }
  })
  const drawn = zoom - Math.log2(scale)
  return { ...unproject(center.x / scale, center.y / scale, drawn), zoom: drawn, pins }
}
