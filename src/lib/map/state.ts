// What the map's address says, and the address for what the map shows.
// No imports, so Node can run the unit tests without a build.
export type State = {
  /** A kind of place, or "evenements". Empty for all the places. */
  type: string
  /** The open place. */
  lieu: string
  q: string
  /** "2027-02", for the events. */
  mois: string
  /** One event, from the calendar's "Voir sur la carte". */
  sortie: string
  /** The small map of an article leads to its own places. */
  article: string
}
type Checks = Partial<Record<keyof State, (value: string) => boolean>>
const NAMES = ['type', 'article', 'q', 'mois', 'sortie', 'lieu'] as const

/** Something unknown, from an old link for example, is left out. */
export function readState(search: string, known: Checks): State {
  const asked = new URLSearchParams(search)
  const value = (name: keyof State) => {
    const text = (asked.get(name) ?? '').slice(0, 80)
    return text && (known[name]?.(text) ?? true) ? text : ''
  }
  return { type: value('type'), lieu: value('lieu'), q: value('q'), mois: value('mois'), sortie: value('sortie'), article: value('article') }
}

export function writeState(state: State): string {
  const params = new URLSearchParams()
  for (const name of NAMES) if (state[name].trim()) params.set(name, state[name].trim())
  const text = params.toString()
  return text ? `?${text}` : ''
}
