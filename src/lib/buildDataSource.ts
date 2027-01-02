// What the Worker needs from WordPress, prepared once per build. Published as static files by
// src/pages/data/[name].json.ts and read back with buildData.ts. Never import this from a Worker route:
// it brings in the WordPress code and its password.
import type { Agenda } from './agenda/data'
import { getAgenda } from './agenda/source'
import { productsForSale, type ProductForSale } from './checkout'
import { getLinkedSite } from './linkedSite'
import type { FooterLinks } from './site'
import type { PlaceList } from './map/places'
import { getPlaceList } from './map/source'
import { getSnapshot } from './wordpress'

export type BuildData = { 'footer-fr': FooterLinks; 'footer-en': FooterLinks; products: ProductForSale[]; agenda: Agenda; places: PlaceList }

async function footerLinks(lang: string): Promise<FooterLinks> {
  const { footer, legal, socials } = await getLinkedSite(lang)
  return { footer, legal, socials }
}

// Same rule as the product page: only a production build uses the live Stripe ids.
async function products(): Promise<ProductForSale[]> {
  const testMode = import.meta.env.CUSTOM_ENV !== 'production'
  const lists = await Promise.all(
    ['fr', 'en'].map(async (lang) => productsForSale((await getSnapshot(lang)).pages, lang, testMode))
  )
  return lists.flat()
}

export const buildDataSource: { [Name in keyof BuildData]: () => Promise<BuildData[Name]> } = {
  'footer-fr': () => footerLinks('fr'),
  'footer-en': () => footerLinks('en'),
  products,
  // Not for the Worker: the next builds use it when Edito does not answer.
  agenda: getAgenda,
  places: getPlaceList
}
