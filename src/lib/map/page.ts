// The map page's own facts. It is not in WordPress, so Yoast knows nothing of it.
import type { Photo } from '../content'
import type { Yoast } from '../wordpress/types'
import { MAP_PATH } from './path'
import type { PlaceWithPhoto } from './source'

const TITLE = 'Carte de Saint-Malo : mes adresses, les plages et les parkings'
const DESCRIPTION =
  'Où manger, que voir, où se baigner et où se garer à Saint-Malo et sur la Côte d’Émeraude : toutes mes adresses sur une carte, avec mon avis et l’article à lire.'
export const MAP_URL = `https://carnetsvanille.com${MAP_PATH}`
export const MAP = { path: MAP_PATH, name: 'La carte de mes adresses' }

const SCHEMA_TYPES: Record<string, string> = { manger: 'FoodEstablishment', plage: 'Beach', dormir: 'LodgingBusiness', garer: 'ParkingFacility', boutique: 'Store', voir: 'TouristAttraction' }

/** In the shape Yoast gives for the other pages, so SeoHead.astro needs nothing special. */
export function mapSeo(places: PlaceWithPhoto[], updatedAt: string, image: Photo | null): Yoast {
  return {
    title: TITLE,
    description: DESCRIPTION,
    canonical: MAP_URL,
    robots: { index: 'index', follow: 'follow', maxSnippet: 'max-snippet:-1', maxImagePreview: 'max-image-preview:large' },
    og_locale: 'fr_FR',
    og_type: 'website',
    og_title: TITLE,
    og_description: DESCRIPTION,
    og_url: MAP_URL,
    og_site_name: 'Carnets Vanille',
    og_image: image ? [{ url: image.src, width: image.width, height: image.height, type: 'image/jpeg' }] : undefined,
    twitter_card: 'summary_large_image',
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'CollectionPage', '@id': MAP_URL, url: MAP_URL, name: TITLE, description: DESCRIPTION, inLanguage: 'fr-FR', dateModified: updatedAt },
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
