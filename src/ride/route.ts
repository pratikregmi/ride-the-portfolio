/**
 * The guided tour: from the plaza out to the loop road and once round it,
 * past all the towers, keeping to the bike's line between the left-hand
 * lanes. The autopilot follows it by pure pursuit, plans its speed for the
 * corners, stops at red signals and pulls up at each tower. Started away from
 * the route, it first rides back to it through the streets.
 */
import { steerFor, type Bike, type Controls } from './bike'
import type { Car } from './traffic'
import { lightAt, offsets, reach, soon, STOP_LINE, type Axis } from './traffic'
import { EDGE, keepLeft, LINES, LOOP, RIDE_LANE, type World } from './world'

export interface Route {
  x: Float32Array
  z: Float32Array
  s: Float32Array
  /** Speed limit at each point from the curve it is on (m/s). */
  vmax: Float32Array
  len: number
  /** First point of the closed loop; the route wraps back here. */
  loopFrom: number
  stops: { id: string; s: number }[]
  crossings: { s: number; i: number; j: number; axis: Axis }[]
  /** Steps to the route from every open cell of the city, for finding the way back. */
  wayBack: Uint16Array
}

const CRUISE = 17.5 // about 63 km/h
const CORNER = 8.5
const RADIUS = 8
const STEP = 1.5
const FRONT = 1.06

type P = { x: number; z: number }

export function buildRoute(world: World): Route {
  const edge = LOOP + RIDE_LANE
  const sp = world.spawn
  // Corners of the ride: out of the plaza to the top of the loop, then clockwise round it.
  const join: P = { x: sp.x, z: -edge }
  const corners: P[] = [{ x: sp.x, z: sp.z }, join, { x: edge, z: -edge }, { x: edge, z: edge }, { x: -edge, z: edge }, { x: -edge, z: -edge }]
  const xs: number[] = []
  const zs: number[] = []
  const vs: number[] = []
  const straights: { a: P; b: P }[] = []
  const push = (x: number, z: number, v: number) => {
    xs.push(x)
    zs.push(z)
    vs.push(v)
  }
  const line = (a: P, b: P) => {
    straights.push({ a, b })
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const n = Math.max(1, Math.round(len / STEP))
    for (let k = 0; k < n; k++) push(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, CRUISE)
  }
  const unit = (a: P, b: P) => {
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }
  }
  /** Round the corner at p between directions din and dout; returns the arc's end point. */
  const corner = (p: P, din: P, dout: P) => {
    const start = { x: p.x - din.x * RADIUS, z: p.z - din.z * RADIUS }
    const cross = din.x * dout.z - din.z * dout.x
    const side = cross > 0 ? { x: -din.z, z: din.x } : { x: din.z, z: -din.x }
    const c = { x: start.x + side.x * RADIUS, z: start.z + side.z * RADIUS }
    const a0 = Math.atan2(start.z - c.z, start.x - c.x)
    const sweep = cross > 0 ? Math.PI / 2 : -Math.PI / 2
    const n = Math.max(4, Math.round((RADIUS * Math.PI) / 2 / STEP))
    for (let k = 0; k < n; k++) {
      const a = a0 + (sweep * k) / n
      push(c.x + Math.cos(a) * RADIUS, c.z + Math.sin(a) * RADIUS, CORNER)
    }
    return { start, end: { x: p.x + dout.x * RADIUS, z: p.z + dout.z * RADIUS } }
  }

  // Approach, then the loop (the loop's corners repeat the first one to close it).
  const seq = [...corners, corners[2]]
  let from: P = seq[0]
  let loopFrom = 0
  for (let k = 1; k < seq.length - 1; k++) {
    const p = seq[k]
    const din = unit(seq[k - 1], p)
    const dout = unit(p, seq[k + 1])
    const start = { x: p.x - din.x * RADIUS, z: p.z - din.z * RADIUS }
    line(from, start)
    const { end } = corner(p, din, dout)
    from = end
    if (k === 1) loopFrom = xs.length
  }
  // Back along the top edge to where the loop began.
  line(from, { x: xs[loopFrom], z: zs[loopFrom] })

  const N = xs.length
  const x = Float32Array.from(xs)
  const z = Float32Array.from(zs)
  const s = new Float32Array(N)
  for (let k = 1; k < N; k++) s[k] = s[k - 1] + Math.hypot(x[k] - x[k - 1], z[k] - z[k - 1])
  const len = s[N - 1] + Math.hypot(x[loopFrom] - x[N - 1], z[loopFrom] - z[N - 1])

  // Plan braking for each corner: never faster than a comfortable stop from there.
  const vmax = Float32Array.from(vs)
  for (let pass = 0; pass < 2; pass++)
    for (let k = N - 2; k >= 0; k--) {
      const d = s[k + 1] - s[k]
      vmax[k] = Math.min(vmax[k], Math.sqrt(vmax[k + 1] * vmax[k + 1] + 2 * 3 * d))
    }

  const nearestS = (p: P, minS = 0) => {
    let best = 0
    let bd = Infinity
    for (let k = 0; k < N; k++) {
      if (s[k] < minS) continue
      const d = (x[k] - p.x) ** 2 + (z[k] - p.z) ** 2
      if (d < bd) {
        bd = d
        best = k
      }
    }
    return s[best]
  }
  const loopS = s[loopFrom]
  const stops = world.stops.map((st) => ({ id: st.id, s: nearestS(st.point, loopS - 1) })).sort((a, b) => a.s - b.s)

  // Stop lines on the way: every crossing a straight runs into.
  const crossings: Route['crossings'] = []
  for (const { a, b } of straights) {
    const alongZ = Math.abs(b.z - a.z) > Math.abs(b.x - a.x)
    const sign = alongZ ? Math.sign(b.z - a.z) : Math.sign(b.x - a.x)
    const u0 = alongZ ? a.z : a.x
    const u1 = alongZ ? b.z : b.x
    const road = LINES.reduce((bi, v, i) => (Math.abs(v - (alongZ ? a.x : a.z)) < Math.abs(LINES[bi] - (alongZ ? a.x : a.z)) ? i : bi), 0)
    for (let k = 0; k < LINES.length; k++) {
      const stopU = LINES[k] - sign * STOP_LINE
      if ((stopU - u0) * sign < 0 || (u1 - stopU) * sign < -RADIUS) continue
      const p = alongZ ? { x: a.x, z: stopU } : { x: stopU, z: a.z }
      crossings.push({ s: nearestS(p) - FRONT, i: alongZ ? road : k, j: alongZ ? k : road, axis: alongZ ? 'z' : 'x' })
    }
  }
  crossings.sort((p, q) => p.s - q.s)
  return { x, z, s, vmax, len, loopFrom, stops, crossings, wayBack: buildWayBack(world, x, z) }
}

// ---------------------------------------------------------------- way back
const CELL = 2
const CELLS = Math.ceil((EDGE * 2) / CELL)
/** Not reached yet, and not open ground. */
const UNSEEN = 65535
const WALL = 65534
const cellOf = (v: number) => Math.max(0, Math.min(CELLS - 1, Math.floor((v + EDGE) / CELL)))
const centreOf = (c: number) => (c + 0.5) * CELL - EDGE

/** Floods the open ground outwards from the route, so each cell knows how far away the route is. */
function buildWayBack(world: World, x: Float32Array, z: Float32Array) {
  const field = new Uint16Array(CELLS * CELLS).fill(UNSEEN)
  const room = 1.3 // keep the bike this far off the walls
  for (const b of world.boxes)
    for (let j = cellOf(b.minZ - room); j <= cellOf(b.maxZ + room); j++)
      for (let i = cellOf(b.minX - room); i <= cellOf(b.maxX + room); i++) {
        const cx = centreOf(i)
        const cz = centreOf(j)
        if (cx > b.minX - room && cx < b.maxX + room && cz > b.minZ - room && cz < b.maxZ + room) field[j * CELLS + i] = WALL
      }
  const queue: number[] = []
  for (let k = 0; k < x.length; k++) {
    const c = cellOf(z[k]) * CELLS + cellOf(x[k])
    if (field[c] !== UNSEEN) continue
    field[c] = 0
    queue.push(c)
  }
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q]
    const i = c % CELLS
    for (const n of [i > 0 ? c - 1 : -1, i < CELLS - 1 ? c + 1 : -1, c - CELLS, c + CELLS]) {
      if (n < 0 || n >= field.length || field[n] !== UNSEEN) continue
      field[n] = field[c] + 1
      queue.push(n)
    }
  }
  return field
}

/** A point about `far` metres along the streets towards the route, or null where there is no way through. */
function towardsRoute(r: Route, x: number, z: number, far: number) {
  const f = r.wayBack
  let i = cellOf(x)
  let j = cellOf(z)
  // Beside a wall: start from the nearest open cell.
  if (f[j * CELLS + i] >= WALL) {
    let best = -1
    let bd = Infinity
    for (let dj = -3; dj <= 3; dj++)
      for (let di = -3; di <= 3; di++) {
        const ni = i + di
        const nj = j + dj
        if (ni < 0 || nj < 0 || ni >= CELLS || nj >= CELLS || f[nj * CELLS + ni] >= WALL) continue
        const d = Math.hypot(centreOf(ni) - x, centreOf(nj) - z)
        if (d < bd) {
          bd = d
          best = nj * CELLS + ni
        }
      }
    if (best < 0) return null
    i = best % CELLS
    j = Math.floor(best / CELLS)
  }
  for (let step = 0; step < Math.round(far / CELL); step++) {
    let next = -1
    let least = f[j * CELLS + i]
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const ni = i + di
        const nj = j + dj
        if (ni < 0 || nj < 0 || ni >= CELLS || nj >= CELLS) continue
        // No cutting across the corner of a wall.
        if (f[j * CELLS + ni] >= WALL || f[nj * CELLS + i] >= WALL) continue
        if (f[nj * CELLS + ni] < least) {
          least = f[nj * CELLS + ni]
          next = nj * CELLS + ni
        }
      }
    if (next < 0) break
    i = next % CELLS
    j = Math.floor(next / CELLS)
  }
  // Along a street, on the left like everyone else.
  const p = { x: centreOf(i), z: centreOf(j) }
  return keepLeft(p.x, p.z, p.x - x, p.z - z) ?? p
}

// ---------------------------------------------------------------- autopilot
export interface Pilot {
  idx: number
  hold: number
  holding: string | null
  target: number
  /** Seconds spent pushing against something without moving. */
  stuck: number
  /** Seconds left of backing away from it. */
  back: number
}

export const createPilot = (): Pilot => ({ idx: 0, hold: 0, holding: null, target: 0, stuck: 0, back: 0 })

/** Re-find the bike on the route: a local search ahead, or a full one when lost. */
function track(r: Route, p: Pilot, b: Bike) {
  const N = r.x.length
  let best = p.idx
  let bd = Infinity
  for (let k = 0; k < 60; k++) {
    let i = p.idx + k
    if (i >= N) i = r.loopFrom + ((i - N) % (N - r.loopFrom))
    const d = (r.x[i] - b.x) ** 2 + (r.z[i] - b.z) ** 2
    if (d < bd) {
      bd = d
      best = i
    }
  }
  if (bd > 18 * 18) {
    for (let i = 0; i < N; i++) {
      const d = (r.x[i] - b.x) ** 2 + (r.z[i] - b.z) ** 2
      if (d < bd) {
        bd = d
        best = i
      }
    }
  }
  p.idx = best
  return Math.sqrt(bd)
}

/** Route position and helpers for unwrapped distances along a looping route. */
const at = (r: Route, idx: number, ahead: number) => {
  const N = r.x.length
  let i = idx
  let left = ahead
  while (left > 0) {
    const j = i + 1 >= N ? r.loopFrom : i + 1
    const d = Math.hypot(r.x[j] - r.x[i], r.z[j] - r.z[i])
    if (d >= left) {
      const t = left / d
      return { x: r.x[i] + (r.x[j] - r.x[i]) * t, z: r.z[i] + (r.z[j] - r.z[i]) * t, i }
    }
    left -= d
    i = j
  }
  return { x: r.x[i], z: r.z[i], i }
}

/** Distance along the route from point `from` forward to s-position `to`, wrapping round the loop. */
function ahead(r: Route, from: number, to: number) {
  const d = to - r.s[from]
  // Points on the approach are only ever ahead while still on it.
  if (to < r.s[r.loopFrom] || d >= -5) return d
  return d + (r.len - r.s[r.loopFrom])
}

/**
 * One autopilot step: writes throttle, brake and steer for the bike.
 * `visited` decides which tower to pull up at next; `onArrive` fires once the
 * bike has stopped there (the caller marks it visited), then it waits a moment.
 */
export function drive(
  r: Route,
  p: Pilot,
  b: Bike,
  cars: Car[],
  t: number,
  dt: number,
  visited: Set<string>,
  onArrive: (id: string) => void,
  out: Controls,
) {
  const off = track(r, p, b)
  const v = b.speed
  // Away from the route: back to it through the streets, at a pace that suits blind corners.
  const lost = off > 9 ? towardsRoute(r, b.x, b.z, 9) : null
  let target = lost ? 9 : r.vmax[p.idx]

  // Pull up at the next tower not yet seen.
  const next = r.stops.map((st) => ({ st, d: ahead(r, p.idx, st.s) })).filter((o) => !visited.has(o.st.id) && o.d > -4).sort((q, w) => q.d - w.d)[0]
  if (p.holding) {
    p.hold -= dt
    target = 0
    if (p.hold <= 0) p.holding = null
  } else if (next) {
    const d = next.d - 0.5
    target = Math.min(target, Math.sqrt(2 * 3 * Math.max(0, d)))
    if (d < 1.5 && v < 0.6) {
      p.holding = next.st.id
      p.hold = 5.6
      onArrive(next.st.id)
    }
  }

  // Signals: stop at the line unless it is green or too late to stop.
  for (const c of r.crossings) {
    const d = ahead(r, p.idx, c.s)
    if (d < -0.5 || d > 70) continue
    const light = lightAt(c.i, c.j, c.axis, t)
    if (light === 2 || (light === 1 && d > 9)) target = Math.min(target, d < 0.4 ? 0 : Math.sqrt(2 * 3.4 * Math.max(0, d - 0.3)))
    break
  }

  // Traffic in our path: follow it.
  const fx = Math.sin(b.heading)
  const fz = Math.cos(b.heading)
  let standoff = false
  for (const c of cars) {
    const cfx = Math.sin(c.heading)
    const cfz = Math.cos(c.heading)
    const same = fx * cfx + fz * cfz
    // Turning into our street ahead of us: ease off and let it in.
    if (c.indicating && c.speed > 0.8 && same < 0.96 && v > 2) {
      const rx = c.x - b.x
      const rz = c.z - b.z
      const far = rx * fx + rz * fz
      if (far > 0 && far < 34) {
        const p1 = soon(c, Math.min(2.2, far / v + 0.6))
        const sx = p1.x - b.x
        const sz = p1.z - b.z
        const gap = far - c.spec.long / 2 - 3.5
        if (sx * fx + sz * fz > 0 && Math.abs(sx * fz - sz * fx) < c.spec.half + 1.1) target = Math.min(target, Math.max(2, Math.sqrt(2 * 4 * Math.max(0, gap))))
      }
    }
    for (const k of offsets(c)) {
      const rx = c.x + cfx * k - b.x
      const rz = c.z + cfz * k - b.z
      const fwd = rx * fx + rz * fz
      if (fwd <= 0 || fwd > 34) continue
      if (Math.abs(rx * fz - rz * fx) > Math.max(1.5, c.spec.half + 0.6)) continue
      const gap = fwd - reach(c) - 1.1 - 2
      // Nose to nose, or closer than it would ever stop behind a car, and the car stands too: each is waiting for the other.
      if (gap < (same < -0.4 ? 1.2 : -0.9) && c.speed < 0.3 && !p.holding) standoff = true
      target = Math.min(target, Math.max(0, Math.min((same > 0.4 ? c.speed * same : 0) + gap * 0.6, Math.sqrt(2 * 5 * Math.max(0, gap)))))
    }
  }
  p.target = target

  // Pure pursuit to a point ahead on the route.
  const look = Math.min(16, Math.max(5, v * 0.85))
  const tp = lost ?? at(r, p.idx, look)
  const rx = tp.x - b.x
  const rz = tp.z - b.z
  const lx = Math.cos(b.heading)
  const lz = -Math.sin(b.heading)
  const alpha = Math.atan2(rx * lx + rz * lz, rx * fx + rz * fz)
  // Facing the wrong way, sin(alpha) runs back to zero: turn hard, and slowly enough to do it in the road.
  const astray = Math.abs(alpha) > 1.2
  if (astray) target = Math.min(target, 4.5)
  const yaw = astray ? Math.sign(alpha) * 3 : (v * 2 * Math.sin(alpha)) / look
  const steer = v > 4 ? steerFor(v, yaw) : -alpha * 2.2
  out.steer = Math.max(-1, Math.min(1, steer))
  out.reverse = 0

  // Nose against a wall or a waiting car (the tour can start anywhere): back away while turning towards the route.
  p.stuck = (target > 1 || standoff) && Math.abs(v) < 0.4 ? p.stuck + dt : 0
  if (p.stuck > (standoff ? 3 : 1.4)) {
    p.stuck = 0
    p.back = 1.7
  }
  if (p.back > 0) {
    p.back -= dt
    out.throttle = 0
    out.brake = 1
    out.reverse = 1
    out.steer = Math.max(-1, Math.min(1, alpha * 2.2))
    return
  }

  const err = target - v
  if (err > -0.6) {
    out.throttle = Math.max(0, Math.min(1, 0.14 + err * 0.32))
    out.brake = 0
  } else {
    out.throttle = 0
    out.brake = Math.max(0.035, Math.min(1, -err * 0.15))
  }
  if (target < 0.2 && v < 1.2) {
    out.throttle = 0
    out.brake = 0.6
  }
}
