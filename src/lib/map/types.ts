// The filters of the map, in their order. What fills a day comes first, then the events, then what is practical.
import type { PlaceType } from './places.ts'

type TypeIcon = 'utensils' | 'landmark' | 'waves' | 'child' | 'bag' | 'bed' | 'parking' | 'ticket'
export type Filter = { type: PlaceType | 'evenements'; label: string; icon: TypeIcon }

export const FILTERS: Filter[] = [
  { type: 'manger', label: 'Manger', icon: 'utensils' },
  { type: 'voir', label: 'Voir', icon: 'landmark' },
  { type: 'plage', label: 'Plages', icon: 'waves' },
  { type: 'enfants', label: 'Enfants', icon: 'child' },
  { type: 'boutique', label: 'Boutiques', icon: 'bag' },
  { type: 'evenements', label: 'Événements', icon: 'ticket' },
  { type: 'dormir', label: 'Dormir', icon: 'bed' },
  { type: 'garer', label: 'Se garer', icon: 'parking' }
]
export const filterOf = (type: string) => FILTERS.find((filter) => filter.type === type)!
