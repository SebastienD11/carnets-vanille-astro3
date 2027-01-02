// The calendar and the map in English. What they do is tested in French (agenda.spec.ts, map.spec.ts): the code is
// the same. Here: the two languages lead to each other, and no French shows by accident.
import { expect, test, type Page } from '@playwright/test'
import { ui } from '../src/i18n/ui'

const PAIRS = [
  { fr: '/agenda/', en: '/en/events/' },
  { fr: '/carte/', en: '/en/map/' }
]
const isOnline = async (page: Page, address: string) => (await page.request.get(address)).status() !== 404

for (const pair of PAIRS) {
  test(`${pair.fr} and ${pair.en} name each other, and the language button goes from one to the other`, async ({ page }) => {
    test.skip(!(await isOnline(page, pair.fr)), 'no map: the list is empty')
    for (const [lang, other] of [['fr', 'en'], ['en', 'fr']] as const) {
      await page.goto(pair[lang])
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      for (const named of ['fr', 'en'] as const) await expect(page.locator(`link[rel="alternate"][hreflang="${named}"]`)).toHaveAttribute('href', new RegExp(`${pair[named]}$`))
      await page.locator(`header a[hreflang="${other}"]`).click()
      await expect(page).toHaveURL(new RegExp(`${pair[other]}$`))
    }
  })

  test(`no French text shows by accident on ${pair.en}`, async ({ page }) => {
    test.skip(!(await isOnline(page, pair.en)), 'no map: the list is empty')
    await page.goto(pair.en)
    const shown = await page.locator('main').evaluate((main) => {
      const copy = main.cloneNode(true) as HTMLElement
      // The days to come wait in <template>.
      for (const later of copy.querySelectorAll('template')) later.replaceWith(later.content)
      // The pins name real places; the list beside them says the same names with their language.
      copy.querySelectorAll('[lang="fr"], .leaflet-pane, script, style').forEach((element) => element.remove())
      const said = [...copy.querySelectorAll('*')].flatMap((element) => ['aria-label', 'alt', 'title', 'placeholder', 'data-late'].map((name) => element.getAttribute(name) ?? ''))
      return [copy.textContent, ...said].join('\n').replace(/\s+/g, ' ')
    })
    const english = new Set<string>(Object.values(ui.en))
    const french = Object.entries(ui.fr).filter(([key, text]) => /^(agenda|event|map)\./.test(key) && !english.has(text))
    // The fixed part of each text, when it is long enough to be one.
    const parts = french.flatMap(([, text]) => text.replace(/<[^>]*>/g, '').split(/\{\w+\}/)).filter((part) => part.trim().length > 7)
    expect(parts.filter((part) => shown.includes(part))).toEqual([])
    expect(shown.match(/\b(janvier|février|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|gratuit|jusqu)\b/gi)).toBeNull()
  })
}

test('the English map: filter, search, place and way back', async ({ page }) => {
  test.skip(!(await isOnline(page, '/en/map/')), 'no map: the list is empty')
  await page.goto('/en/map/')
  await expect(page.locator('[data-wait]')).toBeHidden()
  await page.getByRole('button', { name: 'Beaches', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/map\/\?type=plage$/)
  await page.getByPlaceholder('Search for a place or a street').fill('zzzz')
  await expect(page.getByText('Nothing for “zzzz” here.')).toBeVisible()
  await page.getByRole('button', { name: 'Search everywhere' }).click()
  await page.getByPlaceholder('Search for a place or a street').fill('')
  await page.locator('.mp-place:visible summary').first().click()
  await expect(page.locator('.mp-place[data-current]').getByRole('link', { name: 'Directions' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/en\/map\/$/)
})

test('a link to an article in French says so', async ({ page }) => {
  for (const address of ['/en/events/', '/en/map/']) {
    if (!(await isOnline(page, address))) continue
    await page.goto(address)
    const links = await page.locator('main a[href^="/"]').evaluateAll((all) => all.map((link) => ({ href: link.getAttribute('href')!, hreflang: link.getAttribute('hreflang'), text: link.textContent! })))
    for (const { href, hreflang, text } of links) {
      if (href.startsWith('/en/')) expect(hreflang).toBeNull()
      else expect([hreflang, /in French/.test(text)], href).toEqual(['fr', true])
    }
  }
})

test('an English article has the small map of its French version', async ({ page }) => {
  test.skip(!(await isOnline(page, '/en/map/')), 'no map: the list is empty')
  const names = async (address: string) => {
    await page.goto(address)
    return page.locator('.cv-map li a').evaluateAll((links) => links.map((link) => link.getAttribute('title')))
  }
  const english = await names('/en/saint-malo-forts/')
  test.skip(english.length === 0, 'too few forts in the list')
  const own = await page.locator('.cv-map li a[href^="#"]').evaluateAll((links) => links.map((link) => [link.querySelector('b')!.textContent, document.getElementById(link.getAttribute('href')!.slice(1))?.textContent]))
  expect(own.length).toBeGreaterThan(0)
  for (const [number, heading] of own) expect(heading).toBe(number)
  const french = await page.locator('header a[hreflang="fr"]').getAttribute('href')
  expect(await names(french!)).toEqual(english)
})

test('the Events tile of the English Home opens the calendar, beside Mont-Saint-Michel', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/en/')
  const tile = page.locator('main').getByRole('link', { name: 'Events', exact: true })
  const [events, mount] = [await tile.boundingBox(), await page.locator('main a[href*="mont-saint-michel"]').first().boundingBox()]
  expect(Math.abs(events!.y - mount!.y)).toBeLessThan(1)
  expect(Math.abs(events!.width - mount!.width)).toBeLessThan(2)
  await tile.click()
  await expect(page).toHaveURL(/\/en\/events\/$/)
})
