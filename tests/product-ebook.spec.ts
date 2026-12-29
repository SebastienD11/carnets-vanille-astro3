import { test, expect } from '@playwright/test'

const EBOOK_URL = '/ebook-saint-malo/'

test.describe('Ebook Saint-Malo product page', () => {
  test('page loads and displays product info', async ({ page }) => {
    await page.goto(EBOOK_URL)

    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator('h1')).toContainText('Saint-Malo')
  })

  test('buy button is visible and triggers Stripe checkout', async ({ page }) => {
    await page.goto(EBOOK_URL)

    const buyButton = page.locator('[data-create-checkout]')
    await expect(buyButton).toBeVisible()
    await expect(buyButton).toContainText('Acheter')

    const checkoutRequest = page.waitForRequest((req) => {
      return req.url().includes('/api/stripe/checkout') && req.method() === 'POST'
    })

    await page.route('**/api/stripe/checkout', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ url: 'https://checkout.stripe.com/fake-session' }),
      })
    })

    await buyButton.click()

    const req = await checkoutRequest
    expect(req.method()).toBe('POST')

    // The page names the product. Its price is the server's business.
    expect(req.postDataJSON()).toEqual({ customPrice: null, page: { pathname: EBOOK_URL } })
  })

  test('no price slider is present (fixed price product)', async ({ page }) => {
    await page.goto(EBOOK_URL)

    await expect(page.locator('[data-checkout]')).toHaveAttribute('data-price-slider', 'false')
    await expect(page.locator('[data-price-range]')).not.toBeAttached()
  })
})
