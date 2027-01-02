import { expect, test, type Page } from './site'

// The gull of a newsletter card brings its letter to the panel, and takes it back.

const CHUNK = '**/letterFlight.*.js'

/** Which gulls can be seen: on a card, in the air, on the panel. */
const gulls = (page: Page) =>
  page.evaluate(() => {
    const seen = (element: Element | null) => !!element?.checkVisibility({ visibilityProperty: true })
    const places = []
    for (const card of document.querySelectorAll('[data-gull-card]')) if (seen(card)) places.push('card')
    if (document.querySelector('#cv-letter-flight')?.matches(':popover-open')) places.push('air')
    if (seen(document.querySelector('[data-gull-perched]'))) places.push('panel')
    return places.join('+')
  })

/** Notes, at every frame, which gulls can be seen and where the flying one is. */
const record = (page: Page) =>
  page.evaluate(() => {
    const log: { count: number; x?: number; y?: number; view?: string; time: number }[] = []
    Object.assign(window, { log })
    const seen = (element: Element | null) => !!element?.checkVisibility({ visibilityProperty: true })
    const note = (time: number) => {
      const layer = document.querySelector('#cv-letter-flight')
      const flying = !!layer?.matches(':popover-open')
      const count = [...document.querySelectorAll('[data-gull-card], [data-gull-perched]')].filter(seen).length + Number(flying)
      const body = flying ? [...layer!.querySelectorAll<SVGGElement>('[data-part=side],[data-part=quarter],[data-part=front]')].find((part) => part.style.display !== 'none') : undefined
      const place = body?.getAttribute('transform')?.match(/translate\((\S+) (\S+)\)/)
      log.push({ count, time, view: body?.dataset.part, ...(place && { x: +place[1], y: +place[2] }) })
      requestAnimationFrame(note)
    }
    requestAnimationFrame(note)
  })
type Log = { count: number; x?: number; y?: number; view?: string; time: number }[]
const recorded = (page: Page) => page.evaluate(() => (window as unknown as { log: Log }).log)

/** Never two gulls, never none, and no jump. */
function expectOneGull(log: Log) {
  expect(log.map(({ count }) => count).filter((count) => count !== 1)).toEqual([])
  for (let i = 1; i < log.length; i++) {
    const [a, b] = [log[i - 1], log[i]]
    if (a.x === undefined || b.x === undefined || a.view !== b.view) continue
    // The fastest it flies is about 1.8 px per ms.
    expect(Math.hypot(b.x - a.x, b.y! - a.y!)).toBeLessThan(30 + 3 * (b.time - a.time))
  }
}

const opener = (page: Page) => page.locator('main [data-dialog-open="cv-newsletter"]:visible').first()
const panel = (page: Page) => page.locator('#cv-newsletter')

async function visit(page: Page, card: 'list' | 'wide', home = '/') {
  await page.goto(home)
  if (card === 'wide') {
    const href = await page.locator('main li h3 a, main li a:has(h3)').first().getAttribute('href')
    await page.goto(new URL(href!, page.url()).pathname)
  }
  await opener(page).evaluate((button) => button.scrollIntoView({ block: 'center' }))
}

/** Points at the button long enough for the flight to load. */
async function ready(page: Page) {
  const loaded = page.waitForResponse(CHUNK)
  await opener(page).hover()
  await (await loaded).finished()
  await expect(page.locator('#cv-letter-flight')).toBeAttached()
}

for (const [card, width, home] of [
  ['list', 1280, '/'],
  ['list', 390, '/en/'],
  ['wide', 768, '/'],
  ['wide', 1280, '/en/'],
  ['wide', 390, '/']
] as const) {
  test(`from the ${card} card at ${width}px on ${home}, one gull goes there and back`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await visit(page, card, home)
    await ready(page)
    const size = () => page.locator('main .bg-vanille:visible', { has: page.locator('[data-gull-card]') }).first().boundingBox()
    const before = await size()
    await record(page)
    await opener(page).click()
    await expect.poll(() => gulls(page), { intervals: [100] }).toBe('air')
    // The panel can be used from the first moment.
    await panel(page).locator('#nl-firstName').fill('Test')
    await expect.poll(() => gulls(page), { timeout: 8000, intervals: [100] }).toBe('panel')
    await expect(panel(page).locator('[data-gull-paper]')).toBeVisible()
    expect(await size()).toEqual(before)

    await panel(page).locator('[data-dialog-close]').click()
    await expect(opener(page)).toBeFocused()
    await expect.poll(() => gulls(page), { timeout: 8000, intervals: [100] }).toBe('card')
    const log = await recorded(page)
    expectOneGull(log)
    if (card === 'wide' && width === 768) expect(log.some(({ view }) => view === 'front')).toBe(true)
  })
}

for (const moment of [60, 300, 700, 1200, 1900]) {
  test(`closed ${moment} ms after opening, then opened again on the way back`, async ({ page }) => {
    await visit(page, 'list')
    await ready(page)
    await record(page)
    await opener(page).click()
    await page.waitForTimeout(moment)
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await page.waitForTimeout(moment / 2)
    await opener(page).press('Enter')
    await expect.poll(() => gulls(page), { timeout: 8000, intervals: [100] }).toBe('panel')
    await page.keyboard.press('Escape')
    await expect.poll(() => gulls(page), { timeout: 8000, intervals: [100] }).toBe('card')
    expectOneGull(await recorded(page))
  })
}

test('the window changes and the page scrolls on the way', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await visit(page, 'wide')
  await ready(page)
  await opener(page).click()
  await page.waitForTimeout(400)
  // Under 1024px the article shows its other card.
  await page.setViewportSize({ width: 800, height: 700 })
  await expect.poll(() => gulls(page), { timeout: 8000, intervals: [100] }).toBe('panel')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(() => gulls(page), { timeout: 8000, intervals: [100] }).toBe('card')
})

test('opened without a card, the gull and its letter are already there', async ({ page }) => {
  await visit(page, 'list')
  await page.evaluate(() => {
    const button = document.createElement('button')
    button.dataset.dialogOpen = 'cv-newsletter'
    document.body.append(button)
    button.click()
  })
  expect(await gulls(page)).toBe('panel')
  await page.keyboard.press('Escape')
  await expect.poll(() => gulls(page), { intervals: [100] }).toBe('card')
})

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  test('nothing flies and the flight is not even loaded', async ({ page }) => {
    let asked = 0
    page.on('request', (request) => (asked += Number(request.url().includes('letterFlight'))))
    await visit(page, 'list')
    await opener(page).click()
    expect(await gulls(page)).toBe('panel')
    await expect(panel(page).locator('[data-gull-paper]')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect.poll(() => gulls(page), { intervals: [100] }).toBe('card')
    expect(asked).toBe(0)
  })
})

test('the panel works when the flight cannot load', async ({ page }) => {
  await page.route(CHUNK, (route) => route.abort())
  await visit(page, 'list')
  await opener(page).click()
  await expect(panel(page)).toBeVisible()
  await expect.poll(() => gulls(page), { intervals: [100] }).toBe('panel')
  await page.keyboard.press('Escape')
  await expect.poll(() => gulls(page), { intervals: [100] }).toBe('card')
})

test('a flight that loads too late is not waited for', async ({ page }) => {
  await page.route(CHUNK, async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.continue()
  })
  await visit(page, 'list')
  await opener(page).click()
  await expect(panel(page)).toBeVisible()
  await expect.poll(() => gulls(page), { timeout: 1200 }).toBe('panel')
  await page.waitForTimeout(1500)
  expect(await gulls(page)).toBe('panel')
})

test('after a sign-up the gull is back on its card', async ({ page }) => {
  // Mocked: nothing may reach the real MailerLite.
  await page.route('**/api/mailerlite', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await visit(page, 'list')
  await ready(page)
  await opener(page).click()
  await panel(page).locator('#nl-firstName').fill('Test')
  await panel(page).locator('#nl-email').fill('test@example.com')
  await panel(page).locator('[type="submit"]').click()
  await expect(panel(page).locator('[data-newsletter-thanks]')).toBeVisible()
  expect(await gulls(page)).toBe('')
  await expect(panel(page).locator('[data-gull-paper]')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect.poll(() => gulls(page), { intervals: [100] }).toBe('card')
})

test('nothing of the flight loads with the page, and it is hidden from screen readers', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await visit(page, 'list')
  await page.waitForLoadState('networkidle')
  expect(asked.filter((url) => /letterFlight|gull-perched/.test(url))).toEqual([])
  await ready(page)
  const layer = page.locator('#cv-letter-flight')
  await expect(layer).toHaveAttribute('aria-hidden', 'true')
  await expect(layer).toHaveCSS('pointer-events', 'none')
})
