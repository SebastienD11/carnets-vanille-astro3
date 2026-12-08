// Data for the download page. Loaded in the page files (not the component) because Astro only
// honours Astro.response.status set in a page: a component's status change is ignored.
import Stripe from 'stripe'
import { env } from '../env'
import { findPurchases } from './purchases'

export type DownloadPageData = {
  sessionId: string | null
  purchases: Awaited<ReturnType<typeof findPurchases>>
  covers: Map<string, string>
}

export async function loadDownloadPage(url: URL): Promise<DownloadPageData> {
  const sessionId = url.searchParams.get('session_id')
  const stripeKey = env.ASTRO_APP_STRIPE_SECRET_KEY
  if (!stripeKey) throw new Error('ASTRO_APP_STRIPE_SECRET_KEY is not set')
  const stripe = new Stripe(stripeKey)

  const purchases = await findPurchases(stripe, sessionId)

  // Cover pictures come from the Stripe products, like on the old download app.
  const covers = new Map<string, string>()
  if (purchases.state === 'ok') {
    await Promise.all(
      purchases.products.map(async (p) => {
        try {
          const product = await stripe.products.retrieve(
            purchases.livemode ? p.stripeId.live : p.stripeId.test
          )
          if (product.images[0]) covers.set(p.key, product.images[0])
        } catch {
          // No cover is fine.
        }
      })
    )
  }
  return { sessionId, purchases, covers }
}

// The page is personal: never cache it, never index it, never leak the link to other sites.
export const downloadHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer'
}
