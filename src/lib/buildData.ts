// Reads, on the Worker, what the build prepared from WordPress (buildDataSource.ts).
// These files are published with the site, so they always match the pages of the same version.
import type { BuildData } from './buildDataSource'
import { env } from './env'
import { getSite, type FooterLinks } from './site'

async function readBuildData<Name extends keyof BuildData>(name: Name): Promise<BuildData[Name]> {
  // `astro dev` has no built files. This branch is not in the built Worker.
  if (import.meta.env.DEV) return (await import('./buildDataSource')).buildDataSource[name]()

  const assets = (env as unknown as { ASSETS: { fetch(url: string): Promise<Response> } }).ASSETS
  const response = await assets.fetch(`https://assets.local/data/${name}.json`)
  if (!response.ok) throw new Error(`Build data ${name} is missing (${response.status})`)
  return response.json()
}

export const readProductsForSale = () => readBuildData('products')

/** A buyer's download page must work even if the footer's links cannot be read. */
export async function readFooterLinks(lang: 'fr' | 'en'): Promise<FooterLinks> {
  try {
    return await readBuildData(`footer-${lang}`)
  } catch (error) {
    console.error(error)
    return { footer: [], legal: [], socials: getSite(lang).socials }
  }
}
