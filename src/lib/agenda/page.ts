// The calendar page's own facts. It is not in WordPress, so Yoast knows nothing of it.
import type { Yoast } from '../wordpress/types'
import type { Agenda } from './data'
import { AGENDA_PATH } from './path'
import { AGENDA_URL, eventSchema } from './schema'

const TITLE = 'Agenda de Saint-Malo : que faire ce week-end et bientôt'
const DESCRIPTION =
  'Que faire ce week-end à Saint-Malo et autour ? Concerts, expositions, festivals, courses : l’agenda des sorties que je garde, mis à jour au fil des annonces.'

export const AGENDA = { path: AGENDA_PATH, name: 'L’agenda de Saint-Malo et autour' }

/** In the shape Yoast gives for the other pages, so SeoHead.astro needs nothing special. */
export function agendaSeo(agenda: Agenda, today: string, image: { src: string; width: number; height: number } | null): Yoast {
  return {
    title: TITLE,
    description: DESCRIPTION,
    canonical: AGENDA_URL,
    robots: { index: 'index', follow: 'follow', maxSnippet: 'max-snippet:-1', maxImagePreview: 'max-image-preview:large' },
    og_locale: 'fr_FR',
    og_type: 'website',
    og_title: TITLE,
    og_description: DESCRIPTION,
    og_url: AGENDA_URL,
    og_site_name: 'Carnets Vanille',
    og_image: image ? [{ url: image.src, width: image.width, height: image.height, type: 'image/jpeg' }] : undefined,
    twitter_card: 'summary_large_image',
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'CollectionPage', '@id': AGENDA_URL, url: AGENDA_URL, name: TITLE, description: DESCRIPTION, inLanguage: 'fr-FR', dateModified: agenda.updatedAt },
        ...agenda.events.filter(({ end }) => end >= today).map(eventSchema)
      ]
    }
  }
}
