// The feather the sneeze shakes off: it is thrown up, then floats down over the hero and disappears.
import featherUrl from '../../icons/mascot/feather.svg?url&inline'

/** How long it floats, in ms. */
const FLIGHT = 3600
/** Sneezing again and again sends no more feathers than this in the air. */
const MOST = 3

export type Feather = {
  /** Where it is in the window, or nothing once it is gone. */
  position: () => { x: number; y: number } | undefined
}

const picture = new Image()
picture.alt = ''
picture.src = featherUrl
let flying = 0

/** `signal` clears it at once. */
export function launch(gull: SVGSVGElement, signal: AbortSignal): Feather | undefined {
  if (flying >= MOST) return
  const hero = gull.closest('section')!
  const area = hero.getBoundingClientRect()
  const bird = gull.getBoundingClientRect()
  const width = bird.width * 0.19
  const height = width / 0.738
  const start = {
    x: bird.left - area.left + bird.width * 0.55,
    y: bird.top - area.top + bird.height * 0.35
  }
  const up = bird.height * 0.62
  const down = Math.min(area.height - start.y, bird.height * 3.1)
  // To the right, and now and then to the left. Where one side has no room, always to the other.
  const room = { left: start.x > bird.width, right: area.width - start.x > bird.width * 0.8 }
  const side = room.left && (!room.right || Math.random() < 0.25) ? -1 : 1

  // Thrown up, then swinging down.
  const at = (time: number) => {
    const pop = 1 - (1 - Math.min(1, time / 0.14)) ** 3
    const fall = Math.max(0, (time - 0.1) / 0.9)
    const swing = fall * Math.PI * 4
    return {
      x:
        start.x +
        side * bird.width * (0.32 * pop + 0.24 * fall) +
        Math.sin(swing) * bird.width * 0.2 * Math.min(1, fall * 4),
      y: start.y - up * pop + (up + down) * fall ** 1.25,
      turn: -35 + side * 70 * pop + Math.cos(swing) * 32,
      opacity: time > 0.86 ? (1 - time) / 0.14 : 1
    }
  }

  // The layer has the size of the hero and hides what goes past it, so the page never grows.
  const layer = document.createElement('div')
  layer.className = 'cv-feather'
  layer.ariaHidden = 'true'
  layer.style.top = `${hero.offsetTop}px`
  layer.style.height = `${area.height}px`
  const feather = picture.cloneNode() as HTMLImageElement
  feather.style.width = `${width}px`
  feather.style.height = `${height}px`
  layer.append(feather)
  hero.parentElement!.append(layer)
  flying++

  // Computed once, then moved by the browser alone.
  const steps = 72
  const flight = feather.animate(
    Array.from({ length: steps + 1 }, (_, step) => {
      const { x, y, turn, opacity } = at(step / steps)
      return {
        transform: `translate(${x - width / 2}px, ${y - height / 2}px) rotate(${turn}deg)`,
        opacity
      }
    }),
    { duration: FLIGHT, fill: 'forwards' }
  )
  let gone = false
  const land = () => {
    if (gone) return
    gone = true
    flying--
    signal.removeEventListener('abort', land)
    flight.cancel()
    layer.remove()
  }
  flight.onfinish = land
  signal.addEventListener('abort', land)

  return {
    position() {
      if (gone) return
      const { left, top } = layer.getBoundingClientRect()
      const { x, y } = at(Number(flight.currentTime ?? 0) / FLIGHT)
      return { x: left + x, y: top + y }
    }
  }
}
