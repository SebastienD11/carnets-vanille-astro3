// Unit tests for what is on sale and at what price. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseOrder, productsForSale } from '../src/lib/checkout.ts'

const page = (slug: string, acf: object) => ({ slug, acf }) as any
const ebook = page('ebook-saint-malo', {
  template: 'ebook-landing-page',
  stripe_product_can_be_free: false,
  stripe_product_info: { stripe_product_id: '', stripe_product_id_test: '' },
  stripe_product_price_info: { stripe_product_price_id: 'price_live', stripe_product_price_id_test: 'price_test' },
  mailerlite_group: 'ebook-buyers'
})
const book = page('carnet-enfants', {
  template: 'carnet-enfants-landing-page',
  stripe_product_can_be_free: true,
  stripe_product_info: { stripe_product_id: 'prod_live', stripe_product_id_test: 'prod_test' },
  stripe_product_price_info: { stripe_product_price_id: '', stripe_product_price_id_test: '' },
  mailerlite_group: 'book-buyers'
})
const pages = [page('saint-malo', { template: 'category-landing-page' }), page('mentions-legales', []), ebook, book]
const live = [...productsForSale(pages, 'fr', false), ...productsForSale([ebook], 'en', false)]

const click = (pathname: unknown, customPrice?: unknown) => parseOrder({ page: { pathname }, customPrice }, live)

test('live and test builds sell the same products with their own Stripe ids', () => {
  assert.deepEqual(productsForSale(pages, 'fr', false), [
    { path: '/ebook-saint-malo/', mlGroup: 'ebook-buyers', stripePriceId: 'price_live' },
    { path: '/carnet-enfants/', mlGroup: 'book-buyers', stripeProductId: 'prod_live' }
  ])
  assert.deepEqual(productsForSale(pages, 'en', true), [
    { path: '/en/ebook-saint-malo/', mlGroup: 'ebook-buyers', stripePriceId: 'price_test' },
    { path: '/en/carnet-enfants/', mlGroup: 'book-buyers', stripeProductId: 'prod_test' }
  ])
})

test('a page without its Stripe id or MailerLite group is not on sale', () => {
  const noPrice = page('a', { ...ebook.acf, stripe_product_price_info: undefined })
  const noGroup = page('b', { ...book.acf, mailerlite_group: '' })
  assert.deepEqual(productsForSale([noPrice, noGroup], 'fr', false), [])
})

test('the ebook is sold at its Stripe price, in both languages', () => {
  assert.deepEqual(click('/ebook-saint-malo/', null)?.lineItem, { price: 'price_live', quantity: 1 })
  assert.deepEqual(click('/ebook-saint-malo')?.lineItem, { price: 'price_live', quantity: 1 })
  assert.equal(click('/en/ebook-saint-malo/')?.product.path, '/en/ebook-saint-malo/')
})

test("the kids' book is sold at each amount of the slider, in euros", () => {
  for (let euros = 1; euros <= 10; euros++) {
    assert.deepEqual(click('/carnet-enfants/', euros)?.lineItem, {
      price_data: { currency: 'EUR', product: 'prod_live', unit_amount: euros * 100 },
      quantity: 1
    })
  }
})

test('prices, products and groups sent by the browser are ignored', () => {
  const forged = {
    page: { pathname: '/ebook-saint-malo/', origin: 'https://evil.test' },
    customPrice: null,
    stripePriceId: 'price_cheap',
    stripeProductId: 'prod_other',
    mlGroup: 'other'
  }
  assert.deepEqual(parseOrder(forged, live), click('/ebook-saint-malo/'))
})

test('a price of the buyer’s own is refused', () => {
  assert.equal(click('/ebook-saint-malo/', 1), null)
  assert.equal(click('/ebook-saint-malo/', 0), null)
  for (const amount of [undefined, null, 0, -5, 0.5, 9.99, 11, 1e9, NaN, '5', [5], { amount: 5 }]) {
    assert.equal(click('/carnet-enfants/', amount), null, String(amount))
  }
})

test('pages that sell nothing and malformed orders are refused', () => {
  for (const path of ['/', '/saint-malo/', '/en/carnet-enfants/', '//ebook-saint-malo/', undefined, 3]) assert.equal(click(path, 5), null)
  for (const body of [null, [], {}, { page: null }, { page: '/ebook-saint-malo/' }]) assert.equal(parseOrder(body, live), null)
})
