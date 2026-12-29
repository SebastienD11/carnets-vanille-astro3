import { expect, test, type Locator, type Page } from '@playwright/test'

// This article has the free excerpt form, the large ebook card and the sidebar box.
const ARTICLE = '/remparts-saint-malo/'

const sample = (page: Page) => page.locator('aside.cv-embed:has(form)').first()

// The cover's corners in the two pictures, from the numbers in scripts/generate-ebook-wall.mjs: the cover is
// 14 x 19.81 units, its top left corner is 14.8 and 16.8 units from the centre of the wall, tilted by 12 degrees.
const CUTS = {
  top: { left: -29, top: -23, scale: 620 / 53, width: 620, height: 445 },
  left: { left: -19, top: -29, scale: 460 / 40, width: 460, height: 644 },
}

/** How far the band's sides are from the cover's, in pixels, and whether all of it shows. */
async function measure(banner: Locator) {
  return banner.evaluate((root, cuts) => {
    const svg = [...root.querySelectorAll<SVGSVGElement>('[data-ebook-band]')].filter((el) => el.getBoundingClientRect().width)
    if (svg.length !== 1) throw new Error(`${svg.length} bands visible`)
    const cut = cuts[svg[0].dataset.ebookBand as keyof typeof cuts]
    const img = svg[0].parentElement!.querySelector('img')!
    const style = getComputedStyle(img)
    if (style.objectFit !== 'cover' || style.objectPosition !== '50% 50%') throw new Error('The picture is cropped differently')
    const box = img.getBoundingClientRect()
    const zoom = Math.max(box.width / cut.width, box.height / cut.height)
    const angle = (12 * Math.PI) / 180
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    // From the page back to units along the cover: x from its left side, y from its top.
    const onCover = (x: number, y: number) => {
      const wallX = ((x - box.x - (box.width - cut.width * zoom) / 2) / zoom) / cut.scale + cut.left
      const wallY = ((y - box.y - (box.height - cut.height * zoom) / 2) / zoom) / cut.scale + cut.top
      return { x: wallX * cos + wallY * sin + 14.8, y: wallY * cos - wallX * sin + 16.8 }
    }
    const unit = zoom * cut.scale
    const outline = (selector: string) => {
      const shape = svg[0].querySelector<SVGGraphicsElement>(selector)!
      const { x, y, width, height } = shape.getBBox()
      const matrix = shape.getScreenCTM()!
      return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]].map(([a, b]) => new DOMPoint(a, b).matrixTransform(matrix))
    }
    const paper = outline('[data-paper]')
    const [topLeft, topRight, bottomRight, bottomLeft] = paper.map((point) => onCover(point.x, point.y))
    const card = root.getBoundingClientRect()
    const words = svg[0].querySelector<SVGGraphicsElement>('[data-words]')!.getBBox()
    const lines = svg[0].querySelector<SVGGraphicsElement>('[data-lines]')!.getBBox()
    return {
      sides: [topLeft.x, bottomLeft.x, topRight.x - 14, bottomRight.x - 14].map((gap) => gap * unit),
      tilt: Math.abs(topLeft.y - topRight.y) * unit,
      inside: topLeft.y > 0 && bottomLeft.y < 19.81,
      cutOff: Math.max(card.left - Math.min(...paper.map((p) => p.x)), Math.max(...paper.map((p) => p.x)) - card.right),
      offCentre: Math.abs(words.x + words.width / 2 - 80),
      // The two lines sag by less than 1.4.
      air: [words.y - lines.y - 1.4, lines.y + lines.height - 1.4 - (words.y + words.height)],
    }
  }, CUTS)
}

async function expectOnCover(banner: Locator) {
  const band = await measure(banner)
  for (const gap of band.sides) expect(Math.abs(gap)).toBeLessThan(3)
  // It wraps around the cover: past both sides, by the same width.
  expect(band.sides[0]).toBeLessThan(0)
  expect(band.sides[2]).toBeGreaterThan(0)
  expect(band.tilt).toBeLessThan(0.5)
  expect(band.inside).toBe(true)
  expect(band.cutOff).toBeLessThan(0)
  expect(band.offCentre).toBeLessThan(1)
  for (const gap of band.air) expect(gap).toBeGreaterThan(2)
}

test.describe('Free excerpt banner', () => {
  test('the band stays on the cover at every width', async ({ page }) => {
    await page.goto(ARTICLE, { waitUntil: 'domcontentloaded' })
    for (const width of [320, 390, 608, 640, 671, 672, 700, 768, 1024, 1280, 1536]) {
      await page.setViewportSize({ width, height: 900 })
      await test.step(`${width}px`, () => expectOnCover(sample(page)))
    }
  })

  test('the band stays whole when an error makes the card taller', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 })
    await page.goto(ARTICLE, { waitUntil: 'domcontentloaded' })
    // Shown by hand: nothing is sent.
    await sample(page).locator('[data-form-required-error]').evaluate((el) => el.classList.remove('hidden'))
    await expectOnCover(sample(page))
  })

  test('"Extrait gratuit" is announced once', async ({ page }) => {
    await page.goto(ARTICLE, { waitUntil: 'domcontentloaded' })
    const tree = await sample(page).ariaSnapshot()
    expect(tree.match(/Extrait gratuit/g)).toHaveLength(1)
  })
})

const CREAM = 'rgb(255, 246, 204)'
const INK = 'rgb(28, 25, 23)'
const VANILLE = 'rgb(255, 207, 0)'
const WHITE = 'rgb(255, 255, 255)'
const LOOKS = {
  light: { box: CREAM, text: INK, check: INK, button: INK, label: WHITE, hover: 'rgb(58, 53, 49)' },
  dark: { box: 'rgb(43, 39, 36)', text: WHITE, check: VANILLE, button: VANILLE, label: INK, hover: 'rgb(245, 213, 47)' },
}

for (const theme of ['light', 'dark'] as const) {
  test(`ebook boxes in ${theme} mode`, async ({ page }) => {
    const look = LOOKS[theme]
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.emulateMedia({ colorScheme: theme })
    const css = (name: string, value: string) => [name, value] as const
    for (const [url, selector] of [
      [ARTICLE, 'aside.cv-embed.shrink-0'],
      [ARTICLE, 'aside.cv-embed.group'],
      ['/saint-malo/', 'aside.cv-embed.group'],
    ]) {
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      const box = page.locator(selector).first()
      const button = box.locator('.cv-btn')
      await expect(box).toHaveCSS(...css('background-color', look.box))
      await expect(box.locator('h3')).toHaveCSS(...css('color', look.text))
      if (await box.locator('li svg').count()) {
        await expect(box.locator('li svg').first()).toHaveCSS(...css('color', look.check))
      }
      await expect(button).toHaveCSS(...css('background-color', look.button))
      await expect(button).toHaveCSS(...css('color', look.label))
      await button.hover()
      await expect(button).toHaveCSS(...css('background-color', look.hover))
      await expect(button).toHaveCSS(...css('color', look.label))
    }
  })
}
