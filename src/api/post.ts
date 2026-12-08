import { POSTS_PER_PAGE } from '../constant'
import { copy, getSnapshot } from './wordpress/snapshot'

export async function getPostBySlug(slug: string, lang: string): Promise<Post | null> {
  const post = (await getSnapshot(lang)).postsBySlug.get(slug)
  return post ? copy(post) : null
}

export async function getPostById(id: number, lang: string): Promise<Post | null> {
  const post = (await getSnapshot(lang)).postsById.get(id)
  return post ? copy(post) : null
}

// One page of posts, most recently modified first, optionally in one category or tag.
export async function getPostList(
  lang: string,
  { page = 1, category, tag }: { page?: number; category?: number; tag?: number } = {}
): Promise<Post[]> {
  const posts = (await getSnapshot(lang)).posts.filter(
    (post) =>
      (category === undefined || post.categories?.includes(category)) &&
      (tag === undefined || post.tags?.includes(tag))
  )
  const start = (page - 1) * POSTS_PER_PAGE
  return copy(posts.slice(start, start + POSTS_PER_PAGE))
}

export async function getPostsCount(lang: string): Promise<number> {
  return (await getSnapshot(lang)).posts.length
}

// Revisions are only read at request time by /preview/*, so they still query WordPress directly.
export async function getPostRevisionsPerId(id: number): Promise<any> {
  const headerAuth = `Basic ${btoa(
    import.meta.env.WORDPRESS_APP_USERNAME + ':' + import.meta.env.WORDPRESS_APP_PASSWORD
  )}`

  const res = await fetch(import.meta.env.WORDPRESS_REST_API_URL + `/posts/${id}/revisions`, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: headerAuth
    }
  })
  return res.json()
}

export async function getRevisionsPerId(postId: number, revisionId: number): Promise<any> {
  const headerAuth = `Basic ${btoa(
    import.meta.env.WORDPRESS_APP_USERNAME + ':' + import.meta.env.WORDPRESS_APP_PASSWORD
  )}`

  const res = await fetch(
    import.meta.env.WORDPRESS_REST_API_URL + `/posts/${postId}/revisions/${revisionId}`,
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: headerAuth
      }
    }
  )
  return res.json()
}

export type Post = {
  id: number
  date: string
  date_gmt: string
  modified: string
  modified_gmt: string
  slug: string
  status: string
  type: 'post'
  link: string
  title: {
    rendered: string
  }
  content: {
    rendered: string
    protected: boolean
  }
  excerpt: {
    rendered: string
    protected: boolean
  }
  author: number
  featured_media: number
  featured_media_data: any
  comment_status: string
  sticky: boolean
  template: string
  format: string
  categories: number[]
  tags: number[]
  yoast_head_json: any
  _embedded: {
    'wp:term': any // Todo, type this
  }
  wpml_current_locale: string
  wpml_translations: {
    locale: string
    href: string
  }[]
  acf: {
    color: string
    mailerlite: string
    author_description: string
    related_posts: Post[]
    display_banner: boolean
  }
}
