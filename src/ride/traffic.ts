/**
 * City traffic. Cars keep left, as in Nepal, and loop around their own
 * circuits of blocks, so every turn they make is a left turn that never
 * crosses oncoming traffic. They stop for signals, keep their distance and
 * give way to the bike. Plain objects updated in place, no per-frame allocation.
 */
import { mulberry32 } from '../scene/cityLayout'
import { bump, type Bike, type StepEvents } from './bike'
import { LANE_IN, LANE_OUT, LINES } from './world'

// ------------------------------------------------------------------ signals
export const CYCLE = 31
export type Light = 0 | 1 | 2 // green, amber, red
export type Axis = 'x' | 'z'

const offset = (i: number, j: number) => ((i * 7 + j * 3) % 5) * 6.2

/** Signal shown to traffic moving along `axis` through the crossing of line i (x) and line j (z). */
export function lightAt(i: number, j: number, axis: Axis, t: number): Light {
  const p = (((t + offset(i, j)) % CYCLE) + CYCLE) % CYCLE
  if (axis === 'z') return p < 12 ? 0 : p < 14.5 ? 1 : 2
  return p >= 15.5 && p < 27.5 ? 0 : p >= 27.5 && p < 30 ? 1 : 2
}

/** Distance from a crossing's centre line back to where a vehicle's front must stop. */
export const STOP_LINE = 12.8

/** Index of the grid line nearest to v. */
export const nearestLine = (v: number) => Math.max(0, Math.min(LINES.length - 1, Math.round(v / 72 + 3.5)))

/**
 * The next crossing ahead of a vehicle moving along a cardinal axis: the line it crosses, and the
 * distance from `front` (the vehicle's front, along travel) to that crossing's stop line.
 */
export function nextCrossing(along: number, sign: number, front: number) {
  let best = -1
  let dist = Infinity
  for (let k = 0; k < LINES.length; k++) {
    const d = (LINES[k] - along) * sign - STOP_LINE - front
    if (d > -0.6 && d < dist) {
      dist = d
      best = k
    }
  }
  return { line: best, dist }
}

// -------------------------------------------------------------------- paths
interface Seg {
  arc: boolean
  s0: number
  len: number
  // straight
  x0: number
  z0: number
  dx: number
  dz: number
  /** The road this straight runs along: its line index, and whether it runs along z (a vertical road). */
  road: number
  axis: Axis
  // arc
  cx: number
  cz: number
  r: number
  a0: number
}

interface Path {
  segs: Seg[]
  len: number
  corner: number
}

const seg = (p: Partial<Seg>): Seg => ({ arc: false, s0: 0, len: 0, x0: 0, z0: 0, dx: 0, dz: 0, road: 0, axis: 'z', cx: 0, cz: 0, r: 0, a0: 0, ...p })

/** A left-turning loop around the blocks between lines i0..i1 and j0..j1, in the given lane. */
function circuit(i0: number, i1: number, j0: number, j1: number, lane: number): Path {
  const r = lane > 3 ? 4 : 6.25
  const X1 = LINES[i1] - lane
  const X0 = LINES[i0] + lane
  const Z0 = LINES[j0] + lane
  const Z1 = LINES[j1] - lane
  const q = Math.PI / 2
  const line = (x0: number, z0: number, x1: number, z1: number, road: number, axis: Axis) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    return seg({ x0, z0, dx: (x1 - x0) / len, dz: (z1 - z0) / len, len, road, axis })
  }
  const arc = (cx: number, cz: number, a0: number) => seg({ arc: true, cx, cz, r, a0, len: r * q })
  const segs = [
    line(X1, Z1 - r, X1, Z0 + r, i1, 'z'),
    arc(X1 - r, Z0 + r, 0),
    line(X1 - r, Z0, X0 + r, Z0, j0, 'x'),
    arc(X0 + r, Z0 + r, -q),
    line(X0, Z0 + r, X0, Z1 - r, i0, 'z'),
    arc(X0 + r, Z1 - r, Math.PI),
    line(X0 + r, Z1, X1 - r, Z1, j1, 'x'),
    arc(X1 - r, Z1 - r, q),
  ]
  let s = 0
  for (const g of segs) {
    g.s0 = s
    s += g.len
  }
  return { segs, len: s, corner: Math.sqrt(4.6 * r) }
}

// --------------------------------------------------------------------- cars
export interface Car {
  x: number
  z: number
  heading: number
  speed: number
  s: number
  seg: number
  path: Path
  cruise: number
  braking: boolean
  color: string
  /** Seconds spent stopped without a red light, to break rare standoffs. */
  stuck: number
  honk: number
}

const PALETTE = ['#d8dde4', '#1c1f26', '#8a1d2c', '#2d4f8a', '#c9ccd2', '#3c4048', '#e7e2d6', '#0f3d3a', '#b8862e', '#5b2a6e', '#f2f2f2', '#262a33']

/** Builds about `count` cars on assorted circuits, none of them close to (ax, az). */
export function createTraffic(count: number, ax: number, az: number, seed = 77): Car[] {
  const rand = mulberry32(seed)
  const cars: Car[] = []
  let guard = 0
  while (cars.length < count && guard++ < count * 40) {
    const w = 1 + Math.floor(rand() * 3)
    const h = 1 + Math.floor(rand() * 3)
    const i0 = Math.floor(rand() * (LINES.length - w))
    const j0 = Math.floor(rand() * (LINES.length - h))
    const lane = rand() < 0.5 ? LANE_IN : LANE_OUT
    const path = circuit(i0, i0 + w, j0, j0 + h, lane)
    const car: Car = {
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      s: rand() * path.len,
      seg: 0,
      path,
      cruise: 10 + rand() * 4,
      braking: false,
      color: PALETTE[Math.floor(rand() * PALETTE.length)],
      stuck: 0,
      honk: 0,
    }
    place(car)
    if (Math.hypot(car.x - ax, car.z - az) < 40) continue
    if (cars.some((o) => Math.hypot(o.x - car.x, o.z - car.z) < 14)) continue
    car.speed = car.cruise * 0.6
    cars.push(car)
  }
  return cars
}

function place(c: Car) {
  const segs = c.path.segs
  let i = c.seg
  // advance (or rewind after a wrap) to the segment holding s
  for (let n = 0; n < segs.length; n++) {
    const g = segs[i]
    if (c.s >= g.s0 && c.s < g.s0 + g.len) break
    i = (i + 1) % segs.length
  }
  c.seg = i
  const g = segs[i]
  const t = c.s - g.s0
  if (!g.arc) {
    c.x = g.x0 + g.dx * t
    c.z = g.z0 + g.dz * t
    c.heading = Math.atan2(g.dx, g.dz)
  } else {
    const a = g.a0 - t / g.r
    c.x = g.cx + Math.cos(a) * g.r
    c.z = g.cz + Math.sin(a) * g.r
    c.heading = Math.atan2(Math.sin(a), -Math.cos(a))
  }
}

const CAR_HALF = 2.25
const CAR_R = 1.0

/** One traffic step. `t` is the signal clock. Returns a horn request when a car is held up by the bike. */
export function stepTraffic(cars: Car[], bike: Bike, t: number, dt: number) {
  let honk = false
  for (const c of cars) {
    const fx = Math.sin(c.heading)
    const fz = Math.cos(c.heading)
    const g = c.path.segs[c.seg]
    let target = c.cruise
    let red = false

    if (!g.arc) {
      const left = g.s0 + g.len - c.s
      // slow for the corner ahead
      target = Math.min(target, Math.sqrt(c.path.corner * c.path.corner + 2 * 2.6 * Math.max(0, left)))
      // signals at the next crossing on this road
      const along = g.axis === 'z' ? c.z : c.x
      const sign = g.axis === 'z' ? Math.sign(g.dz) : Math.sign(g.dx)
      const nx = nextCrossing(along, sign, CAR_HALF)
      if (nx.line >= 0 && nx.dist < 60) {
        const i = g.axis === 'z' ? g.road : nx.line
        const j = g.axis === 'z' ? nx.line : g.road
        const light = lightAt(i, j, g.axis, t)
        if (light === 2 || (light === 1 && nx.dist > 7)) {
          red = true
          target = Math.min(target, nx.dist < 0.4 ? 0 : Math.sqrt(2 * 3.2 * Math.max(0, nx.dist - 0.3)))
        }
      }
    } else target = Math.min(target, c.path.corner)

    // keep a gap to whatever is ahead: other cars, then the bike
    if (c.stuck < 18) {
      for (const o of cars) {
        if (o === c) continue
        const rx = o.x - c.x
        const rz = o.z - c.z
        const ahead = rx * fx + rz * fz
        if (ahead <= 0 || ahead > 32) continue
        const lat = Math.abs(rx * fz - rz * fx)
        const ofx = Math.sin(o.heading)
        const ofz = Math.cos(o.heading)
        const same = fx * ofx + fz * ofz
        if (!((same > 0.3 && lat < 1.7) || (ahead < 9 && lat < 2.4))) continue
        const gap = ahead - CAR_HALF * 2 - 1.6
        const follow = same > 0.5 ? o.speed * same : 0
        target = Math.min(target, Math.max(0, Math.min(follow + gap * 0.7, Math.sqrt(2 * 5 * Math.max(0, gap)))))
      }
    }
    {
      const rx = bike.x - c.x
      const rz = bike.z - c.z
      const ahead = rx * fx + rz * fz
      const lat = Math.abs(rx * fz - rz * fx)
      // A bike filtering on the lane line is not in the way; one in the lane is.
      if (ahead > 0 && ahead < 24 && lat < 1.6) {
        const gap = ahead - CAR_HALF - 1.2 - 1.4
        const same = fx * Math.sin(bike.heading) + fz * Math.cos(bike.heading)
        const follow = same > 0.5 ? bike.speed * same : 0
        target = Math.min(target, Math.max(0, Math.min(follow + gap * 0.7, Math.sqrt(2 * 6 * Math.max(0, gap)))))
        if (gap < 3 && bike.speed < 1 && c.speed < 0.5) {
          c.honk += dt
          if (c.honk > 4) {
            c.honk = 0
            honk = true
          }
        }
      }
    }

    if (c.speed < target) c.speed = Math.min(target, c.speed + 2.6 * dt)
    else c.speed = Math.max(target, c.speed - (target < 0.5 ? 9 : 6) * dt)
    c.braking = c.speed > 0.3 && target < c.speed - 0.2
    if (c.speed < 0.2 && !red) c.stuck += dt
    else if (c.speed > 2) c.stuck = 0
    if (c.stuck > 22) c.stuck = 0

    c.s += c.speed * dt
    if (c.s >= c.path.len) {
      c.s -= c.path.len
      c.seg = 0
    }
    place(c)
  }
  return honk
}

/** Bike against cars, as two circles per car. Pushes the bike out and reports the impact. */
export function bikeVsCars(b: Bike, cars: Car[], steer: number, dt: number, ev: StepEvents, radius = 0.55) {
  for (const c of cars) {
    const dx0 = b.x - c.x
    const dz0 = b.z - c.z
    if (dx0 * dx0 + dz0 * dz0 > 36) continue
    const cfx = Math.sin(c.heading)
    const cfz = Math.cos(c.heading)
    for (const k of [-1, 0, 1]) {
      const px = c.x + cfx * (CAR_HALF - CAR_R) * k
      const pz = c.z + cfz * (CAR_HALF - CAR_R) * k
      const dx = b.x - px
      const dz = b.z - pz
      const d = Math.hypot(dx, dz)
      const min = radius + CAR_R
      if (d >= min || d < 1e-5) continue
      const nx = dx / d
      const nz = dz / d
      b.x += nx * (min - d)
      b.z += nz * (min - d)
      // closing speed along the normal
      const fx = Math.sin(b.heading)
      const fz = Math.cos(b.heading)
      const close = -((fx * b.speed - cfx * c.speed) * nx + (fz * b.speed - cfz * c.speed) * nz)
      if (close <= 0) continue
      bump(b, nx, nz, close, (cfx * fx + cfz * fz) * c.speed * (b.speed < 0 ? -1 : 1), steer, dt, ev)
      c.speed *= 0.4
    }
  }
}
