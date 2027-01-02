// The map's own tiles: the coast from Cap Fréhel to the Mont-Saint-Michel, made once from OpenStreetMap by
// scripts/generate-map-tiles.mjs and served with the site. One file per tile, compressed with gzip.
//
// Inside: for each kind of shape, its number, how many lines it has, then each line as a number of points and
// the steps from point to point. Every number is a varint, steps are zigzag-coded.
// No runtime imports, so the browser, the build and the unit tests share it.

/** In the order they are painted. Roads come last, buildings over them. */
export const KINDS = ['town', 'grass', 'wood', 'sand', 'rock', 'ocean', 'water', 'stream', 'pier', 'path', 'street', 'road', 'building'] as const
export type Kind = (typeof KINDS)[number]
export type Tile = { extent: number; shapes: Partial<Record<Kind, number[][]>> }

/** Where there are tiles, as west, south, east, north. Wide views need more around the coast. */
export const COVER: { maxZoom: number; box: [number, number, number, number] }[] = [
  { maxZoom: 9, box: [-3.9, 47.7, 0, 49.5] },
  { maxZoom: 11, box: [-2.95, 48.2, -0.95, 49.0] },
  { maxZoom: 14, box: [-2.45, 48.42, -1.42, 48.76] }
]
export const MIN_TILE_ZOOM = 7
export const MAX_TILE_ZOOM = 14

const column = (lon: number, zoom: number) => Math.floor(((lon + 180) / 360) * 2 ** zoom)
const row = (lat: number, zoom: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** zoom)

/** The first and last columns and rows that exist at a zoom. */
export function covered(zoom: number) {
  const [west, south, east, north] = COVER.find(({ maxZoom }) => zoom <= maxZoom)!.box
  return { left: column(west, zoom), right: column(east, zoom), top: row(north, zoom), bottom: row(south, zoom) }
}

export function hasTile(zoom: number, x: number, y: number) {
  if (zoom < MIN_TILE_ZOOM || zoom > MAX_TILE_ZOOM) return false
  const { left, right, top, bottom } = covered(zoom)
  return x >= left && x <= right && y >= top && y <= bottom
}

/** The most detailed tile that holds this one: past the edge of the detailed tiles, a wider one is enlarged. */
export function tileFor(zoom: number, x: number, y: number) {
  for (let z = zoom; z >= MIN_TILE_ZOOM; z--) {
    const [column, line] = [x >> (zoom - z), y >> (zoom - z)]
    if (hasTile(z, column, line)) return { zoom: z, x: column, y: line }
  }
  return null
}

export function encodeTile({ extent, shapes }: Tile): Uint8Array {
  const bytes: number[] = []
  const write = (value: number) => {
    while (value > 127) {
      bytes.push((value & 127) | 128)
      value >>>= 7
    }
    bytes.push(value)
  }
  write(extent)
  KINDS.forEach((kind, number) => {
    const lines = shapes[kind]
    if (!lines?.length) return
    write(number)
    write(lines.length)
    for (const line of lines) {
      write(line.length / 2)
      let [x, y] = [0, 0]
      for (let i = 0; i < line.length; i += 2) {
        const [dx, dy] = [line[i] - x, line[i + 1] - y]
        write((dx << 1) ^ (dx >> 31))
        write((dy << 1) ^ (dy >> 31))
        ;[x, y] = [line[i], line[i + 1]]
      }
    }
  })
  return Uint8Array.from(bytes)
}

export function decodeTile(bytes: Uint8Array): Tile {
  let at = 0
  const read = () => {
    let value = 0
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++]
      value |= (byte & 127) << shift
      if (byte < 128) return value >>> 0
    }
  }
  const step = () => {
    const value = read()
    return (value >>> 1) ^ -(value & 1)
  }
  const tile: Tile = { extent: read(), shapes: {} }
  while (at < bytes.length) {
    const kind = KINDS[read()]
    const lines: number[][] = []
    for (let left = read(); left > 0; left--) {
      const line: number[] = []
      let [x, y] = [0, 0]
      for (let points = read(); points > 0; points--) line.push((x += step()), (y += step()))
      lines.push(line)
    }
    tile.shapes[kind] = lines
  }
  return tile
}
