// The gull's "tchi!", made in the browser: a burst of noise, then a short squeak. About 0.28s.

/** Later than this after the pose, in ms, silence is better than a sound that does not match. */
const TOO_LATE = 200
/** Opening the sound can hold the browser for 0.1s. The pose is on the screen by then. */
const ONE_FRAME = 20

let audio: AudioContext | undefined
let opening: ReturnType<typeof setTimeout> | undefined

/** Call it from the click itself: browsers refuse sound that starts any other way. */
export function playSneeze() {
  const asked = performance.now()
  const play = async () => {
    try {
      const context = (audio ??= new AudioContext())
      if (context.state !== 'running') await context.resume()
      if (context === audio && performance.now() - asked < TOO_LATE) tchi(context)
    } catch {
      // No sound here: the gull sneezes in silence.
    }
  }
  if (audio) play()
  else opening = setTimeout(play, ONE_FRAME)
}

/** Cuts the sound and gives the speakers back. */
export function closeSound() {
  clearTimeout(opening)
  audio?.close().catch(() => {})
  audio = undefined
}

function tchi(audio: AudioContext) {
  const t = audio.currentTime
  const master = new GainNode(audio, { gain: 0.7 })
  const limiter = new DynamicsCompressorNode(audio, { threshold: -10, ratio: 8, attack: 0.002 })
  master.connect(limiter).connect(audio.destination)

  /** Volume over time: [seconds, level]. */
  const envelope = (points: [number, number][]) => {
    const gain = new GainNode(audio, { gain: 0 })
    gain.gain.setValueAtTime(0, t)
    for (const [at, level] of points) gain.gain.linearRampToValueAtTime(level, t + at)
    gain.connect(master)
    return gain
  }

  // "tch"
  const samples = new AudioBuffer({
    length: Math.ceil(audio.sampleRate * 0.2),
    sampleRate: audio.sampleRate
  })
  const data = samples.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = new AudioBufferSourceNode(audio, { buffer: samples })
  const highpass = new BiquadFilterNode(audio, { type: 'highpass', Q: 0.7 })
  highpass.frequency.setValueAtTime(3800, t)
  highpass.frequency.exponentialRampToValueAtTime(2600, t + 0.17)
  noise.connect(highpass).connect(
    envelope([
      [0.01, 0.75],
      [0.06, 0.45],
      [0.13, 0]
    ])
  )
  noise.start(t)
  noise.stop(t + 0.15)

  // "i!"
  const squeak = new OscillatorNode(audio, { type: 'sawtooth' })
  squeak.frequency.setValueAtTime(1750, t + 0.04)
  squeak.frequency.exponentialRampToValueAtTime(1900, t + 0.1)
  squeak.frequency.exponentialRampToValueAtTime(900, t + 0.27)
  const voice = envelope([
    [0.04, 0],
    [0.06, 0.75],
    [0.15, 0.5],
    [0.28, 0]
  ])
  for (const [frequency, Q, gain] of [
    [700, 2, 0.5],
    [2500, 5, 1],
    [3500, 6, 0.6]
  ]) {
    squeak
      .connect(new BiquadFilterNode(audio, { type: 'bandpass', frequency, Q }))
      .connect(new GainNode(audio, { gain }))
      .connect(voice)
  }
  squeak.start(t + 0.04)
  squeak.stop(t + 0.3)
  // Nothing runs between two sneezes.
  squeak.onended = () => {
    master.disconnect()
    limiter.disconnect()
    if (audio.state === 'running') audio.suspend().catch(() => {})
  }
}
