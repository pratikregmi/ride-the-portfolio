/**
 * The city for the ride, at real scale (metres). A 7 x 7 grid of blocks with
 * four-lane streets, a central plaza, and a loop road with nine towers on it:
 * one for each project and one for the current job. Traffic keeps left, as in
 * Nepal. Everything shown comes from profile.ts.
 */
import { generateCity, mulberry32, type Building } from '../scene/cityLayout'
import { portfolio } from '../content/profile'

export const COLS = 7
export const PITCH = 72
/** Carriageway width: four 3.5 m lanes and a painted median. */
export const ROAD = 16
export const WALK = 3.5
export const HALF = (COLS / 2) * PITCH // 252
export const LANE_OUT = 5.25
export const LANE_IN = 1.75
/** Buses keep nearer the kerb, so the bike can still filter past. */
export const LANE_BUS = 5.6
/** Where the bike rides: on the line between the two left-hand lanes, filtering past cars as riders do in Kathmandu. */
export const RIDE_LANE = 3.5
/** Road centre lines on both axes. */
export const LINES = Array.from({ length: COLS + 1 }, (_, i) => (i - COLS / 2) * PITCH)
/** The tour loop runs on these lines (x = ±LOOP, z = ±LOOP). */
export const LOOP = PITCH * 1.5 // 108
/** Outer edge of the city: the far side of the ring road's outer pavement. A barrier runs along it. */
export const EDGE = HALF + ROAD / 2 + WALK // 263.5

/**
 * The bike's line on the road at (x, z) for a direction of travel: the same spot, moved sideways onto the
 * left-hand side of the street that runs that way. Null when no such street is within `reach` metres of its centre line.
 */
export function keepLeft(x: number, z: number, dx: number, dz: number, reach = ROAD / 2) {
  const alongZ = Math.abs(dz) >= Math.abs(dx)
  const v = alongZ ? x : z
  const line = LINES.reduce((a, l) => (Math.abs(l - v) < Math.abs(a - v) ? l : a))
  if (Math.abs(line - v) > reach) return null
  // Left of a rider heading +z is +x, and left of one heading +x is -z.
  return alongZ ? { x: line + RIDE_LANE * Math.sign(dz), z } : { x, z: line - RIDE_LANE * Math.sign(dx) }
}

export interface Box {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  h: number
}

export interface Stop {
  id: string
  kind: 'project' | 'experience'
  refId: string
  title: string
  subtitle: string
  meta: string
  href: string
  color: string
  tower: Building
  /** Where the bike pulls over: on the loop road, by the kerb next to the tower. */
  point: { x: number; z: number }
  /** Travel direction along the loop at this stop (unit vector). */
  dir: { x: number; z: number }
  /** Which way the tower's sign faces (unit vector, towards the road). */
  face: { x: number; z: number }
}

export interface District {
  id: string
  name: string
  color: string
  skills: string[]
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface Billboard {
  x: number
  y: number
  z: number
  /** Facing angle (radians, around y). */
  ry: number
  w: number
  h: number
}

export interface World {
  buildings: Building[]
  boxes: Box[]
  stops: Stop[]
  districts: District[]
  billboards: Billboard[]
  plaza: { x: number; z: number; r: number }
  spawn: { x: number; z: number; heading: number }
}

const STOP_COLORS = ['#36e0c2', '#7da2ff', '#ffb547', '#ff6bd6', '#6fd3ff', '#b6ff5c', '#ff8a5c', '#b98cff', '#ff2d45']

/** Block centre for block indices (0..6). */
export function blockCenter(bx: number, bz: number) {
  return { x: (bx - COLS / 2 + 0.5) * PITCH, z: (bz - COLS / 2 + 0.5) * PITCH }
}

/** Where the towers stand: two or three per side of the loop, outside it, so they sit on the kerb side (keep left).
 *  In the order the guided tour reaches them from the plaza. */
const SLOTS: { block: [number, number]; dir: [number, number]; face: [number, number] }[] = [
  { block: [3, 1], dir: [1, 0], face: [0, 1] },
  { block: [4, 1], dir: [1, 0], face: [0, 1] },
  { block: [5, 2], dir: [0, 1], face: [-1, 0] },
  { block: [5, 4], dir: [0, 1], face: [-1, 0] },
  { block: [4, 5], dir: [-1, 0], face: [0, -1] },
  { block: [2, 5], dir: [-1, 0], face: [0, -1] },
  { block: [1, 4], dir: [0, -1], face: [1, 0] },
  { block: [1, 2], dir: [0, -1], face: [1, 0] },
  { block: [2, 1], dir: [1, 0], face: [0, 1] },
]
/** The most towers the loop has room for. */
export const MAX_STOPS = SLOTS.length

function buildStops(): Omit<Stop, 'tower'>[] {
  const projects = portfolio.projects.map((p) => ({
    id: `project:${p.id}`,
    kind: 'project' as const,
    refId: p.id,
    title: p.name,
    subtitle: p.tagline,
    meta: [p.status, p.categories.join(', ')].filter(Boolean).join(' · '),
    href: `/#project/${p.id}`,
  }))
  const job = portfolio.experience.find((e) => e.current && e.kind === 'employment')
  const jobs = job
    ? [
        {
          id: `xp:${job.id}`,
          kind: 'experience' as const,
          refId: job.id,
          title: job.organization,
          subtitle: `${job.title}${job.start ? `, since ${job.start}` : ''}`,
          meta: job.summary ?? 'Current role',
          href: '/#experience',
        },
      ]
    : []
  const items = [...projects, ...jobs].slice(0, SLOTS.length)
  return items.map((it, i) => {
    const slot = SLOTS[i]
    const c = blockCenter(slot.block[0], slot.block[1])
    const [dx, dz] = slot.dir
    // The loop line this tower faces, and the kerb-side lane on it.
    const left = { x: dz, z: -dx }
    const lineX = dx === 0 ? Math.sign(c.x) * LOOP : c.x
    const lineZ = dz === 0 ? Math.sign(c.z) * LOOP : c.z
    return {
      ...it,
      color: STOP_COLORS[i % STOP_COLORS.length],
      point: { x: lineX + left.x * RIDE_LANE, z: lineZ + left.z * RIDE_LANE },
      dir: { x: dx, z: dz },
      face: { x: slot.face[0], z: slot.face[1] },
    }
  })
}

export function buildWorld(): World {
  const stopDefs = buildStops()
  const rand = mulberry32(2026)

  const towers: Building[] = stopDefs.map((s, i) => {
    const c = blockCenter(...SLOTS[i].block)
    return { x: c.x, z: c.z, w: 30, d: 30, h: 118 + (i % 3) * 16, seed: 0.37 + i * 0.09, accent: s.color, tag: `stop:${s.id}` }
  })

  // The plaza block stays open; a low pavilion marks it.
  const plazaC = blockCenter(3, 3)
  const plazaMarker: Building = { x: plazaC.x, z: plazaC.z, w: 54, d: 54, h: 0.01, seed: 0, accent: '#ffffff', tag: 'plaza' }

  const all = generateCity({
    cols: COLS,
    rows: COLS,
    pitch: PITCH,
    street: ROAD + WALK * 2,
    seed: 9001,
    lotGap: 4,
    landmarks: [plazaMarker, ...towers],
    height: (x, z, r) => {
      const center = Math.exp(-(x * x + z * z) / (150 * 150))
      const base = 14 + r() * 34
      return base + center * 46 * r() + (r() < 0.08 ? 40 : 0)
    },
    accent: (_x, _z, r) => ['#2f6bff', '#ff2d45', '#6fd3ff', '#b6ff5c', '#ffb547'][Math.floor(r() * 5)],
  })
  const buildings = all.filter((b) => b.tag !== 'plaza')

  const boxes: Box[] = buildings.map((b) => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2, h: b.h }))
  // The plaza monument is solid too, and a barrier closes the city's edge.
  boxes.push({ minX: plazaC.x - 6, maxX: plazaC.x + 6, minZ: plazaC.z - 6, maxZ: plazaC.z + 6, h: 30 })
  const E = EDGE
  boxes.push({ minX: E, maxX: E + 1, minZ: -E - 1, maxZ: E + 1, h: 1 })
  boxes.push({ minX: -E - 1, maxX: -E, minZ: -E - 1, maxZ: E + 1, h: 1 })
  boxes.push({ minX: -E - 1, maxX: E + 1, minZ: E, maxZ: E + 1, h: 1 })
  boxes.push({ minX: -E - 1, maxX: E + 1, minZ: -E - 1, maxZ: -E, h: 1 })

  const stops: Stop[] = stopDefs.map((s, i) => ({ ...s, tower: towers[i] }))

  // Six districts, one per skill zone: thirds across x, halves across z.
  const districts: District[] = portfolio.skills.slice(0, 6).map((z, i) => {
    const cx = i % 3
    const cz = Math.floor(i / 3)
    const third = (HALF * 2) / 3
    return {
      id: z.id,
      name: z.name,
      color: z.color,
      skills: z.technologies.slice(0, 4).map((t) => t.name),
      minX: -HALF + cx * third,
      maxX: -HALF + (cx + 1) * third,
      minZ: -HALF + cz * HALF,
      maxZ: -HALF + (cz + 1) * HALF,
    }
  })

  // Rooftop screens with the rider's photo, angled at the loop corners.
  const billboards: Billboard[] = []
  for (const [bx, bz] of [
    [1, 1],
    [5, 1],
    [5, 5],
    [1, 5],
  ] as const) {
    const c = blockCenter(bx, bz)
    const roof = buildings
      .filter((b) => Math.abs(b.x - c.x) < PITCH / 2 && Math.abs(b.z - c.z) < PITCH / 2)
      .sort((a, b) => b.w * b.d - a.w * a.d)[0]
    const y = (roof?.h ?? 30) + 13
    const ry = Math.atan2(-c.x, -c.z) // face the city centre
    billboards.push({ x: roof?.x ?? c.x, y, z: roof?.z ?? c.z, ry, w: 18, h: 24 })
  }
  void rand

  return {
    buildings,
    boxes,
    stops,
    districts,
    billboards,
    plaza: { x: plazaC.x, z: plazaC.z, r: 27 },
    // In front of the plaza, kerb-side lane, heading out towards the loop.
    spawn: { x: LINES[3] - RIDE_LANE, z: plazaC.z + 6, heading: Math.PI },
  }
}

/** Collision grid: boxes bucketed per block for quick lookups. */
export function buildGrid(boxes: Box[]) {
  const cell = PITCH
  const grid = new Map<string, Box[]>()
  for (const b of boxes) {
    const x0 = Math.floor(b.minX / cell)
    const x1 = Math.floor(b.maxX / cell)
    const z0 = Math.floor(b.minZ / cell)
    const z1 = Math.floor(b.maxZ / cell)
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++) {
        const k = `${x},${z}`
        const list = grid.get(k)
        if (list) list.push(b)
        else grid.set(k, [b])
      }
  }
  return {
    near(x: number, z: number, out: Box[]) {
      out.length = 0
      const cx = Math.floor(x / cell)
      const cz = Math.floor(z / cell)
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const list = grid.get(`${cx + i},${cz + j}`)
          if (list) for (const b of list) if (!out.includes(b)) out.push(b)
        }
      return out
    },
  }
}

export function districtAt(w: World, x: number, z: number) {
  return w.districts.find((d) => x >= d.minX && x < d.maxX && z >= d.minZ && z < d.maxZ) ?? null
}
