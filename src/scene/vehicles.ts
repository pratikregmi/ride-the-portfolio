/**
 * Road vehicles, built in code at real size in metres: a taxi, a sedan, an SUV,
 * a microbus and a city bus. No maker's names or badges.
 *
 * Each type is one mesh, so a whole fleet of it is one draw call. The bodies are
 * smooth hulls. Windows, seams, grilles and lamps are drawn once per type on
 * a plan of its side, front and rear (`plan`), which the shader lays over the hull;
 * the wheel arches are cut out by the shader, with real wheels behind them.
 *
 * Vehicle space: +z forward, +y up, the ground at y = 0, the middle at z = 0.
 */
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { faceSomewhere } from './normals'

export type VehicleKind = 'taxi' | 'sedan' | 'suv' | 'micro' | 'bus'

type Pt = [number, number]

/** A smooth curve through points that never swings past them. */
function curve(pts: Pt[]) {
  const n = pts.length
  const d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]))
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return (x: number) => {
    if (x <= pts[0][0]) return pts[0][1]
    if (x >= pts[n - 1][0]) return pts[n - 1][1]
    let i = 0
    while (x > pts[i + 1][0]) i++
    const h = pts[i + 1][0] - pts[i][0]
    const t = (x - pts[i][0]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1]
  }
}

interface Hull {
  from: number
  to: number
  low: (z: number) => number
  top: (z: number) => number
  /** Half width. */
  wide: (z: number) => number
  /** 2 is an ellipse, higher is squarer. */
  square: number
  /** How far the sides lean in towards the top. */
  lean: number
  /** Length over which the front and rear close, seen from above and from the side. */
  round: number
  lip: number
}

export interface Spec {
  kind: VehicleKind
  long: number
  /** Half width. */
  half: number
  tall: number
  /** Axles, and the wheels on them. */
  front: number
  rear: number
  wheel: number
  arch: number
  hull: Hull
  cabin: Hull | null
  /** What you can stand on: from, to and height along the vehicle. */
  decks: [number, number, number][]
  seats: 'dark' | 'lit'
}

const flat = (v: number) => () => v

export const SPECS: Record<VehicleKind, Spec> = {
  // The small white hatchback every Kathmandu street is full of.
  taxi: {
    kind: 'taxi', long: 3.52, half: 0.75, tall: 1.46, front: 1.12, rear: -1.12, wheel: 0.275, arch: 0.33,
    hull: { from: -1.76, to: 1.76, low: curve([[-1.76, 0.3], [-1.3, 0.2], [1.3, 0.2], [1.76, 0.26]]), top: curve([[-1.76, 0.86], [-1.5, 0.93], [0.55, 0.93], [1.2, 0.86], [1.76, 0.7]]), wide: curve([[-1.76, 0.71], [-0.8, 0.75], [0.8, 0.75], [1.76, 0.69]]), square: 5.5, lean: 0.1, round: 0.3, lip: 0.12 },
    cabin: { from: -1.7, to: 0.98, low: flat(0.6), top: curve([[-1.7, 0.92], [-1.42, 1.34], [-1.1, 1.43], [-0.3, 1.46], [0.12, 1.42], [0.28, 1.35], [0.98, 0.88]]), wide: curve([[-1.7, 0.69], [-1, 0.715], [0.4, 0.715], [0.98, 0.67]]), square: 6.5, lean: 0.15, round: 0.05, lip: 0.03 },
    decks: [[-1.7, 0.35, 1.45], [0.35, 1.76, 0.9]], seats: 'dark',
  },
  sedan: {
    kind: 'sedan', long: 4.5, half: 0.89, tall: 1.44, front: 1.38, rear: -1.34, wheel: 0.325, arch: 0.385,
    hull: { from: -2.25, to: 2.25, low: curve([[-2.25, 0.36], [-1.8, 0.2], [1.8, 0.18], [2.25, 0.25]]), top: curve([[-2.25, 0.93], [-1.95, 1.0], [-1.3, 1.0], [0.8, 0.95], [1.6, 0.85], [2.25, 0.66]]), wide: curve([[-2.25, 0.8], [-1.2, 0.89], [1.2, 0.89], [2.25, 0.79]]), square: 5, lean: 0.12, round: 0.42, lip: 0.13 },
    cabin: { from: -1.85, to: 1.12, low: flat(0.62), top: curve([[-1.85, 0.97], [-1.15, 1.35], [-0.55, 1.43], [0.0, 1.41], [0.2, 1.36], [1.12, 0.91]]), wide: curve([[-1.85, 0.74], [-0.9, 0.81], [0.4, 0.82], [1.12, 0.76]]), square: 6, lean: 0.2, round: 0.05, lip: 0.03 },
    decks: [[-1.35, 0.3, 1.43], [0.3, 2.25, 0.93], [-2.25, -1.35, 1.0]], seats: 'dark',
  },
  suv: {
    kind: 'suv', long: 4.45, half: 0.93, tall: 1.72, front: 1.36, rear: -1.32, wheel: 0.37, arch: 0.44,
    hull: { from: -2.22, to: 2.22, low: curve([[-2.22, 0.42], [-1.8, 0.28], [1.8, 0.27], [2.22, 0.36]]), top: curve([[-2.22, 1.02], [-1.9, 1.08], [0.85, 1.08], [1.7, 1.0], [2.22, 0.86]]), wide: curve([[-2.22, 0.86], [-1.2, 0.93], [1.2, 0.93], [2.22, 0.85]]), square: 6, lean: 0.1, round: 0.34, lip: 0.12 },
    cabin: { from: -2.12, to: 1.06, low: flat(0.74), top: curve([[-2.12, 1.06], [-1.96, 1.56], [-1.6, 1.69], [-0.5, 1.72], [0.05, 1.68], [0.25, 1.6], [1.06, 1.04]]), wide: curve([[-2.12, 0.84], [-1, 0.875], [0.4, 0.875], [1.06, 0.82]]), square: 7.5, lean: 0.13, round: 0.05, lip: 0.03 },
    decks: [[-2.0, 0.35, 1.7], [0.35, 2.22, 1.05]], seats: 'dark',
  },
  micro: {
    kind: 'micro', long: 4.9, half: 0.86, tall: 2.06, front: 1.55, rear: -1.35, wheel: 0.325, arch: 0.385,
    hull: { from: -2.45, to: 2.45, low: curve([[-2.45, 0.36], [-2.1, 0.24], [2.0, 0.22], [2.45, 0.28]]), top: curve([[-2.45, 1.9], [-2.2, 2.02], [-1, 2.06], [0.9, 2.04], [1.35, 1.92], [2.05, 1.18], [2.45, 0.92]]), wide: curve([[-2.45, 0.82], [-1.5, 0.86], [1.5, 0.86], [2.45, 0.78]]), square: 7, lean: 0.12, round: 0.24, lip: 0.12 },
    cabin: null, decks: [[-2.4, 1.2, 2.05], [1.2, 1.8, 1.5], [1.8, 2.45, 1.05]], seats: 'lit',
  },
  bus: {
    kind: 'bus', long: 8.4, half: 1.17, tall: 2.98, front: 2.55, rear: -2.2, wheel: 0.46, arch: 0.55,
    hull: { from: -4.2, to: 4.2, low: curve([[-4.2, 0.45], [-3.7, 0.34], [3.7, 0.32], [4.2, 0.38]]), top: curve([[-4.2, 2.86], [-3.8, 2.98], [3.6, 2.98], [4.2, 2.84]]), wide: curve([[-4.2, 1.15], [-3, 1.17], [3, 1.17], [4.2, 1.12]]), square: 11, lean: 0.045, round: 0.2, lip: 0.14 },
    cabin: null, decks: [[-4.2, 4.2, 2.98]], seats: 'lit',
  },
}

// ----------------------------------------------------------------- geometry

/** What a vertex belongs to. The hull reads the plan; the rest is plain, or a lit sign. */
const HULL = 0
const PLAIN = 1
const SIGN = 2

interface Look {
  part?: number
  color?: [number, number, number]
  /** 1 uses the vehicle's own paint. */
  paint?: number
  rough?: number
  metal?: number
  /** Turns with this axle: its height, its place along the vehicle, and whether it steers. */
  hub?: [number, number, boolean]
}

function finish(g: THREE.BufferGeometry, l: Look) {
  const out = g.index ? g.toNonIndexed() : g
  if (out !== g) g.dispose()
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k)
  const n = out.attributes.position.count
  const fill = (size: number, v: number[]) => {
    const a = new Float32Array(n * size)
    for (let i = 0; i < n; i++) a.set(v, i * size)
    return new THREE.BufferAttribute(a, size)
  }
  out.setAttribute('aTone', fill(4, [...(l.color ?? [1, 1, 1]), l.paint ?? 0]))
  out.setAttribute('aPart', fill(3, [l.part ?? PLAIN, l.rough ?? 0.6, l.metal ?? 0]))
  out.setAttribute('aHub', fill(3, l.hub ? [l.hub[0], l.hub[1], l.hub[2] ? 2 : 1] : [0, 0, 0]))
  return out
}

function hull(h: Hull, nz: number, nv: number) {
  const ends = 9
  const stations: number[] = []
  for (let i = 0; i < ends; i++) stations.push(h.from + h.round * (1 - Math.cos((i / ends) * Math.PI * 0.5)))
  for (let i = 0; i <= nz; i++) stations.push(h.from + h.round + ((h.to - h.from - 2 * h.round) * i) / nz)
  for (let i = ends - 1; i >= 0; i--) stations.push(h.to - h.round * (1 - Math.cos((i / ends) * Math.PI * 0.5)))
  const g = new THREE.PlaneGeometry(1, 1, nv, stations.length - 1)
  const p = g.attributes.position as THREE.BufferAttribute
  const close = (d: number, r: number, n: number) => (d >= r ? 1 : (1 - (1 - d / r) ** n) ** (1 / n))
  stations.forEach((z, i) => {
    const d = Math.min(z - h.from, h.to - z)
    const cx = close(d, h.round, 2.6)
    const cy = close(d, h.lip, 2.2)
    const low = h.low(z)
    const top = h.top(z)
    const mid = low + (top - low) * 0.45
    for (let j = 0; j <= nv; j++) {
      const a = (j / nv) * Math.PI * 2 - Math.PI / 2
      const c = Math.cos(a)
      const s = Math.sin(a)
      const px = Math.sign(c) * Math.abs(c) ** (2 / h.square)
      const py = Math.sign(s) * Math.abs(s) ** (2 / h.square)
      const y = mid + (py > 0 ? (top - mid) * py : (mid - low) * py) * cy
      // The sides lean in from the middle up, and tuck under a little at the sill.
      const up = Math.max(0, (y - mid) / (top - mid))
      const down = Math.max(0, (mid - y) / (mid - low))
      p.setXYZ(i * (nv + 1) + j, px * h.wide(z) * cx * (1 - h.lean * up ** 1.4 - 0.05 * down * down), y, z)
    }
  })
  g.computeVertexNormals()
  // The two edges of the sheet meet under the vehicle.
  const n = g.attributes.normal as THREE.BufferAttribute
  // Face outwards.
  let out = 0
  for (let i = 0; i < n.count; i++) out += n.getX(i) * p.getX(i)
  if (out < 0) {
    const idx = g.index!
    for (let i = 0; i < idx.count; i += 3) {
      const t = idx.getX(i + 1)
      idx.setX(i + 1, idx.getX(i + 2))
      idx.setX(i + 2, t)
    }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  }
  return finish(g, { part: HULL, paint: 1 })
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, l: Look, rx = 0, rz = 0) =>
  finish(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z), l)

const DARK: Look = { color: [0.012, 0.013, 0.015], rough: 0.75 }
const CHROME: Look = { color: [0.62, 0.64, 0.67], rough: 0.22, metal: 1 }

function wheels(s: Spec, detail: number) {
  const out: THREE.BufferGeometry[] = []
  const width = s.kind === 'bus' ? 0.27 : 0.2
  const seg = detail > 0.6 ? 28 : 16
  for (const side of [1, -1])
    for (const z of [s.front, s.rear]) {
      const hub: [number, number, boolean] = [s.wheel, z, z === s.front]
      const x = side * (s.half - 0.035)
      const put = (g: THREE.BufferGeometry, l: Look) => out.push(finish(g.rotateY(side > 0 ? 0 : Math.PI).translate(x, s.wheel, z), { ...l, hub }))
      const R = s.wheel
      const rim = R * (s.kind === 'bus' ? 0.58 : 0.66)
      // Tyre, from the inner wall over the tread to the rim.
      const tyre = new THREE.LatheGeometry([[R * 0.5, -width], [R * 0.93, -width], [R, -width * 0.86], [R, -width * 0.12], [R * 0.95, -0.004], [R * 0.84, 0.004], [rim, -0.006]].map(([r, h]) => new THREE.Vector2(r, h)), seg)
      put(tyre.rotateZ(-Math.PI / 2), { color: [0.014, 0.014, 0.016], rough: 0.92 })
      const lip = new THREE.LatheGeometry([[rim, -0.004], [rim * 0.93, 0.002], [rim * 0.9, -0.03], [rim * 0.88, -0.07]].map(([r, h]) => new THREE.Vector2(r, h)), seg)
      const metal: Look = s.kind === 'bus' ? { color: [0.4, 0.41, 0.42], rough: 0.5, metal: 0.6 } : { color: [0.55, 0.57, 0.6], rough: 0.3, metal: 0.9 }
      put(lip.rotateZ(-Math.PI / 2), metal)
      put(new THREE.CircleGeometry(rim * 0.92, seg).rotateY(Math.PI / 2).translate(-0.06, 0, 0), s.kind === 'bus' ? metal : { color: [0.02, 0.02, 0.022], rough: 0.7, metal: 0.4 })
      if (s.kind === 'bus') {
        put(new THREE.CylinderGeometry(rim * 0.36, rim * 0.42, 0.07, 14).rotateZ(-Math.PI / 2).translate(-0.02, 0, 0), metal)
        for (let i = 0; i < 8; i++) put(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6).rotateZ(-Math.PI / 2).translate(-0.045, Math.sin((i / 8) * 6.283) * rim * 0.62, Math.cos((i / 8) * 6.283) * rim * 0.62), CHROME)
      } else {
        // Five spokes, each a pair of thin blades. The taxi has plain steel covers with more of them.
        const n = s.kind === 'taxi' ? 9 : 5
        for (let i = 0; i < n; i++)
          for (const o of n === 5 ? [-0.13, 0.13] : [0]) {
            const g = new THREE.BoxGeometry(0.02, rim * 0.84, rim * (n === 5 ? 0.12 : 0.17)).translate(-0.018, rim * 0.5, 0).rotateX((i / n) * Math.PI * 2 + o)
            put(g, metal)
          }
        put(new THREE.CylinderGeometry(rim * 0.2, rim * 0.24, 0.03, 12).rotateZ(-Math.PI / 2).translate(-0.008, 0, 0), metal)
      }
    }
  return out
}

function geometry(s: Spec, detail: number) {
  const nz = Math.round((s.kind === 'bus' ? 14 : 34) * detail)
  const nv = Math.round(48 * detail)
  const parts = [hull(s.hull, nz, nv)]
  if (s.cabin) parts.push(hull(s.cabin, Math.round(30 * detail), nv))
  parts.push(...wheels(s, detail))
  const L = s.long / 2
  const W = s.half
  // Dark insides behind the wheels, so the arches have depth.
  const roof = s.wheel + s.arch + 0.03
  parts.push(box((W - 0.26) * 2, roof - 0.3, s.long * 0.86, 0, (roof + 0.3) / 2, 0, { color: [0.004, 0.004, 0.005], rough: 1 }))
  // Number plates: private vehicles carry red ones here, public ones black.
  const plate: Look = s.kind === 'sedan' || s.kind === 'suv' ? { color: [0.42, 0.012, 0.02], rough: 0.4 } : { color: [0.02, 0.02, 0.022], rough: 0.4 }
  const py = s.kind === 'bus' ? 0.62 : s.hull.low(L) + 0.2
  for (const e of [1, -1]) {
    parts.push(box(0.46, 0.13, 0.02, 0, e > 0 ? py : py + (s.kind === 'bus' ? 0 : 0.14), e * (L + 0.008), plate))
    parts.push(box(0.34, 0.035, 0.022, 0, (e > 0 ? py : py + (s.kind === 'bus' ? 0 : 0.14)) + 0.02, e * (L + 0.009), { color: [0.8, 0.8, 0.8], rough: 0.5 }))
  }
  if (s.kind !== 'bus') {
    // Door mirrors.
    const mz = s.kind === 'micro' ? 1.72 : s.cabin!.to - 0.33
    const my = s.kind === 'micro' ? 1.28 : s.hull.top(mz) + 0.09
    for (const side of [1, -1]) {
      const g = new THREE.SphereGeometry(0.1, 12, 8).scale(1.15, 0.72, 0.62).translate(side * (W + 0.06), my, mz)
      parts.push(finish(g, { paint: s.kind === 'micro' ? 0 : 1, color: s.kind === 'micro' ? [0.02, 0.02, 0.022] : [1, 1, 1], rough: 0.35 }))
      parts.push(box(0.12, 0.03, 0.05, side * (W - 0.03), my - 0.03, mz + 0.02, DARK))
    }
    // Exhaust.
    parts.push(finish(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 10).rotateX(Math.PI / 2).translate(-W * 0.55, s.hull.low(-L) - 0.02, -L + 0.06), CHROME))
  }
  if (s.kind === 'taxi') {
    parts.push(box(0.5, 0.035, 0.2, 0, 1.475, -0.42, DARK))
    parts.push(box(0.46, 0.15, 0.16, 0, 1.56, -0.42, { part: SIGN, color: [1, 0.72, 0.16] }))
  }
  if (s.kind === 'sedan') {
    parts.push(finish(new THREE.ConeGeometry(0.05, 0.13, 8).scale(0.45, 1, 1.5).translate(0, 1.47, -0.95), { paint: 1, rough: 0.3 }))
  }
  if (s.kind === 'suv') {
    for (const side of [1, -1]) {
      parts.push(finish(new THREE.CylinderGeometry(0.016, 0.016, 1.6, 8).rotateX(Math.PI / 2).translate(side * 0.66, 1.755, -0.85), CHROME))
      for (const z of [-1.6, -0.85, -0.1]) parts.push(box(0.03, 0.1, 0.07, side * 0.66, 1.705, z, DARK))
    }
    // The spoiler over the rear window.
    parts.push(box(1.3, 0.035, 0.24, 0, 1.655, -1.9, { paint: 1, rough: 0.3 }, 0.12))
  }
  if (s.kind === 'micro') {
    // Bags travel on the roof.
    for (const side of [1, -1]) parts.push(finish(new THREE.CylinderGeometry(0.016, 0.016, 2.3, 8).rotateX(Math.PI / 2).translate(side * 0.6, 2.2, -0.85), CHROME))
    for (const z of [-1.95, -1.4, -0.85, -0.3, 0.25]) {
      parts.push(finish(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 6).rotateZ(Math.PI / 2).translate(0, 2.2, z), CHROME))
      for (const side of [1, -1]) parts.push(finish(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6).translate(side * 0.6, 2.11, z), CHROME))
    }
    parts.push(box(0.7, 0.26, 0.5, 0.12, 2.28, -1.5, { color: [0.05, 0.1, 0.16], rough: 0.9 }))
    parts.push(box(0.5, 0.2, 0.62, -0.26, 2.25, -0.62, { color: [0.16, 0.06, 0.03], rough: 0.9 }))
  }
  if (s.kind === 'bus') {
    // Mirrors on arms, the cooling unit on the roof, bumpers.
    for (const side of [1, -1]) {
      parts.push(box(0.2, 0.03, 0.03, side * 1.22, 2.42, 4.2, DARK))
      parts.push(box(0.12, 0.4, 0.14, side * 1.33, 2.2, 4.22, DARK))
    }
    parts.push(box(1.5, 0.08, 2.2, 0, 2.97, -0.7, { color: [0.5, 0.52, 0.54], rough: 0.6 }))
    for (let i = 0; i < 6; i++) parts.push(box(1.36, 0.012, 0.05, 0, 3.012, -1.6 + i * 0.36, DARK))
    for (const e of [1, -1]) parts.push(box(2.16, 0.24, 0.1, 0, 0.44, e * 4.19, DARK))
  }
  const loose = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  // Triangles share their corners, so each is worked out once.
  const g = mergeVertices(loose, 1e-5)
  loose.dispose()
  faceSomewhere(g.attributes.normal.array as Float32Array, g.index!.array)
  g.computeBoundingSphere()
  return g
}

// --------------------------------------------------------------------- plan

/**
 * The drawing laid over the hull. The upper half is the side, the lower half the
 * front (left) and the rear (right). Red is glass, green is dark trim, blue is a lamp.
 */
function plan(s: Spec, size: number, board: string) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, size, size)
  // Each colour is its own layer, added to the others.
  g.globalCompositeOperation = 'lighter'
  const half = size / 2
  const tall = s.tall + 0.1
  const L = s.long
  const W = s.half * 2 + 0.1
  const GLASS = '#f00'
  const TRIM = '#0f0'
  const LAMP = '#00f'

  const panel = (x0: number, y0: number, w: number, h: number, px: (a: number) => number, draw: (t: Pen) => void) => {
    g.save()
    g.beginPath()
    g.rect(x0, y0, w, h)
    g.clip()
    const X = (a: number) => x0 + px(a) * w
    const Y = (b: number) => y0 + h - (b / tall) * h
    const kx = Math.abs(X(1) - X(0))
    const pen: Pen = {
      shape(color, pts, r = 0.03) {
        const k = Math.max(0.5, r * kx)
        g.fillStyle = g.strokeStyle = color
        g.lineJoin = 'round'
        // Inset by the corner radius, then stroked back out: round corners on any outline.
        g.beginPath()
        pts.forEach(([a, b], i) => (i ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b))))
        g.closePath()
        g.globalCompositeOperation = 'source-over'
        const layer = document.createElement('canvas')
        layer.width = layer.height = size
        const q = layer.getContext('2d')!
        q.fillStyle = q.strokeStyle = color
        q.lineJoin = 'round'
        q.lineWidth = k * 2
        q.beginPath()
        pts.forEach(([a, b], i) => (i ? q.lineTo(X(a), Y(b)) : q.moveTo(X(a), Y(b))))
        q.closePath()
        q.fill()
        q.stroke()
        g.globalCompositeOperation = 'lighter'
        g.drawImage(layer, 0, 0)
      },
      line(color, pts, w, close = false) {
        g.strokeStyle = color
        g.lineWidth = Math.max(1, w * kx)
        g.lineJoin = g.lineCap = 'round'
        g.beginPath()
        pts.forEach(([a, b], i) => (i ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b))))
        if (close) g.closePath()
        g.stroke()
      },
      text(color, str, a, b, high, wide) {
        g.fillStyle = color
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        const ky = h / tall
        g.save()
        g.translate(X(a), Y(b))
        g.scale(kx / ky, 1)
        g.font = `700 ${high * ky}px "Inter Variable", "Inter", system-ui, sans-serif`
        g.fillText(str, 0, 0, wide * ky)
        g.restore()
      },
    }
    draw(pen)
    g.restore()
  }

  const side = (draw: (t: Pen) => void) => panel(0, 0, size, half, (z) => z / L + 0.5, draw)
  const front = (draw: (t: Pen) => void) => panel(0, half, half, half, (x) => x / W + 0.5, draw)
  const rear = (draw: (t: Pen) => void) => panel(half, half, half, half, (x) => x / W + 0.5, draw)
  const both = (t: Pen, color: string, pts: Pt[], r?: number) => {
    t.shape(color, pts, r)
    t.shape(color, pts.map(([a, b]) => [-a, b] as Pt), r)
  }
  const rect = (a0: number, b0: number, a1: number, b1: number): Pt[] => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]

  if (s.cabin) {
    const cab = s.cabin
    const roof = (z: number, d: number) => cab.top(z) - d
    /** A side window between two pillars, following the roof line. */
    const pane = (t: Pen, z0: number, z1: number, belt: number, d = 0.11) => {
      const pts: Pt[] = [[z0 + 0.03, belt], [z1 - 0.03, belt]]
      const n = 14
      for (let i = 0; i <= n; i++) {
        const z = z1 - 0.03 + ((z0 - z1 + 0.06) * i) / n
        const y = roof(z, d)
        if (y > belt + 0.02) pts.push([z, y])
      }
      t.shape(GLASS, pts, 0.025)
    }
    const seams = (t: Pen, z0: number, z1: number, belt: number, sill: number) => {
      t.line(TRIM, [[z1, roof(z1, 0.06)], [z1, belt - 0.05], [z1 + 0.02, 0.62], [z1 - 0.05, sill], [z0 + 0.05, sill], [z0, 0.62], [z0, roof(z0, 0.06)]], 0.011)
      // Handle.
      t.shape(TRIM, rect(z0 + 0.1, belt - 0.11, z0 + 0.25, belt - 0.08), 0.012)
    }
    side((t) => {
      if (s.kind === 'taxi') {
        const b = 0.95
        pane(t, -0.42, 0.68, b)
        pane(t, -1.38, -0.5, b)
        seams(t, -0.46, 0.66, b, 0.32)
        t.line(TRIM, [[-1.0, 1.36], [-1.0, 0.95]], 0.012)
        t.shape(TRIM, rect(-1.3, 0.2, 1.3, 0.27), 0.01)
        t.line(TRIM, [[-1.7, 0.52], [1.7, 0.5]], 0.03)
        // Lamps that wrap round the corners.
        t.shape(LAMP, [[1.56, 0.6], [1.76, 0.6], [1.76, 0.74], [1.58, 0.73]], 0.01)
        t.shape(LAMP, rect(-1.76, 0.6, -1.66, 0.88), 0.01)
      } else if (s.kind === 'sedan') {
        const b = 1.0
        pane(t, -0.22, 0.78, b)
        pane(t, -1.12, -0.3, b)
        pane(t, -1.42, -1.18, b)
        seams(t, -0.26, 0.78, b, 0.3)
        seams(t, -1.16, -0.26, b, 0.3)
        t.line(TRIM, [[1.02, 0.9], [1.05, 0.62], [1.04, 0.45]], 0.01)
        t.shape(TRIM, rect(-1.0, 0.18, 1.0, 0.235), 0.01)
        t.shape(LAMP, [[1.86, 0.68], [2.25, 0.62], [2.25, 0.72], [1.9, 0.785]], 0.012)
        t.shape(LAMP, [[-2.25, 0.74], [-1.95, 0.8], [-1.92, 0.9], [-2.25, 0.88]], 0.012)
      } else {
        const b = 1.14
        pane(t, -0.28, 0.72, b, 0.12)
        pane(t, -1.18, -0.36, b, 0.12)
        pane(t, -1.86, -1.26, b, 0.13)
        seams(t, -0.32, 0.72, b, 0.4)
        seams(t, -1.22, -0.32, b, 0.4)
        // Black cladding along the sill and round the arches.
        t.shape(TRIM, rect(-2.2, 0.2, 2.2, 0.38), 0.02)
        for (const z of [s.front, s.rear]) t.shape(TRIM, Array.from({ length: 19 }, (_, i) => [z + Math.cos((i / 18) * Math.PI) * (s.arch + 0.06), s.wheel + Math.sin((i / 18) * Math.PI) * (s.arch + 0.06)] as Pt), 0.01)
        t.shape(LAMP, [[1.86, 0.8], [2.22, 0.76], [2.22, 0.88], [1.9, 0.92]], 0.012)
        t.shape(LAMP, rect(-2.22, 0.82, -2.04, 1.04), 0.012)
      }
    })
    const wide = (y: number, z: number, h: Hull) => h.wide(z) * (1 - h.lean * Math.max(0, (y - h.top(z) * 0.6) / (h.top(z) * 0.4)))
    const top = s.tall - 0.1
    const base = s.kind === 'taxi' ? 0.95 : s.kind === 'sedan' ? 0.99 : 1.12
    front((t) => {
      const lo = wide(base, 0.6, cab) - 0.1
      const hi = lo - (s.kind === 'suv' ? 0.12 : 0.15)
      t.shape(GLASS, [[-lo, base], [lo, base], [hi, top], [-hi, top]], 0.03)
      t.line(TRIM, [[-lo * 0.85, base - 0.02], [lo * 0.85, base - 0.02]], 0.03)
      if (s.kind === 'taxi') {
        both(t, LAMP, rect(0.44, 0.58, 0.68, 0.72), 0.03)
        t.shape(TRIM, rect(-0.34, 0.59, 0.34, 0.7), 0.02)
        t.shape(TRIM, rect(-0.5, 0.28, 0.5, 0.36), 0.03)
      } else if (s.kind === 'sedan') {
        both(t, LAMP, [[0.5, 0.6], [0.82, 0.63], [0.84, 0.73], [0.54, 0.68]], 0.014)
        t.shape(TRIM, [[-0.44, 0.52], [0.44, 0.52], [0.48, 0.68], [-0.48, 0.68]], 0.03)
        t.shape(TRIM, [[-0.62, 0.24], [0.62, 0.24], [0.55, 0.36], [-0.55, 0.36]], 0.03)
      } else {
        both(t, LAMP, [[0.52, 0.78], [0.88, 0.8], [0.88, 0.9], [0.56, 0.88]], 0.014)
        t.shape(TRIM, [[-0.48, 0.62], [0.48, 0.62], [0.52, 0.88], [-0.52, 0.88]], 0.03)
        t.shape(TRIM, rect(-0.9, 0.3, 0.9, 0.5), 0.03)
      }
    })
    rear((t) => {
      const lo = wide(base, -1.5, cab) - 0.13
      t.shape(GLASS, [[-lo, base + 0.04], [lo, base + 0.04], [lo - 0.13, top], [-lo + 0.13, top]], 0.035)
      if (s.kind === 'taxi') {
        both(t, LAMP, rect(0.54, 0.6, 0.68, 0.88), 0.02)
        t.shape(TRIM, rect(-0.7, 0.36, 0.7, 0.44), 0.02)
      } else if (s.kind === 'sedan') {
        both(t, LAMP, [[0.42, 0.78], [0.86, 0.74], [0.86, 0.88], [0.46, 0.87]], 0.014)
        t.line(LAMP, [[-0.45, 0.83], [0.45, 0.83]], 0.014)
        t.shape(TRIM, rect(-0.7, 0.3, 0.7, 0.42), 0.03)
      } else {
        both(t, LAMP, rect(0.66, 0.8, 0.88, 1.03), 0.02)
        t.shape(TRIM, rect(-0.9, 0.36, 0.9, 0.56), 0.03)
      }
    })
  } else if (s.kind === 'micro') {
    side((t) => {
      const b = 1.2
      const y = 1.78
      t.shape(GLASS, [[0.98, b], [1.84, b], [1.42, 1.66], [1.28, y], [0.98, y]], 0.03)
      t.shape(GLASS, rect(-0.12, b, 0.82, y), 0.03)
      t.shape(GLASS, rect(-1.14, b, -0.26, y), 0.03)
      t.shape(GLASS, rect(-2.18, b, -1.28, y), 0.03)
      t.line(TRIM, [[0.9, 1.88], [0.9, 0.34], [-0.19, 0.34], [-0.19, 1.88]], 0.012)
      t.line(TRIM, [[1.98, 1.15], [1.96, 0.7]], 0.012)
      // The rail of the sliding door.
      t.line(TRIM, [[-1.9, 1.06], [-0.19, 1.06]], 0.022)
      t.shape(TRIM, rect(0.68, 0.98, 0.82, 1.01), 0.012)
      t.shape(LAMP, [[2.2, 0.74], [2.45, 0.7], [2.45, 0.88], [2.24, 0.92]], 0.012)
      t.shape(LAMP, rect(-2.45, 0.86, -2.36, 1.3), 0.012)
    })
    front((t) => {
      t.shape(GLASS, [[-0.72, 1.18], [0.72, 1.18], [0.62, 1.86], [-0.62, 1.86]], 0.04)
      both(t, LAMP, [[0.48, 0.72], [0.8, 0.74], [0.8, 0.9], [0.52, 0.86]], 0.02)
      t.shape(TRIM, rect(-0.42, 0.72, 0.42, 0.84), 0.02)
      t.shape(TRIM, rect(-0.6, 0.3, 0.6, 0.42), 0.03)
    })
    rear((t) => {
      t.shape(GLASS, [[-0.66, 1.2], [0.66, 1.2], [0.6, 1.8], [-0.6, 1.8]], 0.04)
      both(t, LAMP, rect(0.7, 0.86, 0.8, 1.3), 0.016)
      t.line(TRIM, [[-0.72, 1.9], [-0.74, 0.5], [0.74, 0.5], [0.72, 1.9]], 0.012)
    })
  } else {
    side((t) => {
      const b = 1.32
      const y = 2.42
      const panes: Pt[] = [[-3.9, -2.95], [-2.83, -1.78], [-1.66, -0.61], [-0.49, 0.56], [0.68, 1.73], [2.95, 3.95]]
      for (const [a, z] of panes) {
        t.shape(GLASS, rect(a, b, z, y), 0.05)
        t.line(TRIM, [[a, 2.12], [z, 2.12]], 0.02)
      }
      // The door, glass down to the step.
      t.shape(GLASS, rect(1.9, 0.55, 2.3, y), 0.04)
      t.shape(GLASS, rect(2.42, 0.55, 2.82, y), 0.04)
      t.line(TRIM, [[1.84, 0.46], [1.84, 2.5], [2.88, 2.5], [2.88, 0.46]], 0.016)
      t.line(TRIM, [[-4.1, 1.18], [1.78, 1.18]], 0.03)
      t.shape(TRIM, rect(-4.2, 0.3, 4.2, 0.44), 0.01)
      for (const z of [-3.6, -0.9, 0.6]) t.line(TRIM, [[z, 0.5], [z, 0.95], [z + 1, 0.95], [z + 1, 0.5]], 0.012)
      t.shape(LAMP, rect(4.08, 0.72, 4.2, 0.9), 0.01)
      t.shape(LAMP, rect(-4.2, 0.8, -4.12, 1.2), 0.01)
    })
    front((t) => {
      t.shape(GLASS, [[-1.02, 1.2], [1.02, 1.2], [0.98, 2.34], [-0.98, 2.34]], 0.05)
      t.line(TRIM, [[0, 1.16], [0, 2.38]], 0.02)
      t.shape(TRIM, rect(-0.98, 2.46, 0.98, 2.76), 0.03)
      t.text('#00f', board, 0, 2.61, 0.22, 1.8)
      both(t, LAMP, rect(0.72, 0.7, 1.04, 0.88), 0.04)
      t.shape(TRIM, rect(-0.6, 0.72, 0.6, 0.88), 0.02)
    })
    rear((t) => {
      t.shape(GLASS, rect(-0.9, 1.5, 0.9, 2.3), 0.05)
      both(t, LAMP, rect(0.98, 0.78, 1.08, 1.3), 0.02)
      for (let i = 0; i < 6; i++) t.line(TRIM, [[-0.7, 0.8 + i * 0.08], [0.7, 0.8 + i * 0.08]], 0.026)
    })
  }
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 8
  tex.generateMipmaps = true
  return tex
}
interface Pen {
  shape: (color: string, pts: Pt[], r?: number) => void
  line: (color: string, pts: Pt[], w: number, close?: boolean) => void
  text: (color: string, str: string, a: number, b: number, high: number, wide: number) => void
}

// ----------------------------------------------------------------- material

const VERTEX_HEAD = /* glsl */ `
attribute vec4 aTone;
attribute vec3 aPart;
attribute vec3 aHub;
attribute vec3 aPaint;
/** Wheel turn, steering, lights (1 braking, plus 2 indicating left), nose dive. */
attribute vec4 aState;
varying vec4 vTone;
varying vec3 vPart;
varying vec3 vPaint;
varying vec3 vAt;
varying vec3 vFace;
varying float vLights;
mat2 turnBy(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 asDriven(vec3 p, float point) {
  if (aHub.z > 0.5) {
    // A wheel: rolls about its axle, and the front ones steer about their own middle.
    vec2 q = p.yz - aHub.xy * point;
    p.yz = turnBy(aState.x) * q + aHub.xy * point;
    if (aHub.z > 1.5) {
      vec2 c = vec2(sign(position.x) * uHalf, aHub.y) * point;
      p.xz = turnBy(aState.y) * (p.xz - c) + c;
    }
  } else p.yz = turnBy(aState.w) * (p.yz - vec2(0.45, 0.0) * point) + vec2(0.45, 0.0) * point;
  return p;
}
`

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uPlan;
uniform vec4 uBody;
uniform vec4 uArch;
uniform float uLit;
uniform float uCrease;
uniform float uTime;
varying vec4 vTone;
varying vec3 vPart;
varying vec3 vPaint;
varying vec3 vAt;
varying vec3 vFace;
varying float vLights;
float vehicleRough = 0.5;
float vehicleMetal = 0.0;
float vehicleCoat = 0.0;
float vehicleCrease = 0.0;
vec3 vehicleGlow = vec3(0.0);
float cell(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`

/** Works out what this point of the vehicle is: paint, glass, trim or a lamp. */
const SURFACE = /* glsl */ `
{
  float part = vPart.x;
  vec3 n = normalize(vFace);
  float brake = step(0.5, mod(vLights, 2.0));
  float blink = step(1.5, vLights) * step(0.5, fract(uTime * 1.5));
  vec3 base = mix(vTone.rgb, vPaint, vTone.a);
  vehicleRough = vPart.y;
  vehicleMetal = vPart.z;
  vehicleCoat = vTone.a;
  if (part < 0.5) {
    // Wheel arches: cut right through the hull.
    vec2 toFront = vAt.yz - uArch.xy;
    vec2 toRear = vAt.yz - uArch.xz;
    float gap = min(length(toFront), length(toRear)) - uArch.w;
    if (gap < 0.0 && abs(vAt.x) > uBody.y * 0.55) discard;
    vec2 at;
    bool side = abs(n.x) > 0.6;
    bool ahead = n.z > 0.0;
    if (side) at = vec2(vAt.z / uBody.x + 0.5, 0.5 + 0.5 * vAt.y / uBody.z);
    else at = vec2((ahead ? 0.25 : 0.75) + 0.5 * vAt.x / (uBody.y * 2.0 + 0.1), 0.5 * vAt.y / uBody.z);
    vec3 plan = texture2D(uPlan, at).rgb;
    // The roof, bonnet and boot are plain paint.
    float plain = side ? 0.0 : smoothstep(0.955, 0.975, abs(n.y));
    plan *= 1.0 - plain;
    base = vPaint;
    vehicleRough = 0.32;
    vehicleMetal = 0.25;
    // Road dirt and shade gather low down.
    float low = smoothstep(0.62, 0.12, vAt.y / min(uBody.z, 1.6));
    base = mix(base, vec3(0.03, 0.027, 0.024), low * 0.45);
    // A rolled lip round each arch.
    base *= mix(0.35, 1.0, smoothstep(0.0, 0.035, gap));
    float trim = max(smoothstep(0.35, 0.65, plan.g), smoothstep(-0.45, -0.7, n.y));
    base = mix(base, vec3(0.012), trim);
    // The pressed line along the doors: its upper edge catches the light.
    float fold = vAt.y - uCrease - vAt.z * 0.02;
    if (side) vehicleCrease = sign(fold) * exp(-abs(fold) * 26.0) * (1.0 - trim) * (1.0 - plan.r);
    vehicleRough = mix(vehicleRough, 0.7, trim);
    vehicleCoat = 1.0 - trim;
    float glass = smoothstep(0.35, 0.65, plan.r);
    if (glass > 0.0) {
      vec3 pane = vec3(0.008, 0.011, 0.014);
      base = mix(base, pane, glass);
      vehicleRough = mix(vehicleRough, 0.06, glass);
      vehicleMetal = mix(vehicleMetal, 0.0, glass);
      vehicleCoat = max(vehicleCoat, glass);
      if (uLit > 0.5) {
        // The lights are on inside: seat backs and a few people against a pale ceiling.
        float along = side ? vAt.z : vAt.x;
        float up = (vAt.y - uLit) / (uBody.z - 0.45 - uLit);
        float row = floor(along / 0.78);
        float q = fract(along / 0.78) - 0.5;
        float seat = smoothstep(0.02, -0.02, max(abs(q) - 0.24, up - 0.34));
        float who = step(0.42, cell(vec2(row, floor(vPaint.r * 40.0) + (side ? sign(vAt.x) : 3.0))));
        float body = who * smoothstep(0.02, -0.02, length(max(vec2(abs(q + 0.02) - 0.13, up - 0.4), 0.0)) - 0.12);
        float head = who * smoothstep(0.02, -0.02, length(vec2((q + 0.02) * 1.1, (up - 0.66) * 0.85)) - 0.125);
        vec3 room = mix(vec3(0.5, 0.42, 0.3), vec3(1.0, 0.93, 0.78), smoothstep(0.35, 1.0, up)) * 0.46;
        room *= 1.0 - 0.86 * max(seat, max(body, head));
        room *= 0.75 + 0.25 * smoothstep(0.5, 0.42, abs(fract(along / 1.56) - 0.5));
        vehicleGlow += room * glass * (1.0 - trim);
      }
    }
    float lamp = smoothstep(0.35, 0.65, plan.b);
    if (lamp > 0.0) {
      base = mix(base, vec3(0.02), lamp);
      bool front = side ? vAt.z > 0.0 : ahead;
      bool board = uBody.z > 2.6 && vAt.y > 2.4;
      vec3 light;
      if (board) light = vec3(3.2, 1.5, 0.25);
      else if (front) light = vec3(1.0, 0.95, 0.84) * (side ? 0.8 : 0.7 + 5.5 * smoothstep(0.42, 0.18, abs(fract(abs(vAt.x) * 6.5) - 0.5)));
      else light = mix(vec3(0.5, 0.01, 0.018), vec3(5.0, 0.1, 0.13), brake) * (0.45 + 0.9 * smoothstep(0.45, 0.2, abs(fract(vAt.y * 11.0) - 0.5)));
      // Indicators sit at the outer edge of the lamps. All turns here are left turns.
      if (!board && blink > 0.5 && vAt.x > uBody.y * (side ? 0.2 : 0.8)) light = vec3(6.0, 2.3, 0.15);
      vehicleGlow += light * lamp;
      vehicleRough = mix(vehicleRough, 0.1, lamp);
    }
  } else if (part > 1.5) vehicleGlow += vTone.rgb * 2.6 * (0.75 + 0.25 * smoothstep(0.2, 0.0, abs(fract(vAt.x * 9.0) - 0.5) - 0.25));
  diffuseColor.rgb = base;
}
`

function material(s: Spec, map: THREE.Texture, env: THREE.Texture | null, rich: boolean, time: { value: number }, street = '') {
  const m = rich
    ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 1.5 })
    : new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 1.5 })
  const lit = s.seats === 'lit' ? (s.kind === 'bus' ? 1.32 : 1.2) : 0
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlan = { value: map }
    sh.uniforms.uBody = { value: new THREE.Vector4(s.long, s.half, s.tall + 0.1, 0) }
    sh.uniforms.uArch = { value: new THREE.Vector4(s.wheel, s.front, s.rear, s.arch) }
    sh.uniforms.uLit = { value: lit }
    sh.uniforms.uCrease = { value: { taxi: 0.77, sedan: 0.8, suv: 0.9, micro: 0.94, bus: 0.62 }[s.kind] }
    sh.uniforms.uHalf = { value: s.half - 0.13 }
    sh.uniforms.uTime = time
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uHalf;${street && 'varying vec3 vSpot;\nvarying vec3 vUpright;'}${VERTEX_HEAD}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = asDriven(normal, 0.0);')
      .replace('#include <begin_vertex>', `vec3 transformed = asDriven(position, 1.0);
        vTone = aTone; vPart = aPart; vPaint = aPaint; vAt = position; vFace = normal; vLights = aState.z;${street && `
        vSpot = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vUpright = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;`}`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${street && `\nvarying vec3 vSpot;\nvarying vec3 vUpright;\n${street}`}${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', street ? SURFACE.replace('up)) * 0.46;', 'up)) * 0.27;') : SURFACE)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normal + mat3(viewMatrix) * vec3(0.0, vehicleCrease * 0.55, 0.0));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vehicleRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vehicleMetal;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vehicleGlow;${street && ' totalEmissiveRadiance += streetLight(vSpot, normalize(vUpright), normalize(cameraPosition - vSpot), vehicleCoat, diffuseColor.rgb);'}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= vehicleCoat;
        #endif`)
  }
  m.customProgramCacheKey = () => `vehicle-${rich}-${street.length}`
  return m
}

// -------------------------------------------------------------------- fleet

export interface FleetOptions {
  /** What the paint reflects. */
  env: THREE.Texture | null
  /** Clear lacquer and full detail; off on phones and slow machines. */
  rich: boolean
  /** Words on the front of the bus. */
  board: string
  /** GLSL for lamps that are not real lights: `vec3 streetLight(vec3 p, vec3 n, vec3 v, float gloss, vec3 base)`, in world space. */
  street?: string
}

/** Beyond this many metres a simpler shape does. */
const FAR = 45
/** Numbers kept for each vehicle: x, z, heading, then its state and its paint. */
const KEPT = 10

/**
 * `counts` vehicles of each type: one instanced mesh per type for those near the camera and one,
 * simpler, for the rest. Vehicles out of view are not drawn.
 */
export function createFleet(counts: Partial<Record<VehicleKind, number>>, o: FleetOptions) {
  const time = { value: 0 }
  const group = new THREE.Group()
  const kinds = (Object.keys(counts) as VehicleKind[]).filter((k) => counts[k])
  const lots = kinds.map((kind) => {
    const n = counts[kind]!
    const spec = SPECS[kind]
    const map = plan(spec, o.rich ? 1024 : 512, o.board)
    const mat = material(spec, map, o.env, o.rich, time, o.street)
    const sets = (o.rich ? [1, 0.5] : [0.6, 0.4]).map((detail) => {
      const geo = geometry(spec, detail)
      const paint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
      const state = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
      geo.setAttribute('aPaint', paint)
      geo.setAttribute('aState', state)
      const mesh = new THREE.InstancedMesh(geo, mat, n)
      for (const a of [paint, state, mesh.instanceMatrix]) a.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.count = 0
      group.add(mesh)
      return { mesh, geo, paint, state }
    })
    return { spec, n, map, mat, sets, kept: new Float32Array(n * KEPT) }
  })
  const byKind = new Map(kinds.map((k, i) => [k, lots[i]]))
  const at = new THREE.Object3D()
  const color = new THREE.Color()
  const frustum = new THREE.Frustum()
  const view = new THREE.Matrix4()
  const ball = new THREE.Sphere()
  return {
    group,
    paint(kind: VehicleKind, i: number, css: string) {
      color.set(css).toArray(byKind.get(kind)!.kept, i * KEPT + 7)
    },
    /** Puts one vehicle on the road. `lights` is 1 when braking, plus 2 when indicating left. */
    place(kind: VehicleKind, i: number, x: number, z: number, heading: number, spin: number, steer: number, lights: number, dive: number) {
      const k = byKind.get(kind)!.kept
      const b = i * KEPT
      k[b] = x
      k[b + 1] = z
      k[b + 2] = heading
      k[b + 3] = spin
      k[b + 4] = steer
      k[b + 5] = lights
      k[b + 6] = dive
    },
    /** Call once the vehicles are placed and the camera has moved. */
    update(dt: number, camera: THREE.Camera) {
      time.value = (time.value + dt) % 1000
      camera.updateMatrixWorld()
      const eye = camera.matrixWorld.elements
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const l of lots) {
        const { kept: k, sets } = l
        for (const q of sets) q.mesh.count = 0
        for (let i = 0; i < l.n; i++) {
          const b = i * KEPT
          // Some room to spare, for reflections in the road and a camera that turns fast.
          ball.center.set(k[b], l.spec.tall / 2, k[b + 1])
          ball.radius = l.spec.long / 2 + 3
          if (!frustum.intersectsSphere(ball)) continue
          const q = sets[Math.hypot(k[b] - eye[12], k[b + 1] - eye[14]) < FAR ? 0 : 1]
          const j = q.mesh.count++
          at.position.set(k[b], 0, k[b + 1])
          at.rotation.set(0, k[b + 2], 0)
          at.updateMatrix()
          q.mesh.setMatrixAt(j, at.matrix)
          q.state.setXYZW(j, k[b + 3], k[b + 4], k[b + 5], k[b + 6])
          q.paint.setXYZ(j, k[b + 7], k[b + 8], k[b + 9])
        }
        for (const q of sets) q.mesh.instanceMatrix.needsUpdate = q.state.needsUpdate = q.paint.needsUpdate = q.mesh.count > 0
      }
    },
    dispose() {
      for (const l of lots) {
        l.mat.dispose()
        l.map.dispose()
        for (const q of l.sets) {
          q.geo.dispose()
          q.mesh.dispose()
        }
      }
    },
  }
}
export type Fleet = ReturnType<typeof createFleet>
