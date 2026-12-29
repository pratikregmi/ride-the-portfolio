/**
 * The cars, drawn as a handful of instanced meshes: painted bodies, dark
 * glass and tyres, headlights, taillights that brighten when braking, soft
 * pools of headlight on the road ahead and contact shadows underneath.
 */
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Car } from './traffic'

type Stops = [number, number][]

/** A smooth curve through a few (at, value) pairs, in rising order of `at`. */
const curve = (stops: Stops) => (at: number) => {
  let i = 0
  while (i < stops.length - 2 && at > stops[i + 1][0]) i++
  const [a, va] = stops[i]
  const [b, vb] = stops[i + 1]
  const t = Math.min(1, Math.max(0, (at - a) / (b - a)))
  return va + (vb - va) * t * t * (3 - 2 * t)
}

/** A hull along z: its bottom, top and half width, how square it is, and how far it leans in towards the top. */
type Hull = { from: number; to: number; low: (z: number) => number; top: (z: number) => number; wide: (z: number) => number; square: number; lean: number }

/** A point on a hull. `v` runs over the car from the left sill (0) across the top (0.5) to the right sill (1). */
function on(h: Hull, z: number, v: number, lift: number): [number, number, number] {
  const a = (v * 1.5 - 0.25) * Math.PI
  const c = Math.cos(a)
  const s = Math.sin(a)
  const px = Math.sign(c) * Math.abs(c) ** (2 / h.square)
  const py = Math.sign(s) * Math.abs(s) ** (2 / h.square)
  const mid = (h.low(z) + h.top(z)) / 2
  const tall = (h.top(z) - h.low(z)) / 2
  const x = px * h.wide(z) * (1 - h.lean * Math.max(0, py))
  return [x + c * lift, mid + py * tall + s * lift, z]
}

/** Part of a hull's skin as triangles, from z0 to z1 and v0 to v1, in one flat colour. */
function skin(h: Hull, z0: number, z1: number, v0: number, v1: number, nz: number, nv: number, lift: number, shade: number) {
  const g = new THREE.PlaneGeometry(1, 1, nv, nz)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i <= nz; i++)
    for (let j = 0; j <= nv; j++) p.setXYZ(i * (nv + 1) + j, ...on(h, z0 + ((z1 - z0) * i) / nz, v0 + ((v1 - v0) * j) / nv, lift))
  g.computeVertexNormals()
  return part(g, shade)
}

/** Closes a hull at one end with a slightly domed panel. */
function cap(h: Hull, z: number, out: number) {
  const g = new THREE.PlaneGeometry(1, 1, 30, 5)
  const p = g.attributes.position as THREE.BufferAttribute
  const mid = (h.low(z) + h.top(z)) / 2
  for (let i = 0; i <= 5; i++)
    for (let j = 0; j <= 30; j++) {
      const t = i / 5
      const [x, y] = on(h, z, j / 30, 0)
      p.setXYZ(i * 31 + j, x * (1 - t), mid + (y - mid) * (1 - t), z + out * Math.sin((t * Math.PI) / 2))
    }
  g.computeVertexNormals()
  return part(g, 1)
}

function part(g: THREE.BufferGeometry, shade: number) {
  const out = g.index ? g.toNonIndexed() : g
  if (out !== g) g.dispose()
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k)
  const n = out.attributes.position.count
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3))
  return out
}

function merge(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list, false)!
  list.forEach((p) => p.dispose())
  return g
}

const SHELL: Hull = {
  from: -2.25,
  to: 2.25,
  low: curve([[-2.25, 0.36], [-1.95, 0.25], [1.95, 0.24], [2.25, 0.32]]),
  top: curve([[-2.25, 0.84], [-2.05, 1.0], [-1.6, 1.03], [0.7, 0.98], [1.6, 0.85], [2.12, 0.72], [2.25, 0.6]]),
  wide: curve([[-2.25, 0.74], [-2.0, 0.86], [-1.3, 0.92], [1.2, 0.92], [1.95, 0.85], [2.25, 0.68]]),
  square: 5,
  lean: 0.13,
}
const CABIN: Hull = {
  from: -1.72,
  to: 1.05,
  low: () => 0.7,
  top: curve([[-1.72, 0.98], [-0.95, 1.4], [-0.3, 1.45], [0.22, 1.41], [1.05, 0.95]]),
  wide: curve([[-1.72, 0.7], [-1.1, 0.8], [0.4, 0.81], [1.05, 0.72]]),
  square: 3.6,
  lean: 0.24,
}

function carGeometry() {
  const body = merge([
    skin(SHELL, SHELL.from, SHELL.to, 0, 1, 40, 30, 0, 1),
    cap(SHELL, SHELL.from, -0.05),
    cap(SHELL, SHELL.to, 0.06),
    // roof, and the pillars down each side
    skin(CABIN, -1.0, 0.24, 0.327, 0.673, 10, 12, 0.012, 1),
    ...[0.17, 0.83].flatMap((v) => {
      const [v0, v1] = v < 0.5 ? [v, 0.335] : [0.665, v]
      return [skin(CABIN, -0.4, -0.32, v0, v1, 1, 6, 0.01, 0.12), skin(CABIN, -1.3, -1.0, v0, v1, 4, 6, 0.012, 1), skin(CABIN, 0.24, 0.31, v0, v1, 1, 6, 0.012, 1)]
    }),
    ...[0.93, -0.93].map((x) => part(new THREE.SphereGeometry(0.1, 10, 8).scale(1.1, 0.68, 0.7).translate(x, 1.03, 0.72), 1)),
  ])
  const dark: THREE.BufferGeometry[] = []
  for (const side of [1, -1])
    for (const z of [1.36, -1.38]) {
      const x = SHELL.wide(z)
      const disc = (r: number, depth: number, out: number, shade: number, n = 30) =>
        dark.push(part(new THREE.CylinderGeometry(r, r, depth, n).rotateZ(Math.PI / 2).translate(side * (x + out - depth / 2), 0.325, z), shade))
      // the arch, only above the axle
      dark.push(part(new THREE.CircleGeometry(0.4, 24, 0, Math.PI).rotateY((side * Math.PI) / 2).translate(side * (x + 0.004), 0.3, z), 0.004))
      disc(0.325, 0.24, 0.008, 0.012) // tyre
      disc(0.225, 0.03, 0.014, 0.3) // rim
      for (let i = 0; i < 5; i++) {
        const gap = new THREE.CircleGeometry(0.048, 8).rotateY((side * Math.PI) / 2)
        const a = (i / 5) * Math.PI * 2
        dark.push(part(gap.translate(side * (x + 0.0155), 0.325 + Math.sin(a) * 0.135, z + Math.cos(a) * 0.135), 0.008))
      }
    }
  const glass = merge([
    skin(CABIN, CABIN.from, CABIN.to, 0.12, 0.88, 26, 24, 0, 0.03),
    // sills, grille and the rear valance
    skin(SHELL, -1.9, 1.9, 0.02, 0.125, 10, 2, 0.006, 0.02),
    skin(SHELL, -1.9, 1.9, 0.875, 0.98, 10, 2, 0.006, 0.02),
    part(new THREE.BoxGeometry(0.86, 0.15, 0.05).translate(0, 0.44, 2.285), 0.015),
    part(new THREE.BoxGeometry(0.9, 0.1, 0.05).translate(0, 0.44, -2.27), 0.02),
    // number plates
    part(new THREE.BoxGeometry(0.42, 0.11, 0.02).translate(0, 0.44, 2.315), 0.55),
    part(new THREE.BoxGeometry(0.42, 0.11, 0.02).translate(0, 0.64, -2.3), 0.55),
    part(new THREE.BoxGeometry(1.44, 0.03, 3.7).translate(0, 0.32, 0), 0.004),
    ...dark,
  ])
  const pair = (z0: number, z1: number, v0: number, v1: number) => [skin(SHELL, z0, z1, v0, v1, 5, 5, 0.008, 1), skin(SHELL, z0, z1, 1 - v1, 1 - v0, 5, 5, 0.008, 1)]
  const head = merge(pair(1.98, 2.215, 0.231, 0.292))
  const tail = merge([...pair(-2.24, -2.02, 0.214, 0.3), part(new THREE.BoxGeometry(0.42, 0.02, 0.03).translate(0, 1.38, -1.09), 1)])
  return { body, glass, head, tail }
}

const poolVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`
const poolFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
uniform float uShadow;
varying vec2 vUv;
void main() {
  if (uShadow > 0.5) {
    vec2 d = (vUv - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.55, 1.0, length(d * vec2(1.0, 0.92)))) * 0.62;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    return;
  }
  // a cone of light: widening and fading with distance from the car
  float along = vUv.y;
  float spread = mix(0.18, 0.5, along);
  float across = abs(vUv.x - 0.5);
  float a = (1.0 - smoothstep(spread * 0.55, spread, across)) * smoothstep(0.0, 0.08, along) * pow(1.0 - along, 1.6) * uStrength;
  gl_FragColor = vec4(uColor * a, a);
}
`

export function Cars({ cars, lowPower }: { cars: Car[]; lowPower: boolean }) {
  const kit = useMemo(() => {
    const g = carGeometry()
    const n = cars.length
    const bodyMat = new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.26, envMapIntensity: 1.9, vertexColors: true, side: THREE.DoubleSide })
    const glassMat = new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.16, envMapIntensity: 1.8, vertexColors: true, side: THREE.DoubleSide })
    // The street lamps overhead: paint and glass facing up catch the most light.
    for (const m of [bodyMat, glassMat])
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `vec3 upDir = normalize((viewMatrix * vec4(0.25, 1.0, 0.1, 0.0)).xyz);
           float lampLight = max(0.0, dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), upDir));
           totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.68) * (0.16 + 0.62 * lampLight) + vec3(1.0, 0.84, 0.62) * 0.16 * pow(lampLight, 9.0);`,
        )
      }
    const headMat = new THREE.MeshBasicMaterial({ color: '#fff4dc', toneMapped: false, side: THREE.DoubleSide })
    const tailMat = new THREE.MeshBasicMaterial({ color: '#ff1a2a', toneMapped: false, side: THREE.DoubleSide })
    const body = new THREE.InstancedMesh(g.body, bodyMat, n)
    const glass = new THREE.InstancedMesh(g.glass, glassMat, n)
    const head = new THREE.InstancedMesh(g.head, headMat, n)
    const tail = new THREE.InstancedMesh(g.tail, tailMat, n)
    const c = new THREE.Color()
    cars.forEach((car, i) => {
      body.setColorAt(i, c.set(car.color))
      tail.setColorAt(i, c.setScalar(0.45))
    })
    const quad = new THREE.PlaneGeometry(1, 1)
    quad.rotateX(-Math.PI / 2)
    const poolGeo = quad.clone()
    // the pool starts at the car's nose and runs 18 m ahead
    poolGeo.translate(0, 0, 0.5)
    const poolMat = new THREE.ShaderMaterial({
      vertexShader: poolVertex,
      fragmentShader: poolFragment,
      uniforms: { uColor: { value: new THREE.Color().setRGB(1, 0.92, 0.78) }, uStrength: { value: 0.32 }, uShadow: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const shadowMat = new THREE.ShaderMaterial({
      vertexShader: poolVertex,
      fragmentShader: poolFragment,
      uniforms: { uColor: { value: new THREE.Color(0) }, uStrength: { value: 1 }, uShadow: { value: 1 } },
      transparent: true,
      depthWrite: false,
    })
    // uv.y should run along the pool, from the car outwards
    const uv = poolGeo.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, n)
    const shadows = new THREE.InstancedMesh(quad, shadowMat, n)
    for (const m of [body, glass, head, tail, pools, shadows]) {
      m.frustumCulled = false
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    }
    pools.renderOrder = 1
    shadows.renderOrder = 1
    return { body, glass, head, tail, pools, shadows, mats: [bodyMat, glassMat, headMat, tailMat, poolMat, shadowMat], geos: [g.body, g.glass, g.head, g.tail, quad, poolGeo] }
  }, [cars])

  useFrame(() => {
    const o = tmp
    const tc = tmpColor
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i]
      o.position.set(car.x, 0, car.z)
      o.rotation.set(0, car.heading, 0)
      o.scale.set(1, 1, 1)
      o.updateMatrix()
      kit.body.setMatrixAt(i, o.matrix)
      kit.glass.setMatrixAt(i, o.matrix)
      kit.head.setMatrixAt(i, o.matrix)
      kit.tail.setMatrixAt(i, o.matrix)
      kit.tail.setColorAt(i, tc.setScalar(car.braking ? 1 : 0.42))
      o.position.set(car.x, 0.025, car.z)
      o.scale.set(2.3, 1, 4.9)
      o.updateMatrix()
      kit.shadows.setMatrixAt(i, o.matrix)
      const fx = Math.sin(car.heading)
      const fz = Math.cos(car.heading)
      o.position.set(car.x + fx * 2.2, 0.03, car.z + fz * 2.2)
      o.scale.set(7, 1, 18)
      o.updateMatrix()
      kit.pools.setMatrixAt(i, o.matrix)
    }
    for (const m of [kit.body, kit.glass, kit.head, kit.tail, kit.pools, kit.shadows]) m.instanceMatrix.needsUpdate = true
    if (kit.tail.instanceColor) kit.tail.instanceColor.needsUpdate = true
  })

  useEffect(
    () => () => {
      kit.mats.forEach((m) => m.dispose())
      kit.geos.forEach((g) => g.dispose())
      for (const m of [kit.body, kit.glass, kit.head, kit.tail, kit.pools, kit.shadows]) m.dispose()
    },
    [kit],
  )

  return (
    <>
      <primitive object={kit.body} />
      <primitive object={kit.glass} />
      <primitive object={kit.head} />
      <primitive object={kit.tail} />
      {!lowPower && <primitive object={kit.pools} />}
      <primitive object={kit.shadows} />
    </>
  )
}

const tmp = new THREE.Object3D()
const tmpColor = new THREE.Color()
