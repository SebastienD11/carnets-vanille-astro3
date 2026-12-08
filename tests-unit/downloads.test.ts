// Unit tests for the download page's purchase lookup. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findPurchases, firstName, isSessionId } from '../src/lib/downloads/purchases.ts'

type FakeSession = {
  id: string
  livemode?: boolean
  status: 'open' | 'complete' | 'expired'
  payment_status: 'paid' | 'unpaid' | 'no_payment_required'
  email?: string
  name?: string
  product: string
}

const EBOOK_LIVE = 'prod_OJ4ShYKjvCLLwN'
const KIDS_LIVE = 'prod_Q9HbF4vqYvivrP'
const EBOOK_TEST = 'prod_O6gF3SGauzZpsu'

function toStripe(s: FakeSession) {
  return {
    id: s.id,
    object: 'checkout.session',
    livemode: s.livemode ?? true,
    status: s.status,
    payment_status: s.payment_status,
    customer_details: s.email ? { email: s.email, name: s.name ?? null } : null,
    line_items: { data: [{ price: { product: s.product } }] }
  } as any
}

function fakeStripe(sessions: FakeSession[]) {
  const calls = { list: [] as any[] }
  const stripe = {
    checkout: {
      sessions: {
        async retrieve(id: string) {
          const s = sessions.find((x) => x.id === id)
          if (!s) throw Object.assign(new Error('No such checkout.session'), { statusCode: 404 })
          // `retrieve` does not expand line items.
          return { ...toStripe(s), line_items: undefined }
        },
        async list(params: any) {
          calls.list.push(params)
          return {
            data: sessions
              .filter(
                (s) => s.email === params.customer_details.email && s.status === params.status
              )
              .map(toStripe)
          }
        },
        async listLineItems(id: string) {
          const s = sessions.find((x) => x.id === id)!
          return { data: [{ price: { product: s.product } }] as any }
        }
      }
    }
  }
  return { stripe, calls }
}

const ID_A = 'cs_live_aaaaaaaaaaaaaaaa'
const ID_B = 'cs_live_bbbbbbbbbbbbbbbb'

test('rejects a missing or malformed session id without calling Stripe', async () => {
  const { stripe } = fakeStripe([])
  assert.deepEqual(await findPurchases(stripe, null), { state: 'invalid' })
  assert.deepEqual(await findPurchases(stripe, 'not-a-session'), { state: 'invalid' })
  assert.deepEqual(await findPurchases(stripe, 'cs_live_<script>'), { state: 'invalid' })
  assert.equal(isSessionId('cs_test_a1B2c3D4e5F6g7H8'), true)
})

test('an unknown session id is invalid', async () => {
  const { stripe } = fakeStripe([])
  assert.deepEqual(await findPurchases(stripe, ID_A), { state: 'invalid' })
})

test('an expired session is invalid, an unpaid one is pending', async () => {
  const { stripe } = fakeStripe([
    { id: ID_A, status: 'expired', payment_status: 'unpaid', product: EBOOK_LIVE },
    { id: ID_B, status: 'complete', payment_status: 'unpaid', product: EBOOK_LIVE }
  ])
  assert.deepEqual(await findPurchases(stripe, ID_A), { state: 'invalid' })
  assert.deepEqual(await findPurchases(stripe, ID_B), { state: 'pending' })
})

test('a paid session returns its product, buyer name and email', async () => {
  const { stripe } = fakeStripe([
    {
      id: ID_A,
      status: 'complete',
      payment_status: 'paid',
      email: 'claire@example.com',
      name: 'Claire Martin',
      product: EBOOK_LIVE
    }
  ])
  const result = await findPurchases(stripe, ID_A)
  assert.equal(result.state, 'ok')
  if (result.state !== 'ok') return
  assert.deepEqual(
    result.products.map((p) => p.key),
    ['ebook-saint-malo']
  )
  assert.equal(result.email, 'claire@example.com')
  assert.equal(result.name, 'Claire Martin')
})

test('a 100% promotion code (no payment required) still unlocks the download', async () => {
  const { stripe } = fakeStripe([
    {
      id: ID_A,
      status: 'complete',
      payment_status: 'no_payment_required',
      email: 'c@example.com',
      product: EBOOK_LIVE
    }
  ])
  const result = await findPurchases(stripe, ID_A)
  assert.equal(result.state, 'ok')
})

test('shows every product bought with the same email, link product first, no duplicates', async () => {
  const { stripe, calls } = fakeStripe([
    {
      id: ID_A,
      status: 'complete',
      payment_status: 'paid',
      email: 'c@example.com',
      product: KIDS_LIVE
    },
    {
      id: ID_B,
      status: 'complete',
      payment_status: 'paid',
      email: 'c@example.com',
      product: EBOOK_LIVE
    },
    {
      id: 'cs_live_cccccccccccccccc',
      status: 'complete',
      payment_status: 'paid',
      email: 'c@example.com',
      product: EBOOK_LIVE
    },
    // Someone else's purchase.
    {
      id: 'cs_live_dddddddddddddddd',
      status: 'complete',
      payment_status: 'paid',
      email: 'x@example.com',
      product: EBOOK_LIVE
    }
  ])
  const result = await findPurchases(stripe, ID_A)
  assert.equal(result.state, 'ok')
  if (result.state !== 'ok') return
  assert.deepEqual(
    result.products.map((p) => p.key),
    ['carnet-enfants', 'ebook-saint-malo']
  )
  assert.equal(calls.list[0].customer_details.email, 'c@example.com')
})

test('ignores unpaid sessions and sessions from the other Stripe mode', async () => {
  const { stripe } = fakeStripe([
    {
      id: ID_A,
      status: 'complete',
      payment_status: 'paid',
      email: 'c@example.com',
      product: KIDS_LIVE
    },
    {
      id: ID_B,
      status: 'complete',
      payment_status: 'unpaid',
      email: 'c@example.com',
      product: EBOOK_LIVE
    },
    {
      id: 'cs_test_eeeeeeeeeeeeeeee',
      livemode: false,
      status: 'complete',
      payment_status: 'paid',
      email: 'c@example.com',
      product: EBOOK_TEST
    }
  ])
  const result = await findPurchases(stripe, ID_A)
  assert.equal(result.state, 'ok')
  if (result.state !== 'ok') return
  assert.deepEqual(
    result.products.map((p) => p.key),
    ['carnet-enfants']
  )
})

test('test mode sessions map to the test product ids', async () => {
  const { stripe } = fakeStripe([
    {
      id: 'cs_test_ffffffffffffffff',
      livemode: false,
      status: 'complete',
      payment_status: 'paid',
      email: 'c@example.com',
      product: EBOOK_TEST
    }
  ])
  const result = await findPurchases(stripe, 'cs_test_ffffffffffffffff')
  assert.equal(result.state, 'ok')
  if (result.state !== 'ok') return
  assert.deepEqual(
    result.products.map((p) => p.key),
    ['ebook-saint-malo']
  )
})

test('firstName takes the first word of the Stripe name', () => {
  assert.equal(firstName('Claire Martin'), 'Claire')
  assert.equal(firstName('  '), null)
  assert.equal(firstName(null), null)
})
