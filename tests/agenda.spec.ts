// The calendar of events. The list changes every week, so these tests read the page to know what to expect.
import { expect, now as siteNow, test, type Page } from './site'

const PAGE = '/agenda/'
const ARTICLE = '/evenements-saint-malo/'
const events = (page: Page) => page.locator('details[data-ends]')
const day = (from: Date, days: number) => new Date(from.getTime() + days * 86_400_000)
const parisDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(date)

test('an event opens and closes with the keyboard, and its address can be shared', async ({ page }) => {
  await page.goto(PAGE)
  const event = events(page).first()
  const slug = (await event.getAttribute('id'))!
  await event.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(event).toHaveAttribute('open', '')
  await expect(event.getByRole('link', { name: 'Ajouter à mon calendrier' })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`#${slug}$`))
  await expect(event.locator('summary')).toBeInViewport()
  await page.keyboard.press('Space')
  await expect(event).not.toHaveAttribute('open')
})

test('the address of an event opens it and goes to it', async ({ page }) => {
  await page.goto(PAGE)
  const slug = (await events(page).last().getAttribute('id'))!
  await page.goto('about:blank')
  await page.goto(`${PAGE}#${slug}`)
  const event = page.locator(`[id="${slug}"]`)
  await expect(event).toHaveAttribute('open', '')
  await expect(event.locator('h3')).toBeInViewport()
})

test('an opened event does not move, and its map link opens the map on it', async ({ page }) => {
  await page.goto(PAGE)
  const event = events(page).filter({ has: page.getByRole('link', { name: 'Voir sur la carte', includeHidden: true }) }).last()
  test.skip((await event.count()) === 0, 'no event with a position')
  const slug = (await event.getAttribute('id'))!
  const name = (await event.locator('h3').textContent())!.trim()
  const summary = event.locator('summary')
  await summary.scrollIntoViewIfNeeded()
  const before = (await summary.boundingBox())!.y
  await summary.click()
  await expect(event).toHaveAttribute('open', '')
  expect(Math.abs((await summary.boundingBox())!.y - before)).toBeLessThan(1)
  await event.getByRole('link', { name: 'Voir sur la carte' }).click()
  await expect(page).toHaveURL(new RegExp(`/carte/\\?sortie=${slug}$`))
  await expect(page.locator('[data-chosen]')).toContainText(name)
})

test('every marked day goes to an event, and none of them is over', async ({ page }) => {
  // The way there is not what is tested: without the smooth scrolling.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const days of [0, 6]) {
    const now = day(siteNow(), days)
    await page.clock.setFixedTime(now)
    await page.goto(PAGE)
    const marks = page.locator('.ag-calendar a')
    for (const mark of await marks.all()) {
      const slug = (await mark.getAttribute('href'))!.slice(1)
      expect(await mark.getAttribute('data-day'), slug).toBeTruthy()
      expect((await mark.getAttribute('data-day'))! >= parisDay(now), slug).toBe(true)
      await mark.click()
      await expect(page.locator(`[id="${slug}"]`)).toHaveAttribute('open', '')
      await expect(page.locator(`[id="${slug}"] h3`)).toBeInViewport()
    }
  }
})

test('the calendar file is a real one', async ({ page, request }) => {
  await page.goto(PAGE)
  const slug = await events(page).first().getAttribute('id')
  const response = await request.get(`/agenda/${slug}.ics`)
  expect(response.headers()['content-type']).toContain('text/calendar')
  const text = await response.text()
  expect(text).toMatch(/^BEGIN:VCALENDAR\r\n/)
  expect(text).toMatch(/\r\nDTSTART(;VALUE=DATE)?:\d{8}/)
  expect(text).toMatch(/END:VCALENDAR\r\n$/)
})

test('what is over does not show, even when the page was made days ago', async ({ page }) => {
  for (const days of [4, 9, 20, 60]) {
    const now = day(siteNow(), days)
    await page.clock.setFixedTime(now)
    await page.goto(PAGE)
    const ends = await events(page).evaluateAll((all) => all.map((event) => event.dataset.ends!))
    expect(ends.filter((end) => end < parisDay(now))).toEqual([])
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (days >= 20) {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('L’agenda de Saint-Malo et autour')
      await expect(page.locator('[data-weekend]')).toHaveCount(0)
    }
  }
})

test('one card leads to the events article, in every state of the page', async ({ page }) => {
  for (const days of [0, 6, 9, 20, 60]) {
    await page.clock.setFixedTime(day(siteNow(), days))
    await page.goto(PAGE)
    const link = page.locator('.ag-page').getByRole('link', { name: 'mois par mois, dans mon article' })
    await expect(link).toHaveCount(1)
    await expect(link).toHaveAttribute('href', ARTICLE)
    const photos = await page.locator('.ag-page .ag-card > :is(summary, a) > img').evaluateAll((all) => all.map((image) => (image as HTMLImageElement).src))
    const own = await link.locator('img').evaluate((image) => (image as HTMLImageElement).src)
    expect(photos.filter((src) => src === own)).toHaveLength(1)
    // Right under this weekend, before every other part.
    const top = (await link.boundingBox())!.y
    for (const heading of await page.locator('.ag-page h2').all()) expect((await heading.boundingBox())!.y).toBeGreaterThan(top)
    if (days < 6) expect(top).toBeGreaterThan((await page.locator('#ce-week-end').boundingBox())!.y)
  }
  const title = await page.locator('.ag-article .ag-name').textContent()
  await page.locator('.ag-article').click({ position: { x: 8, y: 20 } })
  await expect(page).toHaveURL(new RegExp(`${ARTICLE}$`))
  await expect(page.locator('h1')).toHaveText(title!.trim(), { useInnerText: true })
})

test('the events tile of the Home opens the calendar, its article card the article', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator(`main a[href="${ARTICLE}"]`).first()).toContainText('Les événements et festivals')
  const tile = page.locator(`main a[href="${PAGE}"]`)
  await expect(tile).toContainText('Les événements')
  await tile.click()
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`))
  await page.goBack()
  await expect(tile).toBeVisible()
  await page.goto('/en/')
  await expect(page.locator(`main a[href="${PAGE}"]`)).toHaveCount(0)
})

test('the page makes sense without any script', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  const page = await context.newPage()
  await page.goto(PAGE)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ce week-end')
  const event = events(page).first()
  await event.locator('summary').click()
  await expect(event.getByRole('link', { name: 'Ajouter à mon calendrier' })).toBeVisible()
  await context.close()
})

for (const width of [1440, 1280, 1024, 768, 390, 320]) {
  test(`nothing goes past the screen at ${width} px, closed or open`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(PAGE)
    const past = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(await past()).toBeLessThanOrEqual(0)
    await events(page).evaluateAll((all) => all.forEach((event) => ((event as HTMLDetailsElement).open = true)))
    expect(await past()).toBeLessThanOrEqual(0)
  })
}

for (const [name, width] of [['desktop', 1440], ['phone', 390]] as const) {
  test(`the article shows this weekend once on a ${name}, with the way to the calendar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(ARTICLE)
    const block = page.getByRole('complementary', { name: 'L’agenda' })
    await expect(block).toHaveCount(1)
    await expect(block.getByRole('heading')).toContainText('Ce week-end')
    const [title, box, section] = await Promise.all([page.locator('h1'), block, page.getByRole('heading', { level: 2, name: 'en hiver' })].map((element) => element.boundingBox()))
    expect(box!.y).toBeGreaterThan(title!.y)
    expect(section!.y).toBeGreaterThan(box!.y)
    if (name === 'desktop') {
      // After the first paragraph, with the gull above it clear of the text.
      const text = await page.locator('.cv-prose > p').first().boundingBox()
      const gull = await block.locator('img').first().boundingBox()
      expect(gull!.y).toBeGreaterThan(text!.y + text!.height)
      expect(await page.locator('.cv-prose > p').first().evaluate((first) => first.nextElementSibling?.id)).toBe('ce-week-end')
    }
    await block.getByRole('link', { name: 'Voir tout l’agenda' }).click()
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`))
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ce week-end')
  })
}

test('search engines find the page, the site search too', async ({ page, request }) => {
  await page.goto(PAGE)
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/agenda\/$/)
  const data = (await page.locator('script[type="application/ld+json"]').allTextContents()).join()
  expect(data).toContain('"Event"')
  expect(await (await request.get('/sitemap-agenda.xml')).text()).toContain('/agenda/</loc>')
  expect(await (await request.get('/search/fr.json')).text()).toContain('/agenda/')
  expect(await (await request.get('/search/en.json')).text()).not.toContain('/agenda/')
})
