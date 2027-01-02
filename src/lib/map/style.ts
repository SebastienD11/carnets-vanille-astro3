// How the map is drawn: its colours and the width of its lines. Used by the page's map (canvas.ts) and by the
// pictures of the small maps in the articles (picture.ts).
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import type { Kind } from './tile.ts'

/** The folder in public/tuiles. See scripts/generate-map-tiles.mjs. */
export const TILES_VERSION = '20270101'

export type Palette = Record<'land' | 'town' | 'grass' | 'wood' | 'sand' | 'rock' | 'water' | 'building' | 'wall' | 'road' | 'edge' | 'coast', string>

export const LIGHT: Palette = {
  land: '#fbf4e2',
  town: '#f7ecd2',
  grass: '#ddedc0',
  wood: '#cfe4ad',
  sand: '#ffe9a3',
  rock: '#f3e6c6',
  water: '#cbd5ff',
  building: '#efdfb8',
  wall: '#dcc894',
  road: '#ffffff',
  edge: '#e9dab4',
  coast: '#1c1917'
}

export const DARK: Palette = {
  land: '#2b2724',
  town: '#322d28',
  grass: '#2f3a26',
  wood: '#2a3622',
  sand: '#574b2b',
  rock: '#3b352e',
  water: '#1f2747',
  building: '#453d34',
  wall: '#574d41',
  road: '#5d544a',
  edge: '#25211e',
  coast: '#a8a29e'
}

type Color = keyof Palette
export type Layer = { kind: Kind; fill?: Color; stroke?: Color; width: number }

/** Widths by zoom. Between two of them, a line grows faster and faster, as the map itself does. */
function grow(zoom: number, ...stops: number[]) {
  if (zoom <= stops[0]) return stops[1]
  for (let i = 2; i < stops.length; i += 2) {
    if (zoom > stops[i]) continue
    const [from, low, to, high] = stops.slice(i - 2, i + 2)
    return low + ((high - low) * (1.6 ** (zoom - from) - 1)) / (1.6 ** (to - from) - 1)
  }
  return stops.at(-1)!
}

/** What to draw at a zoom, from the bottom to the top. Zooms are those of 512-point tiles. */
export function layersAt(zoom: number): Layer[] {
  const all: (Layer | false)[] = [
    { kind: 'town', fill: 'town', width: 0 },
    { kind: 'grass', fill: 'grass', width: 0 },
    { kind: 'wood', fill: 'wood', width: 0 },
    { kind: 'sand', fill: 'sand', width: 0 },
    { kind: 'rock', fill: 'rock', width: 0 },
    { kind: 'ocean', fill: 'water', stroke: 'coast', width: zoom < 12.6 ? 1 : 1.5 },
    { kind: 'water', fill: 'water', width: 0 },
    { kind: 'stream', stroke: 'water', width: zoom < 12.6 ? 1 : 2 },
    { kind: 'pier', stroke: 'edge', width: grow(zoom, 12, 1, 17, 10) },
    zoom >= 13.4 && { kind: 'path', stroke: 'road', width: grow(zoom, 13, 0.6, 17, 4) },
    zoom >= 12.4 && { kind: 'street', stroke: 'edge', width: grow(zoom, 12, 0.8, 14, 3, 17, 17) },
    { kind: 'road', stroke: 'edge', width: grow(zoom, 8, 1.2, 12, 3.4, 14, 7, 17, 26) },
    zoom >= 12.4 && { kind: 'street', stroke: 'road', width: grow(zoom, 12, 0.5, 14, 2, 17, 14) },
    { kind: 'road', stroke: 'road', width: grow(zoom, 8, 0.8, 12, 2.4, 14, 5.4, 17, 22) },
    zoom >= 13.4 && { kind: 'building', fill: 'building', stroke: 'wall', width: 0.6 }
  ]
  return all.filter((layer) => layer !== false)
}
