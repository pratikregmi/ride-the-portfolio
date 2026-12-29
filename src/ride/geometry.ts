/**
 * The modelling kit for the bike and its rider: smooth surfaces through control
 * points, tubes swept along a path, and patches cut from those surfaces for
 * lights, seams and livery. Everything returns indexed geometry.
 *
 * Bike space: +z forward, +y up, +x is the rider's left.
 */
import * as THREE from 'three'
import { faceSomewhere } from '../scene/normals'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type V3 = [number, number, number]
/** A point on a surface for u and v from 0 to 1. */
export type Surface = (u: number, v: number, out: THREE.Vector3) => THREE.Vector3

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))

/** A smooth curve through evenly spaced values, for t from 0 to 1. */
export function through(vals: number[], t: number) {
  const n = vals.length - 1
  const f = clamp01(t) * n
  const i = Math.min(n - 1, Math.floor(f))
  return cubic(vals[Math.max(0, i - 1)], vals[i], vals[i + 1], vals[Math.min(n, i + 2)], f - i)
}

/** A smooth curve through [x, value] pairs, sorted by x. */
export function table(rows: [number, number][]) {
  return (x: number) => {
    const n = rows.length - 1
    if (x <= rows[0][0]) return rows[0][1]
    if (x >= rows[n][0]) return rows[n][1]
    let i = 0
    while (x > rows[i + 1][0]) i++
    return cubic(rows[Math.max(0, i - 1)][1], rows[i][1], rows[i + 1][1], rows[Math.min(n, i + 2)][1], (x - rows[i][0]) / (rows[i + 1][0] - rows[i][0]))
  }
}

/** A surface through a grid of control points: u runs over the rows, v along each row. */
export function loft(rows: V3[][]): Surface {
  const cols = rows[0].length
  const at = [0, 1, 2].map((k) => Array.from({ length: cols }, (_, j) => rows.map((r) => r[j][k])))
  return (u, v, out) => {
    const f = clamp01(v) * (cols - 1)
    const j = Math.min(cols - 2, Math.floor(f))
    const c = at.map((axis) =>
      cubic(through(axis[Math.max(0, j - 1)], u), through(axis[j], u), through(axis[j + 1], u), through(axis[Math.min(cols - 1, j + 2)], u), f - j),
    )
    return out.set(c[0], c[1], c[2])
  }
}

/** Cross-sections given as z and [x, y] points, as rows for `loft`. */
export const sections = (list: [number, [number, number][]][]): V3[][] => list.map(([z, pts]) => pts.map(([x, y]) => [x, y, z] as V3))

interface SweepOptions {
  /** Which way the section's first axis points. */
  across?: V3
  /** Section shape: 2 is an ellipse, 4 a rounded rectangle. */
  n?: number
  /** Extra distance out from the surface, for folds and creases. */
  folds?: (u: number, angle: number) => number
}

/**
 * A section swept along a smooth path, `sizes` being [half width, half height]
 * at each point. v goes once round it, starting at the `across` side.
 */
export function sweep(path: V3[], sizes: [number, number][], { across = [1, 0, 0], n = 2, folds }: SweepOptions = {}): Surface {
  const px = path.map((p) => p[0])
  const py = path.map((p) => p[1])
  const pz = path.map((p) => p[2])
  const sa = sizes.map((s) => s[0])
  const sb = sizes.map((s) => s[1])
  const t = new THREE.Vector3()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const e = 2 / n
  return (u, v, out) => {
    const lo = Math.max(0, u - 0.01)
    const hi = Math.min(1, u + 0.01)
    t.set(through(px, hi) - through(px, lo), through(py, hi) - through(py, lo), through(pz, hi) - through(pz, lo)).normalize()
    a.set(...across)
    a.addScaledVector(t, -a.dot(t)).normalize()
    b.crossVectors(t, a)
    const w = v * Math.PI * 2
    const c = Math.cos(w)
    const s = Math.sin(w)
    const more = folds ? folds(u, w) : 0
    const ka = Math.sign(c) * Math.abs(c) ** e * (Math.max(0, through(sa, u)) + more)
    const kb = Math.sign(s) * Math.abs(s) ** e * (Math.max(0, through(sb, u)) + more)
    return out.set(through(px, u) + a.x * ka + b.x * kb, through(py, u) + a.y * ka + b.y * kb, through(pz, u) + a.z * ka + b.z * kb)
  }
}

interface MeshOptions {
  /** The part of the surface to use: [u0, u1] and [v0, v1]. A v range may change along u. */
  u?: [number, number]
  v?: [number, number] | ((k: number) => [number, number])
  /** Lift the patch off the surface, or sink it when negative. */
  lift?: number
  /** Which way is outside: away from this point, or away from the bike's centre plane. */
  out?: V3 | 'x'
  /** Turn it inside out, for a liner. */
  inside?: boolean
  /** v goes all the way round, so its two ends meet. */
  round?: boolean
  /** Add the mirror image across the bike's centre plane. */
  mirror?: boolean
}

/** A mesh of a surface, or of a part of it. */
export function skin(surface: Surface, nu: number, nv: number, o: MeshOptions = {}) {
  const [u0, u1] = o.u ?? [0, 1]
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3)
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2)
  const p = new THREE.Vector3()
  const mid = new THREE.Vector3()
  let k = 0
  for (let i = 0; i <= nu; i++) {
    const range = typeof o.v === 'function' ? o.v(i / nu) : (o.v ?? [0, 1])
    for (let j = 0; j <= nv; j++, k++) {
      surface(u0 + ((u1 - u0) * i) / nu, range[0] + ((range[1] - range[0]) * j) / nv, p)
      p.toArray(pos, k * 3)
      mid.add(p)
      uv[k * 2] = i / nu
      uv[k * 2 + 1] = 1 - j / nv
    }
  }
  mid.divideScalar(k)
  const idx: number[] = []
  const w = nv + 1
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const q = i * w + j
      idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Face outwards.
  const nrm = g.attributes.normal as THREE.BufferAttribute
  const from = Array.isArray(o.out) ? new THREE.Vector3(...o.out) : mid
  let sum = 0
  for (let i = 0; i < k; i++) {
    if (o.out === 'x') sum += nrm.getX(i) * Math.sign(pos[i * 3])
    else sum += nrm.getX(i) * (pos[i * 3] - from.x) + nrm.getY(i) * (pos[i * 3 + 1] - from.y) + nrm.getZ(i) * (pos[i * 3 + 2] - from.z)
  }
  if (sum < 0) invert(g)
  if (o.round)
    for (let i = 0; i <= nu; i++) {
      const a = i * w
      p.fromBufferAttribute(nrm, a).add(mid.fromBufferAttribute(nrm, a + nv)).normalize()
      nrm.setXYZ(a, p.x, p.y, p.z)
      nrm.setXYZ(a + nv, p.x, p.y, p.z)
    }
  if (o.mirror)
    for (let i = 0; i < k; i++)
      if (Math.abs(pos[i * 3]) < 1e-5) {
        p.fromBufferAttribute(nrm, i).setX(0).normalize()
        nrm.setXYZ(i, p.x, p.y, p.z)
      }
  if (o.lift) for (let i = 0; i < k * 3; i++) pos[i] += (nrm.array[i] as number) * o.lift
  if (o.inside) invert(g)
  return o.mirror ? both(g) : g
}

/** Reverse the winding and the normals. */
function invert(g: THREE.BufferGeometry) {
  const idx = g.index!
  for (let i = 0; i < idx.count; i += 3) {
    const t = idx.getX(i + 1)
    idx.setX(i + 1, idx.getX(i + 2))
    idx.setX(i + 2, t)
  }
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  return g
}

/** The mirror image across the bike's centre plane. */
export function mirrored(g: THREE.BufferGeometry) {
  const m = indexed(g.clone())
  for (const name of ['position', 'normal']) {
    const a = m.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i))
  }
  const idx = m.index!
  for (let i = 0; i < idx.count; i += 3) {
    const t = idx.getX(i + 1)
    idx.setX(i + 1, idx.getX(i + 2))
    idx.setX(i + 2, t)
  }
  return m
}

/** A part and its mirror image. */
export const both = (g: THREE.BufferGeometry) => merge([mirrored(g), g])

function indexed(g: THREE.BufferGeometry) {
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
  return g
}

/** Join parts that share a material. The inputs are used up. */
export function merge(list: THREE.BufferGeometry[]) {
  let count = 0
  let tris = 0
  for (const g of list) {
    indexed(g)
    if (!g.attributes.normal) g.computeVertexNormals()
    count += g.attributes.position.count
    tris += g.index!.count
  }
  const pos = new Float32Array(count * 3)
  const nrm = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const idx = count > 65535 ? new Uint32Array(tris) : new Uint16Array(tris)
  let v = 0
  let t = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, v * 3)
    nrm.set(g.attributes.normal.array, v * 3)
    if (g.attributes.uv) uv.set(g.attributes.uv.array, v * 2)
    const src = g.index!
    for (let i = 0; i < src.count; i++) idx[t++] = src.getX(i) + v
    v += g.attributes.position.count
    g.dispose()
  }
  faceSomewhere(nrm, idx)
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  // Every material reads vertex colours, which hold the baked shade; white until `shade` fills them in.
  out.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(count * 4).fill(255), 4, true))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

// ------------------------------------------------------------ simple parts
const tA = new THREE.Vector3()
const tB = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** A rod or cone from a to b. */
export function rod(a: V3, b: V3, r: number, seg = 14, rEnd = r) {
  tA.set(...a)
  tB.set(...b)
  const g = new THREE.CylinderGeometry(rEnd, r, tA.distanceTo(tB), seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, tB.clone().sub(tA).normalize()))
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  return g
}

/** A round tube along a smooth path: hoses, cables, headers. */
export function pipe(path: V3[], r: number, steps = 16, seg = 8) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p))), steps, r, seg, false)
}

/** A box with rounded edges. */
export function block(w: number, h: number, d: number, at: V3, r = 0.01, rx = 0, ry = 0, rz = 0) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
  g.rotateX(rx)
  g.rotateY(ry)
  g.rotateZ(rz)
  g.translate(...at)
  return g
}

export function ball(r: number, at: V3, scale: V3 = [1, 1, 1], seg = 18) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.65)))
  g.scale(...scale)
  // A squashed sphere needs its normals recomputed.
  g.computeVertexNormals()
  g.translate(...at)
  return g
}

/** A profile of [radius, x] points turned around the x axis: wheels, covers, grips. */
export function turned(profile: [number, number][], seg: number, at: V3 = [0, 0, 0]) {
  const g = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), seg)
  g.rotateZ(-Math.PI / 2)
  g.translate(...at)
  return g
}

/** A flat shape in the wheel plane (drawn in z, y), given a thickness along x and centred there. */
export function plate(shape: THREE.Shape, thick: number, at: V3 = [0, 0, 0], bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 40, steps: 1 })
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, thick / 2, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  g.translate(...at)
  return g
}
