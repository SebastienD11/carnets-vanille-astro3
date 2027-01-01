// The big festivals are the ones Sarah names in her article on the year's events, when they last a few days.
// Edito does not say which ones are big, and the names differ a little: "Le Nautique de Saint-Malo 2027" is
// "Du 16 au 19 avril 2026 : Salon Nautique de Saint-Malo" in the article. So every word that matters in the
// event's name has to be in one of the article's headings.
import type { AgendaEvent } from './data.ts'

const COMMON = new Set('le la les l un une des du de d a au aux et en sur pour festival salon fete grand grande annuel annuelle edition saint malo dinard cancale dinan'.split(' '))

const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !COMMON.has(word) && !/^\d+$/.test(word))

export function bigEventsIn(headings: string[]) {
  const named = headings.map((heading) => new Set(words(heading)))
  return (event: AgendaEvent) => {
    const wanted = words(event.name)
    return event.end > event.start && wanted.length > 0 && named.some((heading) => wanted.every((word) => heading.has(word)))
  }
}
