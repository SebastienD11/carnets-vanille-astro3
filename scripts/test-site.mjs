// The site made by `npm run test:build`, on this machine: its pages and its real Worker, in Cloudflare's own runtime.
// Playwright starts it (playwright.config.ts). Nothing leaves the machine: Stripe, MailerLite and WordPress are
// imitated here, with made-up keys, and any other address is refused. What the Worker sent them can be read on a
// second address, for the tests to check.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createTestHarness } from 'wrangler'

if (!existsSync('dist/test-day')) {
  console.error('dist/ is not a test build. Run: npm run test:build')
  process.exit(1)
}
const day = readFileSync('dist/test-day', 'utf8')

const sent = []
const json = (body, status = 200) => Response.json(body, { status })
const PAID = /^cs_test_paid[A-Za-z0-9]+$/
const session = (id) => ({
  id,
  object: 'checkout.session',
  livemode: false,
  status: 'complete',
  payment_status: 'paid',
  customer_details: { email: 'test@example.com', name: 'Test Achat' },
  line_items: { object: 'list', data: [{ id: 'li_test', price: { id: 'price_test', product: 'prod_O6gF3SGauzZpsu' } }] }
})

/** Answers like the real services would. */
function outside(method, { host, pathname }, body) {
  if (host === 'api.stripe.com') {
    if (method === 'POST' && pathname === '/v1/checkout/sessions') return json({ id: 'cs_test_new', object: 'checkout.session', url: 'https://checkout.stripe.com/c/pay/cs_test_new' })
    if (method === 'GET' && pathname === '/v1/checkout/sessions') return json({ object: 'list', data: [] })
    const id = pathname.match(/^\/v1\/checkout\/sessions\/([^/]+)$/)?.[1]
    if (id && PAID.test(id)) return json(session(id))
    return json({ error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object' } }, 404)
  }
  if (host === 'connect.mailerlite.com' && method === 'POST' && pathname === '/api/subscribers') return json({ data: { id: '1', email: body.email } }, 201)
  if (host === 'content.carnetsvanille.com' && method === 'POST' && pathname === '/wp-json/wp/v2/comments') return json({ id: 1, status: 'hold' }, 201)
  console.error(`Refused: ${method} https://${host}${pathname}`)
  return json({ error: 'The tests never leave this machine' }, 599)
}

const real = globalThis.fetch
// The harness gives every request of the Worker to this function.
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  const url = new URL(request.url)
  if (['127.0.0.1', 'localhost'].includes(url.hostname)) return real(input, init)
  const text = await request.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    // Stripe takes a form.
    body = Object.fromEntries(new URLSearchParams(text))
  }
  sent.push({ method: request.method, url: request.url, body })
  return outside(request.method, url, body)
}

const site = createTestHarness({
  workers: [
    {
      configPath: 'dist/server/wrangler.json',
      secrets: {
        ASTRO_APP_STRIPE_SECRET_KEY: 'sk_test_made_up',
        ASTRO_APP_STRIPE_WEBHOOK: 'whsec_made_up',
        MAILERLITE_KEY: 'made-up',
        WORDPRESS_REST_API_URL: 'https://content.carnetsvanille.com/wp-json/wp/v2',
        WORDPRESS_APP_USERNAME: 'made-up',
        WORDPRESS_APP_PASSWORD: 'made-up'
      }
    }
  ]
})
const { url } = await site.listen()
const reader = createServer((_, response) => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(sent))).listen(0, '127.0.0.1')
await new Promise((resolve) => reader.once('listening', resolve))

const stop = async () => {
  reader.close()
  await site.close()
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
console.log(`Test site: ${url.origin} sent: http://127.0.0.1:${reader.address().port} day: ${day}`)
