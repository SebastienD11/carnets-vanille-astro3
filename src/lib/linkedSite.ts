// The site's data with its links ready to use. Use getSite() instead when no link is needed.
import { linkSite } from './links'
import { MAP_PATH } from './map/path'
import { hasMap } from './map/source'
import { getSite, type LinkedSite } from './site'
import { getSnapshot } from './wordpress'

/** The map has no address when there are too few places for it: it is only named here. See docs/CARTE.md. */
function withMapLinks(site: LinkedSite): LinkedSite {
  const [visit, ...others] = site.footer
  const { town } = site.menu
  const link = { label: 'La carte', href: MAP_PATH }
  return {
    ...site,
    menu: { ...site.menu, town: { ...town, links: [...town.links, link] } },
    footer: [{ ...visit, links: [...visit.links, { ...link, label: 'La carte de mes adresses' }] }, ...others]
  }
}

/** Fails the build when a card points to content that is missing, unpublished or in the other language. */
export async function getLinkedSite(lang: string): Promise<LinkedSite> {
  const data = getSite(lang)
  const library = await getSnapshot(lang)
  const { site, problems } = linkSite(data, library)
  if (problems.length === 0) return lang === 'fr' && (await hasMap()) ? withMapLinks(site) : site

  const other = await getSnapshot(lang === 'en' ? 'fr' : 'en')
  const details = linkSite(data, library, other).problems
  throw new Error(`Broken links in src/lib/site.ts (${lang}):\n${details.map((line) => `- ${line}`).join('\n')}`)
}
