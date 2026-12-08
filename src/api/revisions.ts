// Revisions are only read at request time by /preview/*, on the Worker. The WordPress
// application password comes from the Worker's runtime secrets, not from the build.
import { env } from '../lib/env'

const wpGet = async (path: string) => {
  const res = await fetch(`${env.WORDPRESS_REST_API_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${env.WORDPRESS_APP_USERNAME}:${env.WORDPRESS_APP_PASSWORD}`)}`
    }
  })
  return res.json()
}

export const getPostRevisionsPerId = (id: number): Promise<any> => wpGet(`/posts/${id}/revisions`)

export const getRevisionsPerId = (postId: number, revisionId: number): Promise<any> =>
  wpGet(`/posts/${postId}/revisions/${revisionId}`)
