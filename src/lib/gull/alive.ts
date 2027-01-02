// The gull on Sarah's photo, on the Home: its eyes follow the pointer, and clicks make it sneeze (moods.ts).
// Everything stops when it is off screen, when the tab is hidden and when the reader leaves. With reduced
// motion, or without this script, it is the still drawing.
import type { Feather } from './feather'
import type { Moods } from './moods'

/** In the units of the drawings: the middle of the white, how far a pupil may go, where it is drawn. */
const RESTING = [
  { number: 1, white: [246, 540], reach: [24, 36], drawn: [240, 582] },
  { number: 2, white: [438, 453], reach: [37, 44], drawn: [415, 504] }
]
const GLARING = [
  { number: 3, white: [217, 443], reach: [20, 9], drawn: [245, 432] },
  { number: 4, white: [451, 393], reach: [34, 17], drawn: [472, 379] }
]
/** From this far, a pupil is at the edge of its eye. */
const FAR = 420
/** How slowly the eyes catch up, in ms. */
const LAG = 75
/** How long the eyes stay on a tap. */
const GLANCE = 1500
/** Past this, in px, a press is a text selection and not a click. */
const DRAG = 10

const gull = document.querySelector<SVGSVGElement>('.cv-perch-gull')
if (gull) wake(gull)

function wake(gull: SVGSVGElement) {
  const open = (eyes: typeof RESTING) =>
    eyes.map((eye) => {
      const socket = gull.querySelector(`[data-eye="${eye.number}"]`)!
      return { ...eye, socket, pupil: socket.firstElementChild!, x: 0, y: 0 }
    })
  const resting = open(RESTING)
  let eyes = resting
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let onScreen = false
  let awake: AbortController | undefined

  // ---- Eyes ----

  let pointer: { x: number; y: number } | null = null
  let feather: Feather | undefined
  let glance: ReturnType<typeof setTimeout> | undefined
  let frame = 0
  let before = 0

  const draw = () =>
    eyes.forEach(({ number, socket, pupil, x, y }) => {
      if (x || y) pupil.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`)
      else pupil.removeAttribute('transform')
      // The still gull is exactly the drawing, without a cut around its pupils.
      if (eyes === resting) {
        if (x || y) socket.setAttribute('clip-path', `url(#cv-gull-eye-${number})`)
        else socket.removeAttribute('clip-path')
      }
    })

  // Runs until the eyes have arrived, then stops until the pointer moves again.
  const follow = (now: number) => {
    const flying = feather?.position()
    if (!flying) feather = undefined
    const target = flying ?? pointer
    const box = gull.getBoundingClientRect()
    const { x: left, y: top, width } = gull.viewBox.baseVal
    const unit = width / box.width
    const step = 1 - Math.exp(-Math.min(now - before, 50) / LAG)
    before = now
    let moving = !!flying
    for (const eye of eyes) {
      let x = 0
      let y = 0
      if (target) {
        const dx = (target.x - box.left) * unit + left - eye.white[0]
        const dy = (target.y - box.top) * unit + top - eye.white[1]
        const distance = Math.hypot(dx, dy) || 1
        const pull = Math.min(1, distance / FAR) / distance
        x = eye.white[0] + dx * pull * eye.reach[0] - eye.drawn[0]
        y = eye.white[1] + dy * pull * eye.reach[1] - eye.drawn[1]
      }
      if (Math.hypot(x - eye.x, y - eye.y) < 0.5) {
        eye.x = x
        eye.y = y
      } else {
        eye.x += (x - eye.x) * step
        eye.y += (y - eye.y) * step
        moving = true
      }
    }
    draw()
    frame = moving ? requestAnimationFrame(follow) : 0
  }
  const look = () => {
    if (frame || !awake) return
    before = performance.now()
    frame = requestAnimationFrame(follow)
  }

  const lookAt = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY }
    clearTimeout(glance)
    if (event.pointerType !== 'mouse') glance = setTimeout(lookAway, GLANCE)
    look()
  }
  const lookAway = () => {
    pointer = null
    look()
  }

  // ---- Clicks ----

  let pressed = { x: 0, y: 0 }
  let moods: Moods | undefined

  // The other drawings and the sound come once the page has loaded.
  let loading: Promise<void> | undefined
  const load = () =>
    (loading ??= import('./moods').then(
      ({ createMoods }) => {
        moods = createMoods(gull, {
          onMood(mood) {
            if (mood === 'glare') {
              eyes = open(GLARING)
              // It glares at the reader, not at the last feather.
              feather = undefined
            } else if (!mood) eyes = resting
            look()
          },
          onFeather(launched) {
            feather = launched
            look()
          }
        })
      },
      () => {
        // Not loaded: the gull stays still. The next click tries again.
        loading = undefined
      }
    ))

  const click = async (event: MouseEvent) => {
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG) return
    const session = awake
    if (!moods) await load()
    // The reader may have left while it was loading.
    if (session === awake) moods?.poke()
  }

  // ---- Awake or asleep ----

  const fallAsleep = () => {
    if (!awake) return
    awake.abort()
    awake = undefined
    gull.removeAttribute('data-awake')
    clearTimeout(glance)
    cancelAnimationFrame(frame)
    frame = 0
    pointer = null
    feather = undefined
    moods?.reset()
    eyes = resting
    eyes.forEach((eye) => (eye.x = eye.y = 0))
    draw()
  }

  const update = () => {
    if (!onScreen || calm.matches || document.hidden) return fallAsleep()
    if (awake) return
    awake = new AbortController()
    const { signal } = awake
    const passive = { passive: true, signal }
    gull.setAttribute('data-awake', '')
    addEventListener('pointermove', lookAt, passive)
    addEventListener('pointerdown', lookAt, passive)
    document.documentElement.addEventListener(
      'pointerleave',
      (event) => event.pointerType === 'mouse' && lookAway(),
      passive
    )
    gull.addEventListener(
      'pointerdown',
      (event) => (pressed = { x: event.clientX, y: event.clientY }),
      passive
    )
    // A second quick click would select the nearest word. A selection that starts on the gull still works.
    gull.addEventListener('mousedown', (event) => event.detail > 1 && event.preventDefault(), {
      signal
    })
    gull.addEventListener('click', click, { signal })
    if (document.readyState === 'complete') load()
    else addEventListener('load', load, { once: true, signal })
  }

  new IntersectionObserver((entries) => {
    onScreen = entries.at(-1)!.isIntersecting
    update()
  }).observe(gull)
  calm.addEventListener('change', update)
  document.addEventListener('visibilitychange', update)
  // The browser may keep this page for the back button: it is kept at rest, and wakes on return.
  addEventListener('pagehide', fallAsleep)
  addEventListener('pageshow', (event) => event.persisted && update())
}
