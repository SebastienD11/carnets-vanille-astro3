import { defineConfig, devices } from '@playwright/test'

// Without BASE_URL, the tests start the site made by `npm run test:build`, with its real Worker. With BASE_URL, they
// read that site: GitHub does it with the live one.
const { BASE_URL } = process.env
const isTestSite = !BASE_URL

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Each browser takes about 1 GB.
  workers: process.env.CI ? 1 : 6,
  reporter: process.env.CI ? 'github' : 'html',
  timeout: 30_000,

  ...(isTestSite && {
    webServer: {
      command: 'node scripts/test-site.mjs',
      // Gives SITE_URL, SITE_SENT and SITE_DAY to the tests.
      wait: { stdout: /Test site: (?<site_url>\S+) sent: (?<site_sent>\S+) day: (?<site_day>\S+)/ },
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
      stderr: 'pipe' as const,
      timeout: 60_000
    }
  }),

  use: {
    baseURL: BASE_URL ?? process.env.SITE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // No page can reach anything outside this machine.
    ...(isTestSite && { launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'] } })
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
