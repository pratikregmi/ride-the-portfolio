/**
 * City traffic. Cars keep left, as in Nepal, and loop around their own
 * circuits of blocks, so every turn they make is a left turn that never
 * crosses oncoming traffic. They stop for signals, keep their distance and
 * give way to the bike. The vehicles are the ones of Web Explorer
 * (scene/vehicles.ts), each at its real size. Plain objects updated in place, no
 * per-frame allocation.
 */
import { mulberry32 } from '../scene/cityLayout'
import { SPECS, type Spec, type VehicleKind } from '../scene/vehicles'
import { bump, type Bike, type StepEvents } from './bike'
import { LANE_BUS, LANE_IN, LANE_OUT, LINES } from './world'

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
  /** Runs in the lane by the middle of the road. */
  inner: boolean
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
  return { segs, len: s, corner: Math.sqrt(4.6 * r), inner: lane < 3 }
}

// --------------------------------------------------------------------- cars
export interface Car {
  kind: VehicleKind
  /** Its number among its own kind. */
  index: number
  spec: Spec
  x: number
  z: number
  heading: number
  speed: number
  s: number
  seg: number
  path: Path
  cruise: number
  braking: boolean
  /** Turning left, or about to: every turn here is a left turn. */
  indicating: boolean
  /** Front wheels, how far the wheels have rolled, and the nose dipping, all in radians. */
  steer: number
  spin: number
  dive: number
  color: string
  /** Seconds spent stopped without a red light, to break rare standoffs. */
  stuck: number
  honk: number
}

const PAINT: Record<VehicleKind, string[]> = {
  taxi: ['#d3d5d2'],
  sedan: ['#8f959c', '#6d1420', '#15181d', '#1d3a6b', '#c9c8c2', '#3a3f46'],
  suv: ['#7a1712', '#101215', '#a9adb0', '#12352e', '#5b616a', '#25406a'],
  micro: ['#c9cbc6', '#8fb3c4', '#c4bfa8', '#b9bcb9'],
  bus: ['#1f7a4d', '#1c5fa8', '#b5301f'],
}
/** Who comes along, in turn: many taxis, now and then a bus. */
const MIX: VehicleKind[] = ['taxi', 'sedan', 'suv', 'micro', 'taxi', 'sedan', 'bus', 'taxi', 'suv', 'sedan', 'taxi', 'micro']

/** Builds about `count` cars on assorted circuits, none of them close to (ax, az). */
export function createTraffic(count: number, ax: number, az: number, seed = 77): Car[] {
  const rand = mulberry32(seed)
  const cars: Car[] = []
  const made: Record<VehicleKind, number> = { taxi: 0, sedan: 0, suv: 0, micro: 0, bus: 0 }
  let guard = 0
  while (cars.length < count && guard++ < count * 40) {
    const w = 1 + Math.floor(rand() * 3)
    const h = 1 + Math.floor(rand() * 3)
    const i0 = Math.floor(rand() * (LINES.length - w))
    const j0 = Math.floor(rand() * (LINES.length - h))
    const kind = MIX[cars.length % MIX.length]
    const inner = rand() < 0.5
    const lane = kind === 'bus' ? LANE_BUS : inner ? LANE_IN : LANE_OUT
    const path = circuit(i0, i0 + w, j0, j0 + h, lane)
    const pace = rand()
    const car: Car = {
      kind,
      index: made[kind],
      spec: SPECS[kind],
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      s: rand() * path.len,
      seg: 0,
      path,
      cruise: kind === 'bus' ? 9 + pace : 10 + pace * 4,
      braking: false,
      indicating: false,
      steer: 0,
      spin: rand() * 6,
      dive: 0,
      color: PAINT[kind][made[kind] % PAINT[kind].length],
      stuck: 0,
      honk: 0,
    }
    place(car)
    if (Math.hypot(car.x - ax, car.z - az) < 40) continue
    if (cars.some((o) => Math.hypot(o.x - car.x, o.z - car.z) < 9.5 + (o.spec.long + car.spec.long) / 2)) continue
    car.speed = car.cruise * 0.6
    made[kind]++
    cars.push(car)
  }
  return cars
}

const at = { x: 0, z: 0, dir: 0 }
/** The place and direction `s` metres along a path, left in `at`. `i` is a segment near it, to start looking from. */
function along(p: Path, s: number, i: number) {
  s = ((s % p.len) + p.len) % p.len
  const segs = p.segs
  for (let n = 0; n < segs.length; n++) {
    const g = segs[i]
    if (s >= g.s0 && s < g.s0 + g.len) break
    i = (i + 1) % segs.length
  }
  const g = segs[i]
  const t = s - g.s0
  if (!g.arc) {
    at.x = g.x0 + g.dx * t
    at.z = g.z0 + g.dz * t
    at.dir = Math.atan2(g.dx, g.dz)
  } else {
    const a = g.a0 - t / g.r
    at.x = g.cx + Math.cos(a) * g.r
    at.z = g.cz + Math.sin(a) * g.r
    at.dir = Math.atan2(Math.sin(a), -Math.cos(a))
  }
  return i
}

/** Both axles follow the lane, so a bus swings round a corner as it should. */
function place(c: Car) {
  const { front, rear } = c.spec
  c.seg = along(c.path, c.s, c.seg)
  along(c.path, c.s + rear, c.seg)
  const rx = at.x
  const rz = at.z
  along(c.path, c.s + front, c.seg)
  c.heading = Math.atan2(at.x - rx, at.z - rz)
  c.x = rx - Math.sin(c.heading) * rear
  c.z = rz - Math.cos(c.heading) * rear
  c.steer = Math.atan2(Math.sin(at.dir - c.heading), Math.cos(at.dir - c.heading))
  const g = c.path.segs[c.seg]
  c.indicating = g.arc || g.s0 + g.len - c.s < 20
}

/**
 * Where a vehicle is, for whoever is near it: a car is one spot in its middle, a bus three along its
 * length. `offsets` are along its heading, `reach` is how far it goes past each.
 */
const ONE = [0]
const THREE_SPOTS = [-1, 0, 1].map((k) => k * (SPECS.bus.long / 2 - SPECS.bus.half))
export const offsets = (c: Car) => (c.kind === 'bus' ? THREE_SPOTS : ONE)
export const reach = (c: Car) => (c.kind === 'bus' ? c.spec.half : c.spec.long / 2)

/** Where a vehicle's middle will be in `sec` seconds if it keeps its speed, left in the returned object until the next call. */
export function soon(c: Car, sec: number) {
  along(c.path, c.s + c.speed * sec, c.seg)
  return at
}

/** One traffic step. `t` is the signal clock. Returns a horn request when a car is held up by the bike. */
export function stepTraffic(cars: Car[], bike: Bike, t: number, dt: number) {
  let honk = false
  for (const c of cars) {
    const half = c.spec.long / 2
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
      const pos = g.axis === 'z' ? c.z : c.x
      const sign = g.axis === 'z' ? Math.sign(g.dz) : Math.sign(g.dx)
      const nx = nextCrossing(pos, sign, half)
      if (nx.line >= 0 && nx.dist < 60) {
        const i = g.axis === 'z' ? g.road : nx.line
        const j = g.axis === 'z' ? nx.line : g.road
        const light = lightAt(i, j, g.axis, t)
        red = light === 2 || (light === 1 && nx.dist > 7)
        // Never stop in the middle of a crossing: wait until there is room on the far side.
        let full = false
        if (!red && nx.dist < 4 && c.stuck < 10) {
          along(c.path, c.s + nx.dist + STOP_LINE * 2 + c.spec.long, c.seg)
          const { x, z } = at
          for (const o of cars) if (o !== c && o.speed < 2 && Math.hypot(o.x - x, o.z - z) < (o.spec.long + c.spec.long) / 2 + 1) full = true
        }
        if (red || full) {
          target = Math.min(target, nx.dist < 0.4 ? 0 : Math.sqrt(2 * 3.2 * Math.max(0, nx.dist - 0.3)))
        }
      }
      // From the inner lane the turn cuts across the outer one: let whoever is there go first.
      if (left < 18 && c.path.inner) {
        for (const o of cars) {
          if (o === c || fx * Math.sin(o.heading) + fz * Math.cos(o.heading) < 0.9) continue
          const rx = o.x - c.x
          const rz = o.z - c.z
          const ahead = rx * fx + rz * fz
          const toLeft = rx * fz - rz * fx
          const room = half + o.spec.long / 2
          if (toLeft < 2 || toLeft > 5 || ahead > left + room + 3 || ahead < -room - 3 - o.speed * 1.8) continue
          // Waiting well behind at its own red light, or turning as well: not in the way.
          if (o.speed < 0.3 && ahead < -room) continue
          target = Math.min(target, Math.sqrt(2 * 3.5 * Math.max(0, left - 1)))
          break
        }
        const sideways = (bike.x - c.x) * fz - (bike.z - c.z) * fx
        const beside = (bike.x - c.x) * fx + (bike.z - c.z) * fz
        if (sideways > 1 && sideways < 5 && beside < left + half + 4 && beside > -half - 3 - Math.max(0, bike.speed) * 1.8 && bike.speed > 1) target = Math.min(target, Math.sqrt(2 * 3.5 * Math.max(0, left - 1)))
      }
    } else target = Math.min(target, c.path.corner)

    // keep a gap to whatever is ahead: other cars, then the bike
    if (c.stuck < 18) {
      for (const o of cars) {
        if (o === c) continue
        if (Math.abs(o.x - c.x) + Math.abs(o.z - c.z) > 52) continue
        const ofx = Math.sin(o.heading)
        const ofz = Math.cos(o.heading)
        const same = fx * ofx + fz * ofz
        const past = half + reach(o)
        for (const k of offsets(o)) {
          const rx = o.x + ofx * k - c.x
          const rz = o.z + ofz * k - c.z
          const ahead = rx * fx + rz * fz
          if (ahead <= 0 || ahead > 28 + past) continue
          const lat = Math.abs(rx * fz - rz * fx)
          if (!((same > 0.3 && lat < 1.7) || (ahead < past + 4.5 && lat < 2.4))) continue
          const gap = ahead - past - 1.6
          const follow = same > 0.5 ? o.speed * same : 0
          target = Math.min(target, Math.max(0, Math.min(follow + gap * 0.7, Math.sqrt(2 * 5 * Math.max(0, gap)))))
        }
      }
    }
    {
      const rx = bike.x - c.x
      const rz = bike.z - c.z
      const ahead = rx * fx + rz * fz
      const lat = Math.abs(rx * fz - rz * fx)
      // A bike filtering on the lane line is not in the way; one in the lane is.
      if (ahead > 0 && ahead < 22 + half && lat < 1.6) {
        const gap = ahead - half - 1.2 - 1.4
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

    const was = c.speed
    if (c.speed < target) c.speed = Math.min(target, c.speed + (c.kind === 'bus' ? 1.8 : 2.6) * dt)
    else c.speed = Math.max(target, c.speed - (target < 0.5 ? 9 : 6) * dt)
    const push = (c.speed - was) / Math.max(dt, 1e-4)
    c.braking = push < -0.6 || (c.speed < 0.3 && target < 0.5)
    // The nose dips under braking and lifts when pulling away.
    c.dive += (Math.max(-1, Math.min(1, push / 7)) * 0.02 - c.dive) * (1 - Math.exp(-dt * 7))
    if (c.speed < 0.2 && !red) c.stuck += dt
    else if (c.speed > 2) c.stuck = 0
    if (c.stuck > 22) c.stuck = 0

    c.s = (c.s + c.speed * dt) % c.path.len
    c.spin = (c.spin + (c.speed * dt) / c.spec.wheel) % (Math.PI * 2)
    place(c)
  }
  return honk
}

/** Bike against cars, as a row of circles along each one. Pushes the bike out and reports the impact. */
export function bikeVsCars(b: Bike, cars: Car[], steer: number, dt: number, ev: StepEvents, radius = 0.55) {
  for (const c of cars) {
    const dx0 = b.x - c.x
    const dz0 = b.z - c.z
    if (dx0 * dx0 + dz0 * dz0 > (c.spec.long / 2 + 2) ** 2) continue
    const cfx = Math.sin(c.heading)
    const cfz = Math.cos(c.heading)
    const wide = c.spec.half + 0.06
    const row = c.kind === 'bus' ? 3 : 1
    for (let k = -row; k <= row; k++) {
      const px = c.x + (cfx * (c.spec.long / 2 - wide) * k) / row
      const pz = c.z + (cfz * (c.spec.long / 2 - wide) * k) / row
      const dx = b.x - px
      const dz = b.z - pz
      const d = Math.hypot(dx, dz)
      const min = radius + wide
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
