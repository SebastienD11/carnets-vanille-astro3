// The names written on the map itself. `from` and `to` are the zooms between which each one shows, as Leaflet
// counts them. The sea is written in Sarah's serif. A name that changes with the language is a key of ui.ts.
import type { Key } from '../../i18n/fill.ts'

export type Town = ({ name: string } | { key: Key }) & { lat: number; lon: number; from: number; to: number; sea?: boolean }
export const TOWNS: Town[] = [
  { name: 'Saint-Malo', lat: 48.6405, lon: -1.998, from: 9, to: 14.4 },
  { name: 'Dinard', lat: 48.629, lon: -2.064, from: 10.5, to: 15 },
  { name: 'Cancale', lat: 48.677, lon: -1.858, from: 9, to: 15 },
  { name: 'Dinan', lat: 48.4535, lon: -2.049, from: 9, to: 14.5 },
  { name: 'Dol-de-Bretagne', lat: 48.5485, lon: -1.7505, from: 9.5, to: 14.5 },
  { name: 'Saint-Suliac', lat: 48.5705, lon: -1.9705, from: 11, to: 15 },
  { name: 'Le Mont-Saint-Michel', lat: 48.627, lon: -1.511, from: 9, to: 14 },
  { name: 'Saint-Cast-le-Guildo', lat: 48.63, lon: -2.257, from: 10.5, to: 14 },
  { name: 'Cap Fréhel', lat: 48.682, lon: -2.318, from: 9, to: 12 },
  { name: 'Saint-Coulomb', lat: 48.6745, lon: -1.911, from: 11.5, to: 14.5 },
  { name: 'Saint-Servan', lat: 48.6305, lon: -2.012, from: 14, to: 16 },
  { key: 'map.screen.town.port', lat: 48.6462, lon: -2.0135, from: 14.5, to: 17 },
  { key: 'map.screen.town.sea', lat: 48.6568, lon: -2.0325, from: 14, to: 16, sea: true },
  { key: 'map.screen.town.sea', lat: 48.695, lon: -2.1, from: 9, to: 13.9, sea: true },
  { key: 'map.screen.town.bay', lat: 48.665, lon: -1.69, from: 9.5, to: 13, sea: true }
]
