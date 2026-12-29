/**
 * The rider: Pratik as a 3D figure, dressed as in his photo (light-blue zip
 * jacket over a dark tee, blue jeans, dark sunglasses), with riding gloves,
 * boots, his own hair and an open-face helmet, so his face can be seen. The skin
 * of the face is his own photo, unwrapped onto a head sculpted to the same landmarks.
 *
 * Arms and legs are separate pieces that BikeModel poses with two-bone IK, so
 * the hands stay on the bars and a foot can go down.
 */
import * as THREE from 'three'
import { mulberry32 } from '../scene/cityLayout'
import type { PartSet } from './bikeMaterials'
import { bins } from './bikeGeometry'
import { ball, block, both, clamp01, mirrored, pipe, rod, skin, smooth, sweep, table, type Surface, type V3 } from './geometry'

/** Head joint (the head group's origin) in bike space. */
export const HEAD_AT: V3 = [0, 1.392, 0.2]
/** Where the upper body bends over the tank. */
export const WAIST: V3 = [0, 0.95, -0.36]
/** Joints on his left; the right side mirrors them. */
export const SHOULDER: V3 = [0.178, 1.245, 0.005]
export const HIP: V3 = [0.092, 0.93, -0.35]
export const ANKLE: V3 = [0.196, 0.492, -0.365]
export const ARM = { upper: 0.29, fore: 0.262 }
export const LEG = { thigh: 0.425, shin: 0.485 }

const NECK_AT: V3 = [0, 1.322, 0.118]

// ------------------------------------------------------------------- torso
/** Seated on a sports bike: hips back, a curved back, the chest over the tank. */
const TORSO = sweep(
  [[0, 0.925, -0.425], [0, 0.99, -0.39], [0, 1.078, -0.305], [0, 1.16, -0.18], [0, 1.222, -0.055], [0, 1.268, 0.035], [0, 1.325, 0.115]],
  [[0.148, 0.094], [0.155, 0.112], [0.158, 0.114], [0.178, 0.122], [0.186, 0.116], [0.135, 0.084], [0.06, 0.06]],
  {
    n: 2.35,
    // Folds where the jacket gathers at the waist, and long soft ones from the shoulders.
    folds: (u, a) =>
      0.0055 * Math.sin(u * 52 + 2.2 * Math.cos(a) + Math.sin(a * 3)) * smooth(0.42, 0.1, u) +
      0.004 * Math.sin(u * 22 + 3.2 * Math.sin(a * 2 + 0.6)) * smooth(0.22, 0.45, u) * smooth(0.9, 0.7, u) +
      0.0025 * Math.sin(a * 6 + u * 13),
  },
)
/** Angles round the torso: 0 is his left, a quarter turn the back or the chest. */
const CHEST = 0.75
const BACK = 0.25

export function makeTorso(): PartSet {
  const k = bins()
  const c: V3 = [0, 1.12, -0.18]
  k.add('jacket', skin(TORSO, 56, 44, { round: true, out: c }))
  // The open jacket: the dark tee shows between the two halves of the zip.
  const open = (t: number) => 0.05 + 0.022 * Math.sin(t * Math.PI)
  k.add('tee', skin(TORSO, 26, 10, { u: [0.1, 0.97], v: (t) => [CHEST - open(t), CHEST + open(t)], lift: 0.0015, out: c }))
  for (const s of [-1, 1]) {
    k.add('steel', skin(TORSO, 30, 1, { u: [0.1, 0.93], v: (t) => [CHEST + s * open(t), CHEST + s * (open(t) + 0.006)], lift: 0.004, out: c }))
    k.add('jacket', skin(TORSO, 30, 2, { u: [0.08, 0.95], v: (t) => [CHEST + s * (open(t) + 0.005), CHEST + s * (open(t) + 0.03)], lift: 0.0035, out: c }))
  }
  // Seams across the shoulder blades and down the back, and the ribbed hem.
  const seam = (u: [number, number], v: [number, number] | ((t: number) => [number, number]), nu: number, nv: number) => k.add('seam', skin(TORSO, nu, nv, { u, v, lift: 0.0012, out: c }))
  seam([0.655, 0.661], [0.02, 0.48], 1, 30)
  for (const s of [-1, 1]) seam([0.06, 0.655], (t) => [BACK + s * (0.13 - 0.02 * t), BACK + s * (0.134 - 0.02 * t)], 26, 1)
  for (let i = 0; i < 3; i++) seam([0.035 + i * 0.016, 0.041 + i * 0.016], [0, 1], 1, 40)
  // Turned-down collar, open at the throat.
  const collar: Surface = (u, v, out) => {
    const a = (0.115 + 0.77 * u) * Math.PI * 2 // 0 is the throat
    const flare = 0.0695 + 0.012 * Math.sin(v * Math.PI) + 0.026 * v * v
    const wing = 1 + 0.35 * v * smooth(0.12, 0, Math.min(u, 1 - u))
    out.set(Math.sin(a) * flare * 1.02 * wing, 0.026 + 0.017 * Math.sin(v * 3.1) - 0.036 * v * v, Math.cos(a) * flare * wing)
    // Tilt with the neck.
    const y = out.y * 0.8 - out.z * 0.6
    const z = out.y * 0.6 + out.z * 0.8
    return out.set(out.x, NECK_AT[1] - 0.012 + y, NECK_AT[2] - 0.012 + z)
  }
  k.add('jacket', skin(collar, 34, 12, { out: NECK_AT }))
  return k.done()
}

/** The neck stays with the shoulders when he turns his head. It hides with the head in the helmet view. */
export function makeNeck(): PartSet {
  const k = bins()
  const nape = (p: V3): V3 => [p[0] + HEAD_AT[0], p[1] + HEAD_AT[1], p[2] + HEAD_AT[2]]
  k.add('skin', skin(sweep([nape([0, -0.118, -0.105]), nape([0, -0.08, -0.05]), nape([0, -0.05, -0.018]), nape([0, -0.02, -0.01])], [[0.06, 0.058], [0.053, 0.053], [0.053, 0.052], [0.05, 0.05]]), 12, 28, { round: true, out: nape([0, -0.07, -0.045]) }))
  k.add('tee', skin(sweep([nape([0, -0.118, -0.102]), nape([0, -0.1, -0.078])], [[0.063, 0.064], [0.0585, 0.0595]]), 4, 40, { round: true, out: nape([0, -0.11, -0.09]) }))
  return k.done()
}

/** Hips in denim. They stay on the seat while the upper body moves. */
export function makeHips(): PartSet {
  const k = bins()
  k.add('jeans', skin(sweep([[0, 0.862, -0.47], [0, 0.895, -0.425], [0, 0.94, -0.375], [0, 1.0, -0.345]], [[0.095, 0.05], [0.152, 0.1], [0.156, 0.122], [0.128, 0.094]], { n: 2.4 }), 16, 30, { round: true }), both(ball(0.094, [0.08, 0.918, -0.36], [1, 0.86, 1.15], 20)))
  // Belt.
  k.add('leather', skin(sweep([[0, 0.962, -0.372], [0, 0.99, -0.352]], [[0.153, 0.119], [0.146, 0.112]], { n: 2.4 }), 2, 40, { round: true }))
  return k.done()
}

// ------------------------------------------------------------------- limbs
/** Limbs are built along +y from the joint, with +z towards the way the joint bends out. */
function limb(len: number, radii: [number, number][], folds: (u: number, a: number) => number, overlap = 0.02) {
  const n = radii.length
  const path: V3[] = Array.from({ length: n }, (_, i) => [0, -overlap + ((len + overlap * 2) * i) / (n - 1), 0])
  return sweep(path, radii, { n: 2.15, folds })
}

export function makeLimbs() {
  const upper = bins()
  // The sleeve head is closed and rounded, so the shoulder is one smooth shape.
  const sleeve = sweep(
    [[0, -0.066, 0], [0, -0.06, 0], [0, -0.042, 0], [0, -0.01, 0], [0, 0.06, 0], [0, 0.14, 0], [0, 0.22, 0], [0, ARM.upper + 0.02, 0]],
    [[0.004, 0.004], [0.028, 0.03], [0.05, 0.054], [0.064, 0.069], [0.066, 0.071], [0.06, 0.063], [0.0565, 0.0585], [0.055, 0.056]],
    { n: 2.1, folds: (u, a) => smooth(0.18, 0.4, u) * (0.0042 * Math.sin(u * 46 + 2.6 * Math.cos(a) + Math.sin(a * 2)) * smooth(0.5, 0.9, u) + 0.0024 * Math.sin(u * 17 + a * 2) + 0.0015 * Math.sin(a * 5 + u * 24)) },
  )
  upper.add('jacket', skin(sleeve, 40, 28, { round: true, out: [0, 0.1, 0] }), ball(0.0545, [0, ARM.upper, 0], [1, 1, 1], 20))
  const fore = bins()
  const cuffed = limb(ARM.fore, [[0.057, 0.058], [0.0565, 0.0585], [0.051, 0.052], [0.047, 0.046], [0.043, 0.041], [0.036, 0.032]], (u, a) => 0.0045 * Math.sin(u * 44 + 2 * Math.sin(a)) * smooth(0.75, 0.05, u) + 0.004 * Math.sin(u * 52) * smooth(0.6, 0.85, u), 0.012)
  fore.add('jacket', skin(cuffed, 34, 24, { round: true }))
  // Gathered cuff.
  fore.add('seam', skin(sweep([[0, ARM.fore - 0.018, 0], [0, ARM.fore + 0.004, 0], [0, ARM.fore + 0.022, 0]], [[0.036, 0.032], [0.039, 0.035], [0.035, 0.031]], { folds: (_u, a) => 0.0007 * Math.sin(a * 16) }), 6, 128, { round: true }))

  const thigh = bins()
  const denim = limb(LEG.thigh, [[0.086, 0.092], [0.089, 0.095], [0.082, 0.086], [0.073, 0.076], [0.069, 0.0705], [0.059, 0.06]], (u, a) => 0.005 * Math.sin(u * 34 + 2.4 * Math.sin(a)) * (smooth(0.35, 0.02, u) + 0.8 * smooth(0.6, 0.72, u) * smooth(0.86, 0.76, u)) + 0.002 * Math.sin(u * 14 + a * 3), 0.03)
  thigh.add('jeans', skin(denim, 36, 26, { round: true }), ball(0.0685, [0, LEG.thigh, 0], [1, 1, 1], 24))
  const shin = bins()
  const lower = limb(LEG.shin, [[0.05, 0.051], [0.0655, 0.067], [0.0625, 0.067], [0.055, 0.059], [0.051, 0.054], [0.058, 0.0635]], (u, a) => (0.0024 * smooth(0.4, 0.26, u) * smooth(0.14, 0.26, u) + 0.0042 * smooth(0.62, 0.86, u) * smooth(1, 0.94, u)) * Math.sin(u * 46 + 2 * Math.cos(a)) + 0.002 * Math.sin(u * 12 + a * 2), 0.01)
  shin.add('jeans', skin(lower, 36, 24, { round: true }))
  for (const s of [thigh, shin]) {
    // The outer seam.
    s.add('seam', skin(s === thigh ? denim : lower, 26, 1, { u: [0.05, 0.96], v: [-0.004, 0.004], lift: 0.0012, out: [0, 0.2, 0] }))
  }
  const l = { upper: upper.done(), fore: fore.done(), thigh: thigh.done(), shin: shin.done(), glove: makeGlove(), boot: makeBoot() }
  const flip = (p: PartSet): PartSet => Object.fromEntries(Object.entries(p).map(([n, g]) => [n, mirrored(g)]))
  return { left: l, right: { upper: flip(l.upper), fore: flip(l.fore), thigh: flip(l.thigh), shin: flip(l.shin), glove: flip(l.glove), boot: flip(l.boot) } }
}

/** Where the wrist sits from the grip, in the glove's own axes (x along the bar, z ahead). */
export const WRIST: V3 = [-0.004, 0.034, -0.086]

/** A left glove closed round a bar that runs along x through the origin. */
function makeGlove(): PartSet {
  const k = bins()
  // Back of the hand, from the wrist to the knuckles.
  k.add('leather', skin(sweep([[WRIST[0], WRIST[1] - 0.004, WRIST[2] - 0.02], [WRIST[0], WRIST[1], WRIST[2]], [0, 0.04, -0.045], [0, 0.036, -0.01], [0, 0.026, 0.012]], [[0.032, 0.026], [0.034, 0.024], [0.044, 0.018], [0.046, 0.0155], [0.042, 0.008]], { n: 2.8 }), 20, 22, { round: true }))
  k.add('leather', ball(0.03, [0.002, 0.008, -0.03], [1.35, 0.8, 0.9], 14))
  const finger = (x: number, r: number, from: number, to: number, tube: number) => {
    const path: V3[] = Array.from({ length: 9 }, (_, i) => {
      const a = from + ((to - from) * i) / 8
      return [x, Math.cos(a) * r, Math.sin(a) * r]
    })
    k.add('leather', pipe(path, tube, 18, 9), ball(tube, path[8], [1, 1, 1], 10))
  }
  for (const [i, x] of [-0.031, -0.0105, 0.0105, 0.03].entries()) finger(x, 0.0305, -0.15, 3.5 - i * 0.1, 0.0105 - i * 0.0005)
  k.add('leather', pipe([[-0.036, 0.016, -0.05], [-0.047, -0.006, -0.03], [-0.045, -0.026, -0.004], [-0.036, -0.029, 0.016]], 0.0115, 14, 9), ball(0.0115, [-0.036, -0.029, 0.016], [1, 1, 1], 10))
  // Knuckle guard and the strap at the wrist.
  k.add('carbon', skin(sweep([[-0.036, 0.043, -0.006], [0, 0.0475, -0.006], [0.036, 0.043, -0.006]], [[0.011, 0.005], [0.014, 0.0065], [0.011, 0.005]], { across: [0, 0, 1], n: 2.6 }), 12, 12, { round: true }))
  k.add('paint', skin(sweep([[WRIST[0], WRIST[1] - 0.001, WRIST[2] - 0.012], [WRIST[0], WRIST[1], WRIST[2] - 0.003]], [[0.0355, 0.0275], [0.036, 0.027]], { n: 2.8 }), 2, 22, { round: true }))
  return k.done()
}

/** A left boot: ankle at the origin, sole flat, toes ahead. */
function makeBoot(): PartSet {
  const k = bins()
  k.add('leather', skin(sweep([[0, 0.07, -0.006], [0, 0.03, -0.004], [0, -0.012, 0.0], [0, -0.04, 0.028]], [[0.034, 0.036], [0.039, 0.042], [0.044, 0.055], [0.04, 0.05]], { n: 2.3 }), 14, 22, { round: true }))
  k.add('leather', skin(sweep([[0, -0.042, -0.064], [0, -0.038, -0.05], [0, -0.034, 0.0], [0, -0.04, 0.06], [0, -0.05, 0.12], [0.002, -0.058, 0.165], [0.002, -0.061, 0.18], [0.002, -0.063, 0.186]], [[0.012, 0.014], [0.034, 0.036], [0.04, 0.042], [0.042, 0.036], [0.046, 0.027], [0.036, 0.019], [0.02, 0.011], [0.002, 0.002]], { n: 2.5 }), 28, 22, { round: true }))
  k.add('rubber', skin(sweep([[0, -0.071, -0.07], [0, -0.071, -0.05], [0, -0.071, 0.02], [0, -0.072, 0.1], [0.002, -0.073, 0.165], [0.002, -0.071, 0.186], [0.002, -0.071, 0.191]], [[0.014, 0.008], [0.037, 0.011], [0.038, 0.01], [0.048, 0.009], [0.042, 0.009], [0.026, 0.008], [0.002, 0.002]], { n: 3.4 }), 24, 16, { round: true }))
  k.add('gloss', block(0.036, 0.02, 0.036, [0.004, -0.024, 0.118], 0.008, 0.3))
  return k.done()
}

// -------------------------------------------------------------------- head
/** The face texture's reach; keep in step with tools/portrait/build_rider_face.py. */
const FACE = { span: (110 * Math.PI) / 180, top: 0.11, bottom: -0.15 }
const front = table([[-0.114, 0.018], [-0.109, 0.048], [-0.1, 0.071], [-0.085, 0.082], [-0.066, 0.0795], [-0.043, 0.0845], [-0.024, 0.086], [0, 0.0845], [0.024, 0.0835], [0.045, 0.0885], [0.066, 0.087], [0.086, 0.074], [0.106, 0.045], [0.12, 0.01]])
const half = table([[-0.114, 0.012], [-0.109, 0.029], [-0.1, 0.0435], [-0.085, 0.0545], [-0.066, 0.0618], [-0.045, 0.0655], [-0.02, 0.0705], [0.005, 0.0735], [0.03, 0.0745], [0.06, 0.0735], [0.086, 0.063], [0.106, 0.039], [0.12, 0.01]])
const back = table([[-0.114, 0.0], [-0.1, 0.02], [-0.07, 0.055], [-0.03, 0.082], [0.02, 0.095], [0.06, 0.091], [0.086, 0.076], [0.106, 0.047], [0.12, 0.01]])
const hill = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2))

/** The sculpted head: distance from its axis at an angle (0 ahead) and a height. */
function headRadius(a: number, y: number) {
  const s = Math.abs(Math.sin(a))
  const c = Math.cos(a)
  // Rounder at the jaw, fuller at the temples.
  const n = 2.06 + 0.22 * smooth(-0.06, 0.03, y)
  const depth = c > 0 ? front(y) : back(y)
  let r = 1 / ((s / half(y)) ** n + (Math.abs(c) / Math.max(0.004, depth)) ** n) ** (1 / n)
  const x = r * Math.sin(a)
  const ax = Math.abs(x)
  if (c > 0) {
    // Nose: a ridge that grows towards the tip, then turns under; and its wings.
    const ridge = smooth(0.036, -0.008, y) * smooth(-0.0245, -0.0135, y)
    r += 0.0235 * ridge * Math.exp(-((ax / (0.0068 + 0.0045 * smooth(0.02, -0.012, y))) ** 2.4))
    r += 0.0075 * hill(y, -0.0145, 0.0068) * hill(ax, 0.0125, 0.0052)
    // Eye sockets behind the glasses, brow, cheekbones, the hollow below them.
    r -= 0.0085 * hill(y, 0.016, 0.014) * hill(ax, 0.031, 0.017)
    r += 0.003 * hill(y, 0.037, 0.009) * hill(ax, 0.026, 0.022)
    r += 0.0042 * hill(y, -0.014, 0.017) * hill(ax, 0.046, 0.017)
    r -= 0.0018 * hill(y, -0.05, 0.018) * hill(ax, 0.047, 0.014)
    // Lips with the line between them, the dip under them, the chin.
    r += 0.0062 * hill(y, -0.0365, 0.0052) * hill(ax, 0.003, 0.0165)
    r += 0.0066 * hill(y, -0.0495, 0.0056) * hill(ax, 0, 0.0145)
    r -= 0.0028 * hill(y, -0.0432, 0.0021) * hill(ax, 0, 0.018)
    r -= 0.0032 * hill(y, -0.0625, 0.0052) * hill(ax, 0, 0.016)
    r += 0.0042 * hill(y, -0.0835, 0.011) * hill(ax, 0, 0.017)
    // Philtrum, and the folds beside the mouth.
    r -= 0.0012 * hill(y, -0.029, 0.005) * hill(ax, 0, 0.0028)
    r -= 0.0014 * hill(y, -0.036 + (0.03 - ax) * 0.9, 0.006) * hill(ax, 0.0305, 0.005)
  }
  return r
}

const HEAD: Surface = (u, v, out) => {
  const a = (u * 2 - 1) * Math.PI
  const y = 0.12 - v * 0.234
  const r = headRadius(a, y)
  out.set(Math.sin(a) * r, y, Math.cos(a) * r)
  return Math.abs(a) < 1.4 && y < 0.02 ? smile(out) : out
}

/** Just short of a smile: the corners of the mouth lift a little, and the cheeks with them. */
function smile(p: THREE.Vector3) {
  const ax = Math.abs(p.x)
  const side = Math.sign(p.x)
  const corner = Math.exp(-(((ax - 0.031) / 0.0135) ** 2)) * hill(p.y, -0.048, 0.017)
  const cheek = hill(ax, 0.043, 0.014) * hill(p.y, -0.02, 0.014)
  const middle = hill(ax, 0, 0.012) * hill(p.y, -0.045, 0.012)
  p.y += 0.0066 * corner + 0.001 * cheek - 0.0004 * middle
  p.x += side * (0.0012 * corner + 0.0006 * cheek)
  p.z += 0.0012 * cheek - 0.0012 * corner
  return p
}

/** Lower edge of the helmet at an angle from straight ahead: open over the face, down to the jaw at the sides. */
function helmetEdge(a: number) {
  const d = Math.abs(a)
  return 0.062 - 0.158 * smooth(0.72, 1.06, d) + 0.02 * smooth(1.9, 2.9, d) - 0.006 * hill(d, 0, 0.5)
}
const DOME = { c: [0, 0.018, -0.014] as V3, r: [0.121, 0.142, 0.146] as V3 }
const helmetAt = (grow: number): Surface => (u, v, out) => {
  const a = (u * 2 - 1) * Math.PI
  const [rx, ry, rz] = DOME.r.map((q) => q + grow)
  const low = Math.acos(Math.max(-1, Math.min(1, (helmetEdge(a) - DOME.c[1]) / ry)))
  const p = 0.0001 + v * low
  // Below its widest point the shell stays fuller than an ellipsoid.
  const s = p < Math.PI / 2 ? Math.sin(p) : 1 - (1 - Math.sin(p)) * 0.62
  // A slightly longer back.
  const z = Math.cos(a) * rz * s
  return out.set(DOME.c[0] + Math.sin(a) * rx * s, DOME.c[1] + Math.cos(p) * ry, DOME.c[2] + (z < 0 ? z * 1.06 : z))
}

export function makeHead(): PartSet {
  const k = bins()
  const face = skin(HEAD, 112, 92, { round: true, out: [0, 0, 0] })
  const uv = face.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const a = (uv.getX(i) * 2 - 1) * Math.PI
    uv.setXY(i, clamp01((a / FACE.span + 1) / 2), 1 - clamp01((0.12 - (1 - uv.getY(i)) * 0.234 - FACE.top) / (FACE.bottom - FACE.top)))
  }
  k.add('face', face)
  // Rectangular sunglasses, wrapped a little round the face.
  const wrap = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      p.setXYZ(i, x, y + 0.0185, p.getZ(i) + 0.1 - x * x * 3.6 + (y > 0 ? 0 : y * 0.12))
    }
    g.computeVertexNormals()
    return g
  }
  const outline = (grow: number) => {
    const s = new THREE.Shape()
    const [x0, x1, y0, y1] = [0.0085 - grow, 0.06 + grow, -0.0195 - grow, 0.0175 + grow]
    const r = 0.009
    s.moveTo(x0 + r * 0.8, y1).lineTo(x1 - r, y1).quadraticCurveTo(x1, y1, x1 - 0.0005, y1 - r)
    s.lineTo(x1 - 0.004, y0 + r * 1.3).quadraticCurveTo(x1 - 0.005, y0, x1 - 0.005 - r * 1.3, y0)
    s.lineTo(x0 + 0.004 + r * 1.3, y0).quadraticCurveTo(x0 + 0.004, y0, x0 + 0.0025, y0 + r * 1.3)
    s.lineTo(x0, y1 - r).quadraticCurveTo(x0, y1, x0 + r * 0.8, y1)
    return s
  }
  const ring = outline(0.0022)
  ring.holes.push(new THREE.Path(outline(-0.0006).getPoints(10).reverse()))
  const rim = wrap(new THREE.ExtrudeGeometry(ring, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.0007, bevelThickness: 0.0007, bevelSegments: 2, curveSegments: 10 }))
  const lens: Surface = (u, v, out) => {
    // An inset rounded rectangle, bowed forwards.
    const x = 0.0088 + u * 0.0508
    const y = 0.0172 - v * 0.0364
    return out.set(x, y + 0.0185, 0.1015 - x * x * 3.6 + (y > 0 ? 0 : y * 0.12) + 0.0016 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI))
  }
  k.add('gloss', both(rim))
  k.add('shades', both(skin(lens, 14, 10, { v: (t) => [0.02 + 0.1 * Math.abs(2 * t - 1) ** 8, 0.98 - 0.16 * Math.abs(2 * t - 1) ** 8], out: [0.033, 0.015, 0] })))
  k.add('gloss', pipe([[-0.0075, 0.0265, 0.1025], [0, 0.028, 0.1035], [0.0075, 0.0265, 0.1025]], 0.0021, 8, 8))
  k.add('gloss', both(skin(sweep([[0.0605, 0.028, 0.0885], [0.07, 0.0275, 0.078], [0.0775, 0.024, 0.045], [0.0785, 0.02, 0.0]], [[0.002, 0.0042], [0.002, 0.0042], [0.0016, 0.003], [0.0015, 0.0025]], { n: 4 }), 16, 10, { round: true })))

  // Ears: the rim, the bowl inside it, the lobe and the small flap in front.
  const ear = (): THREE.BufferGeometry[] => [
    pipe([[0.0715, 0.004, 0.002], [0.0765, 0.022, 0.001], [0.082, 0.032, -0.01], [0.0865, 0.026, -0.024], [0.0865, 0.006, -0.029], [0.082, -0.012, -0.021], [0.0775, -0.026, -0.009], [0.073, -0.026, 0.0]], 0.0046, 30, 9),
    ball(0.026, [0.0765, 0.003, -0.011], [0.24, 1.05, 0.72], 20),
    ball(0.0078, [0.0765, -0.025, -0.006], [0.62, 1.1, 1], 12),
    ball(0.0052, [0.0752, -0.002, 0.003], [0.6, 1.2, 0.8], 10),
    pipe([[0.0795, 0.018, -0.006], [0.0835, 0.014, -0.017], [0.083, 0.0, -0.02], [0.079, -0.012, -0.013]], 0.0032, 16, 7),
  ]
  k.add('skin', ...ear().map((g) => both(g)))
  return k.done()
}

/** Lower edge of the hair at an angle from straight ahead: hairline, sideburns, round the ears, nape. */
const hairEdge = (d: number) =>
  0.074 - 0.03 * smooth(0.75, 1.08, d) - 0.052 * smooth(1.12, 1.24, d) + 0.044 * smooth(1.36, 1.5, d) - 0.108 * smooth(1.86, 2.5, d)

/** The middle of the skull, which the hair grows away from. */
const CROWN: V3 = [0, 0.028, -0.006]

/** The scalp in a direction from the middle of the skull. */
function scalp(d: THREE.Vector3, out: THREE.Vector3) {
  let lo = 0.02
  let hi = 0.16
  for (let i = 0; i < 15; i++) {
    const r = (lo + hi) / 2
    const x = CROWN[0] + d.x * r
    const y = CROWN[1] + d.y * r
    const z = CROWN[2] + d.z * r
    if (y < 0.1195 && Math.hypot(x, z) < headRadius(Math.atan2(x, z), y)) lo = r
    else hi = r
  }
  return out.set(CROWN[0] + d.x * lo, CROWN[1] + d.y * lo, CROWN[2] + d.z * lo)
}

/** How far the hair stands off the scalp: short at the sides, full on top and at the front, as in the photo. */
function hairDepth(p: THREE.Vector3) {
  const a = Math.atan2(p.x, p.z)
  const d = Math.abs(a)
  const edge = hairEdge(d)
  const top = smooth(0.05, 0.1, p.y)
  const quiff = smooth(-0.01, 0.07, p.z) * smooth(0.066, 0.094, p.y)
  const side = 0.007 + 0.007 * smooth(0.02, 0.07, p.y) + 0.007 * smooth(1.9, 2.7, d)
  const full = side * (1 - top) + 0.025 * top + 0.012 * quiff
  // Fuller on the side it is combed towards.
  return full * (1 + 0.16 * top * smooth(-0.05, 0.05, p.x)) * smooth(edge - 0.003, edge + 0.013, p.y)
}

/** Which way the hair is combed at a point on the head. */
function comb(p: THREE.Vector3, out: THREE.Vector3) {
  const top = smooth(0.052, 0.088, p.y)
  const front = smooth(0.0, 0.075, p.z)
  // On top it is swept over to his left, lifting at the front; the sides run back and down.
  out.set(0.95 * top, -0.85 * (1 - top) - 0.1, (0.42 - 0.5 * front) * top - 0.62 * (1 - top) * smooth(-0.09, 0.02, p.z))
  return out.normalize()
}

/** His hair: a full dark shape under several hundred separate locks that follow the comb. */
export function makeHair(locks = 1): PartSet {
  const k = bins()
  const d = new THREE.Vector3()
  const n = new THREE.Vector3()
  const base = new THREE.Vector3()
  const mid = new THREE.Vector3(...CROWN)
  const body: Surface = (u, v, out) => {
    const a = (u * 2 - 1) * Math.PI
    // From the crown down to the hairline at this angle.
    const edge = hairEdge(Math.abs(a)) - 0.003 - 0.0035 * Math.sin(a * 9 + 1) * smooth(1, 0.7, Math.abs(a))
    const low = Math.atan2(headRadius(a, edge), edge - CROWN[1])
    const t = 0.0004 + v * low
    d.set(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t))
    scalp(d, out)
    const up = hairDepth(out)
    return out.addScaledVector(d, up * 0.8 + 0.0006)
  }
  k.add('hair', skin(body, 96, 36, { round: true, out: CROWN }))

  const rand = mulberry32(77)
  const flow = new THREE.Vector3()
  const grow = (start: THREE.Vector3, len: number, w: number, lift: number, fan: number) => {
    const pts: V3[] = []
    const at = start.clone()
    const steps = 7
    for (let q = 0; q <= steps; q++) {
      const t = q / steps
      d.copy(at).sub(mid).normalize()
      scalp(d, base)
      // Over the forehead a lock ends near the hairline, a little lower on the side it is swept to.
      const a = Math.atan2(base.x, base.z)
      if (pts.length > 3 && Math.abs(a) < 1.2 && base.y < hairEdge(Math.abs(a)) - 0.002 - 0.009 * smooth(-0.02, 0.045, base.x)) break
      const up = Math.max(hairDepth(base), 0.0016) * (0.62 + 0.44 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86))) + lift * Math.sin(Math.PI * t * 0.8)
      n.copy(base).addScaledVector(d, up)
      pts.push([n.x, n.y, n.z])
      comb(base, flow)
      flow.x += fan * 0.4
      flow.z += fan
      flow.addScaledVector(d, -flow.dot(d)).normalize()
      at.copy(base).addScaledVector(flow, len / steps)
    }
    const wide = (i: number) => Math.sin(Math.PI * Math.min(1, 0.2 + (0.8 * i) / (pts.length - 1))) ** 0.75 + 0.02
    k.add('hair', skin(sweep(pts, pts.map((_, i) => [w * wide(i), w * 0.45 * wide(i)])), 11, 5, { round: true }))
  }
  const sow = (count: number, pick: () => boolean, one: () => void) => {
    for (let i = 0, tries = 0; i < count && tries < count * 20; tries++) {
      // An even spread of directions over the upper head.
      const y = 1 - rand() * 1.75
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(Math.max(0, 1 - y * y))
      d.set(Math.sin(a) * r, y, Math.cos(a) * r)
      scalp(d, base)
      if (!pick()) continue
      one()
      i++
    }
  }
  const inside = (m: number) => base.y > hairEdge(Math.abs(Math.atan2(base.x, base.z))) + m
  // Long locks on top, short ones round the sides and the back.
  sow(Math.round(430 * locks), () => base.y > 0.066 && inside(0.002), () => grow(base.clone(), 0.05 + rand() * 0.04, 0.0016 + rand() * 0.0024, 0.001 + rand() * 0.0035, (rand() - 0.5) * 0.5))
  sow(Math.round(460 * locks), () => base.y <= 0.074 && inside(0.004), () => grow(base.clone(), 0.018 + rand() * 0.018, 0.0011 + rand() * 0.0013, rand() * 0.0015, (rand() - 0.5) * 0.35))
  return k.done()
}

/** His open-face helmet, around the same origin as the head. */
export function makeHelmet(): PartSet {
  const k = bins()
  // Helmet: shell, dark padding inside, rubber edge, a lime band with white pinstripes.
  const shell = helmetAt(0)
  k.add('helmet', skin(shell, 96, 36, { round: true, out: DOME.c }))
  k.add('matte', skin(helmetAt(-0.02), 72, 18, { round: true, inside: true, out: DOME.c, v: [0.3, 1] }))
  const lip: Surface = (u, v, out) => {
    const inner = new THREE.Vector3()
    helmetAt(0.0015)(u, 1, out)
    helmetAt(-0.024)(u, 1, inner)
    return out.lerp(inner, v)
  }
  k.add('matte', skin(lip, 96, 2, { round: false }))
  const edge: V3[] = Array.from({ length: 73 }, (_, i) => shell(i / 72, 1, new THREE.Vector3()).toArray() as V3)
  k.add('rubber', pipe(edge, 0.0034, 190, 7))
  const strip = (x0: number, x1: number, name: 'paint' | 'white') => {
    // A band of constant width from the brow over the crown to the back.
    const s: Surface = (u, v, out) => {
      const p = -1.18 + u * 3.05
      const x = x0 + (x1 - x0) * v
      const [rx, ry, rz] = DOME.r
      const side = Math.sqrt(Math.max(0, 1 - (x / rx) ** 2))
      const z = -Math.sin(p) * rz * side
      return out.set(x, DOME.c[1] + Math.cos(p) * ry * side, DOME.c[2] + (z < 0 ? z * 1.06 : z))
    }
    k.add(name, skin(s, 48, 4, { lift: 0.0009, out: DOME.c }))
  }
  strip(-0.017, 0.017, 'paint')
  for (const s of [-1, 1]) strip(s * 0.0205, s * 0.0235, 'white')
  // Side buttons and the chin strap.
  k.add('steel', both(rod([0.1195, 0.036, -0.01], [0.1225, 0.036, -0.01], 0.0085, 16)))
  k.add('leather', both(skin(sweep([[0.086, -0.045, 0.012], [0.071, -0.08, 0.02], [0.04, -0.111, 0.03], [0, -0.1205, 0.036]], [[0.009, 0.0016], [0.009, 0.0016], [0.009, 0.0016], [0.009, 0.0016]], { across: [0, 0, 1], n: 4 }), 18, 8, { round: true })))
  return k.done()
}

