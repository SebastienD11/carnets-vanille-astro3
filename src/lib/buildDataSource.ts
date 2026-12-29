// What the Worker needs from WordPress, prepared once per build. Published as static files by
// src/pages/data/[name].json.ts and read back with buildData.ts. Never import this from a Worker route:
// it brings in the WordPress code and its password.
import { getLinkedSite } from './linkedSite'
import type { FooterLinks } from './site'

export type BuildData = { 'footer-fr': FooterLinks; 'footer-en': FooterLinks }

async function footerLinks(lang: string): Promise<FooterLinks> {
  const { footer, legal, socials } = await getLinkedSite(lang)
  return { footer, legal, socials }
}

export const buildDataSource: { [Name in keyof BuildData]: () => Promise<BuildData[Name]> } = {
  'footer-fr': () => footerLinks('fr'),
  'footer-en': () => footerLinks('en')
}
