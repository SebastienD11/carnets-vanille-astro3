// Comments from readers, sent to WordPress with the site's login. Secrets come only from the Worker's
// runtime secrets, never from the build, so they are not compiled into the Worker code.
import type { APIRoute } from 'astro'
import { env } from '../../lib/env'
import { parseComment } from '../../lib/forms/comment'
import { json, readForm } from '../../lib/forms/fields'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  const comment = parseComment(await readForm(request))
  if (!comment) return json({ error: 'Invalid comment' }, 400)

  const { WORDPRESS_REST_API_URL, WORDPRESS_APP_USERNAME, WORDPRESS_APP_PASSWORD } = env
  if (!WORDPRESS_REST_API_URL || !WORDPRESS_APP_USERNAME || !WORDPRESS_APP_PASSWORD) {
    return json({ error: 'Not configured' }, 500)
  }

  const response = await fetch(`${WORDPRESS_REST_API_URL}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${WORDPRESS_APP_USERNAME}:${WORDPRESS_APP_PASSWORD}`)}`
    },
    body: JSON.stringify(comment)
  })

  // WordPress answers with fields only an administrator should see, so its reply stays here.
  if (!response.ok) {
    console.error('WordPress refused the comment', response.status)
    return json({ error: 'Could not save the comment' }, response.status)
  }
  return json({ ok: true }, 201)
}
