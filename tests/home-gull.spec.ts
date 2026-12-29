import { expect, test } from '@playwright/test'

// The gull on Sarah's photo. Where the title leaves it no room (tablets), it is hidden instead.
for (const path of ['/', '/en/']) {
  test(`the gull stands on the photo and touches no text: ${path}`, async ({ page }) => {
    await page.goto(path)
    const gull = page.locator('.cv-perch-gull')
    await expect(gull).toHaveAttribute('aria-hidden', 'true')
    for (const width of [320, 360, 390, 430, 480, 640, 768, 1024, 1100, 1280, 1536]) {
      await page.setViewportSize({ width, height: 900 })
      if (width <= 390 || width >= 1024) await expect(gull).toBeVisible()
      if (!(await gull.isVisible())) continue
      const { overlaps, sunk } = await gull.evaluate((element) => {
        const bird = element.getBoundingClientRect()
        const photo = element.parentElement!.querySelector('img')!.getBoundingClientRect()
        const texts = [
          ...document.querySelectorAll(
            'header a, header button, main h1, main section:first-child p'
          )
        ]
        const boxes = texts.flatMap((text) => {
          const range = document.createRange()
          range.selectNodeContents(text)
          return [...range.getClientRects()].map((box) => ({ text: text.textContent, box }))
        })
        return {
          // A line of the title keeps empty space under its letters: a quarter of its height at most.
          overlaps: boxes
            .filter(({ box }) => box.left < bird.right && box.right > bird.left)
            .filter(({ box }) => box.top < bird.bottom && box.bottom - box.height / 4 > bird.top)
            .map(({ text }) => text),
          sunk: bird.bottom - photo.top
        }
      })
      expect(overlaps, `${width}px`).toEqual([])
      expect(sunk, `${width}px`).toBeGreaterThan(0)
      expect(sunk, `${width}px`).toBeLessThan(16)
    }
  })
}
