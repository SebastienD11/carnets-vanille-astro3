// What the search list holds: every published post and page of one language. Runs at build time only.
import { getImage } from 'astro:assets'
import { sayIn } from '../../i18n/say'
import { getCalendar } from '../agenda/calendar'
import { AGENDA_PATHS } from '../agenda/path'
import { decode } from 'html-entities'
import { MAP_PATHS } from '../map/path'
import { getPlacesIn } from '../map/source'
import { featuredPhoto, type Photo } from '../content'
import { getSite, type SearchTopic } from '../site'
import { getSnapshot, type Post } from '../wordpress'
import type { Snapshot } from '../wordpress/snapshot'
import type { SearchSource } from './build'

const toText = (html: string) =>
  decode(html.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

/** The same files as the "card" size in Photo.astro, so the build has no extra photo to make. */
async function photoFiles(photo: Photo | null) {
  if (!photo) return {}
  const widths = [...new Set([420, 840].map((width) => Math.min(width, photo.width)))]
  const width = Math.max(...widths)
  const height = Math.round((photo.height / photo.width) * width)
  const image = await getImage({ src: photo.src, width, height, widths, quality: 72 })
  const files = image.srcSet.values.map(({ url }) => url)
  return { thumb: files[0] ?? image.src, photo: files.at(-1) ?? image.src }
}

const fits = (topic: SearchTopic, post: Post) =>
  topic.posts?.some(({ id }) => id === post.id) ||
  topic.tags?.some((id) => post.tags?.includes(id)) ||
  topic.categories?.some((id) => post.categories?.includes(id))

export function topicOf(post: Post, topics: SearchTopic[], snapshot: Snapshot): string {
  const topic = topics.find((topic) => fits(topic, post))
  return topic?.label ?? decode(snapshot.categoriesById.get(post.categories?.[0])?.name ?? '')
}

/** The calendar is not in WordPress. It is found by the names of its events, and by the words below. */
async function calendar(lang: string): Promise<SearchSource> {
  const { agenda, original } = await getCalendar(lang)
  const { events } = agenda
  const say = sayIn(lang)
  return {
    title: say('agenda.name'),
    href: AGENDA_PATHS[lang],
    topic: say('agenda.search.topic'),
    ...(await photoFiles(original && featuredPhoto(original))),
    boost: 1.15,
    headings: events.map(({ name }) => name),
    labels: [say('agenda.search.topic'), say('agenda.search.words')],
    text: events.map(({ town, place, words }) => [town, place, words].filter(Boolean).join(' ')).join(' ')
  }
}

/** Nor is the map. Nothing when it has no page. */
async function placesMap(lang: string): Promise<SearchSource[]> {
  const { places } = await getPlacesIn(lang)
  const say = sayIn(lang)
  if (places.length === 0) return []
  return [
    {
      title: say('map.name'),
      href: MAP_PATHS[lang],
      topic: say('map.search.topic'),
      ...(await photoFiles(places.find(({ photo }) => photo)?.photo ?? null)),
      boost: 1,
      headings: places.map(({ name }) => name),
      labels: [say('map.search.words')],
      text: places.map(({ sub, town, address }) => [sub, town, address].filter(Boolean).join(' ')).join(' ')
    }
  ]
}

export async function getSearchSources(lang: string): Promise<SearchSource[]> {
  const snapshot = await getSnapshot(lang)
  const site = getSite(lang)
  const prefix = lang === 'en' ? '/en' : ''
  const { town, more } = site.menu
  const main = [...town.links, town.all, ...more, ...site.tiles, ...site.coast.places, ...site.nearby, { to: site.coast.to }].map(({ to }) => to)
  const isMain = (type: 'post' | 'page', id: number) => main.some((to) => typeof to !== 'string' && to.type === type && to.id === id)

  const posts = snapshot.posts
    .filter((post) => post.status === 'publish' && !post.content.protected)
    .map(async (post): Promise<SearchSource> => {
      const html = post.content.rendered
      const local = post.categories?.some((id) => site.search.homeCategories.includes(id))
      return {
        title: decode(post.title.rendered),
        href: `${prefix}/${post.slug}/`,
        topic: topicOf(post, site.search.topics, snapshot),
        ...(await photoFiles(featuredPhoto(post))),
        boost: isMain('post', post.id) ? 1.3 : local ? 1.15 : 1,
        headings: [...html.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/g)].map(([, heading]) => toText(heading)),
        labels: [
          topicOf(post, site.search.topics, snapshot),
          ...(post.categories ?? []).map((id) => decode(snapshot.categoriesById.get(id)?.name ?? '')),
          ...(post.tags ?? []).map((id) => decode(snapshot.tagsById.get(id)?.name ?? ''))
        ],
        text: toText(html)
      }
    })

  // Pages have no photo or text of their own in WordPress. Their title and description are enough.
  const pages = snapshot.pages
    .filter((page) => page.status === 'publish' && page.slug !== 'linktree')
    .map(
      (page): SearchSource => ({
        title: decode(page.title.rendered),
        href: `${prefix}/${page.slug}/`,
        topic: '',
        boost: isMain('page', page.id) ? 1.3 : 1,
        headings: [],
        labels: [],
        text: decode(page.yoast_head_json?.description ?? '')
      })
    )
  return [...(await Promise.all(posts)), ...pages, await calendar(lang), ...(await placesMap(lang))]
}
