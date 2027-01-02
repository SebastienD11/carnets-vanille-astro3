/** The address of the map in each language. Alone in its file, so that Node can run the unit tests without a build.
 *  A new language also needs its page, beside src/pages/en/map/. */
export const MAP_PATHS: Record<string, string> = { fr: '/carte/', en: '/en/map/' }
export const mapUrl = (lang: string) => `https://carnetsvanille.com${MAP_PATHS[lang]}`
