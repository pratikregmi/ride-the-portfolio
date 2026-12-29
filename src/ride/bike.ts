/**
 * Arcade-real superbike physics. Litre-class numbers: about 150 kW, 282 kg
 * with the rider, six-speed gearbox with a quickshifter, 13,500 rpm redline,
 * traction-limited launches (0 to 100 km/h in about 3 s), up to 49 degrees of
 * lean. A speed limiter keeps it at 200 km/h inside the city.
 *
 * The brakes are stronger than a real bike's (about 1.5 g) and always beat the
 * throttle. Holding the brake lever once the bike has stopped backs it up at
 * jogging pace, so it can get out of a corner.
 *
 * Heading h: forward is (sin h, cos h) on (x, z). Lean > 0 leans right.
 * Speed is along the heading, so it is negative while backing up.
 */
import type { Box } from './world'

export interface Controls {
  throttle: number
  brake: number
  /** Backs up once stopped, 0..1. Set with the brake by S, ↓ and the brake pedal; Space only brakes. */
  reverse: number
  /** -1 left .. 1 right */
  steer: number
}

export interface Bike {
  x: number
  z: number
  heading: number
  speed: number
  lean: number
  rpm: number
  gear: number
  throttle: number
  brake: number
  /** Front wheel lift on hard launches, radians. */
  wheelie: number
  /** Nose dive under braking, radians. */
  dive: number
  wheelSpin: number
  /** Camera shake after an impact, 0..1. */
  shake: number
  /** Seconds left of an ignition cut during a gear change. */
  cut: number
  /** Seconds since the last crash, for the recovery. */
  crashT: number
  /** Seconds the bike has stood still. */
  rest: number
  /** Seconds since it last touched a wall or a car, so one hit counts once. */
  touchT: number
  odometer: number
  topSpeed: number
}

export const RATIOS = [10.8, 8.5, 7.1, 6.23, 5.65, 5.23]
export const REDLINE = 13500
export const IDLE = 1250
const WHEEL_R = 0.31
const G = 9.81
const LIMIT = 200 / 3.6
/** Full braking, m/s². */
const BRAKING = 15
/** Backing up: top speed (m/s), push (m/s²), and how long the bike stands before a held brake starts it. */
const BACK_SPEED = 4.5
const BACK_PUSH = 5
const BACK_WAIT = 0.3
const MASS = 282
const POWER = 150_000
const TRACTION = 9.6
const MAX_LEAN = 0.85
const RADIUS = 0.55

export function createBike(x: number, z: number, heading: number): Bike {
  return { x, z, heading, speed: 0, lean: 0, rpm: IDLE, gear: 1, throttle: 0, brake: 0, wheelie: 0, dive: 0, wheelSpin: 0, shake: 0, cut: 0, crashT: 10, rest: 10, touchT: 10, odometer: 0, topSpeed: 0 }
}

const wheelRpm = (v: number) => (v / (2 * Math.PI * WHEEL_R)) * 60

export interface StepEvents {
  shifted?: 'up' | 'down'
  impact?: number
  crashed?: boolean
  skid: number
}

/** Torque shape: strong mid-range, peak power near 13,000 rpm. */
function powerShare(rpm: number) {
  const r = rpm / REDLINE
  return Math.max(0.25, Math.min(1, 0.25 + 1.2 * r - 0.45 * r * r))
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** The most the bike leans at a given speed. */
const leanCap = (v: number) => MAX_LEAN * clamp((v - 2.5) / 9, 0, 1)

/**
 * Turn rate (radians per second, positive to the left). At walking pace the bars
 * steer the bike; from about 9 m/s the lean does. The two blend in between, so
 * the bike never loses its turn as it gathers speed.
 */
function yawRate(v: number, lean: number, steer: number) {
  const bars = -steer * clamp(v * 0.3, -1.2, 1.2)
  const leaning = (-G * Math.tan(lean) * 1.65) / Math.max(v, 6)
  const k = clamp((v - 4) / 5, 0, 1)
  return bars + (leaning - bars) * k * k * (3 - 2 * k)
}

/** The steering that settles into a turn rate at speed v, for the autopilot. */
export function steerFor(v: number, yaw: number) {
  let lo = -1
  let hi = 1
  // More steering to the right always turns further right, so halve the range.
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    if (yawRate(v, mid * leanCap(v), mid) > yaw) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/**
 * Contact with something solid whose surface normal is (nx, nz). A glancing hit
 * turns the bike along the surface, a square one stops it, and a fast square one
 * is a crash that bounces it back a little. `other` is the speed of the thing
 * hit along the bike's direction of travel: 0 for a wall.
 */
export function bump(b: Bike, nx: number, nz: number, closing: number, other: number, steer: number, dt: number, ev: StepEvents) {
  const fx = Math.sin(b.heading)
  const fz = Math.cos(b.heading)
  const dir = b.speed < 0 ? -1 : 1
  const into = -(fx * nx + fz * nz) * dir // 1 = square on
  if (into <= 0) return
  const fresh = b.touchT > 0.25
  b.touchT = 0
  if (fresh) {
    if (closing > 2) ev.impact = Math.max(ev.impact ?? 0, closing)
    b.shake = Math.min(1, b.shake + closing / 17)
  }
  const square = into > 0.82
  if (square && closing > 9) {
    ev.crashed = true
    b.crashT = 0
    b.lean = 0
    b.speed = -dir * 2
    return
  }
  if (square) b.speed = dir * Math.min(Math.abs(b.speed), Math.max(0, other))
  if (dir < 0) return
  // Along the surface, whichever way the bike already points; the bars choose when it is square on.
  const tx = fx + nx * into
  const tz = fz + nz * into
  const off = Math.atan2(tx, tz) - b.heading
  const toSurface = Math.hypot(tx, tz) > 0.05 ? Math.atan2(Math.sin(off), Math.cos(off)) : 0
  const side = square && Math.abs(steer) > 0.2 ? -steer * 10 : toSurface
  const most = (square ? 2.4 * b.throttle : 7) * dt
  const turned = clamp(side, -most, most)
  b.heading += turned
  if (!square) b.speed *= Math.exp(-0.9 * Math.abs(turned))
}

export function stepBike(b: Bike, c: Controls, dt: number, boxes: Box[], ev: StepEvents) {
  ev.shifted = undefined
  ev.impact = undefined
  ev.crashed = undefined
  ev.skid = 0
  b.crashT += dt
  b.touchT += dt
  const recovering = b.crashT < 1.1

  // The brake lever backs the bike up once it has stood still for a moment.
  b.rest = Math.abs(b.speed) < 0.05 ? b.rest + dt : 0
  const backing = c.reverse > 0.05 && c.throttle < 0.05 && !recovering && (b.speed < -0.05 || b.rest > BACK_WAIT)

  // Inputs settle quickly, like a hand on a real throttle. Braking shuts the throttle, even if it is still held.
  const brakeIn = backing ? 0 : c.brake
  const gas = recovering ? 0 : c.throttle * (1 - brakeIn)
  b.throttle += (gas - b.throttle) * Math.min(1, dt * (gas < b.throttle ? 18 : 10))
  b.brake += (brakeIn - b.brake) * Math.min(1, dt * 18)

  // Gearbox: automatic up and down shifts with a quickshifter cut.
  const pace = Math.abs(b.speed)
  const ratio = RATIOS[b.gear - 1]
  const wr = wheelRpm(pace) * ratio
  if (b.cut > 0) b.cut -= dt
  if (wr > REDLINE - 700 && b.gear < RATIOS.length && b.throttle > 0.25) {
    b.gear++
    b.cut = 0.07
    ev.shifted = 'up'
  } else if (b.gear > 1 && wheelRpm(pace) * RATIOS[b.gear - 2] < REDLINE - 3200 && (wr < 5200 || (b.brake > 0.4 && wr < 8200))) {
    b.gear--
    ev.shifted = 'down'
  }
  const ratioNow = RATIOS[b.gear - 1]
  const engineRpm = wheelRpm(pace) * ratioNow
  // Clutch slip at low speed: the engine can rev above the wheels.
  const slipRpm = IDLE + b.throttle * 5200
  const target = b.gear === 1 && pace < 9 ? Math.max(engineRpm, slipRpm * (1 - pace / 12) + engineRpm * (pace / 12)) : Math.max(IDLE, engineRpm)
  b.rpm += (Math.min(REDLINE, target) - b.rpm) * Math.min(1, dt * 14)

  // Longitudinal: power or traction limited, drag, rolling, engine braking, brakes.
  let braking = 0
  if (backing) {
    b.speed += clamp(-BACK_SPEED * c.reverse - b.speed, -BACK_PUSH * dt, BACK_PUSH * dt)
  } else {
    const drive = b.cut > 0 ? 0 : b.throttle * Math.min(TRACTION, (POWER * powerShare(b.rpm)) / (MASS * Math.max(pace, 3)))
    const drag = 0.00068 * pace * pace + 0.12
    const engineBrake = (1 - b.throttle) * (0.6 + b.rpm / REDLINE) * (pace > 1 ? 1 : 0)
    // The last few km/h ease off, as a rider lets go of the lever, so it does not stop with a jolt.
    braking = b.brake * BRAKING * (0.5 + 0.5 * Math.min(1, pace / 3))
    // Rolling back with no input: feet down.
    const resist = drag + engineBrake + braking + (b.speed < 0 ? 4 : 0)
    // Resistance slows the bike whichever way it rolls, but never pushes it past a stop.
    const v = b.speed + (b.speed >= LIMIT ? Math.min(drive, resist) : drive) * dt
    b.speed = v > 0 ? Math.max(0, v - resist * dt) : Math.min(0, v + resist * dt)
    if (Math.abs(b.speed) < 0.05 && b.throttle < 0.05) b.speed = 0
  }
  b.topSpeed = Math.max(b.topSpeed, b.speed)

  // Weight shifts forward under braking and settles back as it eases.
  const dive = b.speed > 1 ? (braking / BRAKING) * 0.03 : 0
  b.dive += (dive - b.dive) * Math.min(1, dt * 9)

  // Wheelie on hard launches in the low gears.
  const lift = b.gear <= 2 && b.throttle > 0.9 && b.speed > 2 && b.speed < 26 ? 0.14 : 0
  b.wheelie += (lift - b.wheelie) * Math.min(1, dt * (lift > b.wheelie ? 2.2 : 5))

  // Lateral: lean into the turn; the turn rate follows from the lean (with some arcade grip).
  const v = b.speed
  b.lean += (c.steer * leanCap(v) - b.lean) * Math.min(1, dt * 5.5)
  b.heading += yawRate(v, b.lean, c.steer) * dt
  ev.skid = Math.max(b.brake > 0.75 ? (b.brake - 0.75) * 4 * clamp((v - 8) / 10, 0, 1) : 0, Math.abs(b.lean) > 0.78 && v > 16 ? 0.4 : 0)

  // Move.
  const fx = Math.sin(b.heading)
  const fz = Math.cos(b.heading)
  b.x += fx * v * dt
  b.z += fz * v * dt
  b.odometer += Math.abs(v) * dt
  b.wheelSpin += (v / WHEEL_R) * dt

  // Buildings: push out, then slide along the wall, stop or crash.
  for (const box of boxes) {
    const cx = Math.max(box.minX, Math.min(b.x, box.maxX))
    const cz = Math.max(box.minZ, Math.min(b.z, box.maxZ))
    let dx = b.x - cx
    let dz = b.z - cz
    let d2 = dx * dx + dz * dz
    if (d2 >= RADIUS * RADIUS) continue
    if (d2 < 1e-6) {
      // Centre inside the box: push out along the shallowest side.
      const pens = [b.x - box.minX, box.maxX - b.x, b.z - box.minZ, box.maxZ - b.z]
      const i = pens.indexOf(Math.min(...pens))
      dx = i === 0 ? -1 : i === 1 ? 1 : 0
      dz = i === 2 ? -1 : i === 3 ? 1 : 0
      d2 = 0
    }
    const d = Math.sqrt(d2) || 1
    const nx = dx / d
    const nz = dz / d
    const push = RADIUS - Math.sqrt(d2)
    b.x += nx * push
    b.z += nz * push
    const closing = -(Math.sin(b.heading) * nx + Math.cos(b.heading) * nz) * b.speed
    bump(b, nx, nz, closing, 0, c.steer, dt, ev)
  }
  b.shake = Math.max(0, b.shake - dt * 1.8)
}

/** Kilometres per hour, for the speedometer. */
export const kmh = (b: Bike) => Math.round(Math.abs(b.speed) * 3.6)

/** What the gear indicator shows: R while backing up, N at a standstill. */
export const gearLabel = (b: Bike) => (b.speed < -0.05 ? 'R' : b.speed < 0.3 && b.gear === 1 ? 'N' : String(b.gear))
