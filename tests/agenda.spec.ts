// The calendar of events. The list changes every week, so these tests read the page to know what to expect.
import { expect, isTestSite, now as siteNow, test, type Page } from './site'

const PAGE = '/agenda/'
const ARTICLE = '/evenements-saint-malo/'
const events = (page: Page) => page.locator('[data-ends]')
/** In the lists, where an event opens in place. */
const rows = (page: Page) => page.locator('details[data-ends]')
const cards = (page: Page) => page.locator('article[data-ends]')
/** Under the sticky header, and on the screen. */
const arrivedAt = async (page: Page, slug: string) => {
  const title = page.locator(`[id="${slug}"] h3`)
  await expect(title).toBeInViewport({ ratio: 1 })
  const gap = async () => {
    const header = (await page.locator('.cv-header-bar').boundingBox())!
    return (await page.locator(`[id="${slug}"]`).boundingBox())!.y - header.y - header.height
  }
  await expect.poll(gap, slug).toBeGreaterThanOrEqual(8)
}
const day = (from: Date, days: number) => new Date(from.getTime() + days * 86_400_000)
const parisDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(date)

test('a click on a card of "Et bientôt" moves nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(PAGE)
  const part = page.locator('section', { has: page.getByRole('heading', { name: 'Et bientôt' }) })
  const cards = part.locator('[data-ends]')
  await expect(cards).toHaveCount(3)
  await cards.first().scrollIntoViewIfNeeded()
  const places = async () => [await page.evaluate(() => scrollY), ...(await cards.evaluateAll((all) => all.map((card) => JSON.stringify(card.getBoundingClientRect()))))]
  const before = await places()
  for (const card of await cards.all()) {
    const { x, y } = (await card.locator('h3').boundingBox())!
    await page.mouse.click(x + 8, y + 8)
    await page.waitForTimeout(300)
    expect(await places()).toEqual(before)
  }
})

test('an event opens and closes with the keyboard, and its address can be shared', async ({ page }) => {
  await page.goto(PAGE)
  const event = rows(page).first()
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

for (const width of [1440, 390]) {
  test(`the address of an event leads to its card, or opens it in its list, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(PAGE)
    for (const slug of await Promise.all([cards(page).first(), cards(page).last(), rows(page).last()].map(async (event) => (await event.getAttribute('id'))!))) {
      await page.goto('about:blank')
      await page.goto(`${PAGE}#${slug}`)
      await arrivedAt(page, slug)
      const row = page.locator(`details[id="${slug}"]`)
      if (await row.count()) await expect(row).toHaveAttribute('open', '')
    }
  })
}

test('a card says everything, once, and has nothing to open', async ({ page }) => {
  await page.goto(PAGE)
  await expect(cards(page).locator('summary, details')).toHaveCount(0)
  for (const card of await cards(page).all()) {
    await expect(card.getByRole('link', { name: 'Ajouter à mon calendrier', exact: true })).toBeVisible()
    await expect(card.getByRole('link', { name: 'Ajouter à mon calendrier' })).toHaveText('Mon calendrier')
  }
  test.skip(!isTestSite, 'the rest is about the events of tests-unit/agenda-sample.json')
  const has = async (slug: string, texts: string[]) => {
    for (const text of texts) await expect(page.locator(`article[id="${slug}"]`), slug).toContainText(text)
  }
  await has('festival-cinema-japonais-contemporain', ['Du 6 au 12 janvier', 'Dinard', '14h à 22h', '18h', 'Adulte 7,50 €', 'Réduit 5 €', 'Réservation conseillée', 'Pass pour tout le festival', 'Tout public', 'En intérieur', 'Site officiel'])
  await has('sainte-ouine', ['17 janv.', '8 févr.', 'Je ne suis pas forcément fan', '11h à 20h', 'Payant', 'En extérieur', 'À lire avant d’y aller'])
  await expect(page.locator('#sainte-ouine .ag-articles a')).toHaveCount(2)
  // Its yellow label already says the day and the hour.
  const race = (await page.locator('#course-du-petit-gue').textContent())!
  expect(race).toContain('Samedi 9 janvier, 10h30')
  expect(race.match(/10h30/g)).toHaveLength(1)
  await page.goto('/en/events/')
  await has('festival-cinema-japonais-contemporain', ['Annual festival of contemporary Japanese cinema', '2pm to 10pm', 'Festival pass', 'All ages', 'Indoors', 'My calendar'])
  await expect(page.locator('#festival-cinema-japonais-contemporain').getByRole('link', { name: 'Add to my calendar', exact: true })).toBeVisible()
})

test('the cards of a line have the same height, and their buttons stand on one line', async ({ page }) => {
  for (const [width, path] of [[1440, PAGE], [1440, '/en/events/'], [1024, PAGE], [768, PAGE], [390, '/en/events/']] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(path)
    // Side by side, or one under the other at the same width.
    for (const card of await cards(page).all()) {
      const boxes = await card.locator('.ag-actions > *').evaluateAll((all) => all.map((button) => button.getBoundingClientRect().toJSON()))
      if (boxes.length > 1 && boxes[0].top !== boxes[1].top) expect(boxes[1].width, `${width}px ${path}`).toBe(boxes[0].width)
    }
    const all = await cards(page).evaluateAll((all) =>
      all.map((card) => ({ card: card.getBoundingClientRect(), button: card.querySelector('.ag-actions')!.getBoundingClientRect() })).map(({ card, button }) => ({ top: Math.round(card.top), bottom: Math.round(card.bottom), button: Math.round(button.bottom) }))
    )
    for (const one of all) for (const other of all) if (one.top === other.top) expect(other, `${width}px`).toEqual(one)
  }
})

test('a card alone on its line has its photo beside the words, which keep 300px', async ({ page }) => {
  for (const width of [640, 768, 1000]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(PAGE)
    const alone = (await cards(page).evaluateAll((all) =>
      all.filter((card) => card.querySelector('.ag-photo') && card.getBoundingClientRect().width > 600).map((card) => {
        const [photo, name] = ['.ag-photo', '.ag-name'].map((part) => card.querySelector(part)!.getBoundingClientRect())
        return { beside: photo.right < name.left, full: Math.round(photo.height - card.getBoundingClientRect().height), text: name.width }
      })
    ))
    expect(alone.length).toBeGreaterThan(0)
    for (const { beside, full, text } of alone) {
      expect({ beside, full }, `${width}px`).toEqual({ beside: true, full: 0 })
      expect(text, `${width}px`).toBeGreaterThanOrEqual(300)
    }
  }
})

test('a row opens smoothly in its list, and the page does not scroll', async ({ page }) => {
  await page.goto(PAGE)
  for (const row of await rows(page).all()) {
    const summary = row.locator('summary')
    await summary.scrollIntoViewIfNeeded()
    const before = [await page.evaluate(() => scrollY), (await summary.boundingBox())!.y]
    const heights = await row.evaluate(async (element) => {
      const seen: number[] = []
      element.querySelector('summary')!.click()
      for (const start = performance.now(); performance.now() - start < 400; ) {
        await new Promise(requestAnimationFrame)
        seen.push(element.getBoundingClientRect().height)
      }
      return seen
    })
    expect(heights.filter((height) => height > heights[0] + 1 && height < heights.at(-1)! - 1).length).toBeGreaterThan(2)
    expect([await page.evaluate(() => scrollY), (await summary.boundingBox())!.y]).toEqual(before)
  }
  // Nothing moves for who asked for it.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const row = rows(page).first()
  await row.locator('summary').click()
  await expect(row).not.toHaveAttribute('open')
  expect(await row.evaluate((element) => { element.querySelector('summary')!.click(); return element.getAnimations({ subtree: true }).filter((animation) => !(animation instanceof CSSTransition)).length })).toBe(0)
})

test('two quick clicks leave a row closed', async ({ page }) => {
  await page.goto(PAGE)
  const row = rows(page).first()
  await row.locator('summary').dblclick()
  await page.waitForTimeout(500)
  await expect(row).not.toHaveAttribute('open')
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`))
})

test('an opened event does not move, and its map link opens the map on it', async ({ page }) => {
  await page.goto(PAGE)
  const event = rows(page).filter({ has: page.getByRole('link', { name: 'Voir sur la carte', includeHidden: true }) }).last()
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
  await expect(page.locator('li[data-chosen]')).toContainText(name)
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
      await arrivedAt(page, slug)
      const row = page.locator(`details[id="${slug}"]`)
      if (await row.count()) await expect(row).toHaveAttribute('open', '')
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
    const ends = await events(page).evaluateAll((all) => all.map((event) => (event as HTMLElement).dataset.ends!))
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
    const photos = await page.locator('.ag-page .ag-photo').evaluateAll((all) => all.map((image) => (image as HTMLImageElement).src))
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
  await expect(cards(page).first().getByRole('link', { name: 'Ajouter à mon calendrier' })).toBeVisible()
  const event = rows(page).first()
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
    await rows(page).evaluateAll((all) => all.forEach((event) => ((event as HTMLDetailsElement).open = true)))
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
