// The gull of a newsletter card flies to the newsletter panel with its letter, and back. Loaded when
// someone is about to open the panel (NewsletterDialog.astro), never with the page.
//
// It is drawn in one layer above everything, the open <dialog> included. The card and the panel are
// measured at every frame, so scrolling or resizing on the way does no harm. At both ends the layer gives
// way to a plain picture at the very same place.
import drawing from '../../icons/mascot/gull-flight.svg?raw'

type Point = { x: number; y: number }
/** Where a gull stands (its feet), and the size of the drawing. */
type Spot = Point & { size: number }
type Letter = Point & { turn: number; size: number; squash: number }
type Wings = { middle: number; swing: number; phase: number; turn: number; size: number; nearOnly: boolean }
type Pose = Spot & {
  tilt: number
  /** 0: it tilts around its body, 1: around its feet. */
  onFeet: number
  squash: number
  /** Legs tucked back, 0 to 1. */
  legs: number
  /** Folded when null. */
  wings: Wings | null
  /** How the letter swings in the beak. */
  sway: number
  /** The letter when the beak does not hold it. */
  letter: Letter | null
  /** 1 faces left, like the drawing, and -1 right. */
  facing: number
  view: 'side' | 'quarter' | 'front'
}
type Turn = { at: number; from: number }
type Flight = {
  toPanel: boolean
  began: number
  /** What was on screen when it began, and how fast it moved, in px per ms. */
  start: Pose
  speed: Point
  /** On its feet, on the way up, and landing, in ms. */
  ground: number
  air: number
  landing: number
  /** The bird was already flying. */
  airborne: boolean
  /** The letter still has to fall on the panel. */
  drops: boolean
  arc: number
  turns: Turn[]
}

export type LetterFlight = {
  /** From the card to the panel, just opened. False when there is nowhere to land. */
  open: (card: HTMLImageElement) => boolean
  /** From the panel, just closed, to the card. */
  close: (card: HTMLImageElement) => boolean
  /** Ends at once, with the plain pictures in place. */
  stop: () => void
}

const { PI, min, max, sin, cos, abs, hypot, exp, floor } = Math
const clamp = (value: number, low = 0, high = 1) => min(high, max(low, value))
const mix = (a: number, b: number, share: number) => a + (b - a) * share
const part = (time: number, from: number, to: number) => (to > from ? clamp((time - from) / (to - from)) : 1)
const smooth = (t: number) => t * t * (3 - 2 * t)

// ---- The drawing, 1000 units wide ----

const UNIT = 0.48828125
const FEET = { x: 640, y: 828 }
const BEAK = { x: 248, y: 311 }
const LETTER = { x: 183, y: 460 }
/** The body's centre, from the feet. */
const MIDDLE = -80
/** Left and top of the pictures, and their widths. */
const CARD_PICTURE = { x: 22 * UNIT, y: 81 * UNIT, width: 1960 * UNIT }
const PERCHED_PICTURE = { x: 347 * UNIT, y: 81 * UNIT, width: 1635 * UNIT }
const LETTER_WIDTH = 707.6 * UNIT
const LETTER_TURN = 14

// ---- Times, in ms ----

/** One full wing beat. */
const BEAT = 275
const CROUCH = 170
const TAKE_LETTER = 200
const TO_PANEL = 950
/** Flying back, or any flight with a turn. */
const LONG = 1100
const LANDING = 170
const LEAN = 130
const FALL = 1000
/** Each of the three drawings of a turn. */
const TURN_STEP = 58
/** A flight that takes over from another starts with this mix of the two. */
const BLEND = 200
/** It turns round when it has to go further than this the other way. */
const TURN_DISTANCE = 90

export function createLetterFlight(dialog: HTMLDialogElement): LetterFlight | null {
  const perch = dialog.querySelector<HTMLImageElement>('[data-gull-perched]')!
  const paper = dialog.querySelector<HTMLImageElement>('[data-gull-paper]')!

  // A popover shares the top layer with the dialog, and stays when the dialog closes.
  const layer = document.createElement('div')
  if (!('showPopover' in layer)) return null
  layer.popover = 'manual'
  layer.id = 'cv-letter-flight'
  layer.ariaHidden = 'true'
  layer.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none;contain:strict;will-change:transform'
  layer.innerHTML = drawing
  document.body.append(layer)

  const find = (name: string) => [...layer.querySelectorAll<SVGGElement>(`[data-part="${name}"]`)]
  const [side] = find('side')
  const [far] = find('far')
  const [near] = find('near')
  const [folded] = find('folded')
  const [quarter] = find('quarter')
  const [front] = find('front')
  const [letter] = find('letter')
  const [beak] = find('beak')
  const legs = find('leg')
  far.innerHTML = near.innerHTML

  // ---- Wings ----

  // Every point of the wing is placed along a span that bends: the tip follows the shoulder a little late.
  const ROOT = { x: 100, y: 850 }
  const SPAN = 830
  const BONES = 16
  const outline = [...near.children].map((path) =>
    [...path.getAttribute('d')!.matchAll(/([MCLZ])([^MCLZ]*)/g)].map(([, letter, numbers]) => ({
      letter,
      points: numbers.trim() ? numbers.trim().split(/[\s,]+/).map(Number) : []
    }))
  )

  function drawWing(group: SVGGElement, wings: Wings | null, isFar: boolean) {
    group.style.display = wings ? '' : 'none'
    if (!wings) return
    const lean = isFar ? -0.16 : 0.3
    const spread = isFar ? -0.02 : 0.2
    const xs = [0]
    const ys = [0]
    const angles: number[] = []
    for (let bone = 0; bone <= BONES; bone++) {
      const angle = ((wings.middle + wings.swing * sin(wings.phase - (1.05 * bone) / BONES)) * PI) / 180
      angles.push(angle)
      xs.push(xs[bone] + (spread * cos(angle) * SPAN) / BONES)
      ys.push(ys[bone] + ((-sin(angle) + lean * cos(angle)) * SPAN) / BONES)
    }
    const size = wings.size * (isFar ? 0.6 : 0.66)
    const turn = (wings.turn * PI) / 180
    const cosine = cos(turn) * size
    const sine = sin(turn) * size
    const shoulder = isFar ? { x: 470, y: 372 } : { x: 520, y: 392 }
    const place = (x: number, y: number) => {
      const along = (ROOT.y - y) / SPAN
      const at = clamp(along) * BONES
      const bone = min(BONES - 1, floor(at))
      const px = mix(xs[bone], xs[bone + 1], at - bone) + x - ROOT.x
      let py = mix(ys[bone], ys[bone + 1], at - bone)
      if (along < 0) py -= along * SPAN * sin(angles[0])
      if (along > 1) py -= (along - 1) * SPAN * sin(angles[BONES])
      return `${(shoulder.x + px * cosine - py * sine).toFixed(1)} ${(shoulder.y + px * sine + py * cosine).toFixed(1)} `
    }
    outline.forEach((commands, index) => {
      let d = ''
      for (const { letter, points } of commands) {
        d += letter
        for (let i = 0; i < points.length; i += 2) d += place(points[i], points[i + 1])
      }
      group.children[index].setAttribute('d', d)
    })
  }

  // ---- One picture ----

  function draw(pose: Pose) {
    const { size, facing } = pose
    const middle = MIDDLE * size
    const pivot = `${middle * (1 - pose.onFeet)} ${-360 * size * (1 - pose.onFeet)}`
    const body =
      `translate(${pose.x + middle} ${pose.y}) scale(${facing} 1) translate(${-middle} 0) ` +
      `rotate(${pose.tilt} ${pivot}) scale(${size} ${size * pose.squash}) translate(${-FEET.x} ${-FEET.y})`
    side.setAttribute('transform', body)
    beak.setAttribute('transform', body)
    legs[0].setAttribute('transform', `rotate(${-68 * pose.legs} 1167 1311)`)
    legs[1].setAttribute('transform', `rotate(${-62 * pose.legs} 1413 1311)`)
    const fromSide = pose.view === 'side'
    side.style.display = beak.style.display = fromSide ? '' : 'none'
    quarter.style.display = pose.view === 'quarter' ? '' : 'none'
    front.style.display = pose.view === 'front' ? '' : 'none'
    folded.style.display = pose.wings ? 'none' : ''
    if (fromSide) {
      drawWing(near, pose.wings, false)
      drawWing(far, pose.wings?.nearOnly ? null : pose.wings, true)
    } else {
      // The same body, the same size: only the point of view changes.
      const [scale, x, y, beakX, beakY, turn] =
        pose.view === 'quarter' ? [1.18, 543, 579, 302, 512, -8] : [1.2, 500, 500, 495, 470, -24]
      const place = `translate(${pose.x + middle} ${pose.y - 348 * size}) scale(${facing * size * scale} ${size * scale}) translate(${-x} ${-y})`
      ;(pose.view === 'quarter' ? quarter : front).setAttribute('transform', place)
      if (!pose.letter) {
        const held = `translate(${beakX} ${beakY}) scale(${1 / scale}) rotate(${turn})`
        return letter.setAttribute('transform', `${place} ${held} translate(${-BEAK.x} ${-BEAK.y})`)
      }
    }
    const loose = pose.letter
    letter.setAttribute(
      'transform',
      loose
        ? `translate(${loose.x} ${loose.y}) rotate(${loose.turn}) scale(${loose.size} ${loose.size * loose.squash}) translate(${-LETTER.x} ${-LETTER.y})`
        : `${body} rotate(${pose.sway - pose.tilt} ${BEAK.x} ${BEAK.y})`
    )
  }

  // ---- Where things are ----

  function spotOf(picture: HTMLImageElement, frame: typeof CARD_PICTURE): Spot | null {
    const box = picture.getBoundingClientRect()
    if (!box.width) return null
    const size = box.width / frame.width
    return { x: box.left + (FEET.x - frame.x) * size, y: box.top + (FEET.y - frame.y) * size, size }
  }

  let card: HTMLImageElement | null = null
  /** The last places seen: a closed panel has none any more. */
  let panelSpot: Spot | null = null
  let paperSpot: Letter | null = null

  function measurePanel() {
    if (!dialog.open) return
    panelSpot = spotOf(perch, PERCHED_PICTURE)
    const box = paper.getBoundingClientRect()
    paperSpot = {
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      turn: LETTER_TURN,
      size: paper.offsetWidth / LETTER_WIDTH,
      squash: 1
    }
  }
  // While the panel is open, so the way back starts from the right place.
  new ResizeObserver(measurePanel).observe(perch.parentElement!)
  new ResizeObserver(measurePanel).observe(dialog.querySelector('.cv-newsletter-box')!)
  dialog.addEventListener('scroll', measurePanel, { passive: true })
  addEventListener('resize', measurePanel)

  function measureCard(): Spot | null {
    const spot = card && spotOf(card, CARD_PICTURE)
    if (!spot) return null
    // Far out of the window, just out of sight will do.
    const margin = 1000 * spot.size
    return { ...spot, y: clamp(spot.y, -margin, innerHeight + 2 * margin) }
  }

  // ---- The flight ----

  const standing = (spot: Spot, loose: Letter | null = null): Pose => ({
    ...spot,
    tilt: 0,
    onFeet: 1,
    squash: 1,
    legs: 0,
    wings: null,
    sway: 0,
    letter: loose,
    facing: 1,
    view: 'side'
  })
  /** Wings between folded (0) and raised (1). */
  const halfOpen = (share: number): Wings => ({
    middle: 74,
    swing: 0,
    phase: PI / 2,
    turn: mix(98, 0, smooth(share)),
    size: mix(0.78, 1.14, share),
    nearOnly: share < 0.45
  })
  const curve = (a: number, b: number, c: number, d: number, t: number) => {
    const u = 1 - t
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
  }

  /** In the air, from one spot to the other. It beats its wings, then brakes. */
  function flying(flight: Flight, time: number, from: Spot, to: Spot): Pose {
    const q = part(time, 0, flight.air)
    const eased = q < 0.5 ? 2 * q * q * (1.15 - 0.3 * q) : 1 - (1 - q) ** 2 * 2
    const way = clamp(mix(smooth(q), eased, 0.35))
    const phase = (flight.airborne ? (flight.start.wings?.phase ?? PI / 2) : PI / 2) + (time / BEAT) * 2 * PI
    const up = flight.airborne ? 1 : smooth(part(q, 0, 0.14))
    const brake = smooth(part(q, 0.74, 1))
    const x = curve(from.x, mix(from.x, to.x, 0.05), mix(from.x, to.x, 0.9), to.x, way)
    const y = curve(from.y, from.y - (from.y - min(from.y, to.y)) * 0.55 - flight.arc * 0.6, to.y - flight.arc, to.y, way)
    return {
      x,
      y: y + cos(phase) * 7 * up * (1 - brake),
      size: mix(from.size, to.size, way),
      tilt: -15 * up + brake * 24,
      onFeet: 0,
      squash: 1,
      legs: up * (1 - brake),
      wings: { middle: mix(12, 34, brake), swing: mix(63, 40, brake), phase, turn: 0, size: 1.14, nearOnly: false },
      sway: -20 * sin(q * PI) + 7 * sin(phase * 0.5) * up,
      letter: null,
      facing: 1,
      view: 'side'
    }
  }

  /** From one pose to another: takes the edge off a change of plan, and off a landing. */
  function between(a: Pose, b: Pose, share: number): Pose {
    if (share >= 1) return b
    const s = smooth(share)
    const wings =
      a.wings && b.wings
        ? {
            middle: mix(a.wings.middle, b.wings.middle, s),
            swing: mix(a.wings.swing, b.wings.swing, s),
            phase: b.wings.phase,
            turn: mix(a.wings.turn, b.wings.turn, s),
            size: mix(a.wings.size, b.wings.size, s),
            nearOnly: s < 0.4 ? a.wings.nearOnly : b.wings.nearOnly
          }
        : b.wings
    return {
      ...b,
      size: mix(a.size, b.size, s),
      tilt: mix(a.tilt, b.tilt, s),
      onFeet: mix(a.onFeet, b.onFeet, s),
      squash: mix(a.squash, b.squash, s),
      legs: mix(a.legs, b.legs, s),
      sway: mix(a.sway, b.sway, s),
      wings
    }
  }

  /** Turning round in the air, through the drawings: three-quarter, facing us, three-quarter the other way. */
  function turned(pose: Pose, flight: Flight, time: number): Pose {
    let facing = flight.start.facing
    let view: Pose['view'] = 'side'
    for (const { at, from } of flight.turns) {
      const step = floor((time - at) / TURN_STEP)
      if (step < 0) break
      facing = step < 2 ? from : -from
      view = step > 2 ? 'side' : step === 1 ? 'front' : 'quarter'
    }
    return { ...pose, facing, view, sway: facing < 0 ? -pose.sway : pose.sway }
  }

  /** The letter comes down like a sheet of paper. */
  function falling(q: number, from: Spot, to: Letter): Letter {
    const lean = (-7 * PI) / 180
    const x = (BEAK.x - FEET.x) * from.size
    const y = (BEAK.y - FEET.y) * from.size
    const startX = from.x + x * cos(lean) - y * sin(lean) + (LETTER.x - BEAK.x) * from.size
    const startY = from.y + x * sin(lean) + y * cos(lean) + (LETTER.y - BEAK.y) * from.size
    const calm = (1 - q) ** 0.8
    const swing = q * PI * 3
    const dip = abs(cos(swing))
    const drop = q < 0.12 ? q * q * 4.2 : 0.0605 + ((q - 0.12) * (1 - 0.0605)) / 0.88
    return {
      x: mix(startX, to.x, smooth(q)) + from.size * 150 * sin(swing) * calm * (1 - exp(-q * 14)),
      y: mix(startY, to.y, drop) - dip * 6 * calm * part(q, 0.1, 0.25),
      turn: mix(0, to.turn, smooth(q)) - 24 * sin(swing + 0.55) * calm * part(q, 0, 0.12),
      size: mix(from.size, to.size, smooth(q)),
      squash: 1 - 0.16 * (1 - dip) * calm
    }
  }

  /** What to show at this time, or null once it is over. */
  function poseAt(flight: Flight, time: number, from: Spot, to: Spot): Pose | null {
    const { start, toPanel, ground, air, landing } = flight

    if (time < ground) {
      const k = time / ground
      const rest = { ...standing(from), tilt: start.tilt * (1 - k) }
      if (toPanel) {
        const dip = sin(k * PI)
        return { ...rest, squash: 1 - 0.09 * dip, wings: k > 0.35 ? halfOpen(part(k, 0.35, 1)) : null, sway: -4 * dip }
      }
      return {
        ...rest,
        tilt: rest.tilt - 6 * sin(smooth(k) * PI),
        wings: time > 90 ? halfOpen(part(time, 90, ground)) : null,
        letter: start.letter && toBeak(start.letter, from, k)
      }
    }

    const inAir = time - ground
    if (inAir < air) {
      let pose = flying(flight, inAir, from, to)
      if (flight.airborne) {
        pose = between(start, pose, inAir / BLEND)
        // It keeps some of its speed, then gives it up.
        const carried = 130 * (1 - exp(-inAir / 130)) * (1 - smooth(inAir / air))
        pose.x += flight.speed.x * carried
        pose.y += flight.speed.y * carried
        // It left before the letter was in its beak.
        if (start.letter && inAir < TAKE_LETTER) pose.letter = toBeak(start.letter, pose, inAir / TAKE_LETTER)
      }
      return turned(pose, flight, inAir)
    }

    const down = inAir - air
    if (down < landing) {
      const k = down / landing
      const pose: Pose = {
        ...standing(to),
        tilt: 9 * (1 - smooth(k)),
        squash: 1 - 0.08 * sin(k * PI),
        wings: k < 0.85 ? halfOpen(1 - k / 0.85) : null,
        sway: toPanel ? 6 * sin(k * PI * 2) * (1 - k) : 0
      }
      const before = air ? flying(flight, air, from, to) : start
      const landed = between(before, pose, down / 80)
      if (!start.letter || air) return landed
      return { ...landed, letter: toPlace(start.letter, down) }
    }
    if (!toPanel) return null

    const after = down - landing
    if (!flight.drops) {
      if (!start.letter || down >= 300) return null
      return { ...standing(to), letter: toPlace(start.letter, down) }
    }
    if (after >= LEAN + FALL) return null
    // It leans over, opens its beak, and stands up again.
    const bow = smooth(part(after, 0, LEAN)) * (1 - smooth(part(after, LEAN + 160, LEAN + 430)))
    return {
      ...standing(to),
      tilt: -7 * bow,
      letter: after < LEAN ? null : falling((after - LEAN) / FALL, to, paperSpot!)
    }
  }

  function moved(from: Letter, to: Letter, share: number): Letter {
    const s = smooth(clamp(share))
    return {
      x: mix(from.x, to.x, s),
      y: mix(from.y, to.y, s),
      turn: mix(from.turn, to.turn, s),
      size: mix(from.size, to.size, s),
      squash: mix(from.squash, to.squash, s)
    }
  }
  const toBeak = (from: Letter, { x, y, size }: Spot, share: number) =>
    moved(from, { x: x + (LETTER.x - FEET.x) * size, y: y + (LETTER.y - FEET.y) * size, turn: 0, size, squash: 1 }, share)
  /** A letter caught between the panel and the beak goes back down. */
  const toPlace = (from: Letter, time: number) => moved(from, paperSpot!, time / 300)

  // ---- Changes of plan ----

  let flight: Flight | null = null
  let shown: Pose | null = null
  let shownAt = 0
  let speed: Point = { x: 0, y: 0 }
  let frame = 0

  function plan(toPanel: boolean, tilt: number): Flight | null {
    const home = measureCard()
    const to = toPanel ? panelSpot : home
    const other = toPanel ? home : panelSpot
    if (!to) return null
    const now = performance.now()
    const interrupted = flight && shown
    if (!interrupted && !other) return null
    const start = interrupted || { ...standing(other!, toPanel ? null : paperSpot), tilt }

    const common = { toPanel, start, began: now, speed, arc: innerWidth < 640 ? 60 : 70, drops: toPanel }
    const distance = hypot(to.x - start.x, to.y - start.y)
    const near = distance < 6

    // It has not left yet, or it is back on its feet there: it only folds its wings.
    if (interrupted && near) {
      const landing = start.wings || start.tilt ? LANDING : 0
      return { ...common, drops: toPanel && !start.letter, ground: 0, air: 0, landing, airborne: false, turns: [] }
    }

    const airborne = !!start.wings
    let air = toPanel ? TO_PANEL : LONG
    if (airborne) {
      const whole = other ? max(1, hypot(to.x - other.x, to.y - other.y)) : distance
      const share = min(1, distance / whole)
      air = max(420, LONG * Math.sqrt(share))
      common.arc *= share
    }

    // Turns happen while the wings are up, so they need whole beats.
    const turns: Turn[] = []
    let facing = start.facing
    const goesRight = to.x - start.x > TURN_DISTANCE
    if (start.view !== 'side') {
      // It was turning round: the rest of the turn comes first.
      const done = start.view === 'front' ? 1 : previousQuarter() === 'last' ? 2 : 0
      const from = done === 2 ? -facing : facing
      turns.push({ at: -done * TURN_STEP, from })
      facing = -from
    }
    if (goesRight || facing < 0) {
      if (!airborne || air > LONG - BEAT) air = LONG
      const lateness = airborne ? (((start.wings!.phase - PI / 2) / (2 * PI)) % 1) * BEAT : 0
      const raised = (beat: number) => beat * BEAT - lateness
      const busyUntil = turns.length ? 3 * TURN_STEP : 0
      let beat = 1
      while (raised(beat) - 1.5 * TURN_STEP < busyUntil) beat++
      if (facing > 0) {
        turns.push({ at: raised(beat) - 1.5 * TURN_STEP, from: 1 })
        facing = -1
        beat++
      }
      air = max(air, raised(beat) + BEAT)
      // Back to the left at once, or else just before landing.
      if (goesRight) while (raised(beat + 1) + BEAT <= air + 1) beat++
      turns.push({ at: raised(beat) - 1.5 * TURN_STEP, from: -1 })
    }

    const ground = airborne ? 0 : toPanel ? CROUCH : TAKE_LETTER
    return { ...common, ground, air, landing: LANDING, airborne, turns }
  }

  /** Which of the two three-quarter drawings is on screen: the one that begins the turn or the one that ends it. */
  function previousQuarter(): 'first' | 'last' {
    const inAir = shownAt - flight!.began - flight!.ground
    const turn = flight!.turns.findLast(({ at }) => at <= inAir)
    return turn && inAir - turn.at >= 2 * TURN_STEP ? 'last' : 'first'
  }

  // ---- Running ----

  function step(now: number) {
    if (!flight) return
    measurePanel()
    const home = measureCard()
    const to = flight.toPanel ? panelSpot : home
    const other = flight.toPanel ? home : panelSpot
    // The window changed so much that there is no gull there any more, or the tab was asleep.
    if (!to || now - shownAt > 1000) return void finish()
    const fresh = !flight.airborne && other
    const time = max(0, now - flight.began)
    const pose = poseAt(flight, time, fresh ? other : flight.start, to)
    if (!pose) return void finish()
    if (shown && now > shownAt) {
      speed = pose.wings
        ? { x: (pose.x - shown.x) / (now - shownAt), y: (pose.y - shown.y) / (now - shownAt) }
        : { x: 0, y: 0 }
    }
    shown = pose
    shownAt = now
    draw(pose)
    frame = requestAnimationFrame(step)
  }

  function start(toPanel: boolean, tilt = 0) {
    measurePanel()
    const next = plan(toPanel, tilt)
    cancelAnimationFrame(frame)
    if (!next) {
      stop()
      return false
    }
    flight = next
    shown = next.start
    shownAt = next.began
    draw(shown)
    // Hidden first: when a panel has just opened, this brings the bird above it.
    if (toPanel && layer.matches(':popover-open')) layer.hidePopover()
    if (!layer.matches(':popover-open')) layer.showPopover()
    frame = requestAnimationFrame(step)
    return true
  }

  function stop() {
    cancelAnimationFrame(frame)
    flight = shown = null
    speed = { x: 0, y: 0 }
    delete dialog.dataset.gull
    card?.removeAttribute('data-gull-away')
    if (layer.matches(':popover-open')) layer.hidePopover()
  }

  /** The plain pictures take over, once they are ready to show. */
  async function finish() {
    const ended = flight!
    const spot = ended.toPanel ? panelSpot : measureCard()
    if (spot) {
      shown = standing(spot, ended.toPanel ? paperSpot : null)
      speed = { x: 0, y: 0 }
      draw(shown)
      const pictures = ended.toPanel ? [perch, paper] : [card!]
      await Promise.race([
        Promise.allSettled(pictures.map((picture) => picture.decode())),
        new Promise((done) => setTimeout(done, 300))
      ])
    }
    if (flight === ended) stop()
  }

  return {
    open(from) {
      // Under the pointer, the bird on the card is a little tilted.
      const tilt = parseFloat(getComputedStyle(from).rotate) || 0
      card?.removeAttribute('data-gull-away')
      card = from
      dialog.dataset.gull = 'flying'
      return start(true, tilt)
    },
    close(to) {
      card = to
      card.dataset.gullAway = ''
      delete dialog.dataset.gull
      return start(false)
    },
    stop
  }
}
