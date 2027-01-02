// Draws a piece of the map as an SVG, for the small maps in the articles. Runs at build time only.
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { project, TILE } from './project.ts'
import { layersAt, TILES_VERSION, type Palette } from './style.ts'
import { decodeTile, MAX_TILE_ZOOM, tileFor, type Tile } from './tile.ts'

export type View = { lat: number; lon: number; zoom: number; width: number; height: number }

const read = new Map<string, Promise<Tile>>()
function load(zoom: number, x: number, y: number) {
  const path = `public/tuiles/${TILES_VERSION}/${zoom}/${x}/${y}.bin`
  if (!read.has(path)) read.set(path, readFile(path).then((data) => decodeTile(gunzipSync(data))))
  return read.get(path)!
}

export async function drawMap({ lat, lon, zoom, width, height }: View, colors: Palette): Promise<string> {
  const level = Math.min(Math.ceil(zoom - 0.3), MAX_TILE_ZOOM)
  const size = TILE * 2 ** (zoom - level)
  const center = project(lat, lon, zoom)
  const [left, top] = [center.x - width / 2, center.y - height / 2]
  const tiles: { at: [number, number]; tile: Tile }[] = []
  for (let x = Math.floor(left / size); x * size < left + width; x++) {
    for (let y = Math.floor(top / size); y * size < top + height; y++) {
      const found = tileFor(level, x, y)
      // Past the edge of the detailed tiles a wider one would be drawn several times: articles never go there.
      if (found?.zoom === level) tiles.push({ at: [x * size - left, y * size - top], tile: await load(level, x, y) })
    }
  }

  const round = (value: number) => Math.round(value * 10) / 10
  const clips = tiles.map(({ at: [x, y] }, i) => `<clipPath id="c${i}"><rect x="${round(x)}" y="${round(y)}" width="${round(size + 0.3)}" height="${round(size + 0.3)}"/></clipPath>`)
  const shapes = layersAt(zoom).map(({ kind, fill, stroke, width: line }) => {
    const paths = tiles.map(({ at: [x, y], tile }, i) => {
      const scale = size / tile.extent
      const d = (tile.shapes[kind] ?? [])
        .map((points) => {
          let path = ''
          for (let p = 0; p < points.length; p += 2) path += `${p === 0 ? 'M' : 'L'}${round(points[p] * scale + x)} ${round(points[p + 1] * scale + y)}`
          return fill ? `${path}Z` : path
        })
        .join('')
      return d && `<path clip-path="url(#c${i})" d="${d}"/>`
    })
    return `<g fill="${fill ? colors[fill] : 'none'}"${stroke ? ` stroke="${colors[stroke]}" stroke-width="${round(line)}" stroke-linejoin="round" stroke-linecap="round"` : ''}>${paths.join('')}</g>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${clips.join('')}</defs><rect width="100%" height="100%" fill="${colors.land}"/>${shapes.join('')}</svg>`
}
