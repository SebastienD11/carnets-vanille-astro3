// Positions on the map drawn flat (the projection every web map uses). No imports: shared by the build, the
// unit tests and the small maps.
/** Tiles are this wide, in points, at their own zoom. */
export const TILE = 512

/** Where a position is on the whole world drawn flat, in points, at a zoom. */
export function project(lat: number, lon: number, zoom: number) {
  const size = TILE * 2 ** zoom
  return { x: ((lon + 180) / 360) * size, y: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * size }
}
export function unproject(x: number, y: number, zoom: number) {
  const size = TILE * 2 ** zoom
  return { lon: (x / size) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI }
}
