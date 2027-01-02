// Loaded into the test build (test-build.mjs). What it reads from WordPress, pages and photos, is kept in .cache/tests/
// the first time and read from there afterwards: the tests then work on the same site every time, without WordPress.
// The folder is never committed: this repository is public. It holds published content only, and no login.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const FOLDER = '.cache/tests'
const KEPT = ['content-type', 'content-length', 'x-wp-totalpages', 'cache-control', 'etag', 'last-modified']
const fromOutside = globalThis.fetch
mkdirSync(FOLDER, { recursive: true })

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  const { method, url } = request
  if (!/^https?:/.test(url)) return fromOutside(input, init)
  // A build only ever reads.
  if (method !== 'GET' && method !== 'HEAD') throw new Error(`The test build may not send anything: ${method} ${new URL(url).host}`)

  const file = join(FOLDER, createHash('sha256').update(`${method} ${url}`).digest('hex').slice(0, 32))
  if (!existsSync(`${file}.json`)) {
    const headers = new Headers(request.headers)
    // The whole answer, even when a photo is already known.
    for (const name of ['if-none-match', 'if-modified-since', 'range']) headers.delete(name)
    const response = await fromOutside(url, { method, headers, signal: init?.signal })
    if (!response.ok) return response
    const body = Buffer.from(await response.arrayBuffer())
    const meta = { url, status: response.status, headers: KEPT.flatMap((name) => (response.headers.has(name) ? [[name, response.headers.get(name)]] : [])) }
    // Written whole, then named: a build that stops halfway leaves no half file.
    for (const [end, data] of [['bin', body], ['json', JSON.stringify(meta)]]) {
      writeFileSync(`${file}.${end}.part`, data)
      renameSync(`${file}.${end}.part`, `${file}.${end}`)
    }
  }
  const { status, headers } = JSON.parse(readFileSync(`${file}.json`, 'utf8'))
  const response = new Response(method === 'HEAD' ? null : readFileSync(`${file}.bin`), { status, headers })
  // Astro checks where a photo really came from.
  return Object.defineProperty(response, 'url', { value: url })
}
