import { expect, test, type Page } from '@playwright/test'

// Sarah's coloured boxes in the articles.
const LOOKS = [
  { type: 'advice', path: '/plages-saint-malo/', color: 'rgb(255, 207, 0)' },
  { type: 'info', path: '/saint-malo-quand-il-pleut/', color: 'rgb(255, 184, 196)' },
  { type: 'note', path: '/forts-saint-malo/', color: 'rgb(185, 196, 255)' },
  { type: 'other', path: '/creperies-saint-malo/', color: 'rgb(198, 234, 150)' },
  { type: 'info', path: '/en/niagara-falls/', color: 'rgb(255, 184, 196)' }
]

const setDark = (page: Page, dark: boolean) =>
  page.evaluate((on) => document.documentElement.classList.toggle('dark', on), dark)

for (const { type, path, color } of LOOKS) {
  test(`${type}: its colour and drawing, clear of the text, on ${path}`, async ({ page }) => {
    const drawings: string[] = []
    page.on('response', (response) => {
      const name = response.url().match(/\/_astro\/(advice|info|note|other)\.[^/]+\.svg$/)?.[1]
      if (name && response.ok()) drawings.push(name)
    })
    await page.goto(path)
    const box = page.locator(`.cv-advice[data-advice="${type}"] pre`).first()

    for (const dark of [false, true]) {
      await setDark(page, dark)
      await expect(box).toHaveCSS('background-color', color)
      await expect(box).toHaveCSS('color', 'rgb(28, 25, 23)')
    }
    await expect.poll(() => drawings).toContain(type)
    // Only the drawings this page shows are downloaded.
    const shown = await page
      .locator('.cv-advice')
      .evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.advice))
    expect(drawings.filter((name) => !shown.includes(name))).toEqual([])

    for (const width of [320, 346, 390, 640, 768, 1024, 1280, 1536]) {
      await page.setViewportSize({ width, height: 900 })
      const touching = await page.locator('.cv-advice pre').evaluateAll((boxes) =>
        boxes.flatMap((pre) => {
          // Padding keeps the text out of the drawing's side, or above it in a narrow box.
          const edge = pre.getBoundingClientRect()
          const style = getComputedStyle(pre)
          const scale = Number(style.getPropertyValue('--scale'))
          const middle = parseFloat(style.getPropertyValue('--middle'))
          const left = edge.right - 2.5 - middle - (parseFloat(style.getPropertyValue('--w')) * scale) / 2
          const top = edge.bottom - parseFloat(style.paddingBottom)
          const gull = getComputedStyle(pre, '::after')
          const head = edge.bottom - 2.5 - parseFloat(gull.bottom) - parseFloat(gull.height)
          const before = pre.parentElement!.previousElementSibling
          const texts = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT)
          const found: string[] = []
          // The head may rise out of the box, but stays clear of what comes before it.
          if (before && before.getBoundingClientRect().bottom > head - 8) found.push(`${before.tagName} above`)
          while (texts.nextNode()) {
            const text = texts.currentNode as Text
            for (const word of text.data.matchAll(/[^ \n]+/g)) {
              const range = document.createRange()
              range.setStart(text, word.index)
              range.setEnd(text, word.index + word[0].length)
              for (const at of range.getClientRects()) {
                if (at.right > edge.right || (at.right > left && at.bottom > top + 4)) found.push(word[0])
                // Beside the drawing, the text stops before it.
                if (parseFloat(style.paddingRight) > 100 && at.right > left) found.push(word[0])
              }
            }
          }
          return found
        })
      )
      expect(touching, `${width}px`).toEqual([])
    }
  })
}

test('the head rises out of a short box', async ({ page }) => {
  await page.goto('/creperies-saint-malo/')
  const box = page.locator('.cv-advice[data-advice="other"] pre').first()
  const rise = await box.evaluate((pre) => {
    const gull = getComputedStyle(pre, '::after')
    return parseFloat(gull.height) + parseFloat(gull.bottom) - pre.clientHeight
  })
  expect(rise).toBeGreaterThan(10)
})

// Where each foot is lowest, as a share of the drawing's width: the far foot, then the near one.
const FEET = [
  { type: 'advice', path: '/plages-saint-malo/', feet: [0.32, 0.68] },
  { type: 'info', path: '/saint-malo-quand-il-pleut/', feet: [0.35, 0.67] },
  { type: 'other', path: '/creperies-saint-malo/', feet: [0.29, 0.69] }
]

for (const deviceScaleFactor of [1, 1.5, 2, 3]) {
  test.describe(`at ${deviceScaleFactor}x`, () => {
    test.use({ deviceScaleFactor })

    for (const { type, path, feet } of FEET) {
      test(`${type}: both feet stand on the outline of the box`, async ({ page }) => {
        await page.goto(path)
        await page.evaluate(() => document.fonts.ready)
        await page.waitForLoadState('load')
        const box = page.locator(`.cv-advice[data-advice="${type}"] pre`).first()
        for (const width of [320, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 900 })
          for (const foot of feet) {
            // A column of pixels through the foot, from 10px above the bottom of the box to 6px under it.
            const { clip, color, line } = await box.evaluate(async (pre, foot) => {
              pre.scrollIntoView({ block: 'center', behavior: 'instant' })
              await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
              const edge = pre.getBoundingClientRect()
              const style = getComputedStyle(pre)
              const gull = parseFloat(getComputedStyle(pre, '::after').width)
              const middle = parseFloat(style.getPropertyValue('--middle'))
              const x = edge.right - 2.5 - middle + gull * (foot - 0.5)
              return {
                clip: { x: Math.round(x) - 1, y: Math.floor(edge.bottom) - 10, width: 2, height: 16 },
                color: style.backgroundColor.match(/\d+/g)!.map(Number),
                line: parseFloat(style.borderBottomWidth)
              }
            }, foot)
            const shot = (await page.screenshot({ clip })).toString('base64')
            const column = await page.evaluate(
              async ({ shot, color }) => {
                const image = new Image()
                image.src = `data:image/png;base64,${shot}`
                await image.decode()
                const canvas = document.createElement('canvas')
                canvas.width = image.width
                canvas.height = image.height
                const context = canvas.getContext('2d')!
                context.drawImage(image, 0, 0)
                const { data } = context.getImageData(image.width >> 1, 0, 1, image.height)
                return Array.from({ length: image.height }, (_, y) => {
                  const pixel = [...data.slice(y * 4, y * 4 + 3)]
                  if (Math.max(...pixel) < 90) return 'i' // ink
                  if (Math.min(...pixel) > 235) return 'p' // page
                  return pixel.every((value, i) => Math.abs(value - color[i]) < 12) ? 'b' : 'f' // box, foot
                }).join('')
              },
              { shot, color }
            )
            const where = `${width}px, foot at ${foot}: ${column}`
            // Outline, then page, and no drawing under the outline.
            expect(column, where).toMatch(/i[f]?p+$/)
            const above = column.replace(/i+f?p+$/, '')
            const ink = column.match(/(i+)f?p+$/)![1].length / deviceScaleFactor
            // Right above the outline: the foot, or its own black edge which makes the outline thicker.
            if (type === 'advice') expect(above, where).not.toMatch(/ib+$/)
            else expect(ink > line + 0.6 || !above.endsWith('b'), where).toBe(true)
          }
        }
      })
    }
  })
}
