# Carnets Vanille

Static blog built from a headless WordPress. French at the root, English under `/en/`.

## Tech stack

- [Astro](https://astro.build) 7, static output, with on-demand routes for `/api/*` and the download page
- [Tailwind CSS](https://tailwindcss.com) 4, tokens in `src/styles/global.css`
- Cloudflare Workers with static assets (`wrangler.jsonc`)
- Stripe 18 for payments, MailerLite for email
- Fonts through Fontsource: Bricolage Grotesque, Mulish, Newsreader

Node 24 is required (`.node-version`). Astro 7 does not run on older versions.

## Commands

| Command                 | Action                                                        |
| :---------------------- | :------------------------------------------------------------ |
| `npm run dev`           | Dev server at `https://localhost:4321`                        |
| `npm run build`         | Builds the site to `dist/`                                    |
| `npm run preview`       | Runs the build in the Workers runtime                         |
| `npm run check:build`   | After a build: language, SEO tags, shortcodes, internal links |
| `npm run check:secrets` | After a build: no secret from `.env` in the site or the Worker |

`node scripts/generate-icons.mjs` regenerates the favicons from `public/logos/icon.svg`.

### Tests

- `npm run test:unit`: links, what the forms may send, prices, downloads.
- `npm run test:build`, then `npm test`: Playwright, on a site made for the tests, on this machine. Everything outside is
  imitated: no comment, sign-up or purchase is ever real. See `CLAUDE.md`.
- `BASE_URL=<site> npm test`: the same tests on a site online. The specs answer the comment, newsletter and checkout
  requests themselves, so nothing is sent for real. One posts a review with a made-up purchase, which the site refuses.
  GitHub runs them every day on the live site, and after each push to `master` once Cloudflare has published it.
- The purchase test needs a site with a Stripe test key, see `docs/DOWNLOADS.md`.

## Hosting

carnetsvanille.com is served by the Cloudflare Worker `carnets-vanille`. A push to `master` publishes it,
and `.github/workflows/nightly-rebuild.yml` rebuilds it every night, which is when new WordPress content
appears. To publish sooner, run that workflow by hand. A failed build leaves the previous version online.
Launch and rollback steps for the 2027 design are in `docs/REDESIGN-2027-REPORT.md`.

## How it is organized

```text
src/
├── lib/
│   ├── wordpress/    # Data: client (fetch), snapshot (one per language), index (queries)
│   ├── content.ts    # WordPress HTML: shortcodes, heading anchors, dates, SEO
│   ├── site.ts       # Navigation, identity copy, feature switches
│   ├── search/       # Search: list made by the build, ranking and panel in the browser
│   ├── agenda/       # Calendar of events: the list from Edito, what shows when, calendar files. See docs/AGENDA.md
│   ├── gull/         # The gull on the Home (eyes, sneeze, bad mood, feather, sound), and the newsletter gull that flies to the panel
│   ├── forms/        # What the comment and newsletter forms may send
│   ├── checkout.ts   # What is on sale, and its price
│   ├── buildData.ts  # WordPress data prepared by the build for the Worker
│   └── env.ts        # Worker secrets for /api routes
├── pages/
│   ├── [...path].astro   # Every WordPress page, in both languages
│   ├── 404.astro
│   ├── telechargement.astro, en/download.astro   # Download page after a purchase
│   ├── agenda/           # Calendar of events and its .ics files
│   ├── data/             # Files the Worker reads instead of WordPress
│   ├── search/           # The list of pages the search panel downloads
│   └── api/              # Comments, MailerLite, Stripe
├── templates/        # One per kind of page
├── components/
├── layouts/
└── styles/global.css # Identity tokens and WordPress content styles
```

### Data

A build fetches WordPress once: all posts, pages, terms and comments, per language, in about 32
requests. Page renders read that snapshot and never touch the network. If WordPress fails, the build
fails, so the last good deploy stays online instead of publishing missing pages.

The Worker never reads WordPress pages. What it needs from them (prices, footer links) is written to
`/data/*.json` by the build, see `src/lib/buildDataSource.ts`. Do not import WordPress code in a route the
Worker renders: its password would be compiled in, and `npm run check:secrets` fails.

Search runs in the browser. The build writes the words of every published post and page to
`/search/fr.json` and `/search/en.json`, and the search panel downloads its language's list when it opens. The
ranking and the related words (galette and crêperie) are in `src/lib/search/engine.ts`, the suggestions and the
topic shown under each result in `src/lib/site.ts`. New articles are found after the next build.

The calendar of events comes from Edito, not WordPress: see `docs/AGENDA.md`. So does the map of places: see `docs/CARTE.md`.

In `astro dev` the data is cached in `.astro/wp-*.json` for an hour. Delete those files to force a refresh.

Three WordPress behaviors to know about, all handled in `src/lib/wordpress/`:

- In a full list response, `wpml_translations` accumulates from item to item. `repairTranslations`
  recovers each item's own translations.
- `_fields` returns `wpml_translations` empty, so do not use it to fetch translations.
- `per_page=100` on full posts ends in a 504. Posts are fetched 20 at a time.

### Languages

`[...path].astro` generates both languages, and `Astro.currentLocale` comes from the URL. To change
navigation, edit `src/lib/site.ts`: the phone menu and the computers' header share the links in `menu`. English must only link to pages that exist in English:
`npm run check:build` reports any that do not.

### Advice boxes

The "verse" blocks of an article become coloured boxes: advice (yellow), practical info (soft turquoise), note (turquoise)
or everything else (cream). `src/lib/adviceBlocks.ts` chooses from the block's first words. To choose by
hand, write `conseil`, `infos`, `note` or `autre` (or `advice`, `info`, `note`, `other`) in the block's
"Additional CSS class" field in WordPress. To change a drawing, replace its file in `src/icons/advice/` and
set its size in `src/styles/global.css`.

### Changing the logo

Replace the files in `public/logos/` under the same names, then run `node scripts/generate-icons.mjs`.

### Changing the ebook picture

The pages shown on the ebook cards and the free excerpt form are three prepared pictures,
`src/images/ebook-wall-*.webp`, placed by `src/components/EbookWall.astro`. For a new edition, export the
pages listed in `scripts/generate-ebook-wall.mjs` as images 900px wide, keep them out of the repository
(they are readable), and run `node scripts/generate-ebook-wall.mjs <folder>`. If the cover moves in the pictures,
move the yellow band of the free excerpt form with it, in `src/components/EbookBand.astro`.

### Mobile bottom bar

Built but off. Set `FEATURES.mobileBottomBar` to `true` in `src/lib/site.ts`.

## License

This project is proprietary and confidential. All rights reserved.
