// Starts a Stripe Checkout payment. Secrets come only from the Worker's runtime secrets, never from the
// build, so they are not compiled into the Worker code.
import type { APIRoute } from 'astro'
import Stripe from 'stripe'
import { readProductsForSale } from '../../../lib/buildData'
import { parseOrder } from '../../../lib/checkout'
import { env } from '../../../lib/env'
import { json, readForm } from '../../../lib/forms/fields'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  const order = parseOrder(await readForm(request), await readProductsForSale())
  if (!order) return json({ error: 'Nothing on sale matches this order' }, 400)
  const { product, lineItem } = order

  // After paying, buyers go straight to the download page on this same site, in the language
  // of the product page they bought from. The origin comes from the request, not the browser.
  const origin = new URL(request.url).origin
  const downloadPath = product.path.startsWith('/en/') ? '/en/download/' : '/telechargement/'

  const session = await new Stripe(env.ASTRO_APP_STRIPE_SECRET_KEY as string).checkout.sessions.create({
    line_items: [lineItem],
    allow_promotion_codes: true,
    mode: 'payment',
    success_url: `${origin}${downloadPath}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: origin + product.path,
    metadata: {
      ml_source: origin + product.path,
      ml_group: product.mlGroup
    }
  })

  return json({ url: session.url }, 200)
}
