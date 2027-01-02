// Links to WordPress content, named by WordPress id. The address is read from WordPress at build
// time, so changing a slug there updates every link here.
//
// The type matters: categories are numbered apart from posts and pages, so 120 can be both.
// No runtime imports (types only), so Node can run the unit tests without a build.
import type { LinkedSite, LinkTo, NavLink, PlaceLink, Site } from './site.ts'
import type { Category, Page, Post } from './wordpress/types.ts'

export type WpRef = { type: 'post' | 'page' | 'category'; id: number }

export const post = (id: number): WpRef => ({ type: 'post', id })
export const page = (id: number): WpRef => ({ type: 'page', id })
export const category = (id: number): WpRef => ({ type: 'category', id })

/** The part of a language's snapshot that links need. */
export type Library = {
  lang: string
  postsById: Map<number, Post>
  pagesById: Map<number, Page>
  categoriesById: Map<number, Category>
}

const LANGUAGES: Record<string, string> = { fr: 'French', en: 'English' }

function find({ type, id }: WpRef, library: Library): Post | Page | Category | undefined {
  if (type === 'post') return library.postsById.get(id)
  if (type === 'page') return library.pagesById.get(id)
  return library.categoriesById.get(id)
}

/** Says why a link cannot be built, or null when it can. */
function problemWith(ref: WpRef, library: Library, other?: Library): string | null {
  const node = find(ref, library)
  // Review builds also load draft pages.
  if (node && 'status' in node && node.status !== 'publish') return `is not published (${node.status})`
  if (node) return null
  if (other && find(ref, other)) return `is in ${LANGUAGES[other.lang]}, not in ${LANGUAGES[library.lang]}`
  return `does not exist in ${LANGUAGES[library.lang]}, or is not published`
}

/**
 * Turns every WordPress id in a site's data into its current link. `problems` names each card that
 * points to nothing. `other` is the other language, only used to explain a problem. `source` is French, for the
 * tiles that take their photo there.
 */
export function linkSite(site: Site, library: Library, other?: Library, source = library): { site: LinkedSite; problems: string[] } {
  const problems: string[] = []
  const prefix = library.lang === 'en' ? '/en' : ''

  const hrefOf = (card: string, to: LinkTo) => {
    if (typeof to === 'string') return to
    const problem = problemWith(to, library, other)
    if (problem) problems.push(`${card}: WordPress ${to.type} ${to.id} ${problem}`)
    return `${prefix}/${find(to, library)?.slug}/`
  }
  const postOf = (to: LinkTo) => (typeof to !== 'string' && to.type === 'post' && library.postsById.get(to.id)) || null

  const link = (place: string, { to, ...item }: NavLink) => ({ ...item, href: hrefOf(`${place} "${item.label}"`, to) })
  const links = (place: string, items: NavLink[]) => items.map((item) => link(place, item))
  const places = <T extends PlaceLink>(place: string, items: T[]) =>
    items.map((item) => ({ ...item, href: hrefOf(`${place} "${item.label}"`, item.to), post: postOf(item.to) }))

  const { town, coast } = site.menu
  const linked: LinkedSite = {
    ...site,
    nav: links('Navigation', site.nav),
    tiles: site.tiles.map((tile) => {
      const card = `Home tile "${tile.label}"`
      if (!tile.inSource) {
        const href = hrefOf(card, tile.to)
        return { ...tile, href: tile.opens ?? href, post: postOf(tile.to) }
      }
      const problem = problemWith(tile.to, source)
      if (problem) problems.push(`${card}: WordPress ${tile.to.type} ${tile.to.id} ${problem}`)
      return { ...tile, href: tile.opens, post: source.postsById.get(tile.to.id) ?? null }
    }),
    coast: {
      ...site.coast,
      href: hrefOf(`Home block "${site.coast.title}"`, site.coast.to),
      post: postOf(site.coast.to),
      places: places(`Home block "${site.coast.title}", card`, site.coast.places)
    },
    nearby: places(`Home block "${site.coast.title}", last row, card`, site.nearby),
    menu: {
      town: { ...town, links: links('Menu', town.links), all: link('Menu', town.all) },
      coast: { ...coast, places: places('Menu, card', coast.places), all: link('Menu', coast.all) },
      more: links('Menu', site.menu.more)
    },
    more: links('Secondary link', site.more),
    footer: site.footer.map((column) => ({ ...column, links: links(`Footer "${column.title}", link`, column.links) })),
    legal: links('Footer link', site.legal),
    ebook: site.ebook && { ...site.ebook, href: hrefOf('Ebook button', site.ebook.to) },
    search: { ...site.search, guides: places('Search panel, guide', site.search.guides) }
  }
  site.landingHero.forEach((hero) => hrefOf(`Page photo "${hero.alt}"`, hero.to))
  return { site: linked, problems }
}
