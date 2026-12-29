import { expect, test, type Page } from '@playwright/test'

// The gull on Sarah's photo, at every width.
for (const path of ['/', '/en/']) {
  test(`the gull stands on the photo and touches no text: ${path}`, async ({ page }) => {
    await page.goto(path)
    const gull = page.locator('.cv-perch-gull')
    await expect(gull).toHaveAttribute('aria-hidden', 'true')
    for (const width of [
      320, 360, 390, 430, 480, 486, 520, 640, 768, 900, 1023, 1024, 1100, 1280, 1536
    ]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(gull).toBeVisible()
      const { overlaps, sunk, clear } = await gull.evaluate((element) => {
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
        const badge = document.querySelector('header .cv-badge')!.getBoundingClientRect()
        return {
          clear: badge.width ? bird.top - badge.bottom : 1,
          // A line of the title keeps empty space under its letters: a quarter of its height at most.
          overlaps: boxes
            .filter(({ box }) => box.left < bird.right && box.right > bird.left)
            .filter(({ box }) => box.top < bird.bottom && box.bottom - box.height / 4 > bird.top)
            .map(({ text }) => text),
          sunk: bird.bottom - photo.top
        }
      })
      expect(overlaps, `${width}px`).toEqual([])
      expect(clear, `${width}px`).toBeGreaterThan(0)
      // The header slides to its new width.
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${width}px` })
        .toBe(width)
      expect(sunk, `${width}px`).toBeGreaterThan(0)
      expect(sunk, `${width}px`).toBeLessThan(16)
    }
  })
}

// Alive: src/lib/gull.
const GULL = '.cv-perch-gull'

/** Opens the Home once the gull answers. Keeps its poses, which are short, and the pose at each sound. */
const openHome = async (page: Page, path = '/') => {
  await page.addInitScript(() => {
    // The first sound of a browser is slow to open on a busy machine, and a late one is not played.
    try {
      new AudioContext().close().catch(() => {})
    } catch {}
    const played: (string | undefined)[] = ((window as any).played = [])
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (when) {
      played.push(document.querySelector<SVGElement>('.cv-perch-gull')?.dataset.pose)
      start.call(this, when)
    }
    const poses: string[] = ((window as any).poses = [])
    new MutationObserver((changes) => {
      for (const { target } of changes) poses.push((target as SVGElement).dataset.pose ?? 'rest')
    }).observe(document, { subtree: true, attributeFilter: ['data-pose'] })
  })
  await page.goto(path)
  if (await page.locator(GULL).count()) await ready(page)
}
const ready = async (page: Page) => {
  await expect(page.locator(GULL)).toHaveAttribute('data-awake', '')
  // The other drawings arrive after the page.
  await page.waitForLoadState('networkidle')
}
/** Its poses so far, until the last one is this one. */
const posesUntil = async (page: Page, last: string) => {
  const poses = () => page.evaluate(() => (window as any).poses as string[])
  await expect.poll(async () => (await poses()).at(-1), { intervals: [50] }).toBe(last)
  return poses()
}
const played = (page: Page) => page.evaluate(() => (window as any).played as string[])
const middle = async (page: Page) => {
  const box = (await page.locator(GULL).boundingBox())!
  return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.55 }
}
const poke = async (page: Page) => {
  const { width, height } = (await page.locator(GULL).boundingBox())!
  await page.locator(GULL).click({ position: { x: width * 0.5, y: height * 0.55 } })
}
/** Once the eyes have arrived. */
const settled = async (page: Page, numbers?: number[]) => {
  let before = ''
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await eyes(page, numbers))
        const still = now === before
        before = now
        return still
      },
      { intervals: [200] }
    )
    .toBe(true)
  return eyes(page, numbers)
}
/** Where the pupils are, and whether each one's middle is on the white of its eye. */
const eyes = (page: Page, numbers = [1, 2]) =>
  page.locator(GULL).evaluate((gull, numbers) => {
    return numbers.map((number) => {
      const socket = gull.querySelector<SVGGElement>(`[data-eye="${number}"]`)!
      const pupil = socket.firstElementChild as SVGGElement
      const white = gull.querySelector<SVGPathElement>(`#cv-gull-eye-${number} path`)!
      const box = pupil.getBBox()
      const move = pupil.transform.baseVal.consolidate()?.matrix
      const { x, y } = { x: move?.e ?? 0, y: move?.f ?? 0 }
      const center = new DOMPoint(box.x + box.width / 2 + x, box.y + box.height / 2 + y)
      // A shape that is not drawn cannot be asked, so a copy is.
      const copy = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      copy.setAttribute('d', white.getAttribute('d')!)
      socket.append(copy)
      const inside = copy.isPointInFill(center)
      copy.remove()
      return { x, y, inside, clipped: !!socket.closest('[clip-path]') }
    })
  }, numbers)

test('the eyes follow the pointer, stay in their whites, and rest when it leaves', async ({
  page
}) => {
  await openHome(page)
  const gull = page.locator(GULL)
  const drawing = await gull.innerHTML()
  const { x, y } = await middle(page)
  const seen = []
  for (const [toX, toY] of [
    [5, y],
    [1200, y],
    [x, 5],
    [x, 700]
  ]) {
    await page.mouse.move(toX, toY)
    const now = await settled(page)
    for (const eye of now) expect(eye).toMatchObject({ inside: true, clipped: true })
    seen.push(now)
  }
  const [left, right, up, down] = seen
  for (const eye of [0, 1]) {
    expect(right[eye].x - left[eye].x).toBeGreaterThan(20)
    expect(down[eye].y - up[eye].y).toBeGreaterThan(20)
  }

  await page.evaluate(() =>
    document.documentElement.dispatchEvent(
      new PointerEvent('pointerleave', { pointerType: 'mouse' })
    )
  )
  await expect.poll(() => gull.innerHTML()).toBe(drawing)
})

test('nothing runs while the pointer is still or the gull is off screen', async ({ page }) => {
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame
    ;(window as any).frames = 0
    window.requestAnimationFrame = (callback) => ((window as any).frames++, request(callback))
  })
  await openHome(page)
  const frames = () => page.evaluate(() => (window as any).frames as number)
  await page.mouse.move(100, 300)
  await page.waitForTimeout(1000)
  const settled = await frames()
  expect(settled).toBeGreaterThan(0)
  await page.waitForTimeout(400)
  expect(await frames()).toBe(settled)

  await page.evaluate(() => scrollTo({ top: 2000, behavior: 'instant' }))
  await expect(page.locator(GULL)).not.toHaveAttribute('data-awake')
  const away = await frames()
  await page.mouse.move(500, 500, { steps: 5 })
  await page.waitForTimeout(200)
  expect(await frames()).toBe(away)
})

for (const path of ['/', '/en/']) {
  test(`a click makes it sneeze, with a sound and a feather: ${path}`, async ({ page }) => {
    await openHome(page, path)
    const gull = page.locator(GULL)
    const drawing = await gull.innerHTML()
    const size = () =>
      page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight
      ])
    const before = await size()
    expect(await played(page)).toEqual([])

    await poke(page)
    await expect(page.locator('.cv-feather')).toHaveCount(1)
    await expect(page.locator('.cv-feather')).toHaveCSS('pointer-events', 'none')
    expect(await size()).toEqual(before)
    expect(await posesUntil(page, 'rest')).toEqual(['sneeze', 'rest'])
    expect(await played(page)).toEqual(['sneeze'])

    await expect(page.locator('.cv-feather')).toHaveCount(0, { timeout: 6000 })
    expect(await size()).toEqual(before)
    await page.evaluate(() =>
      document.documentElement.dispatchEvent(
        new PointerEvent('pointerleave', { pointerType: 'mouse' })
      )
    )
    await expect.poll(() => gull.innerHTML()).toBe(drawing)
    expect(await played(page)).toHaveLength(1)
  })
}

test('it glares at the fourth quick click, shouts at the next, then calms down', async ({
  page
}) => {
  await openHome(page)
  const gull = page.locator(GULL)
  for (let click = 0; click < 3; click++) {
    await poke(page)
    await expect
      .poll(async () => (await posesUntil(page, 'rest')).filter((pose) => pose === 'sneeze').length)
      .toBe(click + 1)
  }
  await poke(page)
  await expect(gull).toHaveAttribute('data-pose', 'glare')

  const { y } = await middle(page)
  await page.mouse.move(5, y)
  const left = await settled(page, [3, 4])
  await page.mouse.move(1200, y)
  const right = await settled(page, [3, 4])
  for (const eye of [0, 1]) {
    expect(right[eye].x - left[eye].x).toBeGreaterThan(15)
    expect(left[eye]).toMatchObject({ inside: true, clipped: true })
    expect(right[eye]).toMatchObject({ inside: true, clipped: true })
  }

  await poke(page)
  const sneezes = ['sneeze', 'rest', 'sneeze', 'rest', 'sneeze', 'rest']
  const poses = () => page.evaluate(() => (window as any).poses as string[])
  await expect.poll(poses).toEqual([...sneezes, 'glare', 'shout', 'glare'])
  await page.waitForTimeout(2000)
  await expect(gull).toHaveAttribute('data-pose', 'glare')
  await posesUntil(page, 'rest')
  // No sound for the bad mood.
  expect(new Set(await played(page))).toEqual(new Set(['sneeze']))

  // The count starts again.
  await poke(page)
  await expect.poll(async () => (await poses())[10]).toBe('sneeze')
})

test('clicks during a sneeze count but do not start another', async ({ page }) => {
  await openHome(page)
  const { x, y } = await middle(page)
  // All at once in the page: a slow machine could spread real clicks over two sneezes.
  await page.evaluate(
    ([x, y]) => {
      const target = document.elementFromPoint(x, y)!
      for (let click = 0; click < 6; click++) {
        for (const type of ['pointerdown', 'click']) {
          target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y }))
        }
      }
    },
    [x, y]
  )
  await expect(page.locator('.cv-feather')).toHaveCount(1)
  await expect(page.locator(GULL)).toHaveAttribute('data-pose', 'glare')
  await expect(page.locator('.cv-feather')).toHaveCount(1)
  expect(await played(page)).toEqual(['sneeze'])
})

for (const refusal of ['at once', 'later']) {
  test(`a sound refused ${refusal} does not stop the sneeze`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript((refusal) => {
      ;(window as any).AudioContext = class {
        state = 'suspended'
        constructor() {
          if (refusal === 'at once') throw new Error('refused')
        }
        resume = () => Promise.reject(new Error('refused'))
        close = () => Promise.reject(new Error('refused'))
      }
    }, refusal)
    await openHome(page)
    await poke(page)
    expect(await posesUntil(page, 'rest')).toEqual(['sneeze', 'rest'])
    await page.evaluate(() => scrollTo({ top: 2000, behavior: 'instant' }))
    await expect(page.locator(GULL)).not.toHaveAttribute('data-awake')
    expect(errors).toEqual([])
    expect(await played(page)).toEqual([])
  })
}

test('reduced motion: the gull stays still and does not answer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const gull = page.locator(GULL)
  const drawing = await gull.innerHTML()
  const { x, y } = await middle(page)
  await page.mouse.click(x, y)
  await page.mouse.move(5, 300)
  await page.waitForTimeout(400)
  await expect(gull).not.toHaveAttribute('data-pose')
  await expect(page.locator('.cv-feather')).toHaveCount(0)
  expect(await gull.innerHTML()).toBe(drawing)
})

test('only the bird takes clicks, and not from a text selection', async ({ page }) => {
  await openHome(page)
  const gull = page.locator(GULL)
  const box = (await gull.boundingBox())!
  // The empty corner under its beak.
  const hit = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x, y)?.closest('.cv-perch-gull'),
    [box.x + 8, box.y + box.height * 0.75]
  )
  expect(hit).toBe(false)

  const { x, y } = await middle(page)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 200, y + 120, { steps: 5 })
  expect(await page.evaluate(() => getSelection()!.toString().length)).toBeGreaterThan(10)
  await page.mouse.move(x + 15, y, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(100)
  await expect(gull).not.toHaveAttribute('data-pose')
})

test('it works again after changing page and going back', async ({ page }) => {
  await openHome(page, '/saint-malo/')
  await page.locator('header a[aria-label="Carnets Vanille"]').click()
  await page.waitForURL((url) => url.pathname === '/')
  await ready(page)
  const gull = page.locator(GULL)
  // It leaves in the middle of a sneeze.
  await poke(page)
  await expect(page.locator('.cv-feather')).toHaveCount(1)
  await page.goto('/saint-malo/')
  await page.goBack()
  await ready(page)
  await expect(gull).not.toHaveAttribute('data-pose')
  await expect(page.locator('.cv-feather')).toHaveCount(0)
  const before = (await played(page)).length
  await poke(page)
  await expect(page.locator('.cv-feather')).toHaveCount(1)
  expect((await posesUntil(page, 'rest')).slice(-2)).toEqual(['sneeze', 'rest'])
  expect((await played(page)).length).toBe(before + 1)
})
