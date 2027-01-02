// Makes the tiles of the map (public/tuiles/<version>/) from a public OpenStreetMap build by Protomaps.
// Run it once a year or so, when the streets have changed:
//
//   npm install --no-save pmtiles @mapbox/vector-tile pbf
//   node scripts/generate-map-tiles.mjs 20270101
//
// The date is a day of the last week, see https://maps.protomaps.com/builds. It becomes the folder's name:
// write it in TILES_VERSION (src/lib/map/style.ts), then delete the old folder.
// Data: © OpenStreetMap contributors, ODbL. What is left out here (names, shops, numbers) keeps the files small.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { PMTiles } from 'pmtiles'
import { covered, encodeTile, MAX_TILE_ZOOM, MIN_TILE_ZOOM } from '../src/lib/map/tile.ts'

const day = process.argv[2]
if (!/^\d{8}$/.test(day ?? '')) throw new Error('Give the day of the build: node scripts/generate-map-tiles.mjs 20270101')
const source = new PMTiles(`https://build.protomaps.com/${day}.pmtiles`)

const TOWN = ['residential', 'commercial', 'industrial', 'retail', 'railway', 'school', 'college', 'university', 'hospital', 'pedestrian', 'military', 'aerodrome']
const GRASS = ['park', 'grass', 'garden', 'golf_course', 'pitch', 'playground', 'village_green', 'cemetery', 'recreation_ground', 'grassland', 'wetland', 'scrub', 'heath', 'zoo']
const WOOD = ['wood', 'forest']
const SMALL_ROADS = ['path', 'other']

function kindOf(layer, { kind, kind_detail: detail }, type, zoom) {
  if (layer === 'landuse') {
    if (TOWN.includes(kind)) return 'town'
    if (GRASS.includes(kind)) return 'grass'
    if (WOOD.includes(kind)) return 'wood'
    if (kind === 'beach' || kind === 'sand') return 'sand'
    if (kind === 'bare_rock') return 'rock'
    return kind === 'pier' || kind === 'dam' ? (type === 3 ? 'rock' : 'pier') : null
  }
  if (layer === 'water') {
    if (type === 3) return kind === 'ocean' ? 'ocean' : ['bay', 'strait', 'fjord', 'reef'].includes(kind) ? null : 'water'
    return type === 2 && zoom >= 11 ? 'stream' : null
  }
  if (layer === 'buildings') return zoom >= 13 && kind === 'building' ? 'building' : null
  if (layer === 'roads') {
    if (['ferry', 'rail', 'aeroway', 'aerialway'].includes(kind)) return null
    if (detail === 'pier') return 'pier'
    if (kind === 'highway' || kind === 'major_road') return zoom < 11 && !['motorway', 'trunk', 'primary'].includes(detail) ? null : 'road'
    if (zoom < 12) return null
    return kind === 'minor_road' || detail === 'living_street' || detail === 'pedestrian' ? 'street' : zoom >= 13 && SMALL_ROADS.includes(kind) ? 'path' : null
  }
  return null
}

const AREAS = ['town', 'grass', 'wood', 'sand', 'rock', 'ocean', 'water', 'building']
const area = (line) => {
  let sum = 0
  for (let i = 0; i < line.length; i += 2) {
    const [x, y, nextX, nextY] = [line[i], line[i + 1], line[(i + 2) % line.length], line[(i + 3) % line.length]]
    sum += x * nextY - nextX * y
  }
  return Math.abs(sum / 2)
}

/** Leaves out the points that move a line by less than `limit` (Douglas-Peucker). */
function simpler(line, limit) {
  const keep = new Set([0, line.length - 2])
  const todo = [[0, line.length - 2]]
  while (todo.length > 0) {
    const [from, to] = todo.pop()
    const [dx, dy] = [line[to] - line[from], line[to + 1] - line[from + 1]]
    const length = Math.hypot(dx, dy)
    let [farthest, most] = [0, limit]
    for (let i = from + 2; i < to; i += 2) {
      const [x, y] = [line[i] - line[from], line[i + 1] - line[from + 1]]
      const away = length ? Math.abs(x * dy - y * dx) / length : Math.hypot(x, y)
      if (away > most) [farthest, most] = [i, away]
    }
    if (farthest) {
      keep.add(farthest)
      todo.push([from, farthest], [farthest, to])
    }
  }
  return line.filter((_, i) => keep.has(i - (i % 2)))
}

let [files, bytes] = [0, 0]
async function make(zoom, x, y) {
  const found = await source.getZxy(zoom, x, y)
  // Finer than one point of a good screen is never seen. Only the last zoom is enlarged.
  const extent = zoom === MAX_TILE_ZOOM ? 4096 : 1024
  // A tile is 512 points wide on the screen.
  const point = extent / 512
  const shapes = {}
  const layers = found ? new VectorTile(new PbfReader(new Uint8Array(found.data))).layers : {}
  for (const [name, layer] of Object.entries(layers)) {
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      const kind = kindOf(name, feature.properties, feature.type, zoom)
      if (!kind || feature.type === 1) continue
      for (const ring of feature.loadGeometry()) {
        let line = []
        for (const corner of ring) {
          const [px, py] = [Math.round((corner.x * extent) / layer.extent), Math.round((corner.y * extent) / layer.extent)]
          if (line.at(-2) !== px || line.at(-1) !== py) line.push(px, py)
        }
        line = simpler(line, zoom === MAX_TILE_ZOOM ? 1 : point / 3)
        if (AREAS.includes(kind)) {
          // The first point is not repeated at the end.
          if (line[0] === line.at(-2) && line[1] === line.at(-1)) line.splice(-2)
          if (line.length < 6 || area(line) < point ** 2 * (zoom < 11 ? 12 : 2)) continue
        } else if (line.length < 4) continue
        ;(shapes[kind] ??= []).push(line)
      }
    }
  }
  const file = `public/tuiles/${day}/${zoom}/${x}/${y}.bin`
  const data = gzipSync(encodeTile({ extent, shapes }), { level: 9 })
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
  files++
  bytes += data.length
}

const jobs = []
for (let zoom = MIN_TILE_ZOOM; zoom <= MAX_TILE_ZOOM; zoom++) {
  const { left, right, top, bottom } = covered(zoom)
  for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) jobs.push([zoom, x, y])
}
console.log(`${jobs.length} tiles`)
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let job = jobs.pop(); job; job = jobs.pop()) await make(...job)
}))
console.log(`${files} files, ${(bytes / 1e6).toFixed(1)} MB`)
