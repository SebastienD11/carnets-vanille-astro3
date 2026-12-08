import { copy, getSnapshot } from './wordpress/snapshot'

// Approved comments of a post or a page, replies nested under their parent.
export async function getCommentsFor(id: number, lang: string = 'fr'): Promise<Comment[]> {
  return copy((await getSnapshot(lang)).commentsByPost.get(id) ?? [])
}

export type Comment = {
  id: number
  post: number
  parent: number
  author: number
  author_name: string
  author_url: string
  date: string
  date_gmt: string
  children?: Comment[]
  content: {
    rendered: string
  }
  status: string
  modified: string
  modified_gmt: string
  type: 'comment'
  meta: {
    product_rating: number
  }
}
