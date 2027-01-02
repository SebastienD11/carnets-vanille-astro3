// The products a buyer can download after paying on Stripe.
// Moved from the old download app (carnets-vanille-products, src/constants/products.ts).
// Test and live Stripe accounts use different product ids, so each product lists both and the
// right one is picked from the Checkout session's `livemode`.
// No runtime imports here, so Node can run the unit tests without a build.

export type DownloadLang = 'fr' | 'en'

export type DownloadProduct = {
  key: 'ebook-saint-malo' | 'carnet-enfants'
  stripeId: { live: string; test: string }
  // WordPress page that shows the product's reviews.
  wpPageId: { live: number; test: number }
  title: Record<DownloadLang, string>
  // Page heading when this is the only product bought.
  readyTitle: Record<DownloadLang, string>
  format: Record<DownloadLang, string>
  // File name suggested to the browser when downloading.
  fileName: string
  pdfUrl: string
}

/** The length of the ebook, for the download page and the menus. The texts of its own page are in WordPress. */
export const EBOOK_PAGES = 210

export const DOWNLOAD_PRODUCTS: readonly DownloadProduct[] = [
  {
    key: 'ebook-saint-malo',
    stripeId: { live: 'prod_OJ4ShYKjvCLLwN', test: 'prod_O6gF3SGauzZpsu' },
    wpPageId: { live: 10826, test: 10909 },
    title: { fr: 'Visiter Saint-Malo', en: 'Visiter Saint-Malo' },
    readyTitle: {
      fr: 'Votre ebook sur Saint-Malo est prêt à télécharger',
      en: 'Your Saint-Malo ebook is ready to download'
    },
    format: {
      fr: `Livre numérique · PDF · ${EBOOK_PAGES} pages · 82 Mo`,
      en: `Ebook · PDF · ${EBOOK_PAGES} pages · 82 MB`
    },
    fileName: 'Ebook_Visiter_Saint_Malo.pdf',
    pdfUrl: 'https://content.carnetsvanille.com/pdfs/ebook_Visiter_Saint-Malo_V5-2025-2.pdf'
  },
  {
    key: 'carnet-enfants',
    stripeId: { live: 'prod_Q9HbF4vqYvivrP', test: 'prod_Q7PAmlbwSw4hMO' },
    wpPageId: { live: 12252, test: 12252 },
    title: {
      fr: "Découvrir Saint-Malo en s'amusant",
      en: 'Discover Saint-Malo while having fun'
    },
    readyTitle: {
      fr: 'Votre carnet de jeux est prêt à télécharger',
      en: 'Your activity book is ready to download'
    },
    format: {
      fr: 'Carnet de jeux pour enfants · PDF à imprimer · 19 Mo',
      en: "Children's activity book · printable PDF · 19 MB"
    },
    fileName: 'Carnets_Enfants_Decouvrir_Saint_Malo.pdf',
    pdfUrl: 'https://dub.sh/OPkFVyC'
  }
]

export function findProductByStripeId(
  stripeProductId: string,
  livemode: boolean
): DownloadProduct | undefined {
  return DOWNLOAD_PRODUCTS.find(
    (p) => (livemode ? p.stripeId.live : p.stripeId.test) === stripeProductId
  )
}

export function findProductByKey(key: string): DownloadProduct | undefined {
  return DOWNLOAD_PRODUCTS.find((p) => p.key === key)
}
