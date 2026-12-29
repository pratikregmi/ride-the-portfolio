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
import { BEARD_ROWS, BEARD_TOP } from './riderBeard'
import { HEAD_ROWS, HEAD_STEP, HEAD_TOP, LIP_CORNER, LIPS } from './riderFace'
import { ball, block, both, clamp01, mirrored, pipe, rod, skin, smooth, sweep, through, type Surface, type V3 } from './geometry'

/** Head joint (the head group's origin) in bike space. */
export const HEAD_AT: V3 = [0, 1.374, 0.2]
/** Where the upper body bends over the tank. */
export const WAIST: V3 = [0, 0.95, -0.36]
/** Joints on his left; the right side mirrors them. */
export const SHOULDER: V3 = [0.178, 1.245, 0.005]
export const HIP: V3 = [0.092, 0.93, -0.35]
export const ANKLE: V3 = [0.196, 0.492, -0.365]
export const ARM = { upper: 0.29, fore: 0.262 }
export const LEG = { thigh: 0.425, shin: 0.485 }

/** Cloth gathers into narrow ridges with flat valleys between them, and each ridge runs only part of the way round. */
const fold = (t: number) => {
  const ridge = (0.5 + 0.5 * Math.sin(t)) ** 2.4
  return (1.7 * ridge - 0.5) * (0.62 + 0.38 * Math.sin(t * 0.37 + 1))
}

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
      0.0062 * fold(u * 44 + 2.2 * Math.cos(a) + Math.sin(a * 3)) * smooth(0.42, 0.1, u) +
      0.0045 * fold(u * 20 + 3.2 * Math.sin(a * 2 + 0.6)) * smooth(0.22, 0.45, u) * smooth(0.9, 0.7, u) +
      0.0025 * Math.sin(a * 6 + u * 13),
  },
)
/** Angles round the torso: 0 is his left, a quarter turn the back or the chest. */
const CHEST = 0.75
const BACK = 0.25

export function makeTorso(): PartSet {
  const k = bins()
  const c: V3 = [0, 1.12, -0.18]
  k.add('jacket', skin(TORSO, 96, 60, { round: true, out: c }))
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
    const wing = 1 + 0.14 * v * smooth(0.16, 0, Math.min(u, 1 - u))
    out.set(Math.sin(a) * flare * 1.02 * wing, 0.026 + 0.017 * Math.sin(v * 3.1) * (0.35 + 0.65 * smooth(0, 0.09, Math.min(u, 1 - u))) - 0.036 * v * v, Math.cos(a) * flare * wing)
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
  k.add('skin', skin(sweep([nape([0, -0.112, -0.1]), nape([0, -0.078, -0.052]), nape([0, -0.045, -0.024]), nape([0, -0.01, -0.016])], [[0.0625, 0.061], [0.0565, 0.0575], [0.0555, 0.0565], [0.053, 0.054]]), 14, 36, { round: true, out: nape([0, -0.065, -0.045]) }))
  k.add('tee', skin(sweep([nape([0, -0.112, -0.098]), nape([0, -0.093, -0.074])], [[0.066, 0.067], [0.061, 0.0625]]), 4, 40, { round: true, out: nape([0, -0.1, -0.09]) }))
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
    [[0.004, 0.004], [0.026, 0.029], [0.045, 0.051], [0.057, 0.065], [0.0585, 0.066], [0.0535, 0.0585], [0.051, 0.0545], [0.0495, 0.052]],
    { n: 2.1, folds: (u, a) => smooth(0.18, 0.4, u) * (0.0062 * fold(u * 34 + 5.2 * Math.cos(a + 0.7) + 1.6 * Math.sin(a * 2)) * smooth(0.45, 0.9, u) + 0.0042 * fold(u * 15 + a * 2 + 1.5 * Math.sin(a)) * smooth(0.75, 0.3, u)) },
  )
  upper.add('jacket', skin(sleeve, 84, 40, { round: true, out: [0, 0.1, 0] }), ball(0.049, [0, ARM.upper, 0], [1, 1, 1], 20))
  const fore = bins()
  const cuffed = limb(ARM.fore, [[0.051, 0.053], [0.051, 0.054], [0.047, 0.049], [0.0435, 0.0435], [0.04, 0.039], [0.034, 0.031]], (u, a) => 0.0062 * fold(u * 30 + 4.6 * Math.sin(a + 0.4) + 1.2 * Math.cos(a * 2)) * smooth(0.8, 0.05, u) + 0.0058 * fold(u * 46 + 1.4 * Math.sin(a * 2)) * smooth(0.55, 0.85, u), 0.012)
  fore.add('jacket', skin(cuffed, 76, 36, { round: true }))
  // Gathered cuff.
  fore.add('seam', skin(sweep([[0, ARM.fore - 0.018, 0], [0, ARM.fore + 0.004, 0], [0, ARM.fore + 0.022, 0]], [[0.036, 0.032], [0.039, 0.035], [0.035, 0.031]], { folds: (_u, a) => 0.0007 * Math.sin(a * 16) }), 6, 128, { round: true }))

  const thigh = bins()
  const denim = limb(LEG.thigh, [[0.086, 0.092], [0.089, 0.095], [0.082, 0.086], [0.073, 0.076], [0.069, 0.0705], [0.059, 0.06]], (u, a) => 0.0062 * fold(u * 26 + 4.4 * Math.sin(a) + 1.3 * Math.cos(a * 2)) * (smooth(0.35, 0.02, u) + 0.8 * smooth(0.6, 0.72, u) * smooth(0.86, 0.76, u)) + 0.0028 * fold(u * 12 + a * 2 + Math.sin(a * 2)), 0.03)
  thigh.add('jeans', skin(denim, 80, 38, { round: true }), ball(0.0685, [0, LEG.thigh, 0], [1, 1, 1], 24))
  const shin = bins()
  const lower = limb(LEG.shin, [[0.05, 0.051], [0.0655, 0.067], [0.0625, 0.067], [0.055, 0.059], [0.051, 0.054], [0.058, 0.0635]], (u, a) => (0.003 * smooth(0.4, 0.26, u) * smooth(0.14, 0.26, u) + 0.0062 * smooth(0.6, 0.86, u) * smooth(1, 0.94, u)) * fold(u * 34 + 4 * Math.cos(a) + 1.4 * Math.sin(a * 2)) + 0.0026 * fold(u * 11 + a * 2), 0.01)
  shin.add('jeans', skin(lower, 84, 36, { round: true }))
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
const FACE = { span: (110 * Math.PI) / 180, top: 0.09, bottom: -0.11 }
const hill = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2))

const SHAPE = HEAD_ROWS.map((row) => row.split(' ').map((v) => Number(v) / 1e4))
const COLS = SHAPE[0].length - 1
/** Lowest point of the chin and the crown. */
const CHIN_Y = HEAD_TOP - HEAD_STEP * (SHAPE.length - 1)

const lipEdge = (e: number[], a: number) => {
  const t = Math.min(e.length - 1.0001, ((a * 180) / Math.PI / LIP_CORNER) * (e.length - 1))
  const i = Math.floor(t)
  return (e[i] + (e[i + 1] - e[i]) * (t - i)) / 1e4
}
/**
 * How far the lips stand off the measured face: two soft rolls that meet in a line, the lower one
 * fuller, both thinning to the corners, with a shallow hollow under the lower lip.
 */
function lipShape(a: number, y: number) {
  const out = (a * 180) / Math.PI / LIP_CORNER
  if (out > 1.35 || y > -0.03 || y < -0.066) return 0
  const line = lipEdge(LIPS.line, a)
  const full = Math.sqrt(Math.max(0, 1 - out * out))
  const roll = (t: number) => (t <= 0 || t >= 1 ? 0 : (Math.sin(Math.PI * t ** 0.8)) ** 0.85)
  const upper = roll((y - line) / Math.max(0.0008, lipEdge(LIPS.top, a) - line))
  const lower = roll((line - y) / Math.max(0.0008, line - lipEdge(LIPS.low, a)))
  const seam = hill(y, line, 0.0007) * smooth(1.12, 0.9, out)
  const under = hill(y, lipEdge(LIPS.low, a) - 0.0045, 0.0034) * smooth(1.1, 0.3, out)
  return 0.0005 * upper * full + 0.0013 * lower * full - 0.0009 * seam - 0.0011 * under
}

/** The head as measured from his photo: distance from its axis at an angle (0 ahead) and a height. */
function headRadius(a: number, y: number) {
  const f = clamp01((HEAD_TOP - y) / (HEAD_TOP - CHIN_Y)) * (SHAPE.length - 1)
  const g = Math.min(1, Math.abs(a) / Math.PI) ** (1 / 1.5) * COLS
  const i = Math.min(SHAPE.length - 2, Math.floor(f))
  const j = Math.min(COLS - 1, Math.floor(g))
  const cr = (p: number, q: number, r: number, s: number, t: number) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)))
  const row = (n: number) => {
    const v = SHAPE[Math.max(0, Math.min(SHAPE.length - 1, n))]
    return cr(v[Math.abs(j - 1)], v[j], v[j + 1], v[Math.min(COLS, j + 2)], g - j)
  }
  let r = Math.max(0.002, cr(row(i - 1), row(i), row(i + 1), row(i + 2), f - i))
  // What 468 points are too coarse for: the lips, the groove above them, the wings of the nose.
  const ax = Math.abs(r * Math.sin(a))
  if (Math.abs(a) < 0.6) {
    r += lipShape(Math.abs(a), y)
    r -= 0.0008 * hill(y, -0.03, 0.005) * hill(ax, 0, 0.0026)
    r += 0.0016 * hill(y, -0.0155, 0.0052) * hill(ax, 0.0158, 0.0034)
    r -= 0.0014 * hill(y, -0.0135, 0.007) * hill(ax, 0.0205, 0.0026)
  }
  return r
}

/** The point on the skin at an angle and a height. */
function headAt(a: number, y: number, out: THREE.Vector3) {
  const r = headRadius(a, y)
  out.set(Math.sin(a) * r, y, Math.cos(a) * r)
  return Math.abs(a) < 1.4 && y < 0.02 ? smile(out) : out
}
/** Angle at a place across the mesh: finest at the nose and mouth. */
const across = (u: number) => Math.sign(u * 2 - 1) * Math.abs(u * 2 - 1) ** 1.45 * Math.PI
/** Height at a place down the mesh: rows gather at the mouth, about 0.5 mm apart there. */
const ROWS = (() => {
  const at = [0]
  const n = 400
  for (let i = 1; i <= n; i++) at.push(at[i - 1] + 1 + 3.4 * hill(HEAD_TOP - ((i - 0.5) / n) * (HEAD_TOP - CHIN_Y), -0.044, 0.014))
  return at.map((v) => v / at[n])
})()
function down(v: number) {
  let i = 0
  while (i < ROWS.length - 2 && v > ROWS[i + 1]) i++
  return HEAD_TOP - ((i + (v - ROWS[i]) / (ROWS[i + 1] - ROWS[i])) / (ROWS.length - 1)) * (HEAD_TOP - CHIN_Y)
}
const HEAD: Surface = (u, v, out) => headAt(across(u), down(v), out)

/** At rest, with the smallest lift at the corners of the mouth: content, not smiling. */
function smile(p: THREE.Vector3) {
  const ax = Math.abs(p.x)
  const corner = hill(ax, 0.026, 0.0095) * hill(p.y, -0.043, 0.011)
  p.y += 0.0012 * corner
  p.z -= 0.0006 * corner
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
  const face = skin(HEAD, 152, 190, { round: true, out: [0, 0, 0] })
  const uv = face.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const a = across(uv.getX(i))
    uv.setXY(i, clamp01((a / FACE.span + 1) / 2), 1 - clamp01((down(1 - uv.getY(i)) - FACE.top) / (FACE.bottom - FACE.top)))
  }
  k.add('face', face)
  // His rectangular sunglasses, at the size they have in the photo, wrapped a little round the face.
  const EYE = 0.0145
  const wrap = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      p.setXYZ(i, x, y + EYE, p.getZ(i) + 0.0975 - x * x * 3.2 + y * 0.1)
    }
    g.computeVertexNormals()
    return g
  }
  const outline = (grow: number) => {
    const s = new THREE.Shape()
    const [x0, x1, y0, y1] = [0.009 - grow, 0.0612 + grow, -0.0212 - grow, 0.02 + grow]
    const r = 0.009
    s.moveTo(x0 + r * 0.8, y1).lineTo(x1 - r, y1).quadraticCurveTo(x1, y1, x1 - 0.0005, y1 - r)
    s.lineTo(x1 - 0.004, y0 + r * 1.3).quadraticCurveTo(x1 - 0.005, y0, x1 - 0.005 - r * 1.3, y0)
    s.lineTo(x0 + 0.004 + r * 1.3, y0).quadraticCurveTo(x0 + 0.004, y0, x0 + 0.0025, y0 + r * 1.3)
    s.lineTo(x0, y1 - r).quadraticCurveTo(x0, y1, x0 + r * 0.8, y1)
    return s
  }
  const ring = outline(0.0016)
  ring.holes.push(new THREE.Path(outline(-0.0006).getPoints(10).reverse()))
  const rim = wrap(new THREE.ExtrudeGeometry(ring, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.0009, bevelThickness: 0.0009, bevelSegments: 4, curveSegments: 14 }))
  // The lens fills the frame, bowed forwards a little.
  const edge = outline(0.0003).getSpacedPoints(96)
  const lens: Surface = (u, v, out) => {
    const at = u * 96
    const p = edge[Math.min(95, Math.floor(at))]
    const q = edge[Math.min(96, Math.floor(at) + 1)]
    const t = at - Math.min(95, Math.floor(at))
    const x = 0.035 + (p.x + (q.x - p.x) * t - 0.035) * v
    const y = -0.001 + (p.y + (q.y - p.y) * t + 0.001) * v
    return out.set(x, y + EYE, 0.1008 - x * x * 3.2 + y * 0.1 + 0.0012 * (1 - ((x - 0.035) / 0.0275) ** 2) * (1 - ((y + 0.001) / 0.022) ** 2))
  }
  k.add('gloss', both(rim))
  k.add('shades', both(skin(lens, 96, 12, { v: [0.002, 1], round: true, out: [0.035, 0.01, 0] })))
  k.add('gloss', pipe([[-0.0085, 0.0262, 0.0998], [0, 0.0282, 0.1012], [0.0085, 0.0262, 0.0998]], 0.0019, 8, 8))
  k.add('gloss', both(skin(sweep([[0.0622, 0.0275, 0.0868], [0.0715, 0.0272, 0.077], [0.0775, 0.0245, 0.045], [0.0775, 0.0205, 0.004], [0.0765, 0.014, -0.012]], [[0.0018, 0.0036], [0.0018, 0.0036], [0.0015, 0.003], [0.0014, 0.0026], [0.0012, 0.002]], { across: [1, 0, 0], n: 4 }), 22, 10, { round: true })))

  // Ears: a leaf of cartilage standing a little off the head, with its rolled rim, the inner fold, the bowl and the lobe.
  const rimX = [1, 5, 15, 27, 33, 32, 26, 17, 8, 2, 0, 0]
  const rimY = [17, 27, 32.5, 28, 16, 3, -9, -20, -28, -24, -12, 4]
  const loop = (v: number[], t: number) => through([v[11], ...v, v[0], v[1]], ((((t % 1) + 1) % 1) * 12 + 1) / 14)
  const leaf = (back: boolean): Surface => (u, v, out) => {
    const lobe = smooth(-8, -20, loop(rimY, u))
    const free = smooth(3, 10, loop(rimX, u))
    const x = (13 + (loop(rimX, u) - 13) * v) / 1000
    const y = (5 + (loop(rimY, u) - 5) * v) / 1000
    const relief = (0.0048 * hill(v, 0.9, 0.09) * free + 0.0036 * hill(v, 0.62, 0.11) * free * (1 - lobe) - 0.0055 * smooth(0.5, 0.15, v)) * (1 - 0.75 * lobe) - 0.002 * smooth(0.93, 1, v)
    const n = back ? -0.0035 - 0.007 * (1 - v * v) : relief
    // Turned out from the head by about 24 degrees, and leaning back.
    return out.set(0.0722 + x * 0.4 + n * 0.91, 0.001 + y * 0.985, 0.002 - x * 0.91 - y * 0.17 + n * 0.4)
  }
  const ear = (): THREE.BufferGeometry[] => [
    skin(leaf(false), 72, 26, { round: true, out: [-0.2, 0, -0.1] }),
    skin(leaf(true), 48, 8, { round: true, out: [0.4, 0, 0.2] }),
    ball(0.0052, [0.0748, 0.001, 0.0], [0.6, 1.25, 0.85], 14),
  ]
  k.add('skin', ...ear().map((g) => both(g)))
  return k.done()
}

/** His beard as separate short hairs, sown where it grows in the photo (riderBeard.ts), over the ones in the texture. */
export function makeBeard(amount = 1): PartSet {
  const k = bins()
  const rand = mulberry32(41)
  const p = new THREE.Vector3()
  // Trimmed: no hair hangs over the lips.
  const onLips = (a: number, y: number) => {
    const d = Math.abs(a)
    return (d * 180) / Math.PI < LIP_CORNER + 0.6 && y < lipEdge(LIPS.top, d) + 0.0005 && y > lipEdge(LIPS.low, d) - 0.0012
  }
  const hair = (a: number, y: number, da: number, dy: number, w: number, lift: number) => {
    if (onLips(a, y)) return false
    while (onLips(a + da, y + dy) || onLips(a + da / 2, y + dy / 2)) {
      da *= 0.7
      dy *= 0.7
      if (dy > -0.0006) return false
    }
    const pts: V3[] = []
    for (let i = 0; i <= 4; i++) {
      const t = i / 4
      headAt(a + da * t, y + dy * t, p)
      const flat = Math.hypot(p.x, p.z) || 1
      const up = lift * Math.sin(Math.PI * t * 0.62) - 0.0003
      pts.push([p.x + (p.x / flat) * up, p.y, p.z + (p.z / flat) * up])
    }
    k.add('hair', skin(sweep(pts, [[w, w], [w, w], [w * 0.8, w * 0.8], [w * 0.55, w * 0.55], [w * 0.12, w * 0.12]]), 5, 4, { round: true }))
    return true
  }
  for (let i = 0, tries = 0; i < 820 * amount && tries < 30000; tries++) {
    const row = Math.floor(rand() * BEARD_ROWS.length)
    const deg = rand() * 35
    const thick = Number(BEARD_ROWS[row][Math.floor(deg)]) / 9
    if (rand() > thick ** 1.9) continue
    const s = rand() < 0.5 ? -1 : 1
    const y = BEARD_TOP - (row + rand()) * 0.001
    const a = (s * deg * Math.PI) / 180
    // The tips of the moustache end cleanly, level with the corners of the mouth.
    if (y < -0.0465 && y > -0.0535) continue
    const grew = y > -0.05
      // The moustache is combed out and down from the middle.
      ? hair(a, y, s * (0.03 + 0.05 * rand()) * Math.min(1, deg / 5), -0.0022 - 0.0018 * rand(), 0.00015 + rand() * 0.00012, 0.0005 + rand() * 0.0006)
      : hair(a, y, -a * 0.1 + (rand() - 0.5) * 0.03, -0.0035 - rand() * 0.0035, 0.00016 + rand() * 0.00014, 0.0008 + rand() * 0.001)
    if (grew) i++
  }
  return k.done()
}

/** Lower edge of the hair at an angle from straight ahead: hairline, sideburns, round the ears, nape. */
const hairEdge = (d: number) =>
  0.0705 - 0.0245 * smooth(0.75, 1.08, d) - 0.014 * smooth(1.1, 1.26, d) + 0.004 * smooth(1.36, 1.5, d) - 0.106 * smooth(1.86, 2.5, d)

/** The middle of the skull, which the hair grows away from. */
const CROWN: V3 = [0, 0.024, -0.006]

/** The scalp in a direction from the middle of the skull. */
function scalp(d: THREE.Vector3, out: THREE.Vector3) {
  let lo = 0.02
  let hi = 0.16
  for (let i = 0; i < 15; i++) {
    const r = (lo + hi) / 2
    const x = CROWN[0] + d.x * r
    const y = CROWN[1] + d.y * r
    const z = CROWN[2] + d.z * r
    if (y < HEAD_TOP - 0.0005 && Math.hypot(x, z) < headRadius(Math.atan2(x, z), y)) lo = r
    else hi = r
  }
  return out.set(CROWN[0] + d.x * lo, CROWN[1] + d.y * lo, CROWN[2] + d.z * lo)
}

/** How far the hair stands off the scalp: short at the sides, full on top and at the front, as in the photo. */
function hairDepth(p: THREE.Vector3) {
  const a = Math.atan2(p.x, p.z)
  const d = Math.abs(a)
  const edge = hairEdge(d)
  const top = smooth(0.045, 0.092, p.y)
  const quiff = smooth(-0.02, 0.06, p.z) * smooth(0.06, 0.088, p.y)
  const side = 0.0045 + 0.0075 * smooth(0.015, 0.065, p.y) + 0.008 * smooth(1.9, 2.7, d)
  const full = side * (1 - top) + 0.021 * top + 0.011 * quiff
  // Soft waves across the comb, and fuller on the side it is swept to.
  const wave = 1 + (0.1 * Math.sin(p.z * 95 + p.x * 38) + 0.06 * Math.sin(p.z * 170 - p.x * 60 + 1.3)) * top
  return full * wave * (1 + 0.16 * top * smooth(-0.05, 0.05, p.x)) * smooth(edge - 0.003, edge + 0.014, p.y)
}

/** Which way the hair is combed at a point on the head. */
function comb(p: THREE.Vector3, out: THREE.Vector3) {
  const front = smooth(0.0, 0.075, p.z)
  // The fringe is swept sideways as well, right down to the hairline.
  const top = Math.max(smooth(0.052, 0.088, p.y), 0.8 * front * smooth(0.05, 0.03, Math.abs(p.x + 0.01)))
  // On top it is swept over to his left, lifting at the front; the sides run back and down.
  out.set(0.95 * top, -0.85 * (1 - top) - 0.1, (0.42 - 0.5 * front) * top - 0.62 * (1 - top) * smooth(-0.09, 0.02, p.z))
  return out.normalize()
}

/**
 * His hair: a full dark shape under combed clumps. A clump is a flat, tapering
 * ribbon a few millimetres wide; the fine strands in it are drawn by the material,
 * so from a distance the hair stays calm instead of breaking up into dots.
 */
export function makeHair(locks = 1): PartSet {
  const k = bins()
  const d = new THREE.Vector3()
  const n = new THREE.Vector3()
  const base = new THREE.Vector3()
  const mid = new THREE.Vector3(...CROWN)
  const body: Surface = (u, v, out) => {
    const a = (u * 2 - 1) * Math.PI
    // From the crown down to the hairline at this angle.
    const edge = hairEdge(Math.abs(a)) - 0.002 - 0.0025 * Math.sin(a * 9 + 1) * smooth(1, 0.7, Math.abs(a))
    const low = Math.atan2(headRadius(a, edge), edge - CROWN[1])
    const t = 0.0004 + v * low
    d.set(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t))
    scalp(d, out)
    return out.addScaledVector(d, hairDepth(out) * 0.86 + 0.0006)
  }
  k.add('hair', skin(body, 96, 40, { round: true, out: CROWN }))

  const rand = mulberry32(77)
  const flow = new THREE.Vector3()
  const wide = new THREE.Vector3()
  const grow = (start: THREE.Vector3, len: number, w: number, lift: number, fan: number, flat = 0.3) => {
    const pts: V3[] = []
    const at = start.clone()
    const steps = 8
    let side: V3 = [1, 0, 0]
    for (let q = 0; q <= steps; q++) {
      const t = q / steps
      d.copy(at).sub(mid).normalize()
      scalp(d, base)
      // Over the forehead a lock ends near the hairline, a little lower on the side it is swept to.
      const a = Math.atan2(base.x, base.z)
      const ahead = Math.abs(a)
      if (pts.length > 3 && ahead < 1.2 && base.y < hairEdge(ahead) - 0.001 - 0.01 * smooth(-0.02, 0.045, base.x)) break
      // Beside the ear they stop where the short fade begins.
      if (pts.length > 2 && ahead >= 1.2 && ahead < 1.75 && base.y < hairEdge(ahead) - 0.001) break
      // Rooted under the surface, lying on it, the tip tucked back in.
      const up = Math.max(hairDepth(base), 0.0012) * (0.7 + 0.34 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.82))) + lift * Math.sin(Math.PI * t * 0.85)
      n.copy(base).addScaledVector(d, up)
      pts.push([n.x, n.y, n.z])
      comb(base, flow)
      flow.x += fan * 0.4
      flow.z += fan
      flow.addScaledVector(d, -flow.dot(d)).normalize()
      if (q === 3) side = wide.crossVectors(d, flow).toArray() as V3
      at.copy(base).addScaledVector(flow, len / steps)
    }
    if (pts.length < 3) return
    const shape = (i: number) => Math.sin(Math.PI * Math.min(1, 0.24 + (0.76 * i) / (pts.length - 1))) ** 0.8 + 0.03
    k.add('hair', skin(sweep(pts, pts.map((_, i) => [w * shape(i), Math.max(0.00012, w * flat * shape(i))]), { across: side }), 12, 8, { round: true }))
  }
  const sow = (count: number, pick: () => boolean, one: () => void) => {
    for (let i = 0, tries = 0; i < count && tries < count * 30; tries++) {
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
  const angle = () => Math.abs(Math.atan2(base.x, base.z))
  // Clumps start higher at the temples, where the edge of the hair is clean.
  const temple = () => 0.004 + 0.012 * hill(angle(), 0.95, 0.25)
  // Long clumps on top, swept over; shorter ones round the sides and the back.
  sow(Math.round(420 * locks), () => base.y > 0.06 && inside(temple()), () => grow(base.clone(), 0.05 + rand() * 0.045, 0.0016 + rand() ** 1.5 * 0.0032, rand() ** 2 * 0.003, (rand() - 0.5) * 0.45))
  sow(Math.round(420 * locks), () => base.y <= 0.07 && inside(temple()), () => grow(base.clone(), 0.02 + rand() * 0.022, 0.0012 + rand() * 0.0018, rand() * 0.0009, (rand() - 0.5) * 0.3))
  // A few loose strands over them.
  sow(Math.round(130 * locks), () => base.y > 0.066 && inside(0.004), () => grow(base.clone(), 0.045 + rand() * 0.04, 0.0004 + rand() * 0.0004, 0.001 + rand() * 0.003, (rand() - 0.5) * 0.9, 0.7))
  // The hairline is not a line: fine short hairs grow out of the skin along it.
  sow(Math.round(260 * locks), () => inside(0.001) && !inside(0.01) && angle() < 1.25, () => grow(base.clone(), 0.016 + rand() * 0.016, 0.00022 + rand() * 0.0003, rand() * 0.0008, (rand() - 0.5) * 0.4, 0.7))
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
  k.add('leather', both(skin(sweep([[0.086, -0.045, 0.012], [0.07, -0.068, 0.02], [0.04, -0.09, 0.03], [0, -0.0975, 0.036]], [[0.009, 0.0016], [0.009, 0.0016], [0.009, 0.0016], [0.009, 0.0016]], { across: [0, 0, 1], n: 4 }), 18, 8, { round: true })))
  return k.done()
}

