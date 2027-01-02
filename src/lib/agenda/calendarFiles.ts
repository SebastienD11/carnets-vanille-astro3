// One calendar file per event, for "Ajouter à mon calendrier". A real file: iPhones open it straight in Calendar.
// The pages beside each calendar make them, in their own language.
import type { APIRoute } from 'astro'
import { calendarFile } from './calendarFile'
import { getCalendar } from './calendar'
import type { AgendaEvent } from './data'

export async function calendarFilePaths(lang: string) {
  const { events, updatedAt } = (await getCalendar(lang)).agenda
  return events.map((event) => ({ params: { slug: event.slug }, props: { event, updatedAt, lang } }))
}

export const sendCalendarFile: APIRoute<{ event: AgendaEvent; updatedAt: string; lang: string }> = ({ props }) =>
  new Response(calendarFile(props.event, props.updatedAt, props.lang), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } })
