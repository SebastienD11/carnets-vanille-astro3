// The same article in another language, by WordPress's own pairing. Edito names every article by its French address.
import { SOURCE } from '../i18n/say'
import { getSnapshot, type Post } from './wordpress'

const isPublished = (post: Post | undefined) => (post?.status === 'publish' ? post : undefined)
const slugIn = (address: string) => decodeURI(address).split('/').filter(Boolean).at(-1) ?? ''

/** Undefined when there is none. */
export async function versionOf(post: Post, lang: string): Promise<Post | undefined> {
  const { postsById, postsBySlug } = await getSnapshot(lang)
  if (postsById.has(post.id)) return isPublished(post)
  const translation = post.wpml_translations?.find(({ locale }) => locale.startsWith(lang))
  return translation && isPublished(postsBySlug.get(slugIn(translation.href)))
}

/** "/cap-frehel/", "/en/cap-frehel-france/" */
export const addressOf = ({ slug }: Post, lang: string) => `${lang === SOURCE ? '' : `/${lang}`}/${slug}/`

export const originalOf = (post: Post) => versionOf(post, SOURCE)

/** The article at a French address: "/cap-frehel/". */
export async function articleAt(path: string, lang: string): Promise<Post | undefined> {
  const original = (await getSnapshot(SOURCE)).postsBySlug.get(slugIn(path))
  return original && versionOf(original, lang)
}

/** `paths` with the article at each one, without those that have no version in this language. */
export async function articlesAt(paths: string[], lang: string): Promise<Map<string, Post>> {
  const found = await Promise.all(paths.map(async (path) => [path, await articleAt(path, lang)] as const))
  return new Map(found.flatMap(([path, post]) => (post ? [[path, post]] : [])))
}
