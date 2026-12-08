import { copy, getSnapshot } from './wordpress/snapshot'

// Typed `any` like before: templates read fields that differ by node type.
export async function getResourceByUri(uri: string, lang: string): Promise<any> {
  const snapshot = await getSnapshot(lang)
  // We retrieve only the part of the URL that we care about: the resource's slug
  const urlSplitByPage = uri.split('/page/')
  const splitUri = urlSplitByPage[0].split('/')
  const slug =
    splitUri[splitUri.length - 1] === ''
      ? splitUri[splitUri.length - 2]
      : splitUri[splitUri.length - 1]

  // We only look for a tag if the uri includes 'tag/'
  const tag = uri.includes('tag/') ? snapshot.tagsBySlug.get(slug) : undefined

  // Categories have no /category prefix in their URL, so a post and a category could share a
  // slug. Pages win, then categories, then posts. Keep slugs unique across types.
  const node =
    tag ??
    snapshot.pagesBySlug.get(slug) ??
    snapshot.categoriesBySlug.get(slug) ??
    snapshot.postsBySlug.get(slug) ??
    null

  return node ? copy(node) : null
}
