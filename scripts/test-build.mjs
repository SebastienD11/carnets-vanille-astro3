// Builds the site the browser tests read, in dist/: `npm run test:build`. Always the same day, the same calendar, the
// same weather and the same places, and WordPress as it was copied (outside-copy.mjs). `-- --fresh` copies it again,
// which needs the .env of the project; nothing else does.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'

const COPY = '.cache/tests'
/** A Saturday, with the calendar of tests-unit/agenda-sample.json. */
const DAY = '2027-01-02'

if (process.argv.includes('--fresh')) rmSync(COPY, { recursive: true, force: true })
const files = existsSync(COPY) ? readdirSync(COPY) : []
console.log(files.length > 0 ? `WordPress as copied on ${statSync(`${COPY}/${files[0]}`).mtime.toLocaleDateString('en-GB')}. To copy it again: npm run test:build -- --fresh` : 'No copy of WordPress yet: reading it once.')

const CMS = 'https://content.carnetsvanille.com'
const env = {
  BLOG_URL: 'https://carnetsvanille.com',
  WORDPRESS_CMS_URL: CMS,
  WORDPRESS_REST_API_URL: `${CMS}/wp-json/wp/v2`,
  WORDPRESS_REST_API_URL_SHORT: `${CMS}/wp-json`,
  ...process.env,
  CUSTOM_ENV: 'development',
  WORDPRESS_DRAFTS: 'false',
  AGENDA_TODAY: DAY,
  AGENDA_FILE: 'tests-unit/agenda-sample.json',
  PLACES_FILE: 'tests-unit/places-sample.json',
  ASTRO_TELEMETRY_DISABLED: '1',
  NODE_OPTIONS: '--import ./scripts/outside-copy.mjs'
}
// The Worker as in production, with its real routes.
delete env.CLOUDFLARE_ENV
delete env.PLACES_EXAMPLE

const { status } = spawnSync('npx', ['astro', 'build'], { env, stdio: 'inherit' })
if (status !== 0) process.exit(status ?? 1)
writeFileSync('dist/test-day', DAY)
