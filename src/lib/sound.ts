import { useSyncExternalStore } from 'react'

/**
 * Original procedural sound design. Every sound is synthesized at run time
 * with the Web Audio API: noise, oscillators, filters and a generated reverb.
 * Nothing is sampled, recorded or licensed, and nothing imitates a film score.
 *
 *  - Ambience: a breathing city rumble, wind that rises with speed and height,
 *    and cars and motorbikes passing below with real doppler shift, distance
 *    and stereo position. The higher the listener, the softer the street.
 *  - Effects: web shot, attach, release, swing whoosh, landing, wall grab,
 *    climbing, footsteps, badge chimes, landmark swell, achievements.
 *  - The hero entrance: swing, riser, flip and landing impact.
 *  - The ride page's superbike: an inline-four engine that follows rpm and
 *    throttle, gear shifts, tyre skids, crashes and the horn.
 *
 * Off by default. The choice is remembered, and audio only starts from a click,
 * tap or key press (browsers require a gesture anyway).
 */

const PREF_KEY = 'portfolio-sound'
/** Where the listener "stands" while browsing: a rooftop above the street. */
const SITE_HEIGHT = 24

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === 'on'
  } catch {
    return false
  }
}

function writePref(on: boolean) {
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off')
  } catch {
    /* Private mode: the choice lasts for this visit. */
  }
}

function audioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ?? null
}

interface BurstOptions {
  at?: number
  /** Decay time after the attack, in seconds. */
  dur: number
  peak: number
  attack?: number
  type?: BiquadFilterType
  freq: number
  freqTo?: number
  q?: number
  pan?: number
  panTo?: number
  /** Reverb send level. */
  verb?: number
  buffer?: AudioBuffer
}

interface ToneOptions {
  at?: number
  type?: OscillatorType
  freq: number
  freqTo?: number
  /** Glide time to freqTo; defaults to the whole note. */
  glide?: number
  dur: number
  peak: number
  attack?: number
  pan?: number
  verb?: number
  detune?: number
}

interface RideVoice {
  main: OscillatorNode
  sub: OscillatorNode
  high: OscillatorNode
  chopper: OscillatorNode
  raspGain: GainNode
  filter: BiquadFilterNode
  howl: BiquadFilterNode
  howlGain: GainNode
  out: GainNode
  tyre: GainNode
  tyreFilter: BiquadFilterNode
  skid: GainNode
  sources: AudioScheduledSourceNode[]
}

class Engine {
  readonly ctx: AudioContext
  private readonly master: GainNode
  private readonly sfx: GainNode
  private readonly amb: GainNode
  private readonly send: GainNode
  private readonly white: AudioBuffer
  private readonly brown: AudioBuffer
  private readonly grit: Float32Array<ArrayBuffer>
  private readonly trafficIn: BiquadFilterNode
  private readonly trafficGain: GainNode
  private readonly cityGain: GainNode
  private readonly windGain: GainNode
  private readonly windFilter: BiquadFilterNode
  private readonly timers = new Set<number>()
  private ambienceOn = false
  private height = SITE_HEIGHT
  private speed = 0
  private gust = 1
  private lastMotion = 0
  private stepSide = 1

  constructor(AC: typeof AudioContext) {
    const ctx = new AC({ latencyHint: 'interactive' })
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.knee.value = 10
    comp.ratio.value = 3.5
    comp.attack.value = 0.004
    comp.release.value = 0.25
    comp.connect(ctx.destination)
    this.master = this.gain(0, comp)
    this.sfx = this.gain(0.9, this.master)
    this.amb = this.gain(0.6, this.master)

    const verb = ctx.createConvolver()
    verb.buffer = this.impulse(2.6)
    verb.connect(this.gain(0.45, this.master))
    this.send = this.gain(1, verb)

    this.white = this.noise('white', 3)
    this.brown = this.noise('brown', 4)
    this.grit = new Float32Array(1024)
    for (let i = 0; i < this.grit.length; i++) {
      const x = (i / (this.grit.length - 1)) * 2 - 1
      this.grit[i] = Math.tanh(x * 3.2)
    }

    // Street traffic: everything passing below goes through one filter, darker and softer with height.
    this.trafficGain = this.gain(0.5, this.amb)
    this.trafficIn = ctx.createBiquadFilter()
    this.trafficIn.type = 'lowpass'
    this.trafficIn.Q.value = 0.5
    this.trafficIn.connect(this.trafficGain)
    this.cityGain = this.gain(0.55, this.amb)
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.Q.value = 0.7
    this.windGain = this.gain(0, this.amb)
    this.applyHeight()
  }

  // ---------- building blocks ----------

  private gain(value: number, dest?: AudioNode | AudioParam) {
    const g = this.ctx.createGain()
    g.gain.value = value
    if (dest instanceof AudioNode) g.connect(dest)
    else if (dest) g.connect(dest)
    return g
  }

  /** A generated room: decaying stereo noise with a short pre-delay. */
  private impulse(seconds: number) {
    const rate = this.ctx.sampleRate
    const len = Math.floor(rate * seconds)
    const pre = Math.floor(rate * 0.012)
    const buf = this.ctx.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      for (let i = pre; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8)
    }
    return buf
  }

  private noise(kind: 'white' | 'brown', seconds: number) {
    const rate = this.ctx.sampleRate
    const buf = this.ctx.createBuffer(1, Math.floor(rate * seconds), rate)
    const d = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      if (kind === 'white') d[i] = w
      else {
        last = (last + 0.02 * w) / 1.02
        d[i] = last * 3.5
      }
    }
    return buf
  }

  private loop(buffer: AudioBuffer, offset = 0) {
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.start(this.ctx.currentTime, offset)
    return src
  }

  private env(param: AudioParam, t: number, attack: number, peak: number, decay: number) {
    param.setValueAtTime(0.0001, t)
    param.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack)
    param.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  }

  /** One noise burst through a filter, with an attack and an exponential decay. */
  private burst(o: BurstOptions) {
    const ctx = this.ctx
    const t = o.at ?? ctx.currentTime
    const attack = o.attack ?? 0.005
    const end = t + attack + o.dur
    const src = ctx.createBufferSource()
    src.buffer = o.buffer ?? this.white
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = o.type ?? 'bandpass'
    f.Q.value = o.q ?? 1
    f.frequency.setValueAtTime(o.freq, t)
    if (o.freqTo) f.frequency.exponentialRampToValueAtTime(o.freqTo, end)
    const g = ctx.createGain()
    this.env(g.gain, t, attack, o.peak, o.dur)
    const p = ctx.createStereoPanner()
    p.pan.setValueAtTime(o.pan ?? 0, t)
    if (o.panTo !== undefined) p.pan.linearRampToValueAtTime(o.panTo, end)
    src.connect(f).connect(g).connect(p)
    p.connect(this.sfx)
    if (o.verb) p.connect(this.gain(o.verb, this.send))
    src.start(t, Math.random() * 2)
    src.stop(end + 0.05)
  }

  private tone(o: ToneOptions) {
    const ctx = this.ctx
    const t = o.at ?? ctx.currentTime
    const attack = o.attack ?? 0.005
    const osc = ctx.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(o.freq, t)
    if (o.detune) osc.detune.value = o.detune
    if (o.freqTo) osc.frequency.exponentialRampToValueAtTime(o.freqTo, t + (o.glide ?? attack + o.dur))
    const g = ctx.createGain()
    this.env(g.gain, t, attack, o.peak, o.dur)
    osc.connect(g)
    let out: AudioNode = g
    if (o.pan) {
      const p = ctx.createStereoPanner()
      p.pan.value = o.pan
      g.connect(p)
      out = p
    }
    out.connect(this.sfx)
    if (o.verb) out.connect(this.gain(o.verb, this.send))
    osc.start(t)
    osc.stop(t + attack + o.dur + 0.05)
  }

  // ---------- on / off ----------

  fadeIn() {
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setTargetAtTime(0.85, now, 0.3)
    this.startAmbience()
    this.startScheduler()
  }

  fadeOut(stillOff: () => boolean) {
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setTargetAtTime(0, now, 0.08)
    this.stopScheduler()
    window.setTimeout(() => {
      if (stillOff()) void this.ctx.suspend()
    }, 500)
  }

  private startAmbience() {
    if (this.ambienceOn) return
    this.ambienceOn = true
    const ctx = this.ctx
    // City bed: the low, slowly breathing rumble of distant traffic.
    const bed = ctx.createBiquadFilter()
    bed.type = 'lowpass'
    bed.frequency.value = 460
    bed.Q.value = 0.4
    this.loop(this.brown).connect(bed).connect(this.cityGain)
    const breathe = ctx.createOscillator()
    breathe.frequency.value = 0.05
    breathe.connect(this.gain(120, bed.frequency))
    breathe.start()
    // Far-off hiss of tyres and rooftop fans.
    const hiss = ctx.createBiquadFilter()
    hiss.type = 'bandpass'
    hiss.frequency.value = 1150
    hiss.Q.value = 0.35
    this.loop(this.white).connect(hiss).connect(this.gain(0.035, this.cityGain))
    // Wind, drifting slowly across the stereo field.
    const drift = ctx.createStereoPanner()
    this.loop(this.white, 1.3).connect(this.windFilter).connect(this.windGain)
    this.windGain.disconnect()
    this.windGain.connect(drift).connect(this.amb)
    const sway = ctx.createOscillator()
    sway.frequency.value = 0.07
    sway.connect(this.gain(0.5, drift.pan))
    sway.start()
    this.applyWind()
  }

  private every(min: number, max: number, fn: () => void) {
    const tick = () => {
      const id = window.setTimeout(() => {
        this.timers.delete(id)
        if (this.ctx.state === 'running') fn()
        tick()
      }, rand(min, max) * 1000)
      this.timers.add(id)
    }
    tick()
  }

  private startScheduler() {
    if (this.timers.size) return
    // Kathmandu traffic: plenty of motorbikes.
    this.every(1.4, 4.6, () => this.pass(Math.random() < 0.55 ? 'bike' : 'car'))
    this.every(12, 26, () => {
      if (Math.random() < 0.6) this.horn()
    })
    this.every(1.6, 3.4, () => {
      this.gust = rand(0.55, 1.45)
      this.applyWind()
    })
  }

  private stopScheduler() {
    this.timers.forEach((id) => window.clearTimeout(id))
    this.timers.clear()
  }

  // ---------- ambience ----------

  motion(speed: number, height: number) {
    this.speed = speed
    this.height = height
    const now = performance.now()
    if (now - this.lastMotion < 70) return
    this.lastMotion = now
    this.applyWind()
    this.applyHeight()
  }

  private applyWind() {
    const now = this.ctx.currentTime
    const s = clamp(this.speed, 0, 45)
    const high = clamp(this.height / 80, 0, 1)
    const level = clamp((0.025 + 0.07 * high + s * 0.011) * this.gust, 0, 0.7)
    this.windGain.gain.setTargetAtTime(level, now, 0.25)
    this.windFilter.frequency.setTargetAtTime(320 + s * 30 + this.gust * 60, now, 0.25)
  }

  private applyHeight() {
    const now = this.ctx.currentTime
    const h = clamp(this.height, 0, 150)
    this.trafficIn.frequency.setTargetAtTime(500 + 9000 * Math.exp(-h / 28), now, 0.4)
    this.trafficGain.gain.setTargetAtTime(1 / (1 + h / 22), now, 0.4)
    this.cityGain.gain.setTargetAtTime(0.5 + 0.25 * clamp(h / 60, 0, 1), now, 0.6)
  }

  /**
   * A car or motorbike passing on the street below. Pitch follows the doppler
   * shift of a source moving past the listener, loudness falls with distance,
   * and the sound travels across the stereo field.
   */
  private pass(kind: 'car' | 'bike') {
    const ctx = this.ctx
    const t0 = ctx.currentTime + 0.05
    const bike = kind === 'bike'
    const v = bike ? rand(10, 18) : rand(8, 15)
    const y = Math.hypot(rand(4, 12), this.height)
    const dur = bike ? rand(3.4, 4.6) : rand(4, 5.4)
    const tPeak = dur * rand(0.42, 0.58)
    const dir = Math.random() < 0.5 ? -1 : 1
    const f0 = bike ? rand(44, 62) : rand(36, 52)
    const shiftAt = rand(0.3, 0.65)
    const peak = (bike ? 0.5 : 0.42) * Math.min(1, 9 / y)
    const freq: number[] = []
    const gain: number[] = []
    const pan: number[] = []
    const cut: number[] = []
    const N = 90
    for (let i = 0; i < N; i++) {
      const t = (i / (N - 1)) * dur
      const x = v * (t - tPeak)
      const d = Math.hypot(x, y)
      const doppler = 343 / (343 + (v * x) / d)
      const s = t / dur
      const rpm = bike ? (s < shiftAt ? 1 + 0.4 * (s / shiftAt) : 0.9 + 0.32 * ((s - shiftAt) / (1 - shiftAt))) : 1 + 0.14 * s
      const near = y / d
      const edge = clamp(Math.min(t, dur - t) / 0.5, 0, 1)
      freq.push(f0 * doppler * rpm)
      gain.push(Math.max(0.0001, peak * Math.pow(near, 1.6) * edge))
      pan.push(dir * clamp(x / Math.max(d, 1), -1, 1) * 0.9)
      cut.push((bike ? 600 : 380) + (bike ? 4200 : 2600) * near * near)
    }

    const voice = ctx.createGain()
    voice.gain.setValueCurveAtTime(gain, t0, dur)
    const panner = ctx.createStereoPanner()
    panner.pan.setValueCurveAtTime(pan, t0, dur)
    voice.connect(panner)
    panner.connect(this.trafficIn)
    panner.connect(this.gain(0.12, this.send))

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 1.1
    lp.frequency.setValueCurveAtTime(cut, t0, dur)

    const a = ctx.createOscillator()
    a.type = 'sawtooth'
    a.frequency.setValueCurveAtTime(freq, t0, dur)
    const b = ctx.createOscillator()
    b.type = bike ? 'square' : 'triangle'
    b.frequency.setValueCurveAtTime(
      freq.map((f) => f * 2.005),
      t0,
      dur,
    )
    const ga = this.gain(bike ? 0.34 : 0.4)
    const gb = this.gain(bike ? 0.2 : 0.16)
    a.connect(ga)
    b.connect(gb)
    const sources: AudioScheduledSourceNode[] = [a, b]
    if (bike) {
      // A single cylinder's bark: soft clipping, a resonant hump and firing pulses.
      const shaper = ctx.createWaveShaper()
      shaper.curve = this.grit
      const hump = ctx.createBiquadFilter()
      hump.type = 'peaking'
      hump.frequency.value = 620
      hump.Q.value = 1.4
      hump.gain.value = 9
      ga.connect(shaper)
      gb.connect(shaper)
      shaper.connect(hump).connect(lp)
      const pulse = this.gain(0.75, voice)
      const trem = ctx.createOscillator()
      trem.type = 'square'
      trem.frequency.value = rand(18, 26)
      trem.connect(this.gain(0.25, pulse.gain))
      lp.connect(pulse)
      sources.push(trem)
    } else {
      ga.connect(lp)
      gb.connect(lp)
      lp.connect(voice)
    }
    // Tyres on asphalt.
    const road = ctx.createBufferSource()
    road.buffer = this.white
    road.loop = true
    const roadBand = ctx.createBiquadFilter()
    roadBand.type = 'bandpass'
    roadBand.frequency.value = bike ? 900 : 650
    roadBand.Q.value = 0.6
    road.connect(roadBand).connect(this.gain(bike ? 0.22 : 0.32, voice))
    sources.push(road)
    for (const s of sources) {
      s.start(t0)
      s.stop(t0 + dur + 0.1)
    }
  }

  /** A short, distant horn: a bike's single peep or a car's two-tone. */
  private horn() {
    const ctx = this.ctx
    const t = ctx.currentTime + 0.02
    const bike = Math.random() < 0.6
    const dist = rand(30, 90)
    const level = 0.1 * Math.min(1, 25 / Math.hypot(dist, this.height))
    const f = bike ? rand(560, 720) : rand(380, 460)
    const out = ctx.createStereoPanner()
    out.pan.value = rand(-0.9, 0.9)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2600 - dist * 12
    lp.connect(out)
    out.connect(this.trafficIn)
    out.connect(this.gain(0.5, this.send))
    const pattern: [number, number][] = bike ? [[0, 0.14], [0.2, 0.16]] : Math.random() < 0.5 ? [[0, 0.32]] : [[0, 0.12], [0.18, 0.3]]
    for (const [start, len] of pattern) {
      for (const mul of bike ? [1] : [1, 1.26]) {
        const o = ctx.createOscillator()
        o.type = 'square'
        o.frequency.value = f * mul
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, t + start)
        g.gain.linearRampToValueAtTime(level, t + start + 0.015)
        g.gain.setValueAtTime(level, t + start + len - 0.03)
        g.gain.linearRampToValueAtTime(0.0001, t + start + len)
        o.connect(g).connect(lp)
        o.start(t + start)
        o.stop(t + start + len + 0.02)
      }
    }
  }

  // ---------- the ridden superbike (/ride/) ----------

  private ride: RideVoice | null = null
  private rideTimer = 0
  /** Until when the throttle counts as just open, and until when a gear change holds the ignition cut. */
  private openUntil = 0
  private cutUntil = 0

  /**
   * An inline-four, synthesized: a sawtooth at the firing rate (two firings per
   * revolution), a half-order square for the crank's roughness, noise chopped
   * at the firing rate for the combustion rasp, soft clipping, a throttle-opened
   * low-pass and an intake howl at high revs. Call every frame while riding.
   */
  rideEngine(rpm: number, throttle: number, speed: number) {
    if (!this.ride) this.ride = this.buildRide()
    window.clearTimeout(this.rideTimer)
    const r = this.ride
    const now = this.ctx.currentTime
    const f = (rpm / 60) * 2
    const load = clamp(throttle, 0, 1)
    const rev = clamp((rpm - 1200) / 12300, 0, 1)
    r.main.frequency.setTargetAtTime(f, now, 0.03)
    r.sub.frequency.setTargetAtTime(f * 0.5, now, 0.03)
    r.high.frequency.setTargetAtTime(f * 2.01, now, 0.03)
    r.chopper.frequency.setTargetAtTime(f, now, 0.03)
    r.filter.frequency.setTargetAtTime(360 + load * 2600 + rev * 2600, now, 0.05)
    r.howl.frequency.setTargetAtTime(f * 4, now, 0.03)
    r.howlGain.gain.setTargetAtTime(0.03 + load * rev * rev * 0.45, now, 0.08)
    r.raspGain.gain.setTargetAtTime(0.04 + load * 0.2, now, 0.05)
    if (now >= this.cutUntil) r.out.gain.setTargetAtTime(0.15 + load * 0.2 + rev * 0.1, now, 0.07)
    r.tyreFilter.frequency.setTargetAtTime(420 + speed * 24, now, 0.2)
    r.tyre.gain.setTargetAtTime(clamp(speed / 50, 0, 1) * 0.2, now, 0.2)
    // Snapping the throttle shut at high revs makes the exhaust crackle.
    if (load > 0.6) this.openUntil = now + 0.3
    else if (load < 0.1 && now < this.openUntil) {
      this.openUntil = 0
      if (rpm > 7500) this.pops()
    }
    // Paused, hidden or left the page: let the engine die away.
    this.rideTimer = window.setTimeout(() => this.rideOff(), 450)
  }

  private buildRide(): RideVoice {
    const ctx = this.ctx
    const out = this.gain(0, this.sfx)
    out.connect(this.gain(0.05, this.send))
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 2
    const shaper = ctx.createWaveShaper()
    shaper.curve = this.grit
    shaper.oversample = '2x'
    const pre = this.gain(0.9)
    pre.connect(shaper).connect(filter).connect(out)
    const osc = (type: OscillatorType, level: number) => {
      const o = ctx.createOscillator()
      o.type = type
      o.connect(this.gain(level, pre))
      return o
    }
    const main = osc('sawtooth', 0.5)
    const sub = osc('square', 0.26)
    const high = osc('sawtooth', 0.14)
    const rasp = this.loop(this.white, 0.7)
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1500
    band.Q.value = 0.8
    const chop = this.gain(0.5)
    const chopper = ctx.createOscillator()
    chopper.type = 'square'
    chopper.connect(this.gain(0.5, chop.gain))
    const raspGain = this.gain(0.05)
    rasp.connect(band).connect(chop).connect(raspGain).connect(pre)
    const howl = ctx.createBiquadFilter()
    howl.type = 'bandpass'
    howl.Q.value = 7
    const howlGain = this.gain(0, out)
    main.connect(howl).connect(howlGain)
    const tyreSrc = this.loop(this.brown, 1.1)
    const tyreFilter = ctx.createBiquadFilter()
    tyreFilter.type = 'bandpass'
    tyreFilter.Q.value = 0.6
    const tyre = this.gain(0, this.sfx)
    tyreSrc.connect(tyreFilter).connect(tyre)
    const skidSrc = this.loop(this.white, 2.2)
    const skidBand = ctx.createBiquadFilter()
    skidBand.type = 'bandpass'
    skidBand.frequency.value = 2200
    skidBand.Q.value = 3
    const skid = this.gain(0, this.sfx)
    skidSrc.connect(skidBand).connect(skid)
    for (const o of [main, sub, high, chopper]) o.start()
    return { main, sub, high, chopper, raspGain, filter, howl, howlGain, out, tyre, tyreFilter, skid, sources: [main, sub, high, chopper, rasp, tyreSrc, skidSrc] }
  }

  rideOff() {
    const r = this.ride
    if (!r) return
    this.ride = null
    window.clearTimeout(this.rideTimer)
    const now = this.ctx.currentTime
    this.openUntil = this.cutUntil = 0
    // Standing still, so no wind either.
    this.speed = 0
    this.applyWind()
    for (const g of [r.out, r.howlGain, r.tyre, r.skid]) g.gain.setTargetAtTime(0, now, 0.08)
    window.setTimeout(() => {
      for (const src of r.sources) {
        try {
          src.stop()
        } catch {
          /* already stopped */
        }
      }
    }, 700)
  }

  rideSkid(amount: number) {
    this.ride?.skid.gain.setTargetAtTime(clamp(amount, 0, 1) * 0.15, this.ctx.currentTime, 0.05)
  }

  /** Quickshifter: the ignition cuts for a moment, with a small mechanical clack. */
  rideShift() {
    const r = this.ride
    if (!r) return
    const t = this.ctx.currentTime
    r.out.gain.cancelScheduledValues(t)
    r.out.gain.setTargetAtTime(0.05, t, 0.012)
    // rideEngine brings it back up once the cut is over.
    this.cutUntil = t + 0.07
    this.burst({ at: t, dur: 0.04, peak: 0.12, attack: 0.001, type: 'highpass', freq: 2400, q: 0.7 })
  }

  private pops() {
    const t = this.ctx.currentTime
    const n = 3 + Math.floor(Math.random() * 4)
    for (let i = 0; i < n; i++) {
      const at = t + 0.05 + Math.random() * 0.7
      this.burst({ at, dur: rand(0.03, 0.07), peak: rand(0.18, 0.4), attack: 0.001, type: 'lowpass', freq: rand(500, 1100), q: 1.2, verb: 0.15, buffer: this.brown })
      this.burst({ at, dur: 0.015, peak: 0.1, attack: 0.001, freq: rand(2500, 4000), q: 2 })
    }
  }

  rideCrash(impact: number) {
    const t = this.ctx.currentTime
    const k = clamp(impact / 20, 0.2, 1)
    this.tone({ at: t, freq: 90, freqTo: 38, glide: 0.4, dur: 0.6, peak: 0.6 * k, verb: 0.2 })
    this.burst({ at: t, dur: 0.45, peak: 0.45 * k, attack: 0.002, type: 'lowpass', freq: 1400, q: 0.7, verb: 0.3, buffer: this.brown })
    this.burst({ at: t + 0.02, dur: 0.6, peak: 0.16 * k, attack: 0.01, freq: 3200, freqTo: 1800, q: 1.5 })
  }

  rideHorn() {
    const ctx = this.ctx
    const t = ctx.currentTime + 0.01
    for (const f of [415, 498]) {
      const o = ctx.createOscillator()
      o.type = 'square'
      o.frequency.value = f
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2400
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.09, t + 0.01)
      g.gain.setValueAtTime(0.09, t + 0.34)
      g.gain.linearRampToValueAtTime(0.0001, t + 0.38)
      o.connect(lp).connect(g).connect(this.sfx)
      o.start(t)
      o.stop(t + 0.4)
    }
  }

  // ---------- effects ----------

  whoosh(dur: number, peak: number, pan = 0, panTo?: number, at?: number) {
    this.burst({ at, dur: dur * 0.6, attack: dur * 0.4, peak, type: 'bandpass', freq: 380, freqTo: 1700, q: 0.9, pan, panTo, verb: 0.15 })
  }

  webShot(pan = 0.15) {
    this.burst({ dur: 0.13, peak: 0.42, attack: 0.002, freq: 5200, freqTo: 1300, q: 2.2, pan, verb: 0.12 })
    this.tone({ freq: 2600, freqTo: 720, dur: 0.09, peak: 0.1, pan })
  }

  webAttach(delay = 0.07) {
    const t = this.ctx.currentTime + delay
    this.tone({ at: t, freq: 170, freqTo: 62, dur: 0.16, peak: 0.42 })
    this.burst({ at: t, dur: 0.035, peak: 0.25, freq: 2600, q: 1.5 })
  }

  webMiss() {
    this.webShot()
    this.burst({ at: this.ctx.currentTime + 0.1, dur: 0.36, attack: 0.04, peak: 0.1, freq: 1600, freqTo: 420, q: 1.2, verb: 0.2 })
  }

  webRelease() {
    this.burst({ dur: 0.04, peak: 0.26, attack: 0.001, type: 'highpass', freq: 2200, q: 0.7 })
    this.tone({ freq: 620, freqTo: 1500, dur: 0.07, peak: 0.07 })
    this.whoosh(0.38, 0.2)
  }

  jump() {
    this.whoosh(0.22, 0.16)
    this.tone({ freq: 95, freqTo: 70, dur: 0.1, peak: 0.18 })
  }

  land(impact: number) {
    const k = clamp(impact, 0.1, 1)
    this.tone({ freq: 120, freqTo: 42, dur: 0.22, peak: 0.55 * k })
    this.burst({ dur: 0.14, peak: 0.4 * k, attack: 0.002, type: 'lowpass', freq: 520, q: 0.7, buffer: this.brown })
    if (k > 0.45) this.burst({ dur: 0.28, peak: 0.12 * k, attack: 0.004, freq: 2600, q: 0.9, verb: 0.1 })
  }

  footstep() {
    this.stepSide *= -1
    this.burst({ dur: 0.05, peak: 0.09, attack: 0.002, type: 'lowpass', freq: rand(700, 1000), q: 0.8, pan: 0.15 * this.stepSide })
    this.tone({ freq: rand(85, 100), freqTo: 60, dur: 0.06, peak: 0.1, pan: 0.15 * this.stepSide })
  }

  wallGrab() {
    this.burst({ dur: 0.05, peak: 0.3, attack: 0.001, freq: 1900, q: 1.6 })
    this.tone({ freq: 210, freqTo: 120, dur: 0.07, peak: 0.24 })
  }

  climbStep() {
    this.stepSide *= -1
    const pan = 0.25 * this.stepSide
    this.burst({ dur: 0.035, peak: 0.12, attack: 0.001, freq: rand(1300, 2300), q: 1.8, pan })
    this.tone({ freq: rand(160, 200), freqTo: 110, dur: 0.045, peak: 0.08, pan })
  }

  /** A two-note bell; each district gets its own pitch. */
  badge(index: number) {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16]
    const f = 784 * Math.pow(2, scale[((index % scale.length) + scale.length) % scale.length] / 12)
    const t = this.ctx.currentTime
    const partials: [number, number, number][] = [
      [1, 0.16, 1.1],
      [2.76, 0.05, 0.6],
      [2, 0.06, 0.8],
    ]
    for (const [mul, peak, dur] of partials) this.tone({ at: t, freq: f * mul, dur, peak, verb: 0.35 })
    this.tone({ at: t + 0.085, freq: f * 1.5, dur: 0.9, peak: 0.11, verb: 0.35 })
  }

  /** A swelling chord with a low boom and a shimmer on top. */
  landmark() {
    const ctx = this.ctx
    const t = ctx.currentTime
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 2
    lp.frequency.setValueAtTime(300, t)
    lp.frequency.exponentialRampToValueAtTime(2600, t + 1.1)
    lp.frequency.exponentialRampToValueAtTime(700, t + 2.8)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.11, t + 0.7)
    g.gain.setValueAtTime(0.11, t + 1.6)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2)
    lp.connect(g)
    g.connect(this.sfx)
    g.connect(this.gain(0.6, this.send))
    for (const f of [220, 277.18, 329.63, 440]) {
      for (const detune of [-7, 7]) {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = f
        o.detune.value = detune
        o.connect(lp)
        o.start(t)
        o.stop(t + 3.3)
      }
    }
    this.tone({ at: t, freq: 58, freqTo: 40, dur: 1.4, peak: 0.3 })
    ;[1318.5, 1760, 2217.5].forEach((f, k) => this.tone({ at: t + 0.5 + k * 0.12, freq: f, dur: 1, peak: 0.035, verb: 0.6 }))
  }

  achievement() {
    const t = this.ctx.currentTime
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
      this.tone({ at: t + k * 0.075, type: 'triangle', freq: f, dur: 0.55, peak: 0.12, verb: 0.35 })
      this.tone({ at: t + k * 0.075, freq: f * 2, dur: 0.35, peak: 0.03 })
    })
    this.burst({ at: t + 0.3, dur: 0.5, peak: 0.05, attack: 0.05, type: 'highpass', freq: 6000, q: 0.5, verb: 0.4 })
  }

  zone() {
    this.whoosh(0.5, 0.08, -0.4, 0.4)
    this.tone({ freq: 330, freqTo: 392, glide: 0.25, dur: 0.6, peak: 0.05, verb: 0.4 })
  }

  tick() {
    this.tone({ freq: 1500, dur: 0.03, peak: 0.05 })
  }

  /** Nav jump: a web flies across the screen and pulls the page along. */
  navZip() {
    this.webShot(-0.3)
    this.burst({ at: this.ctx.currentTime + 0.02, dur: 0.24, attack: 0.18, peak: 0.2, freq: 520, freqTo: 2400, q: 1, pan: -0.6, panTo: 0.6, verb: 0.2 })
    this.webAttach(0.32)
  }

  /** Sound turned on: a short rise into a soft landing. */
  powerOn() {
    const t = this.ctx.currentTime
    this.burst({ at: t, dur: 0.05, attack: 0.5, peak: 0.12, freq: 400, freqTo: 3000, q: 2.5, verb: 0.3 })
    this.tone({ at: t + 0.55, freq: 90, freqTo: 40, dur: 0.6, peak: 0.4, verb: 0.3 })
  }

  /** The hero's entrance, from the web shot to just before the landing. */
  heroSwing(swing: number, total: number) {
    const ctx = this.ctx
    const t = ctx.currentTime
    this.webShot(-0.5)
    this.webAttach(0.06)
    // Air rushing past through the swing, sweeping left to right.
    this.burst({ at: t + 0.1, dur: swing * 0.45, attack: swing * 0.5, peak: 0.26, freq: 300, freqTo: 1500, q: 0.8, pan: -0.7, panTo: 0.35, verb: 0.2 })
    // A riser that peaks on the landing.
    const src = ctx.createBufferSource()
    src.buffer = this.white
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 3
    f.frequency.setValueAtTime(250, t)
    f.frequency.exponentialRampToValueAtTime(3600, t + total)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.16, t + total)
    g.gain.linearRampToValueAtTime(0.0001, t + total + 0.06)
    src.connect(f).connect(g)
    g.connect(this.sfx)
    g.connect(this.gain(0.3, this.send))
    src.start(t)
    src.stop(t + total + 0.1)
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(110, t)
    o.frequency.exponentialRampToValueAtTime(440, t + total)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.0001, t)
    og.gain.exponentialRampToValueAtTime(0.06, t + total)
    og.gain.linearRampToValueAtTime(0.0001, t + total + 0.05)
    o.connect(og).connect(this.sfx)
    o.start(t)
    o.stop(t + total + 0.1)
  }

  /** Letting go of the web and flipping onto the tower. */
  heroRelease() {
    this.webRelease()
    this.whoosh(0.26, 0.2, 0.2, 0.45)
    this.whoosh(0.26, 0.15, 0.3, 0.5, this.ctx.currentTime + 0.28)
  }

  heroImpact() {
    const t = this.ctx.currentTime
    this.tone({ at: t, freq: 70, freqTo: 30, glide: 0.9, dur: 1.6, peak: 0.75, verb: 0.3 })
    this.burst({ at: t, dur: 0.35, peak: 0.5, attack: 0.002, type: 'lowpass', freq: 900, q: 0.8, verb: 0.45, buffer: this.brown })
    this.burst({ at: t, dur: 0.09, peak: 0.12, attack: 0.001, freq: 3200, q: 5 })
  }
}

// ---------- public API ----------

let engine: Engine | null = null
let enabled = readPref()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** The engine, only while sound is on and the browser is actually playing it. */
function live(): Engine | null {
  return enabled && engine && engine.ctx.state === 'running' ? engine : null
}

function start(then?: (e: Engine) => void) {
  const AC = audioContextClass()
  if (!AC) return
  if (!engine) {
    try {
      engine = new Engine(AC)
    } catch {
      return
    }
  }
  const e = engine
  e.fadeIn()
  void e.ctx.resume().then(() => {
    if (enabled && then) then(e)
    emit()
  })
}

if (typeof window !== 'undefined') {
  // Sound was left on last visit: start on the first click, tap or key press.
  const unlock = (ev: Event) => {
    const target = ev.target
    if (target instanceof Element && target.closest('[data-sound-toggle]')) return
    window.removeEventListener('click', unlock, true)
    window.removeEventListener('keydown', unlock, true)
    if (enabled) start()
  }
  if (enabled) {
    window.addEventListener('click', unlock, true)
    window.addEventListener('keydown', unlock, true)
  }
  document.addEventListener('visibilitychange', () => {
    if (!engine || !enabled) return
    if (document.hidden) void engine.ctx.suspend()
    else void engine.ctx.resume()
  })
}

export const sound = {
  available: audioContextClass() !== null,
  isEnabled: () => enabled,
  /** The audio context's state, for diagnostics: 'none' until sound is first turned on. */
  state: (): AudioContextState | 'none' => engine?.ctx.state ?? 'none',
  /** Turn sound on or off. Call from a click or key handler. */
  setEnabled(on: boolean, onReady?: () => void) {
    if (on === enabled) return
    enabled = on
    writePref(on)
    if (on) start(onReady ? () => onReady() : undefined)
    else engine?.fadeOut(() => !enabled)
    emit()
  },
  toggle(onReady?: () => void) {
    sound.setEnabled(!enabled, onReady)
  },
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },

  /** Player speed (m/s) and height above the street (m); call every frame, it throttles itself. */
  motion: (speed: number, height: number) => live()?.motion(speed, height),
  /** Back to the rooftop listener used while browsing. */
  resetMotion: () => engine?.motion(0, SITE_HEIGHT),

  webShot: (pan?: number) => live()?.webShot(pan),
  webAttach: (delay?: number) => live()?.webAttach(delay),
  webMiss: () => live()?.webMiss(),
  webRelease: () => live()?.webRelease(),
  jump: () => live()?.jump(),
  land: (impact: number) => live()?.land(impact),
  footstep: () => live()?.footstep(),
  wallGrab: () => live()?.wallGrab(),
  climbStep: () => live()?.climbStep(),
  badge: (index: number) => live()?.badge(index),
  landmark: () => live()?.landmark(),
  achievement: () => live()?.achievement(),
  zone: () => live()?.zone(),
  tick: () => live()?.tick(),
  navZip: () => live()?.navZip(),
  powerOn: () => live()?.powerOn(),
  heroSwing: (swing: number, total: number) => live()?.heroSwing(swing, total),
  heroRelease: () => live()?.heroRelease(),
  heroImpact: () => live()?.heroImpact(),

  /** The ridden superbike: call every frame with engine speed (rpm), throttle 0..1 and road speed (m/s). */
  rideEngine: (rpm: number, throttle: number, speed: number) => live()?.rideEngine(rpm, throttle, speed),
  rideOff: () => engine?.rideOff(),
  rideShift: () => live()?.rideShift(),
  rideSkid: (amount: number) => live()?.rideSkid(amount),
  rideCrash: (impact: number) => live()?.rideCrash(impact),
  rideHorn: () => live()?.rideHorn(),
}

export function useSoundEnabled() {
  return useSyncExternalStore(sound.subscribe, sound.isEnabled, () => false)
}
