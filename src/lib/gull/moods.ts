// What clicks do to the gull. Up to three quick ones: it sneezes. One more: it glares, and shouts at each
// click after that. Left alone, it calms down. alive.ts loads this after the page.
import drawings from '../../icons/mascot/gull-moods.svg?raw'
import { launch, type Feather } from './feather'
import { closeSound, playSneeze } from './sound'

/** This many clicks within this time, in ms, are too many. */
const TOO_MANY = 4
const QUICK = 5000
/** How long it glares after the last click. */
const GRUDGE = 3200
/** How each pose moves when it appears, and how long it stays, in ms. */
const POSES: Record<Mood, { moves: Keyframe[]; easing: string; duration: number; stays: number }> =
  {
    sneeze: {
      moves: [
        { transform: 'scale(1.07, 0.9) rotate(-7deg)' },
        { transform: 'scale(1.03, 0.97) rotate(-4deg)', offset: 0.4 },
        { transform: 'none' }
      ],
      easing: 'cubic-bezier(0.2, 1.6, 0.4, 1)',
      duration: 420,
      stays: 480
    },
    glare: {
      moves: [
        { transform: 'scale(1.05, 0.92)' },
        { transform: 'scale(0.98, 1.04)', offset: 0.6 },
        { transform: 'none' }
      ],
      easing: 'ease-out',
      duration: 300,
      stays: GRUDGE
    },
    shout: {
      moves: [
        { transform: 'scale(1.02, 0.95)' },
        { transform: 'scale(1.03, 1.05) rotate(-3deg)', offset: 0.2 },
        { transform: 'scale(1.02, 1.04) rotate(1.5deg)', offset: 0.35 },
        { transform: 'scale(1.03, 1.05) rotate(-3deg)', offset: 0.5 },
        { transform: 'scale(1.02, 1.03) rotate(1deg)', offset: 0.65 },
        { transform: 'rotate(-1.5deg)', offset: 0.8 },
        { transform: 'none' }
      ],
      easing: 'linear',
      duration: 550,
      stays: 560
    }
  }

export type Mood = 'sneeze' | 'glare' | 'shout'
export type Moods = ReturnType<typeof createMoods>

export function createMoods(
  gull: SVGSVGElement,
  listener: {
    /** The pose just shown, or nothing for the gull at rest. */
    onMood: (mood?: Mood) => void
    onFeather: (feather: Feather) => void
  }
) {
  const parsed = new DOMParser().parseFromString(drawings, 'image/svg+xml')
  const drawingOf = (mood: Mood) => parsed.querySelector(`[data-mood="${mood}"]`)!.cloneNode(true)
  const poses = {
    sneeze: drawingOf('sneeze'),
    glare: drawingOf('glare'),
    shout: drawingOf('shout')
  }
  const photo = gull.parentElement!.querySelector('img')!
  let clicks: number[] = []
  let mood: Mood | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let moving: Animation[] = []
  let feathers = new AbortController()

  const show = (next?: Mood, then?: () => void, still = false) => {
    clearTimeout(timer)
    moving.forEach((animation) => animation.cancel())
    moving = []
    if (mood) gull.removeChild(poses[mood])
    mood = next
    if (next) {
      const { moves, easing, duration, stays } = POSES[next]
      gull.append(poses[next])
      gull.dataset.pose = next
      if (!still)
        moving.push(
          gull.animate(
            moves.map((move) => ({ ...move, easing })),
            duration
          )
        )
      timer = setTimeout(then!, stays)
    } else {
      delete gull.dataset.pose
    }
    listener.onMood(next)
  }

  const calmDown = () => {
    clicks = []
    show()
  }
  const glare = () => show('glare', calmDown)
  const annoyed = () => clicks.length >= TOO_MANY

  const sneeze = () => {
    show('sneeze', () => (annoyed() ? glare() : show()))
    moving.push(
      photo.animate(
        [
          { rotate: '0deg' },
          { rotate: '-2.4deg', offset: 0.2 },
          { rotate: '1.6deg', offset: 0.5 },
          { rotate: '-0.8deg', offset: 0.75 },
          { rotate: '0deg' }
          // It turns around the gull's feet, which stay where they are.
        ].map((step) => ({ ...step, transformOrigin: '58% 0', easing: 'ease-out' })),
        450
      )
    )
    playSneeze()
    const feather = launch(gull, feathers.signal)
    if (feather) listener.onFeather(feather)
  }

  return {
    /** One click. Those made during a sneeze count, but do not start another. */
    poke() {
      const now = performance.now()
      clicks = [...clicks.filter((time) => now - time < QUICK), now]
      if (mood === 'sneeze' || mood === 'shout') return
      if (mood === 'glare') show('shout', () => show('glare', calmDown, true))
      else if (annoyed()) glare()
      else sneeze()
    },
    /** Back to rest at once, with nothing in the air. */
    reset() {
      feathers.abort()
      feathers = new AbortController()
      closeSound()
      calmDown()
    }
  }
}
