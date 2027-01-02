// The blog's photos of a town, for the events there that need another one. They come from the French articles, so
// every language shows the same.
import { SOURCE } from '../../i18n/say'
import { featuredPhoto, photosIn, type Photo } from '../content'
import { getLinkedSite } from '../linkedSite'
import { EVENTS_POST_ID } from '../site'
import { getSnapshot } from '../wordpress'
import type { Post } from '../wordpress/types'
import { photosOfTown, sameTown } from './photos'

const ABOUT_SAINT_MALO = 'Saint-Malo'

async function load() {
  const { coast, nearby } = await getLinkedSite(SOURCE)
  const articles: { town: string; post: Post | null | undefined }[] = [
    { town: ABOUT_SAINT_MALO, post: (await getSnapshot(SOURCE)).postsById.get(EVENTS_POST_ID) },
    // The Home names the article of each town around.
    ...[...coast.places, ...nearby].map(({ label, post }) => ({ town: label, post }))
  ]
  return (town: string): Photo[] =>
    articles.flatMap(({ town: about, post }) => {
      if (!post || !sameTown(about, town)) return []
      const first = featuredPhoto(post)
      return [...(first ? [first] : []), ...photosOfTown(photosIn(post.content.rendered), town)]
    })
}

let photos: ReturnType<typeof load> | undefined
export const getTownPhotos = () => (photos ??= load())
