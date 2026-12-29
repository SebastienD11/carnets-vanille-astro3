import { expect, test, type Page } from '@playwright/test'

const LIST = '**/search/fr.json'
const panel = (page: Page) => page.locator('#cv-search')
const field = (page: Page) => panel(page).getByRole('searchbox')
const screen = (page: Page, name: string) => panel(page).locator(`[data-search-screen="${name}"]`)
const titles = (page: Page) => panel(page).locator('[data-search-results] [data-search-title]')
const open = (page: Page) => page.locator('header [data-dialog-open="cv-search"]').click()

test('opens on suggestions and three guides, with nothing loaded before', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(new URL(request.url()).pathname))
  await page.goto('/')
  await page.waitForLoadState('load')
  await page.waitForTimeout(500)
  expect(asked.filter((path) => /^\/search\/|panel/.test(path))).toEqual([])

  await open(page)
  await expect(field(page)).toBeFocused()
  await expect(screen(page, 'start').getByRole('heading', { level: 2 })).toHaveText('Qu’est-ce qui vous ferait plaisir ?')
  await expect(screen(page, 'start').getByRole('link')).toHaveCount(3)
  await expect.poll(() => asked.filter((path) => path === '/search/fr.json').length).toBe(1)
})

for (const { url, first } of [
  {
    url: '/',
    first: {
      'Une galette': /crêperies de Saint-Malo/,
      'Une plage': /plages de Saint-Malo/,
      'Me garer': /Où se garer à Saint-Malo/,
      'Avec les enfants': /Saint-Malo.*enfants|enfants.*Saint-Malo/,
      'Il pleut…': /quand il pleut/,
      'Une balade': /GR34/
    }
  },
  {
    url: '/en/',
    first: {
      'A beach': /Emerald Coast/,
      Oysters: /Cancale/,
      'Somewhere to park': /Parking Saint-Malo/,
      'The tides': /Tides/,
      'A castle': /Dinan/,
      'A walk': /./
    }
  }
]) {
  test(`every suggestion leads to good results on ${url}`, async ({ page }) => {
    await page.goto(url)
    await open(page)
    const ideas = screen(page, 'start').getByRole('button')
    await expect(ideas).toHaveText(Object.keys(first))
    for (const [label, title] of Object.entries(first)) {
      await ideas.getByText(label, { exact: true }).click()
      await expect(titles(page).first(), label).toHaveText(title)
      expect(await titles(page).count(), label).toBeGreaterThan(1)
      await panel(page).locator('[data-search-clear]').click()
      await expect(screen(page, 'start')).toBeVisible()
    }
  })
}

test('shows results as the reader types: a count, a large first match, then rows', async ({ page }) => {
  await page.goto('/')
  await open(page)
  await field(page).pressSequentially('creperie')
  const results = screen(page, 'results')
  await expect(titles(page).first()).toHaveText(/crêperies de Saint-Malo/)
  const count = await titles(page).count()
  await expect(results.getByRole('heading', { level: 2 })).toHaveText(`${count} pages dans mes carnets`)
  await expect(results.getByText('Je commencerais par là')).toHaveCount(1)
  await expect(results.locator('[data-search-topic]').first()).toHaveText('Où manger')
  await expect(panel(page).getByRole('status')).toHaveText(`${count} pages dans mes carnets`)

  // Every photo and every page exists.
  for (const image of await results.locator('img').all()) {
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
  }
  await results.getByRole('link').first().click()
  await expect(page).toHaveURL(/\/creperies-saint-malo\/$/)
})

test('answers in well under 0.2 seconds once the list is there', async ({ page }) => {
  await page.goto('/')
  await open(page)
  await field(page).fill('plage')
  await expect(titles(page).first()).toBeVisible()
  const times = await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#cv-search input')!
    return ['galette', 'parking', 'paking', 'mont saint-michel', 'où manger avec des enfants quand il pleut', 'sushi volant'].map((words) => {
      const start = performance.now()
      input.value = words
      input.dispatchEvent(new Event('input'))
      document.querySelector('#cv-search')!.getBoundingClientRect()
      return performance.now() - start
    })
  })
  console.log('search times (ms):', times.map((time) => time.toFixed(1)).join(', '))
  expect(Math.max(...times)).toBeLessThan(200)
})

test('waits with the cone only when the wait is long', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(LIST, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/')
  await open(page)
  await field(page).fill('galette')
  await page.waitForTimeout(500)
  await expect(screen(page, 'loading')).toBeHidden()
  await expect(screen(page, 'loading')).toBeVisible()
  await expect(screen(page, 'loading').locator('svg')).toBeVisible()
  await expect(panel(page).getByRole('status')).toHaveText('Je fouille dans mes carnets…')
  await expect(screen(page, 'loading').locator('[data-shown]')).toHaveText(/marée descende/, { timeout: 4000 })
  release()
  await expect(titles(page).first()).toHaveText(/crêperies/)
})

test('a quick list never shows the cone', async ({ page }) => {
  await page.route(LIST, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.continue()
  })
  await page.goto('/')
  await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>('#cv-search')!
    const states = ((window as any).states = [] as string[])
    new MutationObserver(() => states.push(dialog.dataset.state!)).observe(dialog, { attributeFilter: ['data-state'] })
  })
  await open(page)
  await field(page).fill('galette')
  await expect(titles(page).first()).toBeVisible()
  expect(await page.evaluate(() => (window as any).states)).toEqual(['results'])
})

test('nothing found: the gull, the words, and other ideas', async ({ page }) => {
  await page.goto('/')
  await open(page)
  await field(page).fill('sushi volant')
  const empty = screen(page, 'empty')
  await expect(empty.getByRole('heading')).toHaveText('Un goéland est passé avant vous.')
  await expect(empty.locator('svg')).toBeVisible()
  await expect(empty).toContainText('Je n’ai rien sur « sushi volant ».')
  await expect(panel(page).getByRole('status')).toContainText('Un goéland est passé avant vous.')
  for (const [label, title] of Object.entries({ 'Un brunch': /Brunch à Saint-Malo/, 'Une galette': /crêperies/ })) {
    await field(page).fill('sushi volant')
    await empty.getByRole('button', { name: label }).click()
    await expect(titles(page).first()).toHaveText(title)
  }
  // Typed text is shown as text.
  await field(page).fill('<img src=x> $& zzz')
  await expect(empty).toContainText('« <img src=x> $& zzz »')
})

test('an error can be tried again', async ({ page }) => {
  await page.route(LIST, (route) => route.abort())
  await page.goto('/')
  await open(page)
  await expect(screen(page, 'start')).toBeVisible()
  await field(page).fill('galette')
  const error = screen(page, 'error')
  await expect(error.getByRole('heading')).toHaveText('La marée a emporté mes carnets.')
  await error.getByRole('button', { name: 'Réessayer' }).click()
  await expect(screen(page, 'loading')).toBeVisible()
  await expect(error).toBeVisible()
  await page.unroute(LIST)
  await error.getByRole('button', { name: 'Réessayer' }).click()
  await expect(titles(page).first()).toHaveText(/crêperies/)
})

test('works with the keyboard alone', async ({ page }) => {
  await page.goto('/')
  const button = page.locator('header [data-dialog-open="cv-search"]')
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(field(page)).toBeFocused()
  await page.keyboard.type('parking')
  await expect(titles(page).first()).toBeVisible()
  const links = screen(page, 'results').getByRole('link')
  await page.keyboard.press('ArrowDown')
  await expect(links.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(links.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(button).toBeFocused()

  // A suggestion chosen with the keyboard gives the focus to the field.
  await page.keyboard.press('Enter')
  await field(page).fill('')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(field(page)).toHaveValue('galette')
  await expect(field(page)).toBeFocused()
})

test('works from the menu on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await page.goto('/en/')
  await page.locator('[data-dialog-open="cv-menu"]').tap()
  await page.locator('#cv-menu [data-dialog-open="cv-search"]').tap()
  await expect(page.locator('#cv-menu')).toBeHidden()
  await expect(field(page)).toBeFocused()
  await screen(page, 'start').getByRole('button', { name: 'Oysters' }).tap()
  await expect(titles(page).first()).toHaveText(/Cancale/)
  await expect(screen(page, 'results').getByRole('link').first()).toHaveAttribute('href', /^\/en\//)
  // A tap beside the results leaves the panel open.
  await page.touchscreen.tap(195, 830)
  await expect(panel(page)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await context.close()
})

test('reduced motion stops the drawing and the lines', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(LIST, () => {})
  await page.goto('/')
  await open(page)
  await field(page).fill('galette')
  await expect(screen(page, 'loading')).toBeVisible()
  expect(await screen(page, 'loading').evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0)
  await page.waitForTimeout(2600)
  await expect(screen(page, 'loading').locator('[data-shown]')).toHaveText(/goélands/)
})

for (const [url, title] of [
  ['/?s=parking', /Où se garer/],
  ['/en/?s=parking', /Parking Saint-Malo/]
] as const) {
  test(`the address given to search engines opens the search: ${url}`, async ({ page }) => {
    await page.goto(url)
    await expect(field(page)).toHaveValue('parking')
    await expect(titles(page).first()).toHaveText(title)
  })
}
