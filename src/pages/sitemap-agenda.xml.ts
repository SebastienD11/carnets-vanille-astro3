// WordPress makes the main sitemap and does not know the calendar and the map. Both are named in public/robots.txt.
import type { APIRoute } from 'astro'
import { AGENDA_PATHS } from '../lib/agenda/path'
import { getAgenda } from '../lib/agenda/source'
import { alternatesOf } from '../lib/content'
import { MAP_PATHS } from '../lib/map/path'
import { getPlaceList, hasMap } from '../lib/map/source'

export const GET: APIRoute = async () => {
  const pages = [{ paths: AGENDA_PATHS, updatedAt: (await getAgenda()).updatedAt }]
  if (await hasMap()) pages.push({ paths: MAP_PATHS, updatedAt: (await getPlaceList()).updatedAt })
  const urls = pages.flatMap(({ paths, updatedAt }) => {
    const alternates = alternatesOf(paths)
    const links = alternates.map(({ hrefLang, href }) => `<xhtml:link rel="alternate" hreflang="${hrefLang}" href="${href}"/>`).join('')
    return alternates.map(({ href }) => `  <url><loc>${href}</loc><lastmod>${updatedAt}</lastmod>${links}</url>`)
  })
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
  )
}
