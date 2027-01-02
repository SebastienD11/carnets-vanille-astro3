# Carnets Vanille: read this first

How the site is built and organized: `README.md`. The calendar: `docs/AGENDA.md`. The map: `docs/CARTE.md`.

## Design: colour and photos separate things, never a line

No black line around anything: card, photo, block, map, pin, filter, button, label, panel. No light line in dark mode
either. `tests/no-lines.spec.ts` opens each kind of page and fails on one. Its list of exceptions is short and named.

| For | Use (tokens in `src/styles/global.css`) |
| :-- | :-- |
| Box, tag, secondary button on a white page | cream, `--cv-tint` / `bg-tint` (`.cv-btn-soft`, `.cv-chip`). One cream, and no grey box |
| Secondary button on a coloured card | white, `.cv-btn-white` |
| Main button | `.cv-btn-dark` (vanille in dark mode), or `.cv-btn-ink` on vanille |
| Corners of cards, photos, blocks | `--radius-lg` (16px) |
| Shape of buttons, filters, labels | `--radius-pill` |
| Form field | `.cv-input`, or `.cv-field` around an icon and its input: one thin grey line, `--cv-line-strong` |
| Between the rows of a list | `--cv-line`, on one side only |
| What floats on the map, and nothing else | `--mp-float`, a soft shadow (`src/styles/map.css`) |
| Pins | a ring, `--mp-ring`, and a small shadow. No blur filter: there are over 200 |
| Photo with text on it | `.cv-photo-card`: its ink stops 1px short, or a dark hair line shows at the corners |

The gull, the logo, the icons and the hand-drawn line under links keep their black strokes. In the advice blocks, the
gull's feet stand on the edge of the colour. Keyboard focus always shows, and nothing moves on hover, focus or opening.

## Tests

- Quick: `npm run test:unit`, `npx astro check`.
- Build: `npm run build`, then `npm run check:build` and `npm run check:secrets`. Without network access to the lists
  of Edito: `PLACES_FILE=tests-unit/places-sample.json AGENDA_FILE=tests-unit/agenda-sample.json npm run build`.
- Browser: `BASE_URL=<site> npx playwright test [name]`. Without `BASE_URL` it reads the live site. Three tests of
  `download.spec.ts` need the Worker and a Stripe test key.
- GitHub runs the browser tests every day (`.github/workflows/playwright.yml`).

Risky areas: payment and download (`src/pages/api`, `src/lib/checkout.ts`), comment and newsletter forms, addresses
and language links (`src/lib/links.ts`), shared styles (`src/styles/global.css`), and the build itself, which publishes.

Key journeys, each with its test in `tests/`:

1. Buy the ebook and download it: `purchase-flow`, `product-ebook`, `download`
2. Leave a comment: `comments`
3. Join the newsletter: `newsletter`
4. Find an article by searching: `search`
5. Open the menu and go to a page: `menu`
6. See what is on this weekend, open an event: `agenda`
7. Find a place on the map, by filter, search or pin: `map`
8. Go from French to English and back: `english`

## Publishing

A push to `master` publishes carnetsvanille.com. Ask before. `npm run deploy:2027` publishes only the preview of the
2027 design, 2027.carnetsvanille.com.
