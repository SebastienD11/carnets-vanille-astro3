// Colour and photos separate things: nothing has a black line around it, and no light one in dark mode. The rule is
// in CLAUDE.md. This test opens each kind of page and looks for a border, an outline or a ring on two sides or more.
import { expect, test, type Page } from './site'

/** What keeps a line, and why. Anything else that fails the test loses its line. */
const ALLOWED = [
  '.cv-input, .cv-field, .cv-field input, input[type="checkbox"]', // Form fields: one thin grey line.
  '.ag-hero-sarah img, main > section:first-of-type img', // Sarah's photo is a print with a white edge, the gull's perch.
  '.cv-map b.cv-number', // Numbers on the small maps, which stay light at night: a white ring keeps blue apart from the sea.
  '.mp-me' // Where the reader stands on the map.
].join(', ')

type Visit = { name: string; path: string; act?: (page: Page) => Promise<unknown> }
const mapReady = (page: Page) => expect(page.locator('[data-wait]')).toBeHidden()

const VISITS: Visit[] = [
  { name: 'Home', path: '/' },
  { name: 'English Home', path: '/en/' },
  { name: 'article with advice and a map', path: '/forts-saint-malo/' },
  { name: 'events article', path: '/evenements-saint-malo/' },
  {
    name: 'calendar with an event opened',
    path: '/agenda/',
    act: async (page) => {
      await page.locator('details.ag-card:visible summary').first().click()
      await expect(page.locator('details.ag-card[open]')).toBeVisible()
    }
  },
  { name: 'map', path: '/carte/', act: mapReady },
  {
    name: 'map with a place opened',
    path: '/carte/',
    act: async (page) => {
      await mapReady(page)
      await page.locator('.mp-place:visible summary').first().click()
      await expect(page.locator('.mp-pin[data-level="open"] .mp-dot')).toBeVisible()
    }
  },
  { name: 'map with events', path: '/carte/?type=evenements', act: mapReady },
  { name: 'ebook', path: '/ebook-saint-malo/' },
  {
    name: 'visit panel',
    path: '/',
    act: async (page) => {
      const button = page.locator('[data-visit] button')
      if (!(await button.isVisible())) return
      await button.click()
      await expect(page.locator('#cv-visit')).toBeVisible()
    }
  },
  {
    name: 'search window',
    path: '/',
    act: async (page) => {
      await page.locator('[data-dialog-open="cv-search"]:visible').first().click()
      await page.locator('dialog[open] input[type="search"]').fill('crêpe')
      await expect(page.locator('dialog[open] a:visible').first()).toBeVisible()
    }
  }
]

const lined = (page: Page, dark: boolean) =>
  page.evaluate(
    ({ dark, allowed }) => {
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
      // Any way of writing a colour, over white or ink, as a brightness from 0 to 1.
      const brightness = (color: string) => {
        pen.fillStyle = dark ? '#1c1917' : '#fff'
        pen.fillRect(0, 0, 1, 1)
        pen.fillStyle = color
        pen.fillRect(0, 0, 1, 1)
        const [r, g, b] = pen.getImageData(0, 0, 1, 1).data
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      }
      // Black by day. At night, what shows as clearly as a white line would.
      const isLine = (color: string) => (dark ? brightness(color) > 0.55 : brightness(color) < 0.45)
      const found = new Set<string>()
      for (const element of document.body.querySelectorAll<HTMLElement>('*')) {
        if (element instanceof SVGElement || element.matches(allowed) || element === document.activeElement) continue
        if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
        for (const part of [null, '::before', '::after']) {
          const style = getComputedStyle(element, part)
          if (part && (style.content === 'none' || style.content === 'normal')) continue
          const box = element.getBoundingClientRect()
          if (!part && (box.width < 2 || box.height < 2)) continue
          // A line of the colour inside it is not seen.
          const sides = (['Top', 'Right', 'Bottom', 'Left'] as const).filter((side) => {
            const color = style[`border${side}Color`]
            return parseFloat(style[`border${side}Width`]) > 0 && !/none|hidden/.test(style[`border${side}Style`]) && color !== style.backgroundColor && isLine(color)
          })
          const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && isLine(style.outlineColor)
          // "color x y blur spread": a ring has a spread and no blur.
          const ring = style.boxShadow.split(/,(?![^(]*\))/).some((shadow) => {
            const [, , blur, spread] = (shadow.match(/-?[\d.]+px/g) ?? []).map(parseFloat)
            return blur === 0 && spread > 0 && isLine(shadow.replace(/-?[\d.]+px|inset/g, '').trim())
          })
          if (sides.length > 1 || outline || ring) found.add(`${element.tagName.toLowerCase()}.${[...element.classList].join('.')}${part ?? ''}`)
        }
      }
      return [...found]
    },
    { dark, allowed: ALLOWED }
  )

for (const { name, path, act } of VISITS) {
  for (const width of [1440, 390]) {
    test(`no line around anything: ${name}, ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const answer = await page.goto(path)
      test.skip(answer?.status() === 404 && path.startsWith('/carte/'), 'this page does not exist without enough places')
      await act?.(page)
      expect(await lined(page, false), 'by day').toEqual([])
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      // Colours may take a moment to change.
      await expect.poll(() => lined(page, true), 'at night').toEqual([])
    })
  }
}
