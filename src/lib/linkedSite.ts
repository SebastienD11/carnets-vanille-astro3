// The site's data with its links ready to use. Use getSite() instead when no link is needed.
import { linkSite } from './links'
import { getSite, type LinkedSite } from './site'
import { getSnapshot } from './wordpress'

/** Fails the build when a card points to content that is missing, unpublished or in the other language. */
export async function getLinkedSite(lang: string): Promise<LinkedSite> {
  const data = getSite(lang)
  const library = await getSnapshot(lang)
  const { site, problems } = linkSite(data, library)
  if (problems.length === 0) return site

  const other = await getSnapshot(lang === 'en' ? 'fr' : 'en')
  const details = linkSite(data, library, other).problems
  throw new Error(`Broken links in src/lib/site.ts (${lang}):\n${details.map((line) => `- ${line}`).join('\n')}`)
}
