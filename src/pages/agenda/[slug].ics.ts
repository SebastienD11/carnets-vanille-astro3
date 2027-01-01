// One calendar file per event, for "Ajouter à mon calendrier". A real file: iPhones open it straight in Calendar.
import type { APIRoute } from 'astro'
import { calendarFile } from '../../lib/agenda/calendarFile'
import type { AgendaEvent } from '../../lib/agenda/data'
import { getAgenda } from '../../lib/agenda/source'

export async function getStaticPaths() {
  const { events, updatedAt } = await getAgenda()
  return events.map((event) => ({ params: { slug: event.slug }, props: { event, updatedAt } }))
}

export const GET: APIRoute<{ event: AgendaEvent; updatedAt: string }> = ({ props }) =>
  new Response(calendarFile(props.event, props.updatedAt), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } })
