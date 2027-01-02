// The map page's own facts. It is not in WordPress, so Yoast knows nothing of it.
import { LANGUAGE_TAGS, sayIn } from '../../i18n/say'
import type { Photo } from '../content'
import type { Yoast } from '../wordpress/types'
import { mapUrl } from './path'
import type { PlaceWithPhoto } from './source'

const SCHEMA_TYPES: Record<string, string> = { manger: 'FoodEstablishment', plage: 'Beach', dormir: 'LodgingBusiness', garer: 'ParkingFacility', boutique: 'Store', voir: 'TouristAttraction' }

/** In the shape Yoast gives for the other pages, so SeoHead.astro needs nothing special. */
export function mapSeo(places: PlaceWithPhoto[], updatedAt: string, image: Photo | null, lang: string): Yoast {
  const [title, description, url] = [sayIn(lang)('map.seo.title'), sayIn(lang)('map.seo.description'), mapUrl(lang)]
  return {
    title,
    description,
    canonical: url,
    robots: { index: 'index', follow: 'follow', maxSnippet: 'max-snippet:-1', maxImagePreview: 'max-image-preview:large' },
    og_locale: LANGUAGE_TAGS[lang].replace('-', '_'),
    og_type: 'website',
    og_title: title,
    og_description: description,
    og_url: url,
    og_site_name: 'Carnets Vanille',
    og_image: image ? [{ url: image.src, width: image.width, height: image.height, type: 'image/jpeg' }] : undefined,
    twitter_card: 'summary_large_image',
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'CollectionPage', '@id': url, url, name: title, description, inLanguage: LANGUAGE_TAGS[lang], dateModified: updatedAt },
        {
          '@type': 'ItemList',
          numberOfItems: places.length,
          itemListElement: places.map((place, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            item: {
              '@type': SCHEMA_TYPES[place.type] ?? 'Place',
              name: place.name,
              address: { '@type': 'PostalAddress', ...(place.address && { streetAddress: place.address }), addressLocality: place.town, addressCountry: 'FR' },
              geo: { '@type': 'GeoCoordinates', latitude: place.lat, longitude: place.lon }
            }
          }))
        }
      ]
    }
  }
}
