import { env } from '../../../lib/env'
// SSR API used client side at runtime.
// Secrets come only from the Worker's runtime secrets, never from the build, so they are not
// compiled into the Worker code.

import type { APIRoute } from 'astro'
import Stripe from 'stripe'

export const prerender = false

export const POST: APIRoute = async (context) => {
  if (context.request.headers.get('Content-Type') === 'application/json') {
    const stripeSecretKey =
      env.ASTRO_APP_STRIPE_SECRET_KEY as string
    const stripe = new Stripe(stripeSecretKey)
    const body = await context.request.json()

    if (!body.customPrice && body.stripePriceId === '') return new Response(null, { status: 400 })
    if (!body.mlGroup) return new Response(null, { status: 400 })
    if (body.customPrice && body.stripeProductId === '') return new Response(null, { status: 400 })

    let lineItems

    if (body.customPrice) {
      lineItems = [
        {
          price_data: {
            currency: 'EUR',
            product: body.stripeProductId,
            unit_amount: body.customPrice.toFixed(2) * 100 // convert to cents
          },
          quantity: 1
        }
      ]
    } else {
      lineItems = [
        {
          price: body.stripePriceId,
          quantity: 1
        }
      ]
    }

    // After paying, buyers go straight to the download page on this same site, in the language
    // of the product page they bought from. The origin comes from the request, not the browser.
    const origin = new URL(context.request.url).origin
    const pathname = String(body.page?.pathname ?? '/')
    const productPath = pathname.startsWith('/') ? pathname : '/'
    const downloadPath = productPath.startsWith('/en/') ? '/en/download/' : '/telechargement/'

    const session = await stripe.checkout.sessions.create({
      line_items: lineItems,
      allow_promotion_codes: true,
      mode: 'payment',
      success_url: `${origin}${downloadPath}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: origin + productPath,
      metadata: {
        ml_source: origin + productPath,
        ml_group: body.mlGroup
      }
    })

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json'
      }
    })
  }
  return new Response(null, { status: 400 })
}
