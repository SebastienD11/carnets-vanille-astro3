import { POSTS_PER_PAGE } from '../constant'
import { getSnapshot } from './wordpress/snapshot'

export type Uri = {
  params: {
    uri: string
  }
}

// Same paths as before: tag and category pagination comes from WordPress's `count`.
const pagedUris = (base: string, count: number): Uri[] => {
  const uris: Uri[] = [{ params: { uri: base } }]
  for (let page = Math.ceil(count / POSTS_PER_PAGE); page > 1; page--) {
    uris.push({ params: { uri: `${base}/page/${page}` } })
  }
  return uris
}

// Every path `[...uri].astro` has to generate for a language: pages, posts, tags, categories.
export async function getAllUris(lang: string = 'fr'): Promise<Uri[]> {
  const snapshot = await getSnapshot(lang)
  return [
    ...snapshot.pages.map((page) => ({ params: { uri: page.slug } })),
    ...snapshot.posts.map((post) => ({ params: { uri: post.slug } })),
    ...snapshot.tags.flatMap((tag) => pagedUris(`tag/${tag.slug}`, tag.count)),
    ...snapshot.categories.flatMap((category) => pagedUris(category.slug, category.count))
  ]
}
