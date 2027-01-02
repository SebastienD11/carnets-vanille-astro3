// WordPress makes the main sitemap and does not know the calendar and the map. Both are named in public/robots.txt.
import type { APIRoute } from 'astro'
import { AGENDA_URL } from '../lib/agenda/schema'
import { getAgenda } from '../lib/agenda/source'
import { MAP_URL } from '../lib/map/page'
import { getPlaceList, hasMap } from '../lib/map/source'

export const GET: APIRoute = async () => {
  const pages = [[AGENDA_URL, (await getAgenda()).updatedAt]]
  if (await hasMap()) pages.push([MAP_URL, (await getPlaceList()).updatedAt])
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([url, updatedAt]) => `  <url><loc>${url}</loc><lastmod>${updatedAt}</lastmod></url>`).join('\n')}
</urlset>
`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
  )
}
