# Redesign 2027

The blog on the 2027 identity, with Astro 7, Tailwind 4 and a much faster build. Updated on 2026-12-29.
Sections marked "November" are the first report, kept as a record.

Review copy, not indexed: https://2027.carnetsvanille.com. Only its search works: forms, checkout and the
download page stop at the 404 page on purpose, so they cannot reach the real MailerLite, WordPress or Stripe.

## Launch

The live site already runs on the Cloudflare Worker `carnets-vanille`, since 2026-12-08. Launching is merging
this branch into `master`: no change of domain, DNS, Stripe or MailerLite address.

1. **Cloudflare, Worker `carnets-vanille`, Builds**: check that the last nightly builds succeeded. GitHub only
   shows that they were asked for.
2. **Build variables** (names in `docs/WORKERS-MIGRATION.md`, step 4): `CUSTOM_ENV` must be `production`. It
   selects the live Stripe ids, turns on the Stay22 links and leaves out drafts. No new variable or secret.
3. **Rehearse a purchase** with Stripe test money: publish this branch on build.carnetsvanille.com with
   `npm run deploy:preview`, then run the purchase test (`docs/DOWNLOADS.md`).
4. **WordPress**: change the home page's SEO title, in both languages.
5. **Merge.** Cloudflare builds and publishes in 2 to 3 minutes. Readers see the old site until then, and keep
   it if the build fails. The smoke tests wait for the new version, then run.
6. **Check the live site**: search in both languages, a newsletter sign-up and a comment with your own address,
   the free extract, then one real ebook purchase (download page, email, link, refund). In Stripe, check that the
   webhook deliveries succeed.

### Rollback

1. Cloudflare, Worker `carnets-vanille`, Deployments: roll back to the previous version. It is immediate.
2. The same day, revert the merge on `master`. Otherwise the next nightly build publishes the redesign again.

The old Pages project is not a way back: its address answers 404.

### After the launch

- Review copies: the `carnets-vanille-2027` and `carnets-vanille-preview` Workers and their domains in Cloudflare,
  the `preview-2027` and `preview` environments in `wrangler.jsonc`, the `deploy:2027` and `deploy:preview` scripts,
  `scripts/preview-links.mjs`, and their lines in `public/_headers`.
- The old Pages project. It still tries to build pull requests, which is why their "Cloudflare Pages" check fails.

### If a build fails after a change in WordPress

Menus and home cards link to WordPress by id. Unpublishing one of those articles or pages stops the build, with a
message that names the card, and the site keeps its last version. Republish it, or change `src/lib/site.ts`.

## Results (November)

| | Before | After |
| :--- | :--- | :--- |
| Astro / Tailwind | 5.18 / 3.4 | 7.4 / 4.3 |
| Clone to deployed, on Cloudflare | 12m 31s | 2m 14s |
| Build | 648s | 99s |
| Prerendering | 567s | 54s |
| Dependency install | about 68s | about 8s |
| WordPress requests | several per page | 32 in total |
| Images generated | 906 | 727, in 43s instead of 75s |
| Dependencies | 781 packages | 371 packages |

Both are real Cloudflare Pages logs, from 2026-11-03 and from the PR preview on 2026-11-04. Almost all
of today's 54s of prerendering is the one WordPress fetch.

## What changed in the code

- **Data.** One snapshot per language, fetched once. A WordPress failure now fails the build, so the
  last good deploy stays online. Before, a failed fetch could publish a site with missing pages.
- **i18n.** You were right that this could be simpler. One `[...path].astro` replaces 6 route files,
  including the duplicated `en/` folder. `Astro.currentLocale` comes from the URL.
- **flowbite removed.** Menu, search, newsletter and purchase confirmation are native `<dialog>`.
- **`@wordpress/block-library` removed.** That was most of the 781 packages. I scanned all 167
  articles and styled only the blocks they use. The verse blocks are Sarah's coloured boxes, see "Advice boxes" in the README.
- **Workers.** `wrangler.jsonc` is ready. Only `/api/*` and the download page wake the Worker.

Bugs fixed on the way:

- An article with several ebook banners of one kind only showed one. All render now, on the server.
- Mobile search sent the literal text `${lang}` as its language.
- Featured images never used their alt text. The code read `alt_text`, the field is `alt`.
- Comment form crashed after posting when an article had no Mailerlite group.
- Dark mode flashed white on load.
- Paginated canonicals now end with a slash, matching the served URL.

## What was checked (November)

- All 338 URLs from the baseline exist, in both a local build and a Cloudflare-style production build.
- 0 problems across every page: language, title, canonical, raw shortcodes, broken internal links,
  English linking to French.
- Translations match WordPress: 274 items compared one by one, 148 with a translation, 0 mismatches.
- The redirects are generated. In the Workers runtime I tested 301s, the 404 page, search in both languages.
- Clean `npm ci` then build works. `wrangler deploy --dry-run` passes, 348 KB gzipped.
- No password or API key in public files (`npm run check:secrets`). A local build also writes your
  `.env` values to `dist/server/.dev.vars`. That folder is gitignored and is not uploaded as an asset,
  and a build without `.env` does not create the file.
- `npm run dev` works over https. Type check has 0 errors.
- Screens viewed: home, article, destination, list, ebook, Linktree, 404, menu, search, newsletter,
  mostly mobile and in light or dark. No horizontal overflow on 15 sampled pages at 375px.

## What is still untested

- A real purchase, comment or sign-up on the new design. The routes were tested with fake Stripe, MailerLite and
  WordPress services.
- Stay22 and Plausible load in production mode, but nobody has watched them work.
- The mobile menu's animation and scroll lock on a real iPhone.

## Differences from the Paper boards

These have no data yet, so they are not built: map, agenda, series, tested places, "L'essentiel",
"Vérifié sur place", "Répondre" on comments.

Replaced with real content:

| Paper | Now |
| :--- | :--- |
| Series block on home | Grid of the latest articles with pagination |
| "L'agenda" tile | "Les événements" → `/evenements-saint-malo/` |
| "La carte", "L'agenda", "Infos pratiques" in the nav | Se garer, Saint-Malo, Au Québec |
| Inline newsletter form | Card opening the existing form, with the existing copy |
| "Contact" page | Stays a redirect to `/`, because URLs had to stay identical |
| Shop and ebook header layout | Same, plus a fixed buy button on mobile as on the old page |

English has no ebook card: the old English "Buy for 9,90€" banner linked nowhere, so it is gone. The
newsletter group labels are now translated in English. The group ids are unchanged.

## Copy to confirm with Sarah

All of this comes from the Paper boards, not from her:

- Home: "Moi c'est Sarah. Après 10 ans au Québec, je suis rentrée chez moi, à Saint-Malo…" and its English version.
- Sarah card: "Je teste, je marche, je goûte, et je vous partage mes vraies adresses."
- Byline: "Par Sarah, Malouine". The old text said "malouine de cœur".
- Ebook card: "Tout mon Saint-Malo dans votre poche".
- "Cette page a fondu" on the 404.
- Ebook card points: conseils de visite, itinéraires, anecdotes. Taken from her article, with no page
  count, because the article says "plus de 200 pages" and the old banner copy says "180+ pages".

## WordPress changes needed (nothing was touched)

1. `/le-quebec/` declares `/en/in-quebec/` as its translation, but your redirect sends that URL to
   `/en/quebec`. So the `hreflang` points at a redirect. Fix the WPML link or the redirect.
2. The WPML field bug (translations accumulating in lists) is worked around in code. Worth reporting or
   fixing in the plugin, but not urgent.
3. English categories `elsewhere` and `my-notebooks` have 0 posts and `non-classifiee` has 1, and all
   are public pages. Consider noindex or removing them.
4. Ebook and kids' book "mis à jour en Avril 2025 / Mai 2025" are hardcoded in `Product.astro`, like
   before. An ACF field would be better.
5. Earlier content flags: the Route du Rhum "Fort-de-France en Guadeloupe" error, stale event dates, the
   Pétille invited-visit disclosure, Ti/Ty Nevez.
6. The sitemap, on `content.carnetsvanille.com`, lists the right addresses, but also two author pages that answer
   404 and `/en/in-quebec/`, which redirects. Same on the live site today.

## Security

Fixed on this branch. The live site keeps the old behaviour until the launch.

- `/api/comments` passes on a post, a name, an email and a text, and nothing else. HTML shows as typed.
- `/api/mailerlite` accepts the site's three forms, each with its own group.
- `/api/stripe/checkout` takes prices from the product pages in WordPress. The buyer only picks the amount of the
  kids' book, a whole number from 1 to 10 euros.
- The draft preview page is gone: anyone could read drafts by guessing an id.
- The WordPress password is no longer compiled into the Worker.

## Where things are

- Identity tokens: `src/styles/global.css`
- Navigation and copy: `src/lib/site.ts`
- Logos: `public/logos/`, replace the files to swap them
- Prices and what is on sale: `src/lib/checkout.ts`
- Mobile bottom bar switch: `FEATURES.mobileBottomBar` in `src/lib/site.ts`, off by default
