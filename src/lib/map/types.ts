// The filters of the map, in their order. What fills a day comes first, then the events, then what is practical.
import type { Key } from '../../i18n/fill.ts'
import type { PlaceType } from './places.ts'

type TypeIcon = 'utensils' | 'landmark' | 'waves' | 'child' | 'bag' | 'bed' | 'parking' | 'ticket'
export type Filter = { type: PlaceType | 'evenements'; label: Key; icon: TypeIcon }

export const FILTERS: Filter[] = [
  { type: 'manger', label: 'map.filter.manger', icon: 'utensils' },
  { type: 'voir', label: 'map.filter.voir', icon: 'landmark' },
  { type: 'plage', label: 'map.filter.plage', icon: 'waves' },
  { type: 'enfants', label: 'map.filter.enfants', icon: 'child' },
  { type: 'boutique', label: 'map.filter.boutique', icon: 'bag' },
  { type: 'evenements', label: 'map.filter.evenements', icon: 'ticket' },
  { type: 'dormir', label: 'map.filter.dormir', icon: 'bed' },
  { type: 'garer', label: 'map.filter.garer', icon: 'parking' }
]
export const filterOf = (type: string) => FILTERS.find((filter) => filter.type === type)!
