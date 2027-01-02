# Carnets Vanille: read this first

How the site is built and organized: `README.md`. The calendar: `docs/AGENDA.md`. The map: `docs/CARTE.md`.

## Design: colour and photos separate things, never a line

No black line around anything: card, photo, block, map, pin, filter, button, label, panel. No light line in dark mode
either. `tests/no-lines.spec.ts` opens each kind of page and fails on one. Its list of exceptions is short and named.

The colours are the palette of Sarah, at the top of `src/styles/global.css`: deep blue, turquoise and its soft tint,
green, yellow, cream and sand, which is for thin lines only. No lilac, pink, light green or pale yellow, and no colour written by hand in a page.

| For | Use (tokens in `src/styles/global.css`) |
| :-- | :-- |
| Box, tag, secondary button on a white page | cream, `--cv-tint` / `bg-tint` (`.cv-btn-soft`, `.cv-chip`). One cream, and no grey box |
| Secondary button on a coloured card | white, `.cv-btn-white` |
| Box of an advice | turquoise, soft turquoise, cream or yellow, with black text, the same in both themes |
| Box of the calendar | `--cv-tint`, dark in dark mode. Turquoise for one event that runs for weeks, the same in both themes |
| Link | `--cv-link`: deep blue, turquoise in dark mode |
| Success, error | `text-green`, `text-red`, on `bg-white` |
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
- The site the browser tests read: `npm run test:build` (10 seconds). Always the same day, calendar, places and weather,
  and a copy of WordPress kept in `.cache/tests/`. `npm run test:build -- --fresh` copies it again and needs the `.env`.
  Never commit that copy: this repository is public.
- Browser: `npm test` (35 seconds), or `npx playwright test <name>` for one file. It starts that site with its real
  Worker. Stripe, MailerLite and WordPress are imitated (`scripts/test-site.mjs`), and nothing leaves the machine.
- The same tests on a site online: `BASE_URL=<site> npx playwright test`. `journeys` is skipped there. On the 2027
  preview, three tests of `download` fail: that page is not served there.
- Before publishing: `npm run build`, then `npm run check:build` and `npm run check:secrets`.
- No night run of every test: the owner's choice. GitHub reads the live site once a day (`.github/workflows/playwright.yml`).

New tests import from `./site`, which sets the day. Write `now()` for the date, never `new Date()`. `purchase-flow` is
always skipped: it needs Stripe's own test page, see `docs/DOWNLOADS.md`.

Risky areas, which need every test: payment and download (`src/pages/api`, `src/lib/checkout.ts`), comment and
newsletter forms, addresses and language links (`src/lib/links.ts`), shared styles (`src/styles/global.css`), and the
build itself, which publishes.

Key journeys, each with its test in `tests/`:

1. Buy the ebook, up to the payment page, then download it: `journeys`, `product-ebook`, `download`
2. Leave a comment: `journeys`, `comments`
3. Join the newsletter: `journeys`, `newsletter`
4. Find an article by searching: `search`
5. Open the menu and go to a page: `menu` on a phone, `visit` on a computer
6. See what is on this weekend, read an event's card, open a row of a month: `agenda`
7. Find a place on the map, by filter, search or pin: `map`
8. Go from French to English and back: `english`

## Publishing

A push to `master` publishes carnetsvanille.com. Ask before. `npm run deploy:2027` publishes only the preview of the
2027 design, 2027.carnetsvanille.com.
