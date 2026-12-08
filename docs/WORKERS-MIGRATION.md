# Moving carnetsvanille.com from Cloudflare Pages to Workers

This branch runs on Astro 7. Its Cloudflare adapter (v14) no longer supports
Pages, so the site has to be served by a Worker with static assets before this
can go live. Merging to `master` while the project is still on Pages would
break the production deploy.

Nothing visible changes for readers: same pages, same design, same URLs.

## What the build does now

- `npm run build` writes the static site to `dist/client` and the Worker to
  `dist/server`. `npx wrangler deploy` uploads both (config: `wrangler.jsonc`).
- Every page is prerendered. Only `/api/*` and `/preview/*` wake the Worker
  (`run_worker_first`). `_redirects` and `_headers` in `public/` still work.
- WordPress is fetched once per language (`src/api/wordpress/`), about 32
  requests per build instead of about 1,000. A WordPress error fails the
  build, so the previous deploy stays online.

## Switching, step by step

1. In Cloudflare, create a Worker from this repository (Workers Builds), with
   build command `npm run build` and deploy command `npx wrangler deploy`.
   Node 24 (see `.node-version`).
2. **Build variables** (Workers Builds, used only by `npm run build`):
   `BLOG_URL`, `WORDPRESS_CMS_URL`, `WORDPRESS_REST_API_URL`,
   `WORDPRESS_REST_API_URL_SHORT`, `WORDPRESS_APP_USERNAME`, `BUILD_URL` and
   `CUSTOM_ENV=production` as text, and `WORDPRESS_APP_PASSWORD` as a secret.
   Leave out the Stripe and MailerLite keys: the build never reads them.
   There must be no `.env` file in the build.
3. **Runtime variables** (Worker settings → Variables and secrets, used by
   `/api/*`). They are no longer compiled into the Worker code, so `/api/*`
   fails without them. Type **Secret**: `MAILERLITE_KEY`,
   `ASTRO_APP_STRIPE_SECRET_KEY`, `ASTRO_APP_STRIPE_WEBHOOK`,
   `WORDPRESS_APP_PASSWORD`. Text (or Secret): `WORDPRESS_REST_API_URL`,
   `WORDPRESS_APP_USERNAME`.
4. Nightly rebuild: `.github/workflows/nightly-rebuild.yml` POSTs to the URL in
   the `CLOUDFLARE_DEPLOY_HOOK` repository secret. Create a Workers Builds deploy
   hook for `master` (Worker, Settings, Builds, Deploy Hooks) and replace the
   secret's value with it. No code change needed.
5. `public/_headers` already sets noindex on `build.carnetsvanille.com`, the
   `pages.dev` and `stg` hosts, and every `*.workers.dev` address of the Worker.
6. Check the workers.dev URL (pages, search, the 17 Playwright tests with
   `BASE_URL`), then move the custom domain last. Afterwards check one real
   newsletter signup and that the live Stripe webhook still reaches
   `/api/stripe/fullfillment`. Rolling back means moving the domain back to Pages.
7. Before merging this PR into `master`, turn off automatic production deploys in
   the Pages project, otherwise the merge triggers a Pages build that fails.

## Small behaviour changes to expect

- A URL without its trailing slash redirects with a 307 (Pages used a 308).
- `/preview/*` now runs on the Worker. On Pages it was never routed to the
  function.

## Checked before opening the PR

Built both `master` and this branch against a local copy of the WordPress
data and compared them:

- The same 338 pages are generated (`/en/in-quebec/` is now only the redirect
  that already won on Pages).
- HTML is identical apart from markup noise and the fixes listed in the PR.
- Screenshots of 11 page types, desktop and phone, light and dark, are
  pixel-identical except for image alt text.
- In the local Workers runtime: pages, 301 redirects, the 404 page and
  `/api/search` work.

Not checked: real Cloudflare, Stripe checkout, MailerLite and comment
submission (no keys), and live WordPress (the cloud test environment cannot
reach it).

## Review copy before the switch

`npm run deploy:preview` builds this branch and deploys it to its own Worker,
`carnets-vanille-preview`, on https://build.carnetsvanille.com (noindex). It
runs from a machine with the real `.env` and a logged-in `wrangler`. Only
search and Stripe checkout reach the Worker there. Checkout needs a Stripe
**test** key set once as a secret of that Worker:
`npx wrangler secret put ASTRO_APP_STRIPE_SECRET_KEY --env preview`.
Newsletter, comments and the Stripe webhook stop at the 404 page on purpose,
so they cannot reach the real MailerLite or WordPress. Links inside pages
are rewritten to stay on the review host; canonicals still point at
carnetsvanille.com.

Remove before or after the switch: the `carnets-vanille-preview` Worker and
its domain in Cloudflare, the `preview` environment in `wrangler.jsonc`, the
`deploy:preview` script, `scripts/preview-links.mjs` and its line in
`public/_headers`.
