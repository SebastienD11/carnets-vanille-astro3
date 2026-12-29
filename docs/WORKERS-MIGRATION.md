# Moving carnetsvanille.com from Cloudflare Pages to Workers

**Done on 2026-12-08.** Kept as a record, and for the list of variables and secrets.

This branch runs on Astro 7. Its Cloudflare adapter (v14) no longer supports
Pages, so the site has to be served by a Worker with static assets before this
can go live. Merging to `master` while the project is still on Pages would
break the production deploy.

Nothing visible changes for readers: same pages, same design, same URLs.

## What the build does now

- `npm run build` writes the static site to `dist/client` and the Worker to
  `dist/server`. `npx wrangler deploy` uploads both (config: `wrangler.jsonc`).
- Every page is prerendered. Only `/api/*` and the download page wake the Worker
  (`run_worker_first`). `_redirects` and `_headers` in `public/` still work.
- WordPress is fetched once per language (`src/api/wordpress/`), about 32
  requests per build instead of about 1,000. A WordPress error fails the
  build, so the previous deploy stays online.

## Switching, step by step

Order matters: a push to `master` still deploys on Pages until step 1 is done.

1. **Pause Pages.** Pages project → Settings → Builds → Branch control: turn
   off automatic production deployments. The live site keeps serving the
   current Pages deployment.
2. **Merge this PR into `master`.** Nothing changes on carnetsvanille.com yet.
3. **Create the Worker** from this repository (Workers & Pages → Create →
   Import a repository), named `carnets-vanille` like `wrangler.jsonc`,
   production branch `master`, build command `npm run build`, deploy command
   `npx wrangler deploy`, Node 24 (see `.node-version`).
4. **Build variables** (Settings → Builds → Variables, used only by
   `npm run build`): `BLOG_URL`, `WORDPRESS_CMS_URL`, `WORDPRESS_REST_API_URL`,
   `WORDPRESS_REST_API_URL_SHORT`, `WORDPRESS_APP_USERNAME`,
   `BUILD_URL=https://carnetsvanille.com` and `CUSTOM_ENV=production` as
   text, and `WORDPRESS_APP_PASSWORD` as a secret. Copy the values from the
   Pages project. Leave out the Stripe and MailerLite keys: the build never
   reads them. There must be no `.env` file in the build.
5. **Runtime variables** (Settings → Variables and secrets, used by
   `/api/*`). They are no longer compiled into the Worker code, so `/api/*`
   fails without them. Type **Secret**: `MAILERLITE_KEY`,
   `ASTRO_APP_STRIPE_SECRET_KEY` (live key), `ASTRO_APP_STRIPE_WEBHOOK`
   (the live endpoint's `whsec_…`), `WORDPRESS_APP_PASSWORD`, and also
   `WORDPRESS_REST_API_URL`, `WORDPRESS_APP_USERNAME` (not Text: a deploy
   deletes Text variables set only in the dashboard).
6. **Build** (Deployments → retry, or push). Check the `workers.dev` URL:
   home, an article, `/en/`, search, the ebook page (button only, no
   purchase). No STG badge on the logo means `CUSTOM_ENV` is right.
7. **Move the domain.** In DNS, delete the `carnetsvanille.com` CNAME that
   points to Pages, then in the Pages project remove the custom domain. At
   once, in the Worker → Settings → Domains & Routes → Add → Custom domain:
   `carnetsvanille.com`. The site is down for the minute in between.
   `www` keeps redirecting to the apex.
8. **Check live:** run the smoke tests (`BASE_URL=https://carnetsvanille.com
   npx playwright test`), and in Stripe → Webhooks check that the next
   delivery to `/api/stripe/fullfillment` succeeds. Then follow the "After the
   switch" steps in `docs/DOWNLOADS.md` (MailerLite link, redirect of
   app.carnetsvanille.com, retiring the Vercel app).
9. **Nightly rebuild:** Worker → Settings → Builds → Deploy Hooks → create
   one for `master`, and put its URL in the GitHub secret
   `CLOUDFLARE_DEPLOY_HOOK`. `.github/workflows/nightly-rebuild.yml` stays as
   it is. Do this the same night: until then the 03:00 UTC run still calls the
   Pages deploy hook, which would build the new code on Pages.
10. **Afterwards**, in a small PR: add the domain to `wrangler.jsonc`
    (`"routes": [{ "pattern": "carnetsvanille.com", "custom_domain": true }]`)
    so a deploy never drops it, and `"workers_dev": false`,
    `"preview_urls": false` so the site is only on its own domain. Every runtime
    value stays a Worker **Secret** (all six, including `WORDPRESS_REST_API_URL`
    and `WORDPRESS_APP_USERNAME`): a deploy deletes dashboard-only plain
    variables but never touches secrets, and a name declared both in `"vars"`
    and as a secret makes the deploy fail. Keep the
    Pages project a week or two as a rollback (to roll back: remove the
    Worker's custom domain and add it back on Pages), then delete it, the
    `carnets-vanille-preview` Worker and `build.carnetsvanille.com`.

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
search, Stripe checkout and the download page (`/telechargement/`,
`/en/download/`) reach the Worker there. Checkout needs a Stripe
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
