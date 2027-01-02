/** The address of the calendar in each language. Alone in its file, so that Node can run the unit tests without a
 *  build. A new language also needs its page, beside src/pages/en/events/. */
export const AGENDA_PATHS: Record<string, string> = { fr: '/agenda/', en: '/en/events/' }
export const agendaUrl = (lang: string) => `https://carnetsvanille.com${AGENDA_PATHS[lang]}`
