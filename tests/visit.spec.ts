import { expect, test, type Page } from './site'

// "Préparer sa visite", the button of the computers' header and the panel it opens (VisitMenu.astro).
const button = (page: Page) => page.locator('[data-visit] button')
const panel = (page: Page) => page.locator('#cv-visit')
const links = (page: Page) => panel(page).locator('a')
const open = async (page: Page) => {
  await button(page).click()
  await expect(panel(page)).toBeVisible()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'true')
}
const closed = async (page: Page) => {
  await expect(panel(page)).toBeHidden()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'false')
}
const pathOf = (url: string) => new URL(url).pathname

test.use({ viewport: { width: 1440, height: 900 } })

for (const { path, name, bar, all, count } of [
  { path: '/', name: 'Préparer sa visite', bar: ['/agenda/', '/carte/'], all: '/saint-malo/', count: 14 },
  { path: '/en/', name: 'Plan your visit', bar: ['/en/events/', '/en/map/'], all: '/en/saint-malo/', count: 11 }
]) {
  test(`the bar is short, and the panel has the links of the phone menu: ${path}`, async ({ page }) => {
    await page.goto(path)
    await expect(button(page)).toHaveAccessibleName(name)
    const inBar = page.locator('header nav > ul > li > a')
    expect(await inBar.evaluateAll((all) => all.map((link) => link.getAttribute('href')))).toEqual(bar)

    const phone = await page.locator('#cv-menu nav section:nth-of-type(-n+2) a').evaluateAll((all) => all.map((link) => link.getAttribute('href')!))
    // Right after what to do on any day, what is on.
    expect(phone[1]).toBe(bar[0])
    const mine = await links(page).evaluateAll((all) => all.map((link) => link.getAttribute('href')!))
    expect(mine).toHaveLength(count)
    expect(mine).toContain(all)
    expect(phone.filter((href) => !mine.includes(href))).toEqual(bar)
    // Only the tides of the French panel are not in the phone menu.
    expect(mine.filter((href) => !phone.includes(href))).toHaveLength(path === '/' ? 1 : 0)
  })

  test(`open, nothing moves in the bar and the panel stays in the page: ${path}`, async ({ page }) => {
    await page.goto(path)
    const places = () =>
      page.locator('.cv-header-bar').evaluate((element) =>
        [...element.querySelectorAll('a, button')].filter((item) => !item.closest('[popover]') && item.checkVisibility()).map((item) => JSON.stringify(item.getBoundingClientRect()))
      )
    for (const width of [1024, 1152, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      await page.waitForTimeout(300) // The bar slides to its new width.
      const before = await places()
      await open(page)
      await page.mouse.move(5, 500)
      expect(await places(), `${width}px`).toEqual(before)
      const box = (await panel(page).boundingBox())!
      const start = (await button(page).boundingBox())!
      expect(box.x, `${width}px`).toBeGreaterThanOrEqual(32)
      expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(width - 32)
      expect(box.x, `${width}px`).toBeLessThanOrEqual(start.x + start.width / 2)
      expect(box.y).toBeGreaterThan(start.y + start.height)
      expect(await panel(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await page.keyboard.press('Escape')
      await closed(page)
    }
  })
}

test('opens with a click, not on hover, and closes in every way', async ({ page }) => {
  await page.goto('/')
  await button(page).hover()
  await page.waitForTimeout(300)
  await closed(page)

  await open(page)
  await button(page).click()
  await closed(page)

  await open(page)
  await page.mouse.click(20, 600)
  await closed(page)
  expect(pathOf(page.url())).toBe('/')

  await open(page)
  await links(page).nth(2).focus()
  await page.keyboard.press('Escape')
  await closed(page)
  await expect(button(page)).toBeFocused()

  // Too small for this menu, then large again.
  await open(page)
  await page.setViewportSize({ width: 800, height: 900 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await closed(page)
})

test('works with the keyboard alone', async ({ page }) => {
  await page.goto('/')
  await button(page).focus()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  const count = await links(page).count()
  for (let index = 0; index < count; index++) {
    await page.keyboard.press('Tab')
    await expect(links(page).nth(index)).toBeFocused()
    await expect(links(page).nth(index)).toHaveCSS('outline-style', 'solid')
  }
  // Past the last link, the bar goes on and the panel closes.
  await page.keyboard.press('Tab')
  await expect(page.locator('header nav a[href="/agenda/"]')).toBeFocused()
  await closed(page)

  // Backwards, the button belongs to the panel. Before it, the panel closes.
  await button(page).focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(button(page)).toBeFocused()
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await closed(page)
  await expect(page.locator('header a[aria-label="Carnets Vanille"]')).toBeFocused()
})

test('never open after changing page or going back', async ({ page }) => {
  await page.goto('/')
  await open(page)
  const href = (await links(page).first().getAttribute('href'))!
  await links(page).first().click()
  await page.waitForURL((url) => url.pathname === href)
  await closed(page)
  // The page is one of the panel: the button and the link say so.
  await expect(button(page)).toHaveAttribute('aria-current', 'true')
  await expect(panel(page).locator('[aria-current="page"]')).toHaveAttribute('href', href)
  await open(page)
  await page.goBack()
  await page.waitForURL((url) => url.pathname === '/')
  await closed(page)
  await expect(button(page)).not.toHaveAttribute('aria-current')
  await page.goForward()
  await page.waitForURL((url) => url.pathname === href)
  await closed(page)
})

test('the photos load when the panel opens', async ({ page }) => {
  await page.goto('/404-for-sure/')
  const loaded = () => panel(page).locator('img').evaluateAll((all) => all.filter((image) => (image as HTMLImageElement).currentSrc && (image as HTMLImageElement).complete).length)
  await page.waitForLoadState('networkidle')
  expect(await loaded()).toBe(0)
  await open(page)
  await expect.poll(loaded).toBe(7)
})

test('a low window lets the panel scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 320 })
  await page.goto('/')
  await open(page)
  const box = (await panel(page).boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(320)
  await links(page).nth(5).focus()
  await expect(links(page).nth(5)).toBeInViewport({ ratio: 1 })
})

test('after scrolling, the panel stays under the floating bar', async ({ page }) => {
  await page.goto('/')
  await page.mouse.wheel(0, 900)
  await expect(page.locator('[data-header]')).toHaveAttribute('data-scrolled')
  await page.waitForTimeout(300)
  await open(page)
  const bar = (await page.locator('.cv-header-bar').boundingBox())!
  const box = (await panel(page).boundingBox())!
  expect(box.y - bar.y - bar.height).toBeCloseTo(8, 0)
})

test('the search, the languages and the ebook button have the same space between them', async ({ page }) => {
  await page.goto('/')
  const tools = await page.locator('header [data-dialog-open="cv-search"]').evaluate((element) =>
    [...element.parentElement!.children].filter((item) => item.checkVisibility()).map((item) => item.getBoundingClientRect()).map(({ left, right }) => ({ left, right }))
  )
  expect(tools).toHaveLength(3)
  expect(tools[1].left - tools[0].right).toBeCloseTo(16, 0)
  expect(tools[2].left - tools[1].right).toBeCloseTo(16, 0)
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('the panel still opens and closes', async ({ page }) => {
    await page.goto('/')
    await expect(panel(page)).toBeHidden()
    await button(page).click()
    await expect(links(page).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
  })
})
