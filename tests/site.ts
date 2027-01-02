// What every test starts from. On the test site (playwright.config.ts) it is always the same day, and a page reaches
// nothing outside this machine. With BASE_URL, the tests read that site, today.
import { test as base } from '@playwright/test'
export { expect, type Locator, type Page } from '@playwright/test'

export const isTestSite = !process.env.BASE_URL
/** The moment the tests take place. */
export const now = () => (isTestSite ? new Date(`${process.env.SITE_DAY}T10:00:00+01:00`) : new Date())

/** Only the date moves: timers and animations stay the browser's own. */
const moveDate = (start: number) => {
  const shift = start - Date.now()
  const Real = Date
  window.Date = class extends Real {
    constructor(...given: unknown[]) {
      if (given.length === 0) super(Real.now() + shift)
      else super(...(given as [number]))
    }
    static now = () => Real.now() + shift
  } as DateConstructor
}

export const test = base.extend<object, { datedBrowser: void }>({
  // Also for the contexts a test makes itself.
  datedBrowser: [
    async ({ browser }, use) => {
      if (isTestSite) {
        const make = browser.newContext.bind(browser)
        browser.newContext = async (options) => {
          const context = await make(options)
          await context.addInitScript(moveDate, now().getTime())
          return context
        }
      }
      await use()
    },
    { scope: 'worker', auto: true }
  ]
})

/** What the Worker sent to Stripe, MailerLite and WordPress, all imitated (scripts/test-site.mjs). */
export const sentOutside = async (): Promise<{ method: string; url: string; body: Record<string, unknown> }[]> => (await fetch(process.env.SITE_SENT!)).json()
