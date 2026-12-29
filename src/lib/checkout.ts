// What the site sells and what each product costs. The list comes from the product pages in WordPress when
// the site is built (buildDataSource.ts), so the price charged is always the one of the published page.
// The browser only says which page it is on and, for the kids' book, which amount the buyer picked.
//
// No runtime imports besides relative .ts files, so Node can run the unit tests without a build.
import { record } from './forms/fields.ts'
import type { Page } from './wordpress/types.ts'

/** Whole euros on the slider of a product the buyer prices. 0 downloads it without going through Stripe. */
export const CHOSEN_PRICE = { min: 0, max: 10, currency: 'EUR' }

export type ProductForSale = {
  /** Address of the product page. It names the product: each language has its own page. */
  path: string
  /** MailerLite group that sends the product by email. */
  mlGroup: string
  // A Stripe price, which holds the amount and the currency, or a Stripe product whose buyer picks the amount.
} & ({ stripePriceId: string } | { stripeProductId: string })

const PRODUCT_TEMPLATES = ['ebook-landing-page', 'carnet-enfants-landing-page']

/** Stripe has separate ids for test and live. Pages that are not ready to be sold are left out. */
export function productsForSale(pages: Page[], lang: string, testMode: boolean): ProductForSale[] {
  return pages
    .filter((page) => PRODUCT_TEMPLATES.includes(page.acf?.template))
    .flatMap((page): ProductForSale[] => {
      const { stripe_product_can_be_free, stripe_product_info, stripe_product_price_info, mailerlite_group } = page.acf
      const product = { path: `${lang === 'en' ? '/en' : ''}/${page.slug}/`, mlGroup: mailerlite_group }
      if (!product.mlGroup) return []
      if (stripe_product_can_be_free) {
        const id = testMode ? stripe_product_info?.stripe_product_id_test : stripe_product_info?.stripe_product_id
        return id ? [{ ...product, stripeProductId: id }] : []
      }
      const id = testMode
        ? stripe_product_price_info?.stripe_product_price_id_test
        : stripe_product_price_info?.stripe_product_price_id
      return id ? [{ ...product, stripePriceId: id }] : []
    })
}

type LineItem =
  | { price: string; quantity: 1 }
  | { price_data: { currency: string; product: string; unit_amount: number }; quantity: 1 }

export type Order = { product: ProductForSale; lineItem: LineItem }

/** The order behind a click on "Buy", or null when nothing on sale matches it. */
export function parseOrder(body: unknown, products: ProductForSale[]): Order | null {
  const form = record(body)
  const pathname = record(form?.page)?.pathname
  if (!form || typeof pathname !== 'string') return null

  const product = products.find(({ path }) => path === pathname.replace(/\/*$/, '/'))
  if (!product) return null

  const amount = form.customPrice ?? null
  if ('stripePriceId' in product) {
    return amount === null ? { product, lineItem: { price: product.stripePriceId, quantity: 1 } } : null
  }

  const { min, max, currency } = CHOSEN_PRICE
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= min || amount > max) return null
  return {
    product,
    lineItem: {
      price_data: { currency, product: product.stripeProductId, unit_amount: amount * 100 },
      quantity: 1
    }
  }
}
