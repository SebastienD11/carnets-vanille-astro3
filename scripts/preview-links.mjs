// For the review copy only: keeps visitors on the review host when they follow a link inside a
// page. Canonicals and hreflang are <link> tags, so they keep pointing at the real site.
// Run by `npm run deploy:preview`. Remove with the review copy.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const host = process.argv[2]
if (!host?.startsWith('https://')) throw new Error('Usage: node scripts/preview-links.mjs https://review.host')

const LIVE = /(<a\b[^>]*?\bhref=")https:\/\/carnetsvanille\.com/g
let files = 0
let links = 0

const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (name.endsWith('.html')) {
      const html = readFileSync(path, 'utf8')
      const output = html.replace(LIVE, (_, start) => {
        links++
        return `${start}${host}`
      })
      if (output !== html) {
        writeFileSync(path, output)
        files++
      }
    }
  }
}

walk('dist/client')
console.log(`${links} links moved to ${host}, in ${files} pages`)
