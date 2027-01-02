// Draws the map's own tiles in the page, on canvases that Leaflet moves and zooms.
import { GridLayer, type Coords, type DoneCallback } from 'leaflet/dist/leaflet-src.esm.js'
import { TILE } from './project.ts'
import { DARK, layersAt, LIGHT, TILES_VERSION } from './style.ts'
import { decodeTile, KINDS, MAX_TILE_ZOOM, tileFor, type Kind } from './tile.ts'

type Drawn = { extent: number; paths: Map<Kind, Path2D> }
const LINES: Kind[] = ['stream', 'pier', 'path', 'street', 'road']

async function load(path: string): Promise<Drawn> {
  const response = await fetch(path)
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const { extent, shapes } = decodeTile(new Uint8Array(bytes))
  const paths = new Map<Kind, Path2D>()
  for (const kind of KINDS) {
    if (!shapes[kind]) continue
    const path = new Path2D()
    for (const line of shapes[kind]) {
      path.moveTo(line[0], line[1])
      for (let i = 2; i < line.length; i += 2) path.lineTo(line[i], line[i + 1])
      if (!LINES.includes(kind)) path.closePath()
    }
    paths.set(kind, path)
  }
  return { extent, paths }
}

const kept = new Map<string, Promise<Drawn>>()
function tile(zoom: number, x: number, y: number) {
  const path = `/tuiles/${TILES_VERSION}/${zoom}/${x}/${y}.bin`
  let found = kept.get(path)
  if (!found) {
    found = load(path)
    // One that failed is asked for again the next time.
    found.catch(() => kept.delete(path))
    kept.set(path, found)
  }
  return found
}

/** Each canvas goes this much past its square, so no thin line shows between two of them at half zooms. */
const EDGE = 1

export const isDark = () => document.documentElement.classList.contains('dark')

export const CanvasTiles = GridLayer.extend({
  options: { tileSize: TILE, updateWhenIdle: false, updateWhenZooming: false, keepBuffer: 2 },

  createTile({ x, y, z }: Coords, done: DoneCallback) {
    const canvas = document.createElement('canvas')
    const sharp = Math.min(Math.max(devicePixelRatio, 1), 2)
    canvas.width = canvas.height = (TILE + EDGE) * sharp
    const colors = isDark() ? DARK : LIGHT
    // Leaflet counts its zooms with squares of 256 points.
    const zoom = z - 1
    const source = tileFor(Math.min(zoom, MAX_TILE_ZOOM), x >> Math.max(0, zoom - MAX_TILE_ZOOM), y >> Math.max(0, zoom - MAX_TILE_ZOOM))
    const pen = canvas.getContext('2d')
    if (!source || !pen) {
      setTimeout(() => done(undefined, canvas))
      return canvas
    }
    tile(source.zoom, source.x, source.y).then(
      ({ extent, paths }) => {
        // The part of the tile this canvas shows, when the tile is enlarged.
        const times = 2 ** (zoom - source.zoom)
        const scale = (TILE * times) / extent
        pen.fillStyle = colors.land
        pen.fillRect(0, 0, canvas.width, canvas.height)
        pen.setTransform(sharp * scale, 0, 0, sharp * scale, -(x - source.x * times) * TILE * sharp, -(y - source.y * times) * TILE * sharp)
        pen.lineJoin = pen.lineCap = 'round'
        for (const { kind, fill, stroke, width } of layersAt(zoom)) {
          const path = paths.get(kind)
          if (!path) continue
          if (fill) {
            pen.fillStyle = colors[fill]
            pen.fill(path)
          }
          if (stroke) {
            pen.strokeStyle = colors[stroke]
            pen.lineWidth = width / scale
            pen.stroke(path)
          }
        }
        done(undefined, canvas)
      },
      (error) => done(error, canvas)
    )
    return canvas
  },

  _initTile(element: HTMLElement) {
    // @ts-expect-error Leaflet gives its classes' own methods through the prototype.
    GridLayer.prototype._initTile.call(this, element)
    element.style.width = element.style.height = `${TILE + EDGE}px`
  }
}) as unknown as new () => GridLayer
