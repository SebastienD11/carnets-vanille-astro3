import { expect, test, type Page } from './site'

// The gull that opens and closes the menu, below the desktop width.
const menu = (page: Page) => page.locator('#cv-menu')
const opener = (page: Page) => page.locator('header [data-dialog-open="cv-menu"]')
const closer = (page: Page) => menu(page).locator('[data-dialog-close]')
const search = (page: Page) => page.locator('header [data-dialog-open="cv-search"]')
/** Opens the menu and waits until it covers the page. */
const open = async (page: Page) => {
  await opener(page).click()
  await settled(page)
}
const settled = (page: Page) =>
  expect
    .poll(() => menu(page).evaluate((element) => element.getAnimations({ subtree: true }).length), { intervals: [50] })
    .toBe(0)
/** For the tests that open the menu at many widths, and only look at it once it is still. */
const quickly = async (page: Page) => {
  const browser = await page.context().newCDPSession(page)
  await browser.send('Animation.enable')
  await browser.send('Animation.setPlaybackRate', { playbackRate: 10 })
}
/** The word that shows, among those drawn on a badge. */
const word = (page: Page, badge: ReturnType<typeof opener>) =>
  badge
    .locator('text')
    .evaluateAll((words) =>
      words.filter((text) => getComputedStyle(text).opacity === '1').map((text) => text.textContent)
    )

test.use({ viewport: { width: 390, height: 844 } })

for (const { path, close } of [
  { path: '/', close: 'Fermer' },
  { path: '/saint-malo/', close: 'Fermer' },
  { path: '/en/', close: 'Close' }
]) {
  test(`the button says Menu, then ${close}, and stays exactly in place: ${path}`, async ({
    page
  }) => {
    await quickly(page)
    await page.goto(path)
    for (const width of [320, 360, 390, 430, 767, 768, 1023]) {
      await page.setViewportSize({ width, height: 844 })
      await expect(opener(page)).toHaveAccessibleName('Menu')
      await expect(opener(page)).toHaveAttribute('aria-expanded', 'false')
      expect(await word(page, opener(page))).toEqual(['Menu'])
      const place = (badge: ReturnType<typeof opener>) =>
        badge.evaluate((button) =>
          [button, button.querySelector('svg')!, button.querySelector('[data-dialog-origin]')!].map(
            (element) => {
              const { x, y, width, height } = element.getBoundingClientRect()
              return { x, y, width, height }
            }
          )
        )
      const before = await place(opener(page))

      await open(page)
      await expect(closer(page)).toHaveAccessibleName(close)
      await expect(closer(page)).toHaveAttribute('aria-expanded', 'true')
      await expect(opener(page)).toHaveAttribute('aria-expanded', 'true')
      expect(await word(page, closer(page))).toEqual([close])
      expect(await place(closer(page)), `${width}px`).toEqual(before)

      // The circle grows from the middle of the badge.
      const from = await menu(page).evaluate((element) => {
        // "circle(… at calc(100% - 38px) 21px)": its place is given from the right.
        const at = getComputedStyle(element).clipPath.split(' at ')[1].replace('100%', '')
        const [right, y] = at.match(/[\d.]+(?=px)/g)!.map(Number)
        return { x: element.getBoundingClientRect().right - right, y }
      })
      const [, , circle] = before
      expect(from.x, `${width}px`).toBeCloseTo(circle.x + circle.width / 2, 1)
      expect(from.y, `${width}px`).toBeCloseTo(circle.y + circle.height / 2, 1)

      await closer(page).click()
      await expect(menu(page)).toBeHidden()
      await expect(opener(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(opener(page)).toBeFocused()
    }
  })

  test(`nothing overlaps or is cut in the bar: ${path}`, async ({ page }) => {
    await quickly(page)
    await page.goto(path)
    for (const width of [320, 360, 390, 430, 768, 1023]) {
      await page.setViewportSize({ width, height: 844 })
      const box = async (target: ReturnType<typeof opener>) => (await target.boundingBox())!
      const logo = await box(page.locator('header a[aria-label="Carnets Vanille"]'))
      const glass = await box(search(page))
      const gull = await box(opener(page))
      for (const area of [glass, gull]) {
        expect(area.width).toBeGreaterThanOrEqual(44)
        expect(area.height).toBeGreaterThanOrEqual(44)
      }
      expect(logo.x + logo.width, `${width}px`).toBeLessThanOrEqual(glass.x)
      expect(glass.x + glass.width, `${width}px`).toBeLessThanOrEqual(gull.x)
      expect((await box(page.locator('header'))).height).toBe(57)
      // Both words, open and closed, stay in the window and in the bar.
      const check = async (badge: ReturnType<typeof opener>) => {
        for (const text of await badge.locator('svg, text').all()) {
          const drawn = await box(text)
          expect(drawn.x + drawn.width, `${width}px`).toBeLessThanOrEqual(width)
          expect(drawn.y).toBeGreaterThanOrEqual(0)
          expect(drawn.y + drawn.height, `${width}px`).toBeLessThanOrEqual(57)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      }
      await check(opener(page))
      await open(page)
      await check(closer(page))
      await page.keyboard.press('Escape')
      await expect(menu(page)).toBeHidden()
    }
  })
}

test('works with the keyboard alone, with a visible focus', async ({ page }) => {
  await page.goto('/')
  await search(page).focus()
  await page.keyboard.press('Tab')
  await expect(opener(page)).toBeFocused()
  await expect(opener(page)).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(closer(page)).toBeFocused()
  await expect(closer(page)).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(opener(page)).toBeFocused()
  await expect(opener(page)).toHaveAttribute('aria-expanded', 'false')
})

test('the menu is closed after following a link and going back', async ({ page }) => {
  await page.goto('/')
  await open(page)
  const link = menu(page).locator('nav a').first()
  const { pathname } = new URL((await link.getAttribute('href'))!, page.url())
  await link.click()
  await page.waitForURL((url) => url.pathname === pathname)
  await expect(menu(page)).toBeHidden()
  await page.goBack()
  await page.waitForURL((url) => url.pathname === '/')
  await open(page)
  await expect(closer(page)).toHaveAccessibleName('Fermer')
})

test('the eyes glance around, then look down at the open menu', async ({ page }) => {
  await page.goto('/')
  const looks = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => (a as CSSAnimation).animationName === 'cv-badge-look').length
    )
  expect(await looks()).toBe(2)
  await open(page)
  expect(await looks()).toBe(0)
  for (const pupil of await closer(page).locator('.cv-badge-pupil').all()) {
    await expect(pupil).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 44, 8)')
  }
})

test('reduced motion: the eyes stay still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const still = async (badge: ReturnType<typeof opener>) => {
    for (const pupil of await badge.locator('.cv-badge-pupil').all()) {
      await expect(pupil).toHaveCSS('animation-name', 'none')
      await expect(pupil).toHaveCSS('transform', 'none')
    }
  }
  await still(opener(page))
  await open(page)
  await still(closer(page))
  expect(await word(page, closer(page))).toEqual(['Fermer'])
})

test('the drawing is there once, with ids of its own', async ({ page }) => {
  await page.goto('/')
  const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map(({ id }) => id))
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
  expect(ids.filter((id) => id === 'cv-badge-head')).toHaveLength(1)
})

test('the desktop header has no menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.goto('/')
  await expect(opener(page)).toBeHidden()
  await expect(search(page)).toBeVisible()
})
