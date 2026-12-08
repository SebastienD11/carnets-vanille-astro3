// Review sent from the download page (src/components/downloads/DownloadPage.astro).
// Checks with Stripe that the link's buyer bought the product, then posts a comment with only
// the fields we choose. Secrets come only from the Worker's runtime secrets.
import type { APIRoute } from 'astro'
import Stripe from 'stripe'
import { env } from '../../../lib/env'
import { findPurchases } from '../../../lib/downloads/purchases'
import { parseReview, wordPressComment } from '../../../lib/downloads/review'

export const prerender = false

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  })

export const POST: APIRoute = async ({ request }) => {
  if (request.headers.get('Content-Type') !== 'application/json') {
    return json({ error: 'Content-Type must be application/json' }, 415)
  }

  const review = parseReview(await request.json().catch(() => null))
  if (!review) return json({ error: 'Invalid review' }, 400)

  const stripeKey = env.ASTRO_APP_STRIPE_SECRET_KEY
  const wpApiUrl = env.WORDPRESS_REST_API_URL
  const wpUsername = env.WORDPRESS_APP_USERNAME
  const wpPassword = env.WORDPRESS_APP_PASSWORD
  if (!stripeKey || !wpApiUrl || !wpUsername || !wpPassword) {
    return json({ error: 'Not configured' }, 500)
  }

  const purchases = await findPurchases(new Stripe(stripeKey), review.sessionId)
  if (purchases.state !== 'ok' || !purchases.products.includes(review.product)) {
    return json({ error: 'No purchase of this product for this link' }, 403)
  }

  const response = await fetch(`${wpApiUrl}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${wpUsername}:${wpPassword}`)}`
    },
    body: JSON.stringify(wordPressComment(review, purchases.email, purchases.livemode))
  })

  if (!response.ok) {
    console.error('WordPress refused the review', response.status)
    return json({ error: 'Could not save the review' }, 502)
  }
  return json({ ok: true }, 201)
}
