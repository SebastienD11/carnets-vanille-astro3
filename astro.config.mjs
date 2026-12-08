import { defineConfig } from 'astro/config'
import basicSsl from '@vitejs/plugin-basic-ssl'
import cloudflare from '@astrojs/cloudflare'
import tailwindcss from '@tailwindcss/vite'
import lifecycleLogs from './src/integrations/lifecycle-logs'
import redirectList from './redirectsList.json' with { type: 'json' }

// https://astro.build/config
// Every content page is prerendered. Only routes with `prerender = false`
// (/api/* and /preview/*) run on the Worker.
export default defineConfig({
  // Astro 7 defaults to JSX whitespace rules, which glued words together ("Bretagneet",
  // "Last modified on24"). Keep the lossless compression Astro 6 used.
  compressHTML: true,
  output: 'static',
  // Sessions are unused. Without this the adapter wants a KV namespace on deploy.
  session: false,
  adapter: cloudflare({
    // Prerendering talks to WordPress and runs sharp, so it stays on Node.
    prerenderEnvironment: 'node',
    imageService: 'compile'
  }),
  integrations: [lifecycleLogs()],
  i18n: {
    defaultLocale: 'fr',
    locales: ['en', 'fr'],
    routing: {
      prefixDefaultLocale: false
    }
  },
  image: {
    domains: ['content.carnetsvanille.com']
  },
  vite: {
    plugins: [basicSsl(), tailwindcss()]
  },
  redirects: redirectList
})
