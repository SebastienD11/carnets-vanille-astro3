import { expect, test, type Page } from '@playwright/test'

const HOME_URL = '/'

// "Saint-Malo et la Bretagne", the only newsletter.
const SAINT_MALO_GROUP = '88968404275299938'

const opener = (page: Page) => page.locator('main [data-dialog-open="cv-newsletter"]').first()

async function openPanel(page: Page) {
  await page.goto(HOME_URL)
  await opener(page).click()
  const panel = page.locator('#cv-newsletter')
  await expect(panel).toBeVisible()
  return panel
}

test.describe('Newsletter subscription modal', () => {
  test('newsletter modal opens when toggle is clicked', async ({ page }) => {
    await page.goto(HOME_URL)

    const modal = page.locator('#cv-newsletter')
    await expect(modal).toBeHidden()

    await page.locator('[data-dialog-open="cv-newsletter"]').first().click()

    await expect(modal).toBeVisible()
  })

  for (const url of [HOME_URL, '/en/']) {
    test(`newsletter form asks for a name and an email, with no group to pick, on ${url}`, async ({
      page,
    }) => {
      await page.goto(url)

      await page.locator('[data-dialog-open="cv-newsletter"]').first().click()
      const form = page.locator('#cv-newsletter form')
      await expect(form.locator('input[name="firstName"]')).toBeVisible()
      await expect(form.locator('input[name="email"]')).toBeVisible()
      await expect(form.locator('input[type="checkbox"]')).toHaveCount(0)
    })

    test(`submitting signs up to the Saint-Malo group on ${url}`, async ({ page }) => {
      // Mocked: nothing may reach the real MailerLite.
      await page.route('**/api/mailerlite', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { id: 'fake-subscriber' } }),
        })
      )
      await page.goto(url)

      await page.locator('[data-dialog-open="cv-newsletter"]').first().click()
      const form = page.locator('#cv-newsletter form')
      await form.locator('input[name="firstName"]').fill('TestUser')
      await form.locator('input[name="email"]').fill('test@example.com')

      const mailerliteRequest = page.waitForRequest((req) => {
        return req.url().includes('/api/mailerlite') && req.method() === 'POST'
      })
      await form.locator('button[type="submit"]').click()

      expect((await mailerliteRequest).postDataJSON()).toEqual({
        email: 'test@example.com',
        fields: { cv_source: 'newsletterModal', name: 'TestUser' },
        groups: [SAINT_MALO_GROUP],
      })

      // The gull and its message take the place of the form.
      const thanks = page.locator('#cv-newsletter [data-newsletter-thanks]')
      await expect(thanks).toBeFocused()
      await expect(thanks).toHaveAccessibleName(url === HOME_URL ? /Merci/ : /Thank you/)
      await expect(form).toBeHidden()

      // The next time starts from an empty form.
      await page.keyboard.press('Escape')
      await page.locator('[data-dialog-open="cv-newsletter"]').first().click()
      await expect(thanks).toBeHidden()
      await expect(form.locator('input[name="email"]')).toHaveValue('')
    })
  }
})

test.describe('Newsletter panel', () => {
  test('closes with its button, Escape and a click around the box or on the gull', async ({ page }) => {
    const panel = await openPanel(page)
    const gull = panel.locator('[data-gull-perched]')
    const bird = (await gull.boundingBox())!
    const ways = [
      () => panel.locator('[data-dialog-close]').click(),
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(5, 5),
      () => page.mouse.click(bird.x + bird.width / 2, bird.y + bird.height / 2)
    ]
    for (const close of ways) {
      if (!(await panel.isVisible())) await opener(page).click()
      await expect(panel).toBeVisible()
      await close()
      await expect(panel).toBeHidden()
      await expect(opener(page)).toBeFocused()
    }
  })

  test('a click inside the box keeps it open', async ({ page }) => {
    const panel = await openPanel(page)
    await panel.locator('h2').first().click()
    await expect(panel).toBeVisible()
  })

  test('a failed sign-up keeps the form, what was typed, and shows an error', async ({ page }) => {
    let answers = 0
    await page.route('**/api/mailerlite', (route) => {
      answers++
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
    })
    const panel = await openPanel(page)
    const submit = panel.locator('button[type="submit"]')

    // Nothing leaves while a field is missing.
    await submit.click()
    await expect(panel.locator('[data-form-required-error]')).toBeVisible()
    expect(answers).toBe(0)

    await panel.locator('input[name="firstName"]').fill('TestUser')
    await panel.locator('input[name="email"]').fill('test@example.com')
    await submit.click()
    const error = panel.locator('[data-form-callback-error]')
    await expect(error).toBeVisible()
    await expect(submit).toBeEnabled()
    await expect(panel.locator('[data-newsletter-thanks]')).toBeHidden()

    await page.keyboard.press('Escape')
    await opener(page).click()
    await expect(error).toBeHidden()
    await expect(panel.locator('input[name="email"]')).toHaveValue('test@example.com')
  })

  for (const [width, height] of [
    [844, 390],
    [390, 340],
    [320, 256]
  ]) {
    test(`the whole form can be reached at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      const panel = await openPanel(page)
      await expect(panel.locator('[data-gull-perched]')).toBeHidden()
      const parts = ['[data-dialog-close]', 'h2', '#nl-firstName', '#nl-email', '[type="submit"]']
      for (const part of parts) {
        const element = panel.locator(part).first()
        await element.scrollIntoViewIfNeeded()
        await expect(element).toBeInViewport({ ratio: 0.95 })
      }
      // From end to end, with nothing cut off on the sides.
      const reach = await panel.evaluate((dialog) => {
        const box = dialog.querySelector('.cv-newsletter-box')!
        dialog.scrollTop = 0
        const top = box.getBoundingClientRect().top
        dialog.scrollTop = dialog.scrollHeight
        return { top, bottom: innerHeight - box.getBoundingClientRect().bottom, sideways: dialog.scrollWidth - dialog.clientWidth }
      })
      expect(reach.top).toBeGreaterThanOrEqual(0)
      expect(reach.bottom).toBeGreaterThanOrEqual(0)
      expect(reach.sideways).toBe(0)
    })
  }

  test('the gull stands on the box, whole and clear of the close button', async ({ page }) => {
    const panel = await openPanel(page)
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [640, 900],
      [768, 1024],
      [1280, 720],
      [1536, 864]
    ]) {
      await page.setViewportSize({ width, height })
      const gull = (await panel.locator('[data-gull-perched]').boundingBox())!
      const box = (await panel.locator('.cv-newsletter-box').boundingBox())!
      const close = (await panel.locator('[data-dialog-close]').boundingBox())!
      const size = `${width}x${height}`
      expect(gull.y, size).toBeGreaterThanOrEqual(0)
      expect(gull.x, size).toBeGreaterThanOrEqual(box.x)
      // The tail goes a little past the box, never past the window.
      expect(gull.x + gull.width, size).toBeLessThanOrEqual(Math.min(width, box.x + box.width + 16))
      const letter = (await panel.locator('[data-gull-paper]').boundingBox())!
      const title = await panel.locator('h2').first().evaluate((heading) => {
        const range = document.createRange()
        range.selectNodeContents(heading)
        const text = range.getBoundingClientRect()
        const next = heading.nextElementSibling!.getBoundingClientRect()
        return { right: text.right, below: next.top }
      })
      expect(letter.x, size).toBeGreaterThanOrEqual(title.right)
      expect(letter.x + letter.width, size).toBeLessThanOrEqual(close.x + 8)
      expect(letter.y + letter.height, size).toBeLessThanOrEqual(title.below + 4)
      const sunk = gull.y + gull.height - box.y
      expect(sunk, size).toBeGreaterThan(2)
      expect(sunk, size).toBeLessThan(8)
      expect(close.y, size).toBeGreaterThanOrEqual(gull.y + gull.height)
    }
  })
})

// Home has the card of the article lists, an article the one that widens.
for (const kind of ['list', 'article']) {
  test(`the gull of the ${kind} card has its feet on the ground and touches no text`, async ({ page }) => {
    await page.goto(HOME_URL)
    if (kind === 'article') {
      const href = await page.locator('main li h3 a, main li a:has(h3)').first().getAttribute('href')
      await page.goto(href!)
    }
    for (const width of [320, 360, 390, 480, 560, 640, 768, 900, 1024, 1280, 1536]) {
      await page.setViewportSize({ width, height: 900 })
      const card = page.locator('main .bg-vanille:visible', { has: page.locator('[data-dialog-open="cv-newsletter"]') })
      await expect(card).toHaveCount(1)
      const { overlaps, sunk, floor } = await card.evaluate((element) => {
        const bird = element.querySelector('img')!.getBoundingClientRect()
        const button = element.querySelector('button')!.getBoundingClientRect()
        const ground = element.getBoundingClientRect()
        const beside = button.left >= bird.right
        const overlaps = [...element.querySelectorAll('h3, p')].filter((text) => {
          const range = document.createRange()
          range.selectNodeContents(text)
          return [...range.getClientRects()].some(
            (line) => line.left < bird.right && line.right > bird.left && line.top < bird.bottom && line.bottom > bird.top
          )
        })
        return { overlaps: overlaps.length, sunk: bird.bottom - (beside ? ground.bottom : button.top), floor: ground.bottom - bird.bottom }
      })
      expect(overlaps, `${width}px`).toBe(0)
      // On the button, or right on the card's edge, which would cut a foot.
      expect(sunk, `${width}px`).toBeGreaterThanOrEqual(-0.5)
      expect(sunk, `${width}px`).toBeLessThan(6)
      expect(floor, `${width}px`).toBeGreaterThanOrEqual(-0.5)
    }
  })
}
