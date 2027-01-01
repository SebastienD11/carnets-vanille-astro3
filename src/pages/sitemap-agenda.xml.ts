// WordPress makes the main sitemap and does not know this page. Both are named in public/robots.txt.
import type { APIRoute } from 'astro'
import { AGENDA_URL } from '../lib/agenda/schema'
import { getAgenda } from '../lib/agenda/source'

export const GET: APIRoute = async () => {
  const { updatedAt } = await getAgenda()
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${AGENDA_URL}</loc><lastmod>${updatedAt}</lastmod></url>
</urlset>
`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
  )
}
