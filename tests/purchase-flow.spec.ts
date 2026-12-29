import { test, expect } from '@playwright/test'

// End-to-end purchase: product page → Stripe Checkout (test mode) → download page.
//
// Runs ONLY against a site whose Stripe key is a test key, such as the preview:
//   STRIPE_TEST_PURCHASE=1 BASE_URL=https://build.carnetsvanille.com npx playwright test purchase-flow
// It refuses to pay if Stripe hands back a live session. The Stripe webhook and the MailerLite
// email are not part of it (the preview does not route the webhook on purpose).
// Stripe may show an invisible hCaptcha; if a headless run stalls after "Pay", rerun with --headed.

const enabled = process.env.STRIPE_TEST_PURCHASE === '1'
const baseUrl = process.env.BASE_URL ?? ''

test.describe('Purchase flow (Stripe test mode)', () => {
  test.skip(!enabled, 'Set STRIPE_TEST_PURCHASE=1 and BASE_URL to a test-mode site')
  test.skip(/^https:\/\/(www\.)?carnetsvanille\.com/.test(baseUrl), 'Never against production')

  test('buying the ebook lands on the download page', async ({ page }) => {
    test.setTimeout(120_000)

    await page.goto('/ebook-saint-malo/')
    await page.locator('[data-create-checkout]').click()

    // Stripe Checkout, hosted page.
    await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 })
    expect(page.url(), 'Stripe must be in test mode').toContain('cs_test_')

    // Stripe's hosted page now renders the form inside Elements iframes (Dec 2026), and loads
    // several of them. Older layouts used ids on the page itself; try the iframes first.
    const frames = page.locator('iframe[src*="elements-inner"]')
    const frameWith = async (selector: string) => {
      for (let i = 0; i < (await frames.count()); i++) {
        const frame = frames.nth(i).contentFrame()
        if ((await frame.locator(selector).count()) > 0) return frame.locator(selector)
      }
      return null
    }
    // The iframes appear before Stripe draws the form inside them: wait for the card field.
    await expect
      .poll(async () => (await frameWith('#payment-numberInput')) !== null, { timeout: 30_000 })
      .toBe(true)
      .catch(() => {})
    const cardNumber = await frameWith('#payment-numberInput')

    if (cardNumber) {
      const email = await frameWith('#linkAuthentication-emailInput')
      if (email) await email.fill('e2e-test@example.com')
      else await page.locator('#email').fill('e2e-test@example.com')
      await cardNumber.fill('4242 4242 4242 4242')
      await (await frameWith('#payment-expiryInput'))!.fill('12 / 34')
      await (await frameWith('#payment-cvcInput'))!.fill('123')
      const name = await frameWith('#payment-nameInput')
      if (name && (await name.isVisible())) await name.fill('Test Achat')
      const country = await frameWith('select#payment-countryInput')
      if (country && (await country.isVisible())) await country.selectOption('FR')
      // Don't sign the test buyer up for Link.
      const link = await frameWith('#payment-linkOptInInput')
      if (link && (await link.isChecked().catch(() => false))) await link.uncheck()
      const submit =
        (await frameWith('[data-testid="payment-form-submit-button"]')) ??
        page.locator('[data-testid="hosted-payment-submit-button"]')
      await submit.click()
    } else {
      await page.locator('#email').fill('e2e-test@example.com')
      const cardTab = page.locator('[data-testid="card-accordion-item-button"]')
      if (await cardTab.isVisible().catch(() => false)) await cardTab.click()
      await page.locator('#cardNumber').fill('4242 4242 4242 4242')
      await page.locator('#cardExpiry').fill('12 / 34')
      await page.locator('#cardCvc').fill('123')
      await page.locator('#billingName').fill('Test Achat')
      const postal = page.locator('#billingPostalCode')
      if (await postal.isVisible().catch(() => false)) await postal.fill('35400')
      await page.locator('[data-testid="hosted-payment-submit-button"]').click()
    }

    // Back on the blog.
    await page.waitForURL(/\/telechargement\/\?session_id=cs_test_/, { timeout: 60_000 })
    await expect(page.locator('h1')).toContainText('Saint-Malo')
    const download = page.getByRole('link', { name: /Télécharger le PDF/i })
    await expect(download).toBeVisible()
    await expect(download).toHaveAttribute('href', /\.pdf$|dub\.sh/)
    await expect(page.getByLabel(/Votre e-mail/)).toHaveValue('e2e-test@example.com')
  })
})
