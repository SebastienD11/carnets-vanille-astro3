# Download page after purchase

Replaces the separate Next.js app on Vercel (`carnets-vanille-products`,
app.carnetsvanille.com). The blog's Worker now renders the page on each visit.

- FR: `https://carnetsvanille.com/telechargement/?session_id=cs_…`
- EN: `https://carnetsvanille.com/en/download/?session_id=cs_…`

## How it works

1. A buyer pays on Stripe Checkout (`/api/stripe/checkout`). The browser only names the product page; the
   price and the MailerLite group come from that page in WordPress, read by the build (`src/lib/checkout.ts`). Stripe sends them
   straight to the download page, in the language of the product page.
2. The webhook (`/api/stripe/fullfillment`, unchanged) adds them to the product's
   MailerLite group with the `stripe_session_id` field. The MailerLite email's
   button links to the download page with that id.
3. The page (`src/components/downloads/DownloadPage.astro`) reads the session from
   Stripe. When it is paid, it lists **every** completed Checkout session for the
   same email, so someone who bought the ebook and the kids' booklet sees both,
   even though MailerLite only keeps the latest session id
   (`src/lib/downloads/purchases.ts`).
4. Reviews post to `/api/downloads/review`, which checks the purchase with Stripe
   and sends only name, comment, rating and the Stripe email to WordPress. The
   browser never sees WordPress credentials (the old app shipped them to it).

The page uses `Base.astro`, not `Layout.astro`, so no WordPress code runs on the Worker. Its footer links come
from `/data/footer-*.json`, written by the build.

States: purchase found (one or several products), payment not confirmed yet
(delayed methods such as SEPA), unknown or expired link (404). The page is sent
with `Cache-Control: private, no-store`, `X-Robots-Tag: noindex` and
`Referrer-Policy: no-referrer`.

Products, PDF links and WordPress page ids: `src/lib/downloads/products.ts`
(test and live Stripe ids; the session's `livemode` picks one). Copy:
`download.*` keys in `src/i18n/ui.ts`. Design: Paper, file "Carnets Vanille",
page "Blog - 2026", artboards "Téléchargement…".

Secrets: none new. The page uses `ASTRO_APP_STRIPE_SECRET_KEY`; reviews also use
the WordPress variables already listed in `WORKERS-MIGRATION.md` step 5.

## Tests

- `npm run test:unit`: purchase lookup and review validation (Node's test runner).
- `tests/download.spec.ts`: smoke tests for the public states, with `BASE_URL`.
- `tests/purchase-flow.spec.ts`: the whole purchase, from the ebook page through
  Stripe Checkout (card `4242 4242 4242 4242`) to the download page. Only against
  a test-mode site, and it refuses to pay a live session:
  `STRIPE_TEST_PURCHASE=1 BASE_URL=https://build.carnetsvanille.com npx playwright test purchase-flow`.
  Reviews are not routed on the preview, so they cannot reach the real WordPress.

## After the switch to Workers (each step needs Seb's OK)

1. **MailerLite**: in each purchase email (ebook and kids' booklet automations),
   change the button link from `https://app.carnetsvanille.com/?q={$stripe_session_id}`
   to `https://carnetsvanille.com/telechargement/?session_id={$stripe_session_id}`
   (EN emails: `/en/download/`). Send a test email to check the link.
2. **Old links** in emails already sent: redirect app.carnetsvanille.com. In
   Cloudflare DNS, make the `app` record proxied, then add two Redirect Rules
   (Rules → Redirect Rules, dynamic, 301, keep query string off), English first:
   - hostname `app.carnetsvanille.com` and path starts with `/en` →
     `wildcard_replace(http.request.full_uri, "https://app.carnetsvanille.com/en*?q=*", "https://carnetsvanille.com/en/download/?session_id=${2}")`
   - hostname `app.carnetsvanille.com` →
     `wildcard_replace(http.request.full_uri, "https://app.carnetsvanille.com/*?q=*", "https://carnetsvanille.com/telechargement/?session_id=${2}")`

   Check one real old link from a past email lands on the new page.
3. **Retire the Vercel app** once the redirect works: remove the domain from the
   Vercel project, then delete or pause the project and archive the
   `carnets-vanille-products` repository.
4. **Rotate the WordPress application password** the old app exposed in its
   browser code (`NEXT_PUBLIC_WP_USERNAME_APP_PWD`), and update the Worker secret
   `WORDPRESS_APP_PASSWORD`.
