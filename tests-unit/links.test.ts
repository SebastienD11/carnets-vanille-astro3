// Unit tests for the links to WordPress content by id. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linkSite, type Library, type WpRef } from '../src/lib/links.ts'
import { getSite, type Site } from '../src/lib/site.ts'

// Every WordPress id in a site's data.
function refsIn(value: unknown, refs: WpRef[] = []): WpRef[] {
  if (value && typeof value === 'object') {
    if ('id' in value && 'type' in value) refs.push(value as WpRef)
    else Object.values(value).forEach((child) => refsIn(child, refs))
  }
  return refs
}

// A WordPress that holds everything the site links to, under made-up slugs.
function libraryFor(site: Site, lang: string): Library {
  const library: any = { lang, postsById: new Map(), pagesById: new Map(), categoriesById: new Map() }
  const maps: any = { post: library.postsById, page: library.pagesById, category: library.categoriesById }
  for (const { type, id } of refsIn(site)) maps[type].set(id, { id, slug: `${type}-${id}`, status: 'publish' })
  return library
}

const fr = getSite('fr')
const en = getSite('en')
const cancale = fr.coast.places[0].to

test('every link is built from the current slug, in both languages', () => {
  const french = linkSite(fr, libraryFor(fr, 'fr'))
  const english = linkSite(en, libraryFor(en, 'en'))
  assert.deepEqual([...french.problems, ...english.problems], [])
  assert.equal(french.site.coast.places[0].href, `/post-${cancale.id}/`)
  assert.equal(english.site.menu.town.links[0].href, `/en/post-${refsIn(en.menu.town.links[0])[0].id}/`)
  assert.equal(french.site.legal[1].href, 'mailto:sarah@carnetsvanille.com')
})

test('a new slug in WordPress changes the link everywhere, with the same id', () => {
  const library = libraryFor(fr, 'fr')
  library.postsById.get(cancale.id)!.slug = 'cancale-autrement'
  const { site, problems } = linkSite(fr, library)
  assert.deepEqual(problems, [])
  assert.equal(site.coast.places[0].href, '/cancale-autrement/')
  assert.equal(site.menu.coast.places.find((place) => place.label === 'Cancale')?.href, '/cancale-autrement/')
})

test('a missing id is reported with the name of each card', () => {
  const library = libraryFor(fr, 'fr')
  library.postsById.delete(cancale.id)
  const { problems } = linkSite(fr, library)
  assert.ok(problems.length >= 2)
  assert.match(problems[0], /La Côte d'Émeraude.*"Cancale": WordPress post 6337 does not exist in French/)
})

test('a draft page and an id from the other language are reported', () => {
  const library = libraryFor(fr, 'fr')
  library.pagesById.get(fr.ebook!.to.id)!.status = 'draft'
  assert.ok(linkSite(fr, library).problems.some((line) => /^Ebook button: .*not published \(draft\)/.test(line)))

  const wrong = { ...en, coast: { ...en.coast, to: cancale } }
  const { problems } = linkSite(wrong, libraryFor(en, 'en'), libraryFor(fr, 'fr'))
  assert.match(problems.join(), /"The Emerald Coast": WordPress post 6337 is in French, not in English/)
})

test('a post and a category can share an id', () => {
  const library = libraryFor(fr, 'fr')
  library.categoriesById.set(cancale.id, { id: cancale.id, slug: 'une-categorie' } as any)
  assert.equal(linkSite(fr, library).site.coast.places[0].href, `/post-${cancale.id}/`)
})

test('the events tile opens the calendar in each language, with the photo of the French article', () => {
  const french = linkSite(fr, libraryFor(fr, 'fr')).site.tiles.find((tile) => tile.label === 'Les événements')!
  assert.equal(french.href, '/agenda/')
  assert.equal(french.post?.id, 10600)
  const { site, problems } = linkSite(en, libraryFor({ ...en, tiles: [] }, 'en'), undefined, libraryFor(fr, 'fr'))
  assert.deepEqual(problems.filter((line) => line.includes('Events')), [])
  const english = site.tiles.find((tile) => tile.label === 'Events')!
  assert.equal(english.href, '/en/events/')
  assert.equal(english.post?.id, 10600)
  assert.ok(site.tiles.every(({ href }) => href.startsWith('/en/')))
  // Without its article, the tile would have no photo.
  assert.ok(linkSite(en, libraryFor(en, 'en'), undefined, libraryFor({ ...fr, tiles: [], more: [] }, 'fr')).problems.every((line) => line.includes('10600')))
})
