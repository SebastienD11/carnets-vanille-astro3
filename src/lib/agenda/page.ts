// The calendar page's own facts. It is not in WordPress, so Yoast knows nothing of it.
import { LANGUAGE_TAGS, sayIn } from '../../i18n/say'
import type { Yoast } from '../wordpress/types'
import type { Agenda } from './data'
import { agendaUrl } from './path'
import { eventSchema } from './schema'

/** In the shape Yoast gives for the other pages, so SeoHead.astro needs nothing special. */
export function agendaSeo(agenda: Agenda, today: string, image: { src: string; width: number; height: number } | null, lang: string): Yoast {
  const [title, description, url] = [sayIn(lang)('agenda.seo.title'), sayIn(lang)('agenda.seo.description'), agendaUrl(lang)]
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
        { '@type': 'CollectionPage', '@id': url, url, name: title, description, inLanguage: LANGUAGE_TAGS[lang], dateModified: agenda.updatedAt },
        ...agenda.events.filter(({ end }) => end >= today).map((event) => eventSchema(event, lang))
      ]
    }
  }
}
