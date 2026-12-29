import { expect, test, type Page } from '@playwright/test'

const PAGE = '/saint-malo/'

/** Scroll positions seen on the way, one per frame. */
const record = (page: Page) =>
  page.evaluate(() => {
    const seen = ((window as any).seen = [scrollY])
    const frame = () => {
      if (seen.at(-1) !== scrollY) seen.push(scrollY)
      requestAnimationFrame(frame)
    }
    frame()
  })
const seen = (page: Page) => page.evaluate(() => (window as any).seen.length as number)
const settled = (page: Page) => expect(page.locator('html')).not.toHaveAttribute('style', /smooth/, { timeout: 10_000 })
const top = (page: Page, id: string) => page.locator(id).evaluate((section) => Math.round(section.getBoundingClientRect().top))

test('a link to a section scrolls there smoothly, even if the page grows on the way', async ({ page }) => {
  await page.goto(PAGE)
  const pill = page.locator('a.cv-btn[href="#section-3"]')
  await pill.click()
  await settled(page)
  const expected = await top(page, '#section-3')

  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await record(page)
  await pill.click()
  await page.waitForTimeout(150)
  await page.evaluate(() => document.querySelector('#section-1')!.insertAdjacentHTML('beforeend', '<div style="height:700px"></div>'))
  await settled(page)

  expect(await seen(page)).toBeGreaterThan(8)
  expect(Math.abs((await top(page, '#section-3')) - expected)).toBeLessThan(3)
  expect(new URL(page.url()).hash).toBe('#section-3')
})

test('reduced motion and arriving on a section stay instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(PAGE)
  await record(page)
  await page.locator('a.cv-btn[href="#section-3"]').click()
  await settled(page)
  expect(await seen(page)).toBeLessThan(4)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.goto(`${PAGE}#section-3`)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto')
})
