// The pictures behind the numbers of the small maps, drawn from the map's own tiles. Two for each article that
// has one: for phones and for wider columns. Its translations show the same ones.
import type { APIRoute } from 'astro'
import sharp from 'sharp'
import { SOURCE } from '../../../i18n/say'
import { processContent } from '../../../lib/content'
import { frameFor, FRAMES, type FrameName } from '../../../lib/map/frame'
import { withMap } from '../../../lib/map/inArticle'
import { drawMap } from '../../../lib/map/picture'
import { hasMap } from '../../../lib/map/source'
import { LIGHT } from '../../../lib/map/style'
import { EVENTS_POST_ID } from '../../../lib/site'
import { getSnapshot } from '../../../lib/wordpress'

export const getStaticPaths = async () => {
  if (!(await hasMap())) return []
  const { posts } = await getSnapshot(SOURCE)
  const maps = await Promise.all(
    posts.filter(({ id }) => id !== EVENTS_POST_ID).map(async (post) => (await withMap(post, processContent(post.content.rendered).segments, SOURCE)).map)
  )
  return maps.flatMap((map) =>
    map ? (Object.keys(FRAMES) as FrameName[]).map((name) => ({ params: { name: `${map.picture}-${name}` }, props: { places: map.places, name } })) : []
  )
}

export const GET: APIRoute = async ({ props }) => {
  const name: FrameName = props.name
  const { lat, lon, zoom } = frameFor(props.places, name)
  const { width, height } = FRAMES[name]
  const svg = await drawMap({ lat, lon, zoom, width, height }, LIGHT)
  const picture = await sharp(Buffer.from(svg), { density: 144 }).resize(width * 2, height * 2).webp({ quality: 62, effort: 6 }).toBuffer()
  return new Response(new Uint8Array(picture), { headers: { 'Content-Type': 'image/webp' } })
}
