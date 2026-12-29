/**
 * The superbike's parts: an original litre-class design with no maker's name,
 * logo or model badge. Wheelbase 1.44 m, seat height 0.87 m, 23 degrees of rake.
 */
import * as THREE from 'three'
import type { MatName, PartSet } from './bikeMaterials'
import { ball, block, both, loft, merge, pipe, plate, rod, sections, skin, smooth, sweep, turned, type Surface, type V3 } from './geometry'

export const AXLE_F: V3 = [0, 0.315, 0.74]
export const AXLE_R: V3 = [0, 0.315, -0.7]
export const HEAD_STOCK: V3 = [0, 0.9, 0.49]
export const FORK_LEN = Math.hypot(HEAD_STOCK[1] - AXLE_F[1], AXLE_F[2] - HEAD_STOCK[2])
/** Steering axis tilt: the axle sits ahead of and below the head stock. */
export const RAKE = Math.atan2(AXLE_F[2] - HEAD_STOCK[2], HEAD_STOCK[1] - AXLE_F[1])

type Bins = Partial<Record<MatName, THREE.BufferGeometry[]>>
export function bins() {
  const b: Bins = {}
  return {
    add(name: MatName, ...g: THREE.BufferGeometry[]) {
      ;(b[name] ??= []).push(...g)
    },
    done(): PartSet {
      return Object.fromEntries(Object.entries(b).map(([k, list]) => [k, merge(list)]))
    },
  }
}

/** A painted shell with a dark inner face, so its edges and the inside look right. */
function shell(s: Surface, nu: number, nv: number, o: Parameters<typeof skin>[3] = {}) {
  return [skin(s, nu, nv, o), skin(s, Math.ceil(nu / 2), Math.ceil(nv / 2), { ...o, lift: -0.005, inside: true })] as const
}

// ---------------------------------------------------------------- bodywork
const TANK = loft(
  sections([
    [0.39, [[0, 0.945], [0.05, 0.943], [0.1, 0.925], [0.132, 0.89], [0.13, 0.84], [0.12, 0.79]]],
    [0.29, [[0, 1.02], [0.075, 1.016], [0.14, 0.99], [0.176, 0.94], [0.165, 0.87], [0.145, 0.79]]],
    [0.15, [[0, 1.05], [0.085, 1.046], [0.158, 1.018], [0.194, 0.965], [0.172, 0.885], [0.148, 0.79]]],
    [0.02, [[0, 1.025], [0.075, 1.02], [0.138, 0.992], [0.166, 0.94], [0.143, 0.865], [0.13, 0.78]]],
    [-0.08, [[0, 0.958], [0.055, 0.954], [0.102, 0.932], [0.126, 0.895], [0.12, 0.845], [0.12, 0.78]]],
    [-0.15, [[0, 0.884], [0.045, 0.882], [0.085, 0.872], [0.106, 0.852], [0.11, 0.82], [0.115, 0.77]]],
  ]),
)

const NOSE = loft(
  sections([
    [0.5, [[0, 1.0], [0.1, 0.995], [0.185, 0.955], [0.232, 0.885], [0.234, 0.8], [0.212, 0.73]]],
    [0.66, [[0, 0.966], [0.1, 0.961], [0.18, 0.926], [0.216, 0.856], [0.208, 0.78], [0.176, 0.712]]],
    [0.8, [[0, 0.912], [0.088, 0.908], [0.16, 0.88], [0.19, 0.816], [0.172, 0.754], [0.13, 0.7]]],
    [0.93, [[0, 0.85], [0.066, 0.848], [0.126, 0.826], [0.148, 0.776], [0.128, 0.73], [0.09, 0.694]]],
    [1.015, [[0, 0.802], [0.034, 0.8], [0.062, 0.789], [0.077, 0.764], [0.064, 0.735], [0.045, 0.71]]],
  ]),
)

const FAIRING = loft([
  [[0.216, 0.9, 0.62], [0.236, 0.81, 0.61], [0.23, 0.71, 0.57], [0.214, 0.61, 0.51], [0.196, 0.51, 0.45], [0.166, 0.41, 0.385]],
  [[0.236, 0.895, 0.5], [0.252, 0.805, 0.48], [0.247, 0.705, 0.44], [0.231, 0.605, 0.39], [0.213, 0.505, 0.335], [0.181, 0.4, 0.28]],
  [[0.232, 0.87, 0.385], [0.249, 0.79, 0.35], [0.246, 0.7, 0.31], [0.234, 0.61, 0.27], [0.217, 0.515, 0.22], [0.187, 0.405, 0.165]],
  [[0.206, 0.835, 0.29], [0.228, 0.765, 0.225], [0.23, 0.69, 0.16], [0.222, 0.615, 0.12], [0.21, 0.53, 0.075], [0.186, 0.42, 0.03]],
])

const BELLY = loft(
  sections([
    [0.4, [[0.166, 0.42], [0.164, 0.35], [0.13, 0.285], [0.065, 0.25], [0, 0.245]]],
    [0.22, [[0.186, 0.415], [0.184, 0.32], [0.146, 0.232], [0.072, 0.194], [0, 0.188]]],
    [0.02, [[0.186, 0.43], [0.18, 0.32], [0.142, 0.218], [0.07, 0.182], [0, 0.176]]],
    [-0.18, [[0.17, 0.35], [0.164, 0.285], [0.128, 0.215], [0.062, 0.186], [0, 0.18]]],
    [-0.33, [[0.13, 0.265], [0.124, 0.24], [0.094, 0.212], [0.046, 0.196], [0, 0.192]]],
  ]),
)

const TAIL = loft(
  sections([
    [-0.14, [[0, 0.82], [0.085, 0.816], [0.132, 0.796], [0.132, 0.756], [0.075, 0.728], [0, 0.725]]],
    [-0.4, [[0, 0.856], [0.085, 0.852], [0.132, 0.832], [0.13, 0.792], [0.07, 0.765], [0, 0.762]]],
    [-0.52, [[0, 0.935], [0.066, 0.929], [0.114, 0.9], [0.12, 0.852], [0.066, 0.815], [0, 0.812]]],
    [-0.66, [[0, 0.984], [0.054, 0.98], [0.096, 0.956], [0.102, 0.912], [0.056, 0.87], [0, 0.866]]],
    [-0.82, [[0, 1.004], [0.038, 1.002], [0.066, 0.985], [0.07, 0.952], [0.042, 0.92], [0, 0.916]]],
    [-0.94, [[0, 1.006], [0.024, 1.005], [0.042, 0.996], [0.044, 0.978], [0.028, 0.962], [0, 0.96]]],
  ]),
)

const SEAT = loft(
  sections([
    [-0.1, [[0, 0.872], [0.06, 0.868], [0.1, 0.85], [0.112, 0.815]]],
    [-0.22, [[0, 0.872], [0.09, 0.872], [0.136, 0.852], [0.142, 0.81]]],
    [-0.38, [[0, 0.88], [0.1, 0.882], [0.15, 0.862], [0.152, 0.815]]],
    [-0.47, [[0, 0.905], [0.09, 0.903], [0.138, 0.878], [0.142, 0.83]]],
    [-0.51, [[0, 0.94], [0.07, 0.934], [0.112, 0.905], [0.12, 0.855]]],
  ]),
)

const SCREEN = loft([
  [[0, 0.93, 0.825], [0.07, 0.925, 0.808], [0.128, 0.915, 0.755], [0.172, 0.93, 0.65], [0.188, 0.955, 0.56]],
  [[0, 1.0, 0.75], [0.07, 0.994, 0.736], [0.126, 0.978, 0.695], [0.165, 0.974, 0.615], [0.18, 0.98, 0.55]],
  [[0, 1.068, 0.66], [0.062, 1.062, 0.652], [0.114, 1.042, 0.625], [0.152, 1.014, 0.575], [0.168, 1.0, 0.53]],
  [[0, 1.112, 0.57], [0.054, 1.107, 0.566], [0.1, 1.084, 0.553], [0.134, 1.044, 0.535], [0.155, 1.012, 0.515]],
])

/** Body, frame and engine: everything that moves with the frame. */
export function makeBody(): PartSet {
  const k = bins()

  // Fairing, one side at a time, because the lettering differs.
  const panel = (right: boolean) => {
    const s: Surface = (u, v, out) => {
      FAIRING(u, v, out)
      if (right) out.x = -out.x
      return out
    }
    const [skinned, liner] = shell(s, 34, 30, { out: 'x' })
    const uv = skinned.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setX(i, right ? 1 - uv.getX(i) * 0.5 : uv.getX(i) * 0.5)
    k.add('livery', skinned)
    k.add('matte', liner)
  }
  panel(false)
  panel(true)
  // The vent behind the front wheel, with two blades across it, and the fasteners.
  k.add('matte', skin(FAIRING, 14, 8, { u: [0.36, 0.86], v: (t) => [0.3 + t * 0.03, 0.44 - t * 0.07], lift: 0.002, out: 'x', mirror: true }))
  for (const v of [0.335, 0.385]) k.add('gloss', skin(FAIRING, 14, 2, { u: [0.38, 0.84 - (v - 0.335) * 2], v: [v, v + 0.014], lift: 0.007, out: 'x', mirror: true }))
  const p = new THREE.Vector3()
  for (const [u, v] of [[0.08, 0.08], [0.08, 0.62], [0.9, 0.1], [0.92, 0.6], [0.5, 0.95], [0.12, 0.92]]) {
    FAIRING(u, v, p)
    k.add('alloy', both(rod([p.x - 0.004, p.y, p.z], [p.x + 0.0025, p.y, p.z], 0.0065, 10)))
  }

  const [nose, noseIn] = shell(NOSE, 34, 26, { mirror: true })
  k.add('paint', nose)
  k.add('matte', noseIn)
  // Close the tip, then the ram-air mouth under it.
  const mouth: Surface = (u, v, out) => {
    NOSE(1, v, out)
    const t = u * u
    return out.set(out.x * (1 - u), out.y + (0.755 - out.y) * u, out.z - 0.04 * Math.sin(Math.min(1, t * 2.5) * 1.57))
  }
  k.add('gloss', skin(mouth, 10, 20, { mirror: true, out: [0, 0.76, 0.6] }))
  for (const y of [0.74, 0.76, 0.779]) k.add('cast', block(0.146 - Math.abs(y - 0.764) * 1.5, 0.004, 0.012, [0, y, 1.002], 0.002))
  k.add('matte', block(0.13, 0.05, 0.16, [0, 0.71, 0.92], 0.02, 0.05))
  // Headlights: a dark glass blade each side, a running light along its upper edge and a projector inside.
  k.add('lens', skin(NOSE, 16, 8, { u: [0.6, 0.955], v: (t) => [0.47 - t * 0.02, 0.8 - t * 0.12], lift: 0.0018, mirror: true, out: [0, 0.8, 0.7] }))
  k.add('lamp', skin(NOSE, 16, 1, { u: [0.6, 0.955], v: (t) => [0.485 - t * 0.02, 0.515 - t * 0.025], lift: 0.004, mirror: true, out: [0, 0.8, 0.7] }))
  const round = (at: number, mid: number, ru: number, rv: number, lift: number) =>
    skin(NOSE, 18, 6, { u: [at - ru, at + ru], v: (t) => [mid - rv * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), mid + rv * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))], lift, mirror: true, out: [0, 0.8, 0.7] })
  for (const [at, mid, size] of [[0.725, 0.632, 1], [0.838, 0.607, 0.86]]) {
    k.add('alloy', round(at, mid, 0.047 * size, 0.079 * size, 0.0032))
    k.add('matte', round(at, mid, 0.039 * size, 0.066 * size, 0.0042))
    k.add('lamp', round(at, mid, 0.027 * size, 0.046 * size, 0.0052))
  }
  // Black blades beside the screen, and small wings on the flanks.
  k.add('gloss', skin(NOSE, 20, 5, { u: [0.02, 0.6], v: (t) => [0.3 + t * 0.05, 0.38 + t * 0.02], lift: 0.0015, mirror: true, out: [0, 0.8, 0.7] }))
  const wing = sweep([[0.2, 0.795, 0.72], [0.265, 0.8, 0.705], [0.302, 0.782, 0.69], [0.308, 0.735, 0.68]], [[0.075, 0.007], [0.062, 0.006], [0.05, 0.006], [0.04, 0.004]], { across: [0, 0, 1] })
  k.add('carbon', both(skin(wing, 18, 14, { round: true })))
  k.add('glass', skin(SCREEN, 20, 18, { mirror: true, out: [0, 0.7, 0.4] }))
  // Edges: panels have a thickness, and the screen a rubber trim.
  k.add('rubber', both(rim(SCREEN, [[0, 1], [1, 1], [1, 0]], 0.0032)), both(rim(SCREEN, [[0, 0], [0, 1]], 0.0026)))
  k.add('paint', both(rim(FAIRING, [[0, 0.6], [0, 0], [1, 0]], 0.0036)), both(rim(FAIRING, [[1, 0], [1, 0.27]], 0.0036)), both(rim(NOSE, [[0, 0.98], [0, 0.3]], 0.0034)), both(rim(NOSE, [[0, 1], [1, 1]], 0.0034)))
  k.add('gloss', both(rim(FAIRING, [[0, 0.6], [0, 1], [1, 1], [1, 0.27]], 0.0036)), both(rim(BELLY, [[0, 0.9], [0, 0], [1, 0], [1, 0.9]], 0.0036)))
  k.add('gloss', both(rim(NOSE, [[1, 0], [1, 1]], 0.0042)))
  for (const [u, v] of [[0.16, 0.86], [0.6, 0.93]]) {
    SCREEN(u, v, p)
    k.add('steel', both(ball(0.0055, [p.x + 0.001, p.y, p.z], [1, 1, 1], 8)))
  }

  const [tank] = shell(TANK, 40, 30, { mirror: true, out: [0, 0.85, 0.1] })
  k.add('paint', tank)
  k.add('gloss', skin(TANK, 30, 4, { u: [0.02, 0.98], v: (t) => [0, 0.085 - 0.03 * t], lift: 0.0012, mirror: true, out: [0, 0.85, 0.1] }))
  k.add('matte', skin(TANK, 16, 10, { u: [0.42, 0.9], v: (t) => [0.74 - 0.2 * t, 0.96], lift: 0.0025, mirror: true, out: [0, 0.85, 0.1] }))
  // Filler cap with its ring of bolts.
  const cap = turned([[0, 0.006], [0.03, 0.006], [0.034, 0.003], [0.043, 0.003], [0.046, 0], [0.046, -0.01]].map(([r, x]) => [r, -x] as [number, number]).reverse(), 28)
  cap.rotateZ(Math.PI / 2).rotateX(0.12)
  k.add('alloy', cap.translate(0, 1.052, 0.17))
  for (let i = 0; i < 6; i++) k.add('steel', ball(0.0035, [Math.sin((i / 6) * 6.283) * 0.038, 1.056 - Math.cos((i / 6) * 6.283) * 0.0045, 0.17 + Math.cos((i / 6) * 6.283) * 0.038], [1, 0.8, 1], 8))
  // Cover between the tank and the yoke.
  k.add('matte', block(0.24, 0.06, 0.16, [0, 0.915, 0.43], 0.025, 0.1))

  const [tail, tailIn] = shell(TAIL, 36, 22, { mirror: true, out: [0, 0.86, -0.55] })
  k.add('paint', tail)
  k.add('matte', tailIn)
  k.add('gloss', skin(TAIL, 20, 5, { u: [0.42, 0.97], v: (t) => [0.5 + t * 0.03, 0.62 + t * 0.02], lift: 0.0015, mirror: true, out: [0, 0.86, -0.55] }))
  k.add('white', skin(TAIL, 20, 1, { u: [0.42, 0.97], v: (t) => [0.47 + t * 0.03, 0.49 + t * 0.03], lift: 0.0018, mirror: true, out: [0, 0.86, -0.55] }))
  k.add('seat', skin(SEAT, 24, 20, { mirror: true, out: [0, 0.8, -0.3] }))
  for (const u of [0.32, 0.62]) k.add('matte', skin(SEAT, 2, 16, { u: [u, u + 0.012], v: [0, 0.85], lift: 0.0015, mirror: true, out: [0, 0.8, -0.3] }))

  // Tail light: two slanted bars around a dark housing.
  k.add('gloss', block(0.074, 0.04, 0.03, [0, 0.982, -0.935], 0.012, -0.25))
  k.add('tail', both(block(0.05, 0.009, 0.014, [0.03, 0.99, -0.948], 0.004, 0, 0.35, 0.22)), block(0.03, 0.006, 0.01, [0, 0.974, -0.95], 0.003))

  // Plate holder, plate light and slim rear indicators.
  k.add('matte', skin(sweep([[0, 0.9, -0.76], [0, 0.82, -0.86], [0, 0.74, -0.925], [0, 0.66, -0.94]], [[0.035, 0.012], [0.03, 0.01], [0.04, 0.008], [0.05, 0.005]], { n: 4 }), 12, 14, { round: true }))
  k.add('matte', block(0.186, 0.112, 0.006, [0, 0.705, -0.942], 0.004, 0.16))
  const tag = new THREE.PlaneGeometry(0.176, 0.102).rotateY(Math.PI).rotateX(0.16)
  k.add('plate', tag.translate(0, 0.7055, -0.9462))
  k.add('matte', both(rod([0.03, 0.79, -0.9], [0.105, 0.793, -0.9], 0.005, 8)))
  k.add('amber', both(block(0.05, 0.012, 0.016, [0.118, 0.794, -0.9], 0.005)))

  // Mirrors on slim arms, with indicators in their leading edge.
  k.add('gloss', both(skin(sweep([[0.15, 0.965, 0.66], [0.21, 1.0, 0.665], [0.255, 1.03, 0.64]], [[0.018, 0.006], [0.014, 0.006], [0.012, 0.007]], { across: [0, 0, 1] }), 12, 10, { round: true })))
  const mirror = sweep([[0.225, 1.03, 0.625], [0.25, 1.035, 0.632], [0.3, 1.043, 0.632], [0.35, 1.045, 0.622], [0.372, 1.042, 0.612]], [[0.004, 0.012], [0.024, 0.032], [0.03, 0.038], [0.022, 0.03], [0.003, 0.008]], { across: [0, 0, 1], n: 2.4 })
  k.add('gloss', both(skin(mirror, 20, 20, { round: true })))
  const glassFace = new THREE.CircleGeometry(1, 28).rotateY(Math.PI)
  k.add('mirror', both(glassFace.scale(0.058, 0.029, 1).rotateX(-0.06).rotateY(0.1).translate(0.3, 1.043, 0.6005)))
  k.add('amber', both(block(0.045, 0.006, 0.008, [0.318, 1.043, 0.659], 0.003, 0, 0.18)))

  // ------------------------------------------------------ frame and engine
  k.add('alloy', both(skin(sweep([[0.05, 0.9, 0.45], [0.115, 0.86, 0.37], [0.158, 0.76, 0.2], [0.166, 0.64, 0.02], [0.152, 0.5, -0.13], [0.142, 0.4, -0.18]], [[0.02, 0.045], [0.022, 0.05], [0.02, 0.05], [0.02, 0.048], [0.022, 0.05], [0.02, 0.03]], { n: 4.5 }), 34, 22, { round: true })))
  const spar = sweep([[0.05, 0.9, 0.45], [0.115, 0.86, 0.37], [0.158, 0.76, 0.2], [0.166, 0.64, 0.02], [0.152, 0.5, -0.13], [0.142, 0.4, -0.18]], [[0.02, 0.045], [0.022, 0.05], [0.02, 0.05], [0.02, 0.048], [0.022, 0.05], [0.02, 0.03]], { n: 4.5 })
  // Machined pockets and the bolts that hold the engine.
  for (const [u0, u1] of [[0.3, 0.46], [0.49, 0.62], [0.65, 0.76]]) k.add('matte', both(skin(spar, 10, 4, { u: [u0, u1], v: (t) => [-0.07 + 0.03 * (2 * t - 1) ** 6, 0.07 - 0.03 * (2 * t - 1) ** 6], lift: 0.0012 })))
  k.add('steel', both(rod([0.15, 0.462, -0.14], [0.182, 0.462, -0.14], 0.024, 6)))
  k.add('steel', both(ball(0.011, [0.186, 0.655, 0.045], [0.6, 1, 1], 6)), both(ball(0.011, [0.178, 0.79, 0.25], [0.6, 1, 1], 6)))
  // Subframe under the tail.
  k.add('cast', both(rod([0.12, 0.72, -0.08], [0.085, 0.8, -0.5], 0.012, 8)), both(rod([0.14, 0.56, -0.12], [0.09, 0.775, -0.42], 0.011, 8)))
  // Crankcase, forward-leaning cylinder block and head.
  k.add('cast', block(0.33, 0.2, 0.36, [0, 0.38, 0.02], 0.04), block(0.3, 0.17, 0.2, [0, 0.5, -0.05], 0.035), block(0.33, 0.21, 0.17, [0, 0.555, 0.15], 0.025, 0.32), block(0.35, 0.075, 0.2, [0, 0.675, 0.195], 0.03, 0.32), block(0.2, 0.09, 0.24, [0, 0.27, 0.0], 0.03))
  for (let i = 0; i < 5; i++) k.add('alloy', block(0.336, 0.004, 0.176, [0, 0.488 + i * 0.03, 0.128 + i * 0.01], 0.002, 0.32))
  // Clutch cover on the right, alternator cover on the left, both ringed with bolts.
  const cover = (r: number): [number, number][] => [[r + 0.012, 0], [r + 0.012, 0.01], [r, 0.014], [r - 0.006, 0.026], [r * 0.7, 0.034], [r * 0.66, 0.03], [0.012, 0.032], [0, 0.033]]
  const left = turned(cover(0.066), 32, [0.162, 0.385, 0.1])
  const right = turned(cover(0.082), 36).scale(-1, 1, 1)
  // Scaling by -1 turned the faces inside out.
  const ri = right.index!
  for (let i = 0; i < ri.count; i += 3) {
    const t = ri.getX(i + 1)
    ri.setX(i + 1, ri.getX(i + 2))
    ri.setX(i + 2, t)
  }
  right.computeVertexNormals()
  k.add('alloy', left, right.translate(-0.162, 0.405, -0.03))
  for (const [x, y, z, r] of [[0.174, 0.385, 0.1, 0.072], [-0.174, 0.405, -0.03, 0.088]])
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      k.add('steel', ball(0.0055, [x, y + Math.sin(a) * r, z + Math.cos(a) * r], [0.8, 1, 1], 6))
    }
  k.add('cast', both(block(0.03, 0.11, 0.12, [0.158, 0.47, -0.1], 0.012)))

  // Radiator and oil cooler, bowed towards the front wheel, with their hoses.
  const bowed = (w: number, h: number, y: number, z: number): Surface => (u, v, out) => out.set((u - 0.5) * w, y + (0.5 - v) * h, z + Math.cos((u - 0.5) * 2.2) * 0.05 + (0.5 - v) * h * 0.24)
  k.add('radiator', skin(bowed(0.36, 0.27, 0.63, 0.335), 16, 2, { out: [0, 0.6, 0] }), skin(bowed(0.24, 0.1, 0.425, 0.315), 12, 2, { out: [0, 0.4, 0] }))
  k.add('alloy', both(block(0.03, 0.29, 0.045, [0.19, 0.63, 0.352], 0.008, 0.23)))
  k.add('rubber', both(pipe([[0.18, 0.72, 0.35], [0.19, 0.74, 0.27], [0.15, 0.68, 0.22]], 0.014, 10)))
  // Four headers sweep down from the head into one collector.
  for (const x of [-0.12, -0.042, 0.042, 0.12])
    k.add('titanium', pipe([[x, 0.6, 0.25], [x, 0.555, 0.312], [x * 0.95, 0.44, 0.322], [x * 0.75, 0.3, 0.27], [x * 0.4 - 0.02, 0.235, 0.13], [-0.05, 0.225, 0.0]], 0.019, 26, 10))
  k.add('titanium', pipe([[-0.05, 0.225, 0.02], [-0.07, 0.225, -0.12], [-0.12, 0.25, -0.25], [-0.17, 0.3, -0.36]], 0.032, 16, 12))

  for (const [sheet, lin] of [shell(BELLY, 28, 22, { mirror: true, out: [0, 0.34, 0.05] })]) {
    k.add('gloss', sheet)
    k.add('matte', lin)
  }
  k.add('paint', skin(BELLY, 24, 5, { u: [0.06, 0.94], v: (t) => [0.2 + 0.05 * t, 0.36 - 0.02 * t], lift: 0.0015, mirror: true, out: [0, 0.34, 0.05] }))

  // Short silencer on the right: titanium sleeve, carbon end cap, open tip.
  const can = sweep([[-0.158, 0.285, -0.33], [-0.176, 0.312, -0.4], [-0.196, 0.352, -0.5], [-0.208, 0.38, -0.57]], [[0.03, 0.034], [0.044, 0.06], [0.046, 0.064], [0.042, 0.058]], { n: 3 })
  k.add('titanium', skin(can, 24, 24, { round: true }))
  k.add('carbon', skin(sweep([[-0.207, 0.378, -0.565], [-0.212, 0.39, -0.595], [-0.216, 0.4, -0.62]], [[0.044, 0.06], [0.043, 0.058], [0.034, 0.046]], { n: 3 }), 10, 24, { round: true }))
  k.add('steel', rod([-0.213, 0.392, -0.6], [-0.2185, 0.406, -0.634], 0.026, 20))
  k.add('matte', rod([-0.2185, 0.406, -0.634], [-0.2187, 0.4065, -0.6352], 0.022, 20))
  k.add('steel', skin(can, 1, 24, { u: [0.3, 0.325], round: true, lift: 0.002 }), skin(can, 1, 24, { u: [0.86, 0.885], round: true, lift: 0.002 }))

  // Swingarm: braced arms, a bridge ahead of the tyre, the axle and its adjusters.
  const arm: V3[] = [[0.112, 0.46, -0.14], [0.124, 0.475, -0.28], [0.132, 0.43, -0.45], [0.134, 0.345, -0.62], [0.134, 0.315, -0.735]]
  k.add('alloy', both(skin(sweep(arm, [[0.02, 0.045], [0.017, 0.05], [0.015, 0.042], [0.014, 0.034], [0.014, 0.028]], { n: 4.5 }), 28, 20, { round: true })))
  k.add('alloy', block(0.24, 0.07, 0.07, [0, 0.465, -0.26], 0.02))
  k.add('steel', both(rod([0.12, 0.315, -0.7], [0.158, 0.315, -0.7], 0.019, 6)), both(block(0.008, 0.034, 0.05, [0.15, 0.315, -0.7], 0.004)))
  // Rear shock: a coil around its damper.
  k.add('steel', rod([0, 0.48, -0.21], [0, 0.72, -0.13], 0.014, 12))
  const coil: V3[] = Array.from({ length: 64 }, (_, i) => {
    const t = i / 63
    return [Math.cos(t * 44) * 0.032, 0.52 + t * 0.16, -0.197 + t * 0.053 + Math.sin(t * 44) * 0.032]
  })
  k.add('paint', pipe(coil, 0.0055, 190, 5))

  // Chain on the left: links along both runs and round the sprocket.
  const run: [number, number][] = []
  const R = 0.088
  for (let i = 0; i < 40; i++) run.push([-0.1 - (i / 40) * 0.6, 0.455 - (i / 40) * (0.455 - 0.315 - R)])
  for (let i = 0; i <= 18; i++) run.push([-0.7 - Math.sin((i / 18) * Math.PI) * R, 0.315 + Math.cos((i / 18) * Math.PI) * R])
  for (let i = 1; i < 40; i++) run.push([-0.7 + (i / 40) * 0.6, 0.315 - R + (i / 40) * (0.375 - 0.315 + R)])
  run.forEach(([z, y], i) => {
    const n = run[Math.min(run.length - 1, i + 1)]
    const q = i === run.length - 1 ? run[i - 1] : n
    const g = new THREE.BoxGeometry(i % 2 ? 0.012 : 0.017, 0.011, 0.0135)
    g.rotateX(-Math.atan2(q[1] - y, q[0] - z))
    k.add('steel', g.translate(0.108, y, z))
  })
  k.add('gloss', skin(sweep([[0.112, 0.49, -0.24], [0.112, 0.475, -0.42], [0.112, 0.435, -0.62]], [[0.016, 0.004], [0.016, 0.004], [0.014, 0.004]], { n: 5 }), 12, 12, { round: true }))

  // Rear hugger.
  k.add('carbon', ...shell(guard(0.332, 0.105, 0.5, 1.75), 24, 20, { mirror: true, out: [0, 0, 0] }).map((g) => g.translate(...AXLE_R)))

  // Rearsets: hanger plates, pegs, heel guards, brake and shift levers.
  const hanger = new THREE.Shape()
  hanger.moveTo(-0.17, 0.5).lineTo(-0.2, 0.52).lineTo(-0.3, 0.43).lineTo(-0.29, 0.385).lineTo(-0.23, 0.37).lineTo(-0.16, 0.44)
  k.add('alloy', both(plate(hanger, 0.012, [0.168, 0, 0], 0.002)))
  k.add('steel', both(turned([[0.0, 0], [0.011, 0], [0.011, 0.01], [0.009, 0.014], [0.011, 0.018], [0.009, 0.026], [0.011, 0.034], [0.009, 0.042], [0.011, 0.05], [0.009, 0.058], [0.012, 0.066], [0.012, 0.07], [0, 0.071]], 12, [0.172, 0.4, -0.245])))
  k.add('carbon', both(block(0.004, 0.1, 0.075, [0.172, 0.475, -0.3], 0.002)))
  k.add('steel', both(pipe([[0.18, 0.4, -0.22], [0.186, 0.4, -0.15], [0.19, 0.415, -0.105]], 0.0055, 8)), both(rod([0.182, 0.415, -0.105], [0.225, 0.415, -0.105], 0.007, 10)))
  k.add('rubber', both(rod([0.196, 0.415, -0.105], [0.226, 0.415, -0.105], 0.0095, 10)))

  // Rear caliper under the arm on the right.
  k.add('gold', block(0.036, 0.05, 0.085, [-0.105, 0.24, -0.64], 0.012, -0.5))
  k.add('rubber', pipe([[-0.112, 0.255, -0.6], [-0.13, 0.38, -0.45], [-0.13, 0.43, -0.25]], 0.004, 14, 6))
  return k.done()
}

/** A rounded edge along a surface, through points given as [u, v]. */
function rim(s: Surface, corners: [number, number][], r: number) {
  const parts: THREE.BufferGeometry[] = []
  const p = new THREE.Vector3()
  for (let i = 0; i + 1 < corners.length; i++) {
    const [a, b] = [corners[i], corners[i + 1]]
    parts.push(pipe(Array.from({ length: 13 }, (_, k) => s(a[0] + ((b[0] - a[0]) * k) / 12, a[1] + ((b[1] - a[1]) * k) / 12, p).toArray() as V3), r, 30, 6))
  }
  return merge(parts)
}

/** Half a mudguard: an arc round the wheel at the origin, from angle a0 to a1 (0 ahead, half a turn behind). */
function guard(r: number, w: number, a0: number, a1: number): Surface {
  const prof = (v: number): [number, number] => {
    const side = smooth(0.45, 1, v)
    return [w * Math.min(1, v * 1.75) * (1 - 0.05 * side), r - 0.004 * v - 0.05 * side * side - 0.008 * smooth(0.2, 0.6, v)]
  }
  return (u, v, out) => {
    const a = a0 + (a1 - a0) * u
    const [x, rr] = prof(v)
    // The ends sweep back at the edges.
    const b = a + (u < 0.5 ? 1 : -1) * 0.12 * v * v * Math.abs(u - 0.5) * 2
    return out.set(x, Math.sin(b) * rr, Math.cos(b) * rr)
  }
}

// ------------------------------------------------------------------ wheels
/** A wheel around the x axis: tyre, cast rim with split spokes, drilled discs. */
export function makeWheel(front: boolean): PartSet {
  const k = bins()
  const w = front ? 0.06 : 0.092
  const rimW = front ? 0.046 : 0.074
  const crown: [number, number][] = [[0.221, -rimW], [0.238, -w * 0.97], [0.262, -w]]
  for (let i = 0; i <= 14; i++) {
    const a = -1 + (i / 14) * 2
    crown.push([0.27 + 0.045 * Math.sqrt(1 - (Math.abs(a) * 0.985) ** 2.2), a * w * 0.995])
  }
  crown.push([0.262, w], [0.238, w * 0.97], [0.221, rimW])
  const tyre = turned(crown, 64)
  // Along the profile rather than by point index, so the tread sits on the crown.
  const uv = tyre.attributes.uv as THREE.BufferAttribute
  const at = tyre.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const r = Math.hypot(at.getY(i), at.getZ(i))
    uv.setY(i, 0.5 + (Math.sign(at.getX(i)) * (Math.abs(at.getX(i)) + Math.max(0, 0.275 - r) * 0.9)) / (2 * (w + 0.05)))
  }
  k.add('tyre', tyre)
  k.add('gloss', turned([[0.205, -rimW * 0.6], [0.213, -rimW - 0.002], [0.226, -rimW - 0.003], [0.227, -rimW + 0.004]], 60), turned([[0.227, rimW - 0.004], [0.226, rimW + 0.003], [0.213, rimW + 0.002], [0.205, rimW * 0.6]], 60))
  // The well between the flanges faces the hub.
  k.add('gloss', turned([[0.205, rimW * 0.62], [0.196, rimW * 0.3], [0.196, -rimW * 0.3], [0.205, -rimW * 0.62]], 60))
  k.add('paint', both(turned([[0.2235, rimW + 0.0033], [0.217, rimW + 0.0036]], 60)))
  k.add('gloss', turned([[0, -w], [0.03, -w], [0.034, -0.045], [0.052, -0.03], [0.052, 0.03], [0.034, 0.045], [0.03, w], [0, w]], 28))
  k.add('steel', turned([[0, -w - 0.004], [0.017, -w - 0.004], [0.017, w + 0.004], [0, w + 0.004]], 18))
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const a = (i / 5) * Math.PI * 2
      const pt = (r: number, d: number): V3 => [0, Math.cos(a + d) * r, Math.sin(a + d) * r]
      const spoke = sweep([pt(0.04, 0.05 * s), pt(0.09, 0.045 * s), pt(0.145, 0.13 * s), pt(0.202, 0.235 * s)], [[0.022, 0.012], [0.019, 0.0085], [0.017, 0.0075], [0.02, 0.011]], { n: 3 })
      k.add('gloss', skin(spoke, 10, 8, { round: true }))
    }
  for (const x of front ? [0.073, -0.073] : [-0.101]) {
    const [r0, r1] = front ? [0.112, 0.16] : [0.07, 0.11]
    const disc = new THREE.Shape()
    disc.absarc(0, 0, r1, 0, Math.PI * 2, false)
    const hub = new THREE.Path()
    hub.absarc(0, 0, r0, 0, Math.PI * 2, true)
    disc.holes.push(hub)
    const rows = front ? 3 : 2
    const spots = front ? 20 : 14
    for (let i = 0; i < spots * rows; i++) {
      const row = i % rows
      const a = ((i + row * 0.18) / (spots * rows)) * Math.PI * 2
      const r = r0 + ((r1 - r0) * (row + 0.8)) / (rows + 0.6)
      const hole = new THREE.Path()
      const h = 0.0036
      hole.moveTo(Math.cos(a) * r + h, Math.sin(a) * r)
      for (let q = 5; q > 0; q--) hole.lineTo(Math.cos(a) * r + Math.cos((q / 6) * 6.283) * h, Math.sin(a) * r + Math.sin((q / 6) * 6.283) * h)
      disc.holes.push(hole)
    }
    k.add('steel', plate(disc, 0.0055, [x, 0, 0]))
    // The carrier: a star bolted to the hub that holds the floating disc.
    const s = Math.sign(x)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      k.add('cast', skin(sweep([[x - s * 0.012, Math.cos(a) * 0.03, Math.sin(a) * 0.03], [x - s * 0.005, Math.cos(a + 0.05) * (0.03 + r0) * 0.5, Math.sin(a + 0.05) * (0.03 + r0) * 0.5], [x, Math.cos(a) * r0, Math.sin(a) * r0]], [[0.0025, 0.009], [0.0025, 0.0055], [0.003, 0.008]], { n: 4 }), 6, 8, { round: true }))
      k.add('steel', rod([x - 0.006, Math.cos(a) * r0 * 1.02, Math.sin(a) * r0 * 1.02], [x + 0.006, Math.cos(a) * r0 * 1.02, Math.sin(a) * r0 * 1.02], 0.007, 10))
    }
  }
  if (!front) {
    // Sprocket with its teeth.
    const teeth = new THREE.Shape()
    const n = 42
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2
      const r = i % 2 ? 0.0845 : 0.092
      if (i) teeth.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      else teeth.moveTo(r, 0)
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const hole = new THREE.Path()
      hole.absarc(Math.cos(a) * 0.058, Math.sin(a) * 0.058, 0.015, 0, Math.PI * 2, true)
      teeth.holes.push(hole)
    }
    k.add('gold', plate(teeth, 0.006, [0.108, 0, 0]))
  }
  return k.done()
}

// ------------------------------------------------------------- steering
/** Where the gloves hold the bars, in the steering frame (left side). */
export const GRIP: V3 = [0.312, 0.021, -0.055]

/** Fork, yokes and bars, in the steering frame: origin at the head stock, +y up the steering axis. */
export function makeFork() {
  const k = bins()
  const ax = -FORK_LEN
  const leg = (r: [number, number][], x: number, y0: number) => {
    const g = new THREE.LatheGeometry(r.map(([a, y]) => new THREE.Vector2(a, y)), 20)
    return g.translate(x, y0, 0)
  }
  for (const x of [0.105, -0.105]) {
    k.add('steel', rod([x, ax + 0.03, 0], [x, ax + 0.22, 0], 0.0215, 20))
    k.add('gold', leg([[0.0245, 0], [0.0285, 0.004], [0.0285, 0.1], [0.031, 0.12], [0.031, 0.3], [0.0275, 0.33], [0.0275, 0.5]], x, ax + 0.205))
    k.add('gloss', leg([[0.0235, 0], [0.027, 0.002], [0.027, 0.016], [0.024, 0.018]], x, ax + 0.19))
    // Axle foot, radial caliper mount and the preload cap.
    k.add('cast', block(0.05, 0.085, 0.062, [x, ax + 0.005, 0], 0.016), block(0.026, 0.12, 0.05, [x * 0.93, ax + 0.07, -0.045], 0.01, -0.35))
    k.add('paint', leg([[0, 0.012], [0.013, 0.012], [0.015, 0.008], [0.022, 0.006], [0.022, 0]].reverse() as [number, number][], x, ax + 0.703))
    // Four-piston caliper hugging the disc behind the leg.
    const c: V3 = [Math.sign(x) * 0.075, ax + 0.075, -0.115]
    k.add('gold', block(0.052, 0.108, 0.05, c, 0.014, -0.42), block(0.06, 0.03, 0.036, [c[0], c[1] - 0.026, c[2] + 0.012], 0.012, -0.42), block(0.06, 0.03, 0.036, [c[0], c[1] + 0.026, c[2] - 0.012], 0.012, -0.42))
    k.add('steel', rod([c[0] - 0.032, c[1], c[2]], [c[0] + 0.032, c[1], c[2]], 0.005, 8))
    k.add('rubber', pipe([[c[0], c[1] + 0.05, c[2] - 0.02], [x * 1.05, ax + 0.27, -0.055], [x * 0.95, -0.2, -0.045], [0.03 * Math.sign(x), -0.12, -0.03]], 0.0042, 22, 6))
  }
  // Yokes, steering nut and damper.
  const yoke = new THREE.Shape()
  yoke.moveTo(-0.142, -0.03).quadraticCurveTo(-0.142, 0.036, -0.1, 0.036).quadraticCurveTo(-0.04, 0.02, 0, 0.03).quadraticCurveTo(0.04, 0.02, 0.1, 0.036).quadraticCurveTo(0.142, 0.036, 0.142, -0.03)
  yoke.quadraticCurveTo(0.09, -0.046, 0, -0.05).quadraticCurveTo(-0.09, -0.046, -0.142, -0.03)
  for (const [y, name] of [[0.05, 'alloy'], [-0.155, 'cast']] as const) {
    const g = new THREE.ExtrudeGeometry(yoke, { depth: 0.026, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 10 })
    k.add(name, g.rotateX(-Math.PI / 2).translate(0, y - 0.013, 0))
  }
  k.add('steel', rod([0, 0.05, 0], [0, 0.084, 0], 0.021, 6))
  // Clip-on bars, bar ends, levers, master cylinders, reservoirs and switches.
  const bar = both(rod([0.1, 0.03, -0.008], [0.372, 0.017, -0.068], 0.011, 14))
  k.add('gloss', bar, both(turned([[0.031, -0.014], [0.038, -0.012], [0.038, 0.012], [0.031, 0.014]], 20).rotateZ(Math.PI / 2).translate(0.105, 0.028, 0)))
  const grip: [number, number][] = [[0.0205, -0.058], [0.0205, -0.052]]
  for (let i = 0; i < 9; i++) grip.push([0.0172, -0.05 + i * 0.011], [0.0184, -0.046 + i * 0.011])
  grip.push([0.0184, 0.052], [0.016, 0.056])
  k.add('rubber', both(turned(grip, 18).rotateY(0.215).rotateZ(-0.047).translate(...GRIP)))
  k.add('alloy', both(turned([[0.012, 0], [0.0165, 0.003], [0.0165, 0.02], [0.012, 0.024], [0, 0.024]], 16).rotateY(0.215).translate(0.366, 0.018, -0.067)))
  k.add('gloss', both(skin(sweep([[0.232, 0.02, 0.0], [0.27, 0.017, 0.016], [0.32, 0.012, 0.012], [0.365, 0.008, -0.005], [0.382, 0.007, -0.008]], [[0.009, 0.006], [0.0065, 0.005], [0.0055, 0.005], [0.0055, 0.005], [0.007, 0.007]], { across: [0, 0, 1] }), 18, 10, { round: true })))
  k.add('cast', both(block(0.04, 0.034, 0.048, [0.234, 0.027, -0.03], 0.012)), both(block(0.05, 0.024, 0.024, [0.212, 0.03, 0.006], 0.008)))
  k.add('gloss', rod([-0.2, 0.05, 0.02], [-0.2, 0.086, 0.02], 0.017, 16), rod([-0.2, 0.086, 0.02], [-0.2, 0.091, 0.02], 0.019, 16))
  k.add('paint', both(block(0.01, 0.007, 0.01, [0.232, 0.045, -0.044], 0.003)))
  k.add('rubber', both(pipe([[0.21, 0.022, 0.012], [0.15, 0.03, 0.06], [0.08, -0.02, 0.055], [0.03, -0.12, 0.02]], 0.0045, 16, 6)))

  // Front mudguard: at the axle in bike-aligned axes, turning with the fork.
  const m = bins()
  const [top, inner] = shell(guard(0.338, 0.072, 0.72, 2.62), 32, 20, { mirror: true, out: [0, 0, 0] })
  m.add('paint', top)
  m.add('matte', inner)
  // Stays from the mudguard to the fork legs.
  m.add('cast', both(rod([0.074, 0.292, -0.06], [0.1, 0.24, -0.1], 0.006, 8)), both(rod([0.074, 0.3, 0.0], [0.1, 0.24, -0.1], 0.006, 8)))
  return { steering: k.done(), guard: m.done(), axle: ax }
}
