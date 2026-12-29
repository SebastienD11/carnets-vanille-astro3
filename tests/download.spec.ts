import { test, expect } from '@playwright/test'

// The download page after a Stripe purchase. A real purchase needs a Stripe session, so these
// smoke tests cover the pages anyone can reach; the purchase lookup has unit tests in tests-unit/.

test.describe('Download page after purchase', () => {
  test('a link without a session id answers 404 with help', async ({ page }) => {
    const response = await page.goto('/telechargement/')
    expect(response?.status()).toBe(404)
    await expect(page.locator('h1')).toContainText('Ce lien ne fonctionne pas')
    await expect(page.getByRole('link', { name: 'Écrire à Sarah' })).toHaveAttribute(
      'href',
      'mailto:sarah@carnetsvanille.com'
    )
    // The Worker reads the footer's links from a file made by the build, not from WordPress.
    await expect(page.locator('footer').getByRole('link', { name: 'Que faire' })).toHaveAttribute('href', /^\/.+\/$/)
  })

  test('an unknown session id answers 404 and is never cached or indexed', async ({ page }) => {
    const response = await page.goto('/telechargement/?session_id=cs_test_doesnotexist000000')
    expect(response?.status()).toBe(404)
    expect(response?.headers()['cache-control']).toContain('no-store')
    expect(response?.headers()['x-robots-tag']).toContain('noindex')
    await expect(page.locator('h1')).toContainText('Ce lien ne fonctionne pas')
  })

  test('the English page works too', async ({ page }) => {
    const response = await page.goto('/en/download/?session_id=not-a-session')
    expect(response?.status()).toBe(404)
    await expect(page.locator('h1')).toContainText('This link does not work')
  })

  test('reviews need a real purchase', async ({ request }) => {
    const response = await request.post('/api/downloads/review', {
      data: {
        session_id: 'cs_test_doesnotexist000000',
        product: 'ebook-saint-malo',
        name: 'Test',
        rating: 5,
        comment: 'Test'
      }
    })
    // 403 on the live site. The preview Worker does not route reviews, so the static
    // assets layer answers instead: 405 for a POST.
    expect([403, 404, 405]).toContain(response.status())
  })
})
