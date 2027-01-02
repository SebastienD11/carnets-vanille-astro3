// The map of places. The list changes with Edito, so these tests read the page to know what to expect.
// Without enough places the page does not exist, and they are skipped.
import { expect, test, type Page } from '@playwright/test'

const PAGE = '/carte/'
const places = (page: Page) => page.locator('.mp-place:visible')
const chip = (page: Page, name: string) => page.locator('.mp-filters').getByRole('button', { name, exact: true })
const field = (page: Page) => page.getByPlaceholder('Chercher un lieu, une rue, une envie')
const ready = (page: Page) => expect(page.locator('[data-wait]')).toBeHidden()
const open = async (page: Page, address = PAGE) => {
  await page.goto(address)
  await ready(page)
}
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

test.beforeEach(async ({ request }) => {
  test.skip((await request.get(PAGE)).status() === 404, 'no map: the list is empty')
})

test('a filter is in the address, and a refresh keeps it', async ({ page }) => {
  await open(page)
  const all = await places(page).count()
  await chip(page, 'Plages').click()
  await expect(page).toHaveURL(/\?type=plage$/)
  const beaches = await places(page).count()
  expect(beaches).toBeLessThan(all)
  expect(await page.locator('.mp-place:visible:not([data-type="plage"])').count()).toBe(0)
  await page.reload()
  await expect(chip(page, 'Plages')).toHaveAttribute('aria-pressed', 'true')
  await expect(places(page)).toHaveCount(beaches)
  await chip(page, 'Plages').click()
  await expect(page).toHaveURL(/\/carte\/$/)
  await expect(places(page)).toHaveCount(all)
})

test('a place opens from the list, back closes it, and its address can be shared', async ({ page }) => {
  await open(page)
  const row = places(page).nth(5)
  const id = (await row.getAttribute('data-id'))!
  const name = (await row.locator('.mp-name').first().textContent())!.trim()
  await row.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`lieu=${id}$`))
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
  await expect(page.locator(`.mp-pin[data-id="${id}"]`)).toHaveAttribute('data-level', 'open')
  await expect(page.locator('.mp-place[data-current] a', { hasText: 'Y aller' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/carte\/$/)
  await expect(row.locator('summary')).toBeFocused()

  await open(page, `${PAGE}?lieu=${id}`)
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/carte\/$/)
  await expect(places(page).first()).toBeVisible()
})

test('a pin opens its place, and one place leads to the next', async ({ page }) => {
  await open(page)
  const pin = page.locator('.mp-pin[data-level="photo"]').first()
  const id = await pin.getAttribute('data-id')
  await pin.locator('.mp-dot').click()
  await expect(page).toHaveURL(new RegExp(`lieu=${id}$`))
  await page.locator('.mp-place[data-current] .mp-near').first().click()
  await expect(page).not.toHaveURL(new RegExp(`lieu=${id}$`))
  await page.getByRole('button', { name: 'Revenir à la liste' }).click()
  await expect(page).toHaveURL(/\/carte\/$/)
})

test('the search is in the address, and says when it finds nothing', async ({ page }) => {
  await open(page)
  const name = (await places(page).nth(1).locator('.mp-name').first().textContent())!.trim()
  await field(page).fill(name)
  await expect(places(page).filter({ hasText: name })).toBeVisible()
  await expect(page).toHaveURL(/\?q=/)
  await field(page).fill('zzzzzz')
  await expect(places(page)).toHaveCount(0)
  await expect(page.getByText('Rien pour « zzzzzz » ici.')).toBeVisible()
  await page.getByRole('button', { name: 'Voir toutes les adresses' }).click()
  await expect(places(page).first()).toBeVisible()
  await expect(field(page)).toHaveValue('')
})

test('every event is in the list, and only those with a position are on the map', async ({ page }) => {
  await open(page, `${PAGE}?type=evenements`)
  test.skip((await page.locator('.mp-event').count()) === 0, 'no event to come')
  const rows = page.locator('.mp-event:visible')
  const placed = page.locator('.mp-event[data-lat]:visible')
  const ids = await placed.evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.id).sort())
  const labels = page.locator('.mp-pin-date')
  if (ids.length > 0) await expect(labels.first().locator('.mp-date')).toBeVisible()
  const onMap = await labels.evaluateAll((items) => items.flatMap((item) => (item as HTMLElement).dataset.ids!.split(' ')).sort())
  expect(onMap).toEqual(ids)
  expect(await rows.count()).toBeGreaterThanOrEqual(ids.length)
  await expect(rows.first().locator('a')).toHaveAttribute('href', /^\/agenda\/#/)
})

test('an unknown place or filter in the address shows the whole map', async ({ page }) => {
  await open(page, `${PAGE}?type=licorne&lieu=nulle-part&sortie=rien`)
  await expect(chip(page, 'Tout')).toHaveAttribute('aria-pressed', 'true')
  expect(await places(page).count()).toBeGreaterThan(10)
})

test('when the map cannot load, the list still works', async ({ page }) => {
  await page.route('**/tuiles/**', (route) => route.abort())
  await page.goto(PAGE)
  await expect(page.getByText('La carte ne s’affiche pas.')).toBeVisible()
  await chip(page, 'Plages').click()
  await expect(places(page).first()).toBeVisible()
  await page.unroute('**/tuiles/**')
  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(page.getByText('La carte ne s’affiche pas.')).toBeHidden()
})

test('the credit is on the map, and nothing is wider than the window', async ({ page }) => {
  for (const width of [320, 390, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    await expect(page.getByRole('link', { name: '© OpenStreetMap' })).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
})

test('the wheel scrolls the page past the map', async ({ page }) => {
  await open(page)
  await page.mouse.move(900, 500)
  await page.mouse.wheel(0, 600)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300)
})

test.describe('on a phone', () => {
  test.use(phone)

  test('the list scrolls with the page, and a closed place leaves the reader where they were', async ({ page }) => {
    await open(page)
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' }))
    const row = places(page).filter({ has: page.locator('summary') }).nth(9)
    await row.locator('summary').tap()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    const close = page.getByRole('button', { name: 'Revenir à la liste' })
    await expect(close).toBeInViewport()
    await close.tap()
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500)
    await expect(row).toBeInViewport()
  })
})

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false })

  test('the page is the list of places, and each one opens', async ({ page }) => {
    await page.goto(PAGE)
    expect(await places(page).count()).toBeGreaterThan(10)
    await places(page).first().locator('summary').click()
    await expect(places(page).first().getByRole('link', { name: 'Y aller' })).toBeVisible()
  })
})

test('in an article, the numbers of the small map lead to the headings with the same numbers', async ({ page }) => {
  await page.goto(PAGE)
  const articles = await page.locator('.mp-place').evaluateAll((items) => items.flatMap((item) => (item as HTMLElement).dataset.articles!.split(' ')))
  const most = [...new Set(articles)].filter(Boolean).sort((a, b) => articles.filter((path) => path === b).length - articles.filter((path) => path === a).length)
  let checked = 0
  for (const path of most.slice(0, 6)) {
    if (!(await page.goto(path))!.ok()) continue
    const pins = page.locator('.cv-map li a[href^="#"]')
    for (const pin of await pins.all()) {
      const number = await pin.locator('.cv-number').textContent()
      const heading = page.locator(`[id="${(await pin.getAttribute('href'))!.slice(1)}"]`)
      await expect(heading).toHaveText(number!)
      checked++
    }
  }
  expect(checked).toBeGreaterThan(0)
  const map = page.locator('.cv-map')
  await expect(map.getByRole('link', { name: '© OpenStreetMap' })).toBeVisible()
})

for (const address of [PAGE, '/en/map/']) {
  test(`on a phone, the name of an opened place is never cut, on ${address}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ ...phone, baseURL })
    const page = await context.newPage()
    await open(page, address)
    const named = await page.locator('.mp-place').evaluateAll((all) => all.map((place) => ({ id: (place as HTMLElement).dataset.id!, length: place.querySelector('.mp-name')!.textContent!.trim().length })))
    const longest = [...named].sort((a, b) => b.length - a.length).slice(0, 3).map(({ id }) => id)
    // The one that was cut, when the list has it.
    const ids = [...named.map(({ id }) => id).filter((id) => id === 'la-buvette-des-bains'), ...longest]
    for (const id of ids) {
      await open(page, `${address}?lieu=${id}`)
      const label = page.locator(`.mp-pin[data-id="${id}"][data-level="open"] .mp-pin-name`)
      await expect(label).toBeVisible()
      await expect
        .poll(() => label.evaluate((element) => {
          const box = element.getBoundingClientRect()
          return box.left >= 0 && box.right <= innerWidth && element.scrollWidth <= element.clientWidth
        }), id)
        .toBe(true)
    }
    await context.close()
  })
}
