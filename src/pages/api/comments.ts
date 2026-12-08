import { env } from '../../lib/env'
// SSR API used client side at runtime.
// Secrets come only from the Worker's runtime secrets, never from the build, so they are not
// compiled into the Worker code.

import type { APIRoute } from 'astro'

export const prerender = false

export const POST: APIRoute = async (context) => {
  const wpApiUrl =
    env.WORDPRESS_REST_API_URL ||
    import.meta.env.WORDPRESS_REST_API_URL
  const wpUsername =
    env.WORDPRESS_APP_USERNAME
  const wpPassword =
    env.WORDPRESS_APP_PASSWORD

  const wpCommentRoute = wpApiUrl + '/comments'

  if (context.request.headers.get('Content-Type') === 'application/json') {
    const body = await context.request.json()
    const headerAuth = `Basic ${btoa(wpUsername + ':' + wpPassword)}`

    const response = await fetch(wpCommentRoute, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: headerAuth
      },
      body: JSON.stringify(body)
    })

    return response
  }
  return new Response(null, { status: 400 })
}
