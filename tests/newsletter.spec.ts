import { test, expect } from '@playwright/test'

const HOME_URL = '/'

// "Saint-Malo et la Bretagne", the only newsletter.
const SAINT_MALO_GROUP = '88968404275299938'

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
      await expect(form.locator('[data-form-success]')).toBeVisible()
    })
  }
})
