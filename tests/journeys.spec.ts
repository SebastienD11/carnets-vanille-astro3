// The forms and the purchase, from the page to the Worker and to what it sends outside. Stripe, MailerLite and
// WordPress are imitated on this machine (scripts/test-site.mjs): no comment, sign-up or purchase is ever real. So
// these tests only run on the test site.
import { expect, isTestSite, sentOutside, test } from './site'

test.skip(!isTestSite, 'only on the test site, where everything outside is imitated')

const sentTo = async (host: string, has: (body: Record<string, unknown>) => boolean) => (await sentOutside()).filter(({ url, body }) => new URL(url).host === host && has(body))

test('a comment goes to WordPress, with the article it is about', async ({ page }) => {
  await page.goto('/visiter-saint-malo-intra-muros/')
  const form = page.locator('form[onsubmit*="postComment"]')
  const text = 'Merci pour ces idées, la galette était parfaite !'
  await form.locator('input[name="firstName"]').fill('Test')
  await form.locator('input[name="email"]').fill('comment@example.com')
  await form.locator('textarea[name="comment"]').fill(text)
  await form.locator('button[type="submit"]').click()
  await expect(form.locator('[data-form-success]')).toBeVisible()
  await expect(form.locator('textarea[name="comment"]')).toHaveValue('')
  const sent = await sentTo('content.carnetsvanille.com', ({ author_email }) => author_email === 'comment@example.com')
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ method: 'POST', body: { author_name: 'Test', content: text } })
  expect(Number(sent[0].body.post)).toBeGreaterThan(0)
  // The box for the newsletter was left empty.
  expect(await sentTo('connect.mailerlite.com', ({ email }) => email === 'comment@example.com')).toEqual([])
})

test('a sign-up goes to MailerLite, in the only group there is', async ({ page }) => {
  await page.goto('/')
  await page.locator('main [data-dialog-open="cv-newsletter"]').first().click()
  const panel = page.locator('#cv-newsletter')
  await panel.locator('input[name="firstName"]').fill('Test')
  await panel.locator('input[name="email"]').fill('newsletter@example.com')
  await panel.locator('[type="submit"]').click()
  await expect(panel.locator('[data-newsletter-thanks]')).toBeVisible()
  const sent = await sentTo('connect.mailerlite.com', ({ email }) => email === 'newsletter@example.com')
  expect(sent).toHaveLength(1)
  expect(sent[0].body).toMatchObject({ fields: { cv_source: 'newsletterModal', name: 'Test' }, groups: ['88968404275299938'] })
})

test('buying the ebook leads to the payment page, then to the download', async ({ page, baseURL }) => {
  // The payment page belongs to Stripe: here, an empty one.
  await page.route('https://checkout.stripe.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Payment</h1>' }))
  await page.goto('/ebook-saint-malo/')
  await page.locator('[data-create-checkout]').click()
  await page.waitForURL('https://checkout.stripe.com/c/pay/cs_test_new')

  const [order] = await sentTo('api.stripe.com', (body) => String(body.cancel_url).endsWith('/ebook-saint-malo/'))
  expect(order.method).toBe('POST')
  expect(order.body).toMatchObject({ mode: 'payment', 'line_items[0][quantity]': '1', success_url: `${baseURL}/telechargement/?session_id={CHECKOUT_SESSION_ID}` })
  expect(order.body['line_items[0][price]']).toMatch(/^price_/)

  // Stripe sends the buyer back with the number of the purchase.
  await page.goto('/telechargement/?session_id=cs_test_paid0000000000')
  await expect(page.locator('h1')).toContainText('Saint-Malo')
  await expect(page.getByRole('link', { name: /Télécharger le PDF/i })).toHaveAttribute('href', /\.pdf$/)
})
