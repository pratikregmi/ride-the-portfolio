/**
 * Street furniture, all instanced: lamp posts (three a side on every block,
 * their pools of light are drawn by the ground shader at the same spots),
 * traffic signals on the kerb-side corner of every approach, running the
 * same timings the cars and the autopilot obey, street trees, and the
 * barrier along the city's edge.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../scene/cityLayout'
import { disposePoints, makeGlow, usePixelScale } from './City'
import { COMMON, FINISH, LAMP_COLOR, shared } from './shaders'
import { lightAt, type Axis } from './traffic'
import { COLS, EDGE, LINES } from './world'

const KERB = 0.15
const BLOCK_CENTRES = Array.from({ length: COLS }, (_, k) => (k - (COLS - 1) / 2) * 72)

function mergeParts(parts: THREE.BufferGeometry[]) {
  const flat = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g
    if (out !== g) g.dispose()
    for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name)
    return out
  })
  const g = mergeGeometries(flat, false)!
  flat.forEach((p) => p.dispose())
  return g
}

const boxAt = (w: number, h: number, d: number, x: number, y: number, z: number) => {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  return g
}
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 8) => {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg)
  g.translate(x, y + h / 2, z)
  return g
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]) {
  const m = new THREE.InstancedMesh(geo, mat, mats.length)
  mats.forEach((mm, i) => m.setMatrixAt(i, mm))
  m.computeBoundingSphere()
  return m
}

function disposeMesh(m: THREE.Mesh | THREE.InstancedMesh) {
  m.geometry.dispose()
  const mat = m.material
  if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
  else mat.dispose()
  if (m instanceof THREE.InstancedMesh) m.dispose()
}

// -------------------------------------------------------------------- lamps
/** Lamp heads hang 7 m from the road's centre line, 8 m up, at block centre and 18 m either side. */
export function lampHeads() {
  const out: { x: number; z: number; ry: number; px: number; pz: number }[] = []
  for (const L of LINES)
    for (const c of BLOCK_CENTRES)
      for (const off of [-18, 0, 18])
        for (const s of [-1, 1]) {
          // along z (vertical road): pole at x = L + 9s, arm towards the road
          out.push({ x: L + s * 7, z: c + off, px: L + s * 9, pz: c + off, ry: s > 0 ? Math.PI : 0 })
          out.push({ x: c + off, z: L + s * 7, px: c + off, pz: L + s * 9, ry: s > 0 ? Math.PI / 2 : -Math.PI / 2 })
        }
  return out
}

function Lamps({ heads }: { heads: ReturnType<typeof lampHeads> }) {
  const kit = useMemo(() => {
    const post = mergeParts([cyl(0.13, 0.08, 8.2, 0, 0, 0), boxAt(2.1, 0.1, 0.1, 1.0, 8.08, 0), boxAt(0.75, 0.16, 0.34, 2.0, 8.0, 0), cyl(0.22, 0.2, 0.5, 0, 0, 0)])
    const lens = mergeParts([boxAt(0.62, 0.03, 0.26, 2.0, 7.91, 0)])
    const o = new THREE.Object3D()
    const mats = heads.map((h) => {
      o.position.set(h.px, KERB, h.pz)
      o.rotation.set(0, h.ry, 0)
      o.updateMatrix()
      return o.matrix.clone()
    })
    const posts = instanced(post, new THREE.MeshStandardMaterial({ color: '#4a505c', metalness: 0.25, roughness: 0.55, emissive: new THREE.Color('#14120f') }), mats)
    const lenses = instanced(lens, new THREE.MeshBasicMaterial({ color: LAMP_COLOR.clone().multiplyScalar(11), toneMapped: false }), mats)
    const glow = makeGlow(heads.length)
    const pos = glow.geometry.attributes.position as THREE.BufferAttribute
    const col = glow.geometry.attributes.color as THREE.BufferAttribute
    const size = glow.geometry.attributes.aSize as THREE.BufferAttribute
    heads.forEach((h, i) => {
      pos.setXYZ(i, h.x, KERB + 7.88, h.z)
      col.setXYZ(i, LAMP_COLOR.r * 0.9, LAMP_COLOR.g * 0.8, LAMP_COLOR.b * 0.66)
      size.setX(i, 2.6)
    })
    return { posts, lenses, glow }
  }, [heads])
  usePixelScale(kit.glow.material as THREE.ShaderMaterial)
  useEffect(
    () => () => {
      disposeMesh(kit.posts)
      disposeMesh(kit.lenses)
      disposePoints(kit.glow)
    },
    [kit],
  )
  return (
    <>
      <primitive object={kit.posts} />
      <primitive object={kit.lenses} />
      <primitive object={kit.glow} />
    </>
  )
}

// ------------------------------------------------------------------ signals
interface Head {
  i: number
  j: number
  axis: Axis
  x: number
  z: number
  /** Direction the lenses face (towards the traffic they control). */
  ry: number
}

function signalHeads(): Head[] {
  const out: Head[] = []
  const o = 9.3
  LINES.forEach((Lx, i) =>
    LINES.forEach((Lz, j) => {
      // kerb-side corner on the near left of each approach (traffic keeps left)
      out.push({ i, j, axis: 'z', x: Lx - o, z: Lz + o, ry: 0 }) // heading -z, faces +z
      out.push({ i, j, axis: 'z', x: Lx + o, z: Lz - o, ry: Math.PI }) // heading +z, faces -z
      out.push({ i, j, axis: 'x', x: Lx + o, z: Lz + o, ry: Math.PI / 2 }) // heading -x, faces +x
      out.push({ i, j, axis: 'x', x: Lx - o, z: Lz - o, ry: -Math.PI / 2 }) // heading +x, faces -x
    }),
  )
  return out.filter((h) => Math.abs(h.x) < EDGE && Math.abs(h.z) < EDGE)
}

const LENS_Y = [4.42, 4.07, 3.72] // red, amber, green
const ON = [new THREE.Color('#ff2a1f'), new THREE.Color('#ffae1a'), new THREE.Color('#22e07a')].map((c) => c.multiplyScalar(5))
const OFF = [new THREE.Color('#2a0806'), new THREE.Color('#2a1d05'), new THREE.Color('#052414')]

export function Signals({ clock }: { clock: { current: number } }) {
  const heads = useMemo(signalHeads, [])
  const kit = useMemo(() => {
    const body = mergeParts([cyl(0.1, 0.08, 4.0, 0, 0, 0), boxAt(0.42, 1.12, 0.3, 0, 4.07, 0), boxAt(0.5, 0.06, 0.36, 0, 4.66, 0.02)])
    const o = new THREE.Object3D()
    const mats = heads.map((h) => {
      o.position.set(h.x, KERB, h.z)
      o.rotation.set(0, h.ry, 0)
      o.updateMatrix()
      return o.matrix.clone()
    })
    const poles = instanced(body, new THREE.MeshStandardMaterial({ color: '#3a3f49', metalness: 0.25, roughness: 0.55, emissive: new THREE.Color('#0f0e0c') }), mats)
    const lenses = LENS_Y.map((y, k) => {
      const g = new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14)
      g.rotateX(Math.PI / 2)
      g.translate(0, y, 0.17)
      const m = instanced(g, new THREE.MeshBasicMaterial({ toneMapped: false }), mats)
      heads.forEach((_, i) => m.setColorAt(i, OFF[k]))
      return m
    })
    const glow = makeGlow(heads.length)
    const size = glow.geometry.attributes.aSize as THREE.BufferAttribute
    heads.forEach((_, i) => size.setX(i, 1.6))
    return { poles, lenses, glow, state: new Int8Array(heads.length).fill(-1) }
  }, [heads])
  usePixelScale(kit.glow.material as THREE.ShaderMaterial)
  const last = useRef(-1)

  useFrame(() => {
    const t = clock.current
    if (Math.abs(t - last.current) < 0.2) return
    last.current = t
    const pos = kit.glow.geometry.attributes.position as THREE.BufferAttribute
    const col = kit.glow.geometry.attributes.color as THREE.BufferAttribute
    let changed = false
    heads.forEach((h, i) => {
      const light = lightAt(h.i, h.j, h.axis, t)
      const lensIndex = light === 0 ? 2 : light === 1 ? 1 : 0
      if (kit.state[i] === lensIndex) return
      changed = true
      if (kit.state[i] >= 0) kit.lenses[kit.state[i]].setColorAt(i, OFF[kit.state[i]])
      kit.lenses[lensIndex].setColorAt(i, ON[lensIndex])
      kit.state[i] = lensIndex
      // glow just in front of the lit lens
      const fx = Math.sin(h.ry) * 0.3
      const fz = Math.cos(h.ry) * 0.3
      pos.setXYZ(i, h.x + fx, KERB + LENS_Y[lensIndex], h.z + fz)
      const c = ON[lensIndex]
      col.setXYZ(i, c.r * 0.12, c.g * 0.12, c.b * 0.12)
    })
    if (changed) {
      kit.lenses.forEach((m) => m.instanceColor && (m.instanceColor.needsUpdate = true))
      pos.needsUpdate = true
      col.needsUpdate = true
    }
  })

  useEffect(
    () => () => {
      disposeMesh(kit.poles)
      kit.lenses.forEach(disposeMesh)
      disposePoints(kit.glow)
    },
    [kit],
  )
  return (
    <>
      <primitive object={kit.poles} />
      {kit.lenses.map((m, k) => (
        <primitive key={k} object={m} />
      ))}
      <primitive object={kit.glow} />
    </>
  )
}

// -------------------------------------------------------------------- trees
const leafVertex = /* glsl */ `
attribute vec2 aRoad;
attribute vec2 aAt;
varying vec2 vAt;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vN;
varying vec2 vRoad;
varying float vDeep;
varying float vTone;
uniform float uTime;
void main() {
  vUv = uv;
  // Leaves share the normal of the crown they belong to, so it shades as one soft shape.
  vec3 c = position - vec3(0.0, 4.7, 0.0);
  vDeep = clamp(length(c / vec3(2.3, 1.9, 2.3)), 0.0, 1.0);
  vec4 wp = instanceMatrix * vec4(position, 1.0);
  float gust = sin(uTime * 0.9 + wp.x * 0.35 + wp.z * 0.27) * 0.035 + sin(uTime * 2.3 + position.x * 3.0 + wp.z) * 0.012;
  wp.x += gust * vDeep;
  wp.y += gust * 0.4 * vDeep;
  vWorld = (modelMatrix * wp).xyz;
  vN = normalize(mat3(instanceMatrix) * normalize(c * vec3(1.0, 1.3, 1.0)));
  vRoad = aRoad;
  vAt = aAt;
  vTone = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`
const leafFragment = /* glsl */ `
${COMMON}
uniform sampler2D uLeaf;
varying vec2 vAt;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vN;
varying vec2 vRoad;
varying float vDeep;
varying float vTone;
vec3 lampOn(vec3 lp, vec3 n) {
  vec3 L = lp - vWorld;
  float d2 = dot(L, L);
  L *= inversesqrt(d2);
  // Leaves let light through, so the far side glows a little too.
  float wrap = max(0.0, (dot(n, L) + 0.35) / 1.35);
  return uLampColor * wrap * 26.0 / (d2 + 6.0);
}
void main() {
  vec4 t = texture2D(uLeaf, vUv);
  if (t.a < 0.42) discard;
  vec3 n = normalize(vN);
  vec3 leaf = mix(vec3(0.05, 0.11, 0.035), vec3(0.11, 0.13, 0.035), vTone) * (0.55 + 0.9 * t.r);
  vec3 light = vec3(0.05, 0.06, 0.1) + vec3(0.14, 0.17, 0.26) * max(0.0, dot(n, uMoonDir) * 0.6 + 0.4);
  // the lamps on either side of it along the kerb
  vec3 road = vec3(vRoad.x, 0.0, vRoad.y);
  vec3 along = vec3(-road.z, 0.0, road.x);
  vec3 at = vec3(vAt.x, 8.0, vAt.y);
  light += lampOn(at + road * 3.3 + along * 9.0, n) + lampOn(at + road * 3.3 - along * 9.0, n);
  vec3 Lh;
  light += vec3(1.0, 0.97, 0.92) * headlight(vWorld, n, Lh) * 12.0;
  vec3 col = leaf * light * mix(0.35, 1.15, vDeep * vDeep);
  gl_FragColor = vec4(fogged(col, vWorld), 1.0);
  ${FINISH}
}
`

/** A spray of leaves, white to grey, for the crowns. */
function leafTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const rand = mulberry32(12)
  for (let i = 0; i < 150; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * 104
    const tone = Math.round(70 + 185 * rand())
    ctx.save()
    ctx.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r)
    ctx.rotate(a + (rand() - 0.5) * 2)
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`
    ctx.beginPath()
    ctx.ellipse(0, 0, 15 + rand() * 6, 5.5 + rand() * 3, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 4
  return tex
}

/** The crown: leaf sprays facing every way, placed through three rounded clumps. */
function crownGeometry(sprays: number) {
  const rand = mulberry32(77)
  const clumps = [
    { x: 0, y: 5.0, z: 0, r: 1.75 },
    { x: 1.05, y: 4.35, z: 0.4, r: 1.25 },
    { x: -0.85, y: 4.4, z: -0.75, r: 1.3 },
    { x: -0.2, y: 4.3, z: 1.05, r: 1.15 },
  ]
  const parts: THREE.BufferGeometry[] = []
  const o = new THREE.Object3D()
  for (let i = 0; i < sprays; i++) {
    const k = clumps[i % clumps.length]
    const y = 1 - (2 * (i + 0.5)) / sprays
    const a = i * 2.39996
    const ring = Math.sqrt(1 - y * y)
    const d = k.r * (0.55 + 0.45 * rand())
    const g = new THREE.PlaneGeometry(1.5, 1.5)
    o.position.set(k.x + Math.cos(a) * ring * d, k.y + y * d * 0.8, k.z + Math.sin(a) * ring * d)
    o.lookAt(o.position.x * 2 - k.x + rand() - 0.5, o.position.y * 2 - k.y + rand() - 0.5, o.position.z * 2 - k.z + rand() - 0.5)
    o.rotateZ(rand() * 6.28)
    o.scale.setScalar(0.75 + rand() * 0.45)
    o.updateMatrix()
    g.applyMatrix4(o.matrix)
    parts.push(g)
  }
  const g = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  return g
}

function Trees({ light }: { light: boolean }) {
  const kit = useMemo(() => {
    const rand = mulberry32(31)
    // `road` points from the tree to its street, where the lamps are.
    const spots: { x: number; z: number; s: number; road: [number, number] }[] = []
    for (const L of LINES)
      for (const c of BLOCK_CENTRES)
        for (const off of [-9, 9])
          for (const side of [-1, 1]) {
            if (rand() < 0.45) spots.push({ x: L + side * 10.3, z: c + off, s: 0.8 + rand() * 0.45, road: [-side, 0] })
            if (rand() < 0.45) spots.push({ x: c + off, z: L + side * 10.3, s: 0.8 + rand() * 0.45, road: [0, -side] })
          }
    // a ring of trees round the stupa
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.26
      spots.push({ x: Math.cos(a) * 18.5, z: Math.sin(a) * 18.5, s: 1.1, road: [-Math.cos(a), -Math.sin(a)] })
    }
    const kept = spots.filter((p) => Math.abs(p.x) < EDGE - 1 && Math.abs(p.z) < EDGE - 1)
    // A trunk that forks into the crown.
    const branch = (x: number, z: number) => {
      const g = new THREE.CylinderGeometry(0.045, 0.1, 1.9, 6)
      g.translate(0, 0.95, 0)
      g.rotateZ(-x * 0.55)
      g.rotateX(z * 0.55)
      g.translate(0, 2.7, 0)
      return g
    }
    const trunkGeo = mergeParts([cyl(0.2, 0.12, 2.9, 0, 0, 0, 9), branch(1, 0.4), branch(-0.8, -0.7), branch(-0.2, 1)])
    const crownGeo = crownGeometry(light ? 44 : 92)
    crownGeo.setAttribute('aRoad', new THREE.InstancedBufferAttribute(new Float32Array(kept.flatMap((t) => t.road)), 2))
    crownGeo.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(kept.flatMap((t) => [t.x, t.z])), 2))
    const o = new THREE.Object3D()
    const mats = kept.map((t, i) => {
      o.position.set(t.x, KERB, t.z)
      o.rotation.set(0, i * 2.3, 0)
      o.scale.setScalar(t.s)
      o.updateMatrix()
      return o.matrix.clone()
    })
    const trunks = instanced(trunkGeo, new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.95, emissive: new THREE.Color('#2b2017'), emissiveIntensity: 0.5 }), mats)
    const leaf = leafTexture()
    const crowns = instanced(
      crownGeo,
      new THREE.ShaderMaterial({ vertexShader: leafVertex, fragmentShader: leafFragment, uniforms: { ...shared, uLeaf: { value: leaf } }, side: THREE.DoubleSide }),
      mats,
    )
    return { trunks, crowns, leaf }
  }, [light])
  useEffect(
    () => () => {
      disposeMesh(kit.trunks)
      disposeMesh(kit.crowns)
      kit.leaf.dispose()
    },
    [kit],
  )
  return (
    <>
      <primitive object={kit.trunks} />
      <primitive object={kit.crowns} />
    </>
  )
}

// ------------------------------------------------------------------ barrier
function Barrier() {
  const kit = useMemo(() => {
    const E = EDGE + 0.5
    const geo = mergeParts([
      boxAt(1.0, 1.0, E * 2 + 1, E, 0.5, 0),
      boxAt(1.0, 1.0, E * 2 + 1, -E, 0.5, 0),
      boxAt(E * 2 + 1, 1.0, 1.0, 0, 0.5, E),
      boxAt(E * 2 + 1, 1.0, 1.0, 0, 0.5, -E),
    ])
    const stripe = mergeParts([
      boxAt(1.02, 0.12, E * 2 + 1, E, 0.82, 0),
      boxAt(1.02, 0.12, E * 2 + 1, -E, 0.82, 0),
      boxAt(E * 2 + 1, 0.12, 1.02, 0, 0.82, E),
      boxAt(E * 2 + 1, 0.12, 1.02, 0, 0.82, -E),
    ])
    return {
      wall: new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.9 })),
      stripe: new THREE.Mesh(stripe, new THREE.MeshBasicMaterial({ color: '#ffb547', toneMapped: false })),
    }
  }, [])
  useEffect(
    () => () => {
      disposeMesh(kit.wall)
      disposeMesh(kit.stripe)
    },
    [kit],
  )
  return (
    <>
      <primitive object={kit.wall} />
      <primitive object={kit.stripe} />
    </>
  )
}

export function Street({ heads, clock, light }: { heads: ReturnType<typeof lampHeads>; clock: { current: number }; light: boolean }) {
  return (
    <>
      <Lamps heads={heads} />
      <Signals clock={clock} />
      <Trees light={light} />
      <Barrier />
    </>
  )
}
