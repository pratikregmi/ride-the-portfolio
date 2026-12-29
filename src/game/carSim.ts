/**
 * Traffic in Web Explorer. Vehicles keep left, as in Kathmandu, and go round
 * loops of blocks, so every turn is a left turn that never crosses oncoming
 * traffic. They stop at signals, keep their distance and brake for the player.
 * Plain objects updated in place; nothing is allocated per frame.
 */
import { mulberry32 } from '../scene/cityLayout'
import { SPECS, type Spec, type VehicleKind } from '../scene/vehicles'
import { G_PITCH, HALF_X, HALF_Z } from './level'

/** Middle of a lane from the middle of the street, and where the kerb is. */
export const LANE = 1.95
export const KERB = 3.9
/** From the middle of a crossing back to the line where vehicles wait. */
export const STOP_LINE = 8.5

const lines = (half: number) => Array.from({ length: Math.round((half * 2) / G_PITCH) + 1 }, (_, i) => i * G_PITCH - half)
/** Streets running along z stand at these x, streets along x at these z. */
export const LINES_X = lines(HALF_X)
export const LINES_Z = lines(HALF_Z)

// ------------------------------------------------------------------ signals
const CYCLE = 17
export type Light = 0 | 1 | 2 // green, amber, red

/** Corners of the grid have no crossing traffic, so no signals. */
export const hasSignals = (i: number, j: number) => !((i === 0 || i === LINES_X.length - 1) && (j === 0 || j === LINES_Z.length - 1))

export function lightAt(i: number, j: number, alongZ: boolean, t: number): Light {
  const p = (t + ((i * 7 + j * 3) % 5) * 3.4) % CYCLE
  const q = alongZ ? p : (p + CYCLE / 2) % CYCLE
  return q < 6.4 ? 0 : q < 7.7 ? 1 : 2
}

// -------------------------------------------------------------------- loops
interface Seg {
  s0: number
  len: number
  x0: number
  z0: number
  dx: number
  dz: number
  /** 0 on a straight; otherwise the turn's radius, middle and starting angle. */
  r: number
  cx: number
  cz: number
  a0: number
}
interface Loop {
  segs: Seg[]
  len: number
  corner: number
}

function loop(x0: number, x1: number, z0: number, z1: number, r: number): Loop {
  const X1 = x1 - LANE
  const X0 = x0 + LANE
  const Z0 = z0 + LANE
  const Z1 = z1 - LANE
  const line = (ax: number, az: number, bx: number, bz: number): Seg => {
    const len = Math.hypot(bx - ax, bz - az)
    return { s0: 0, len, x0: ax, z0: az, dx: (bx - ax) / len, dz: (bz - az) / len, r: 0, cx: 0, cz: 0, a0: 0 }
  }
  const turn = (cx: number, cz: number, a0: number): Seg => ({ s0: 0, len: (r * Math.PI) / 2, x0: 0, z0: 0, dx: 0, dz: 0, r, cx, cz, a0 })
  const segs = [
    line(X1, Z1 - r, X1, Z0 + r), turn(X1 - r, Z0 + r, 0),
    line(X1 - r, Z0, X0 + r, Z0), turn(X0 + r, Z0 + r, -Math.PI / 2),
    line(X0, Z0 + r, X0, Z1 - r), turn(X0 + r, Z1 - r, Math.PI),
    line(X0 + r, Z1, X1 - r, Z1), turn(X1 - r, Z1 - r, Math.PI / 2),
  ]
  let s = 0
  for (const g of segs) {
    g.s0 = s
    s += g.len
  }
  return { segs, len: s, corner: Math.sqrt(4.6 * r) }
}

const at = { x: 0, z: 0, dir: 0, seg: null as Seg | null, left: 0 }
/** The place and direction `s` metres along a loop, left in `at`. */
function along(l: Loop, s: number) {
  s = ((s % l.len) + l.len) % l.len
  let g = l.segs[l.segs.length - 1]
  for (const q of l.segs)
    if (s < q.s0 + q.len) {
      g = q
      break
    }
  const t = s - g.s0
  if (g.r === 0) {
    at.x = g.x0 + g.dx * t
    at.z = g.z0 + g.dz * t
    at.dir = Math.atan2(g.dx, g.dz)
  } else {
    const a = g.a0 - t / g.r
    at.x = g.cx + Math.cos(a) * g.r
    at.z = g.cz + Math.sin(a) * g.r
    at.dir = Math.atan2(Math.sin(a), -Math.cos(a))
  }
  at.seg = g
  at.left = g.len - t
  return at
}

// ----------------------------------------------------------------- vehicles
export interface Vehicle {
  kind: VehicleKind
  /** Its number among its own kind. */
  index: number
  spec: Spec
  color: string
  loop: Loop
  s: number
  speed: number
  cruise: number
  x: number
  z: number
  heading: number
  /** What it did in the last step, for whoever stands on it. */
  dx: number
  dz: number
  dh: number
  steer: number
  spin: number
  braking: boolean
  indicating: boolean
  dive: number
  /** Seconds held up with no red light, to break the rare standoff. */
  stuck: number
  honk: number
}

const PAINT: Record<VehicleKind, string[]> = {
  taxi: ['#d3d5d2'],
  sedan: ['#8f959c', '#6d1420', '#15181d', '#1d3a6b', '#c9c8c2', '#3a3f46'],
  suv: ['#7a1712', '#101215', '#a9adb0', '#12352e', '#5b616a', '#25406a'],
  micro: ['#c9cbc6', '#8fb3c4', '#c4bfa8', '#b9bcb9'],
  bus: ['#1f7a4d', '#1c5fa8', '#b5301f', '#1f7a4d'],
}

export const FLEET = { full: { taxi: 11, sedan: 8, suv: 7, micro: 6, bus: 4 }, light: { taxi: 8, sedan: 5, suv: 4, micro: 4, bus: 2 } } satisfies Record<string, Record<VehicleKind, number>>

export function createTraffic(counts: Record<VehicleKind, number>, seed = 19): Vehicle[] {
  const rand = mulberry32(seed)
  const out: Vehicle[] = []
  for (const kind of ['bus', 'micro', 'suv', 'sedan', 'taxi'] as VehicleKind[]) {
    for (let index = 0, tries = 0; index < counts[kind] && tries < 600; tries++) {
      const big = kind === 'bus'
      const w = (big ? 2 : 1) + Math.floor(rand() * 3)
      const h = (big ? 2 : 1) + Math.floor(rand() * 2)
      const i = Math.floor(rand() * (LINES_X.length - w))
      const j = Math.floor(rand() * (LINES_Z.length - h))
      const l = loop(LINES_X[i], LINES_X[i + w], LINES_Z[j], LINES_Z[j + h], big ? 6 : 5.4)
      const v: Vehicle = {
        kind, index, spec: SPECS[kind], color: PAINT[kind][index % PAINT[kind].length], loop: l, s: rand() * l.len,
        speed: 0, cruise: big ? 7.5 + rand() : 8.5 + rand() * 3.5, x: 0, z: 0, heading: 0, dx: 0, dz: 0, dh: 0, steer: 0, spin: rand() * 6, braking: false, indicating: false, dive: 0, stuck: 0, honk: 0,
      }
      along(l, v.s)
      if (at.seg!.r || at.left < 9 || at.seg!.len - at.left < 9) continue
      place(v)
      if (out.some((o) => Math.hypot(o.x - v.x, o.z - v.z) < (o.spec.long + v.spec.long) / 2 + 3)) continue
      v.speed = v.cruise * 0.7
      v.dx = v.dz = v.dh = 0
      out.push(v)
      index++
    }
  }
  return out
}

/** Both axles follow the lane, so long vehicles swing round a corner as they should. */
function place(v: Vehicle) {
  const { front, rear } = v.spec
  along(v.loop, v.s + rear)
  const rx = at.x
  const rz = at.z
  along(v.loop, v.s + front)
  const heading = Math.atan2(at.x - rx, at.z - rz)
  const x = rx - Math.sin(heading) * rear
  const z = rz - Math.cos(heading) * rear
  v.dx = x - v.x
  v.dz = z - v.z
  v.dh = Math.atan2(Math.sin(heading - v.heading), Math.cos(heading - v.heading))
  v.x = x
  v.z = z
  v.heading = heading
  v.steer = Math.atan2(Math.sin(at.dir - heading), Math.cos(at.dir - heading))
  v.indicating = at.seg!.r > 0 || at.left < 16
}

/** The next crossing ahead: its stop line's distance from the front bumper, and which one it is. */
const next = { dist: Infinity, i: 0, j: 0 }
function crossing(v: Vehicle, g: Seg) {
  next.dist = Infinity
  const alongZ = Math.abs(g.dz) > 0.5
  const list = alongZ ? LINES_Z : LINES_X
  const pos = alongZ ? v.z : v.x
  const sign = Math.sign(alongZ ? g.dz : g.dx)
  const own = (alongZ ? LINES_X : LINES_Z).reduce((b, q, k, all) => (Math.abs(q - (alongZ ? v.x : v.z)) < Math.abs(all[b] - (alongZ ? v.x : v.z)) ? k : b), 0)
  for (let k = 0; k < list.length; k++) {
    const d = (list[k] - pos) * sign - STOP_LINE - v.spec.long / 2
    if (d > -0.8 && d < next.dist) {
      next.dist = d
      next.i = alongZ ? own : k
      next.j = alongZ ? k : own
    }
  }
  return next
}

/** One step. `px, pz` is the player when on the road (NaN otherwise). Returns true when someone uses the horn. */
export function stepTraffic(list: Vehicle[], t: number, dt: number, px: number, pz: number) {
  let horn = false
  for (const v of list) {
    const half = v.spec.long / 2
    const fx = Math.sin(v.heading)
    const fz = Math.cos(v.heading)
    along(v.loop, v.s + v.spec.front)
    const g = at.seg!
    const left = at.left
    let target = v.cruise
    let red = false
    if (g.r) target = v.loop.corner
    else {
      target = Math.min(target, Math.sqrt(v.loop.corner ** 2 + 2 * 2.4 * left))
      const n = crossing(v, g)
      if (n.dist < 26 && hasSignals(n.i, n.j)) {
        const light = lightAt(n.i, n.j, Math.abs(g.dz) > 0.5, t)
        let wait = light === 2 || (light === 1 && n.dist > 3.5)
        // Never stop in the middle of a crossing: wait until there is room on the far side.
        if (!wait && n.dist < 3 && v.stuck < 5) {
          along(v.loop, v.s + n.dist + STOP_LINE * 2 + v.spec.long)
          for (const o of list) if (o !== v && o.speed < 1.5 && Math.hypot(o.x - at.x, o.z - at.z) < (o.spec.long + v.spec.long) / 2) wait = true
        } else red = wait
        if (wait) target = Math.min(target, n.dist < 0.3 ? 0 : Math.sqrt(2 * 3.4 * Math.max(0, n.dist - 0.2)))
      }
    }
    // Keep a gap to whatever is ahead.
    if (v.stuck < 14)
      for (const o of list) {
        if (o === v) continue
        const rx = o.x - v.x
        const rz = o.z - v.z
        const ahead = rx * fx + rz * fz
        if (ahead <= 0 || ahead > 26) continue
        const lat = Math.abs(rx * fz - rz * fx)
        const same = fx * Math.sin(o.heading) + fz * Math.cos(o.heading)
        const reach = half + o.spec.long / 2
        if (!((same > 0.3 && lat < 1.6) || (ahead < reach + 2.5 && lat < v.spec.half + (same < -0.7 ? 0.4 : o.spec.long / 2) && same > -0.7))) continue
        const gap = ahead - (Math.abs(same) > 0.7 ? reach : half + o.spec.half + 0.6) - 1.5
        target = Math.min(target, Math.max(0, Math.min((same > 0.5 ? o.speed * same : 0) + gap * 0.8, Math.sqrt(2 * 5 * Math.max(0, gap)))))
      }
    // And for someone standing in the road.
    const rx = px - v.x
    const rz = pz - v.z
    const ahead = rx * fx + rz * fz
    if (ahead > 0 && ahead < 22 && Math.abs(rx * fz - rz * fx) < v.spec.half + 0.7) {
      const gap = ahead - half - 1.6
      target = Math.min(target, Math.sqrt(2 * 7 * Math.max(0, gap)))
      if (gap < 5) {
        v.honk += dt
        if (v.honk > 1.4) {
          v.honk = -3.5
          horn = true
        }
      }
    } else if (v.honk > 0) v.honk = 0

    const was = v.speed
    if (v.speed < target) v.speed = Math.min(target, v.speed + (v.kind === 'bus' ? 1.7 : 2.8) * dt)
    else v.speed = Math.max(target, v.speed - 7.5 * dt)
    const push = (v.speed - was) / Math.max(dt, 1e-4)
    v.braking = push < -0.6 || (v.speed < 0.3 && target < 0.5)
    // The nose dips under braking and lifts when pulling away.
    v.dive += (Math.max(-1, Math.min(1, push / 7)) * 0.02 - v.dive) * (1 - Math.exp(-dt * 7))
    if (v.speed < 0.2 && !red) v.stuck += dt
    else if (v.speed > 2) v.stuck = 0
    if (v.stuck > 17) v.stuck = 0
    v.s = (v.s + v.speed * dt) % v.loop.len
    v.spin = (v.spin + (v.speed * dt) / v.spec.wheel) % (Math.PI * 2)
    place(v)
  }
  return horn
}
