// Finds what a buyer may download, from the Stripe Checkout session id in their link.
//
// Checkout does not create Stripe customers and each session holds one product, so the
// session in the link only names one purchase. To show everything the buyer bought, we read
// that session's email and list every completed Checkout session for the same email.
//
// No runtime imports (types only), so Node can run the unit tests without a build.
import type Stripe from 'stripe'
import { findProductByStripeId, type DownloadProduct } from './products.ts'

// Only the Stripe calls we use, so tests can pass a small fake.
export type StripeForDownloads = {
  checkout: {
    sessions: {
      retrieve(id: string): Promise<Stripe.Checkout.Session>
      list(params: Stripe.Checkout.SessionListParams): Promise<{
        data: Stripe.Checkout.Session[]
      }>
      listLineItems(
        id: string,
        params?: Stripe.Checkout.SessionListLineItemsParams
      ): Promise<{ data: Stripe.LineItem[] }>
    }
  }
}

export type Purchases =
  // Unknown, malformed or expired session id.
  | { state: 'invalid' }
  // Session found, but the payment is not confirmed yet.
  | { state: 'pending' }
  | {
      state: 'ok'
      livemode: boolean
      email: string
      name: string | null
      products: DownloadProduct[]
    }

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/

export function isSessionId(value: string | null | undefined): value is string {
  return !!value && SESSION_ID.test(value)
}

// A 100% promotion code gives `no_payment_required`: that buyer may download too.
function isPaid(session: Stripe.Checkout.Session): boolean {
  return (
    session.status === 'complete' &&
    (session.payment_status === 'paid' || session.payment_status === 'no_payment_required')
  )
}

function productIdsOf(lineItems: Stripe.LineItem[]): string[] {
  return lineItems
    .map((item) => {
      const product = item.price?.product
      if (!product) return null
      return typeof product === 'string' ? product : product.id
    })
    .filter((id): id is string => !!id)
}

async function lineItemsOf(
  stripe: StripeForDownloads,
  session: Stripe.Checkout.Session
): Promise<Stripe.LineItem[]> {
  if (session.line_items) return session.line_items.data
  const { data } = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100 })
  return data
}

export async function findPurchases(
  stripe: StripeForDownloads,
  sessionId: string | null | undefined
): Promise<Purchases> {
  if (!isSessionId(sessionId)) return { state: 'invalid' }

  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId)
  } catch {
    // Stripe answers 404 for an unknown id.
    return { state: 'invalid' }
  }

  if (session.status === 'expired') return { state: 'invalid' }
  if (!isPaid(session)) return { state: 'pending' }

  const email = session.customer_details?.email
  const sessions: Stripe.Checkout.Session[] = [session]

  if (email) {
    const { data } = await stripe.checkout.sessions.list({
      customer_details: { email },
      status: 'complete',
      limit: 100,
      expand: ['data.line_items']
    })
    for (const other of data) {
      if (other.id !== session.id && other.livemode === session.livemode && isPaid(other)) {
        sessions.push(other)
      }
    }
  }

  const products: DownloadProduct[] = []
  for (const s of sessions) {
    for (const id of productIdsOf(await lineItemsOf(stripe, s))) {
      const product = findProductByStripeId(id, session.livemode)
      if (product && !products.includes(product)) products.push(product)
    }
  }

  return {
    state: 'ok',
    livemode: session.livemode,
    email: email ?? '',
    name: session.customer_details?.name ?? null,
    products
  }
}

export function firstName(name: string | null): string | null {
  const first = name?.trim().split(/\s+/)[0]
  return first ? first : null
}
