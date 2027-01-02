// The search list of one language, written at build time and downloaded when the search panel opens.
import type { APIRoute } from 'astro'
import { buildSearchFile } from '../../lib/search/build'
import { getSearchSources } from '../../lib/search/sources'

export const getStaticPaths = () => [{ params: { lang: 'fr' } }, { params: { lang: 'en' } }]

export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as string
  return Response.json(buildSearchFile(await getSearchSources(lang), lang))
}
