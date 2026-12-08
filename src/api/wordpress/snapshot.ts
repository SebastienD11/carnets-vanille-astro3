// One snapshot of WordPress per language, fetched once at build time and shared by every page.
//
// The old code made several requests per prerendered page (the post, its comments, the list of
// posts, then each post of the list again), which is what took the nightly build past 10 minutes.
// Here a page render never touches the network: it reads from this snapshot, so a build costs
// about 40 requests in total.
//
// Every accessor in ../ returns copies. Templates mutate what they get (seo.astro rewrites the
// canonical of paginated pages), and with a shared snapshot that would leak into the next page.

import { requestStats, wpGetAll, yoastHead } from './client'
import type { Category } from '../category'
import type { Comment } from '../comment'
import type { Page } from '../page'
import type { Post } from '../post'
import type { Tag } from '../tag'
import type { Yoast } from '../yoast'

export type Snapshot = {
  lang: string
  /** Most recently modified first, which is the order every listing uses. */
  posts: Post[]
  pages: Page[]
  categories: Category[]
  tags: Tag[]
  home: Yoast
  commentsByPost: Map<number, Comment[]>
  postsById: Map<number, Post>
  postsBySlug: Map<string, Post>
  pagesBySlug: Map<string, Page>
  categoriesBySlug: Map<string, Category>
  tagsBySlug: Map<string, Tag>
}

// In `astro dev` the snapshot refreshes so WordPress edits show up. In a build it never does.
const DEV_TTL_MS = 5 * 60 * 1000

type CacheEntry = { at: number; value: Promise<Snapshot> }
const store = globalThis as unknown as { __cvSnapshots?: Map<string, CacheEntry> }
const cache = (store.__cvSnapshots ??= new Map())

// Replies are nested under their parent. A reply whose parent is not approved stays visible at
// the top level (the old code crashed the build on one).
function buildCommentTrees(comments: Comment[]) {
  const byId = new Map(comments.map((comment) => [comment.id, { ...comment }]))
  const trees = new Map<number, Comment[]>()
  for (const comment of byId.values()) {
    const parent = comment.parent ? byId.get(comment.parent) : undefined
    if (parent) {
      ;(parent.children ??= []).push(comment)
    } else {
      if (!trees.has(comment.post)) trees.set(comment.post, [])
      trees.get(comment.post)!.push(comment)
    }
  }
  return trees
}

// The old code fetched each post with `_embed=wp:term`, and templates read the post's terms from
// `_embedded['wp:term']` ([0] categories, [1] tags). Embedding in a list request is much slower
// on this server, so the same shape is rebuilt from the categories and tags already fetched.
function embedTerms(post: Post, categories: Map<number, Category>, tags: Map<number, Tag>): Post {
  return {
    ...post,
    _embedded: {
      'wp:term': [
        (post.categories ?? []).flatMap((id) => categories.get(id) ?? []),
        (post.tags ?? []).flatMap((id) => tags.get(id) ?? [])
      ]
    }
  }
}

type RawData = [Post[], Page[], Category[], Tag[], Comment[], Yoast]

// Dev only: restarting `astro dev` should not cost a long wait. Delete .astro/wp-*.json to force a refresh.
const DISK_TTL_MS = 60 * 60 * 1000

async function readDiskCache(lang: string): Promise<RawData | null> {
  if (!import.meta.env.DEV) return null
  try {
    const { readFile, stat } = await import('node:fs/promises')
    const path = `.astro/wp-${lang}.json`
    if (Date.now() - (await stat(path)).mtimeMs > DISK_TTL_MS) return null
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

async function writeDiskCache(lang: string, data: RawData) {
  if (!import.meta.env.DEV) return
  try {
    const { mkdir, writeFile } = await import('node:fs/promises')
    await mkdir('.astro', { recursive: true })
    await writeFile(`.astro/wp-${lang}.json`, JSON.stringify(data))
  } catch {
    // The cache is a convenience, never a reason to fail.
  }
}

async function fetchRaw(lang: string): Promise<RawData> {
  const isProduction = (import.meta.env.CUSTOM_ENV || 'development') === 'production'
  return Promise.all([
    // Full posts cost about 0.4s each on the server, and per_page=100 hits a 504. 20 is safe.
    wpGetAll<Post>(`/posts?lang=${lang}&orderby=modified&order=desc`, { perPage: 20 }),
    // Pages carry ACF fields that need the application password. Drafts only exist outside production.
    wpGetAll<Page>(
      `/pages?lang=${lang}&acf_format=standard${isProduction ? '' : '&status=publish,draft'}`,
      { auth: true }
    ),
    wpGetAll<Category>(`/categories?lang=${lang}`),
    wpGetAll<Tag>(`/tags?lang=${lang}`),
    // Deliberately anonymous: WordPress then returns approved comments only.
    wpGetAll<Comment>(`/comments?lang=${lang}`),
    yoastHead<Yoast>(`${import.meta.env.BLOG_URL}/`, lang)
  ])
}

async function loadSnapshot(lang: string): Promise<Snapshot> {
  const startedAt = Date.now()
  const requestsBefore = requestStats.count
  const cached = await readDiskCache(lang)
  const raw = cached ?? (await fetchRaw(lang))
  if (!cached) await writeDiskCache(lang, raw)
  const [rawPosts, pages, categories, tags, comments, home] = raw

  console.log(
    `[wordpress] ${lang}: ${rawPosts.length} posts, ${pages.length} pages, ${categories.length} categories, ` +
      `${tags.length} tags, ${comments.length} comments, ` +
      `${requestStats.count - requestsBefore} requests, ${((Date.now() - startedAt) / 1000).toFixed(1)}s`
  )

  const categoriesById = new Map(categories.map((category) => [category.id, category]))
  const tagsById = new Map(tags.map((tag) => [tag.id, tag]))
  const posts = rawPosts.map((post) => embedTerms(post, categoriesById, tagsById))

  return {
    lang,
    posts,
    pages,
    categories,
    tags,
    home,
    commentsByPost: buildCommentTrees(comments),
    postsById: new Map(posts.map((post) => [post.id, post])),
    postsBySlug: new Map(posts.map((post) => [post.slug, post])),
    pagesBySlug: new Map(pages.map((page) => [page.slug, page])),
    categoriesBySlug: new Map(categories.map((category) => [category.slug, category])),
    tagsBySlug: new Map(tags.map((tag) => [tag.slug, tag]))
  }
}

export function getSnapshot(lang: string): Promise<Snapshot> {
  const entry = cache.get(lang)
  if (entry && (!import.meta.env.DEV || Date.now() - entry.at < DEV_TTL_MS)) return entry.value

  const value = loadSnapshot(lang)
  // A failed load must not stay cached, or dev would keep failing until restarted.
  value.catch(() => cache.delete(lang))
  cache.set(lang, { at: Date.now(), value })
  return value
}

// Templates may mutate what they receive, so they always get their own copy.
export const copy = <T>(value: T): T => structuredClone(value)
