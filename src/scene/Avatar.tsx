import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { createHoloMaterial } from './materials'

/**
 * The Node Runner: this site's own original hero, built from primitives. A
 * graphite tech suit with gunmetal armour, teal circuit lines, a glossy helmet
 * with a single wraparound visor and a red crest, and a hexagonal "AI node"
 * emblem on the chest. The back carries a larger glowing node core on an armour
 * plate, with a pulsing halo and a small teal light so it reads clearly from
 * behind. Animated procedurally from a pose.
 */

export type AvatarMode = 'idle' | 'run' | 'swing' | 'air' | 'perch' | 'zip' | 'climb'

export interface AvatarPose {
  mode: AvatarMode
  /** Movement speed: drives the run and climb cycles. */
  speed: number
}

export interface AvatarHandle {
  /** Right hand, where webs come from. */
  hand: THREE.Object3D
  root: THREE.Group
}

/** A smooth limb hanging from y = 0 to y = -length: tapered, with a muscle swell and rounded ends. */
function limb(rTop: number, rBottom: number, length: number, swell = 0.1) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2)
    pts.push(new THREE.Vector2(Math.sin(a) * rBottom, -length - Math.cos(a) * rBottom * 0.85))
  }
  const n = 10
  for (let k = 1; k < n; k++) {
    const t = 1 - k / n
    const r = THREE.MathUtils.lerp(rTop, rBottom, t) * (1 + swell * Math.sin(Math.PI * Math.min(1, t / 0.7)))
    pts.push(new THREE.Vector2(r, -length * t))
  }
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2)
    pts.push(new THREE.Vector2(Math.cos(a) * rTop, Math.sin(a) * rTop * 0.85))
  }
  return new THREE.LatheGeometry(pts, 18)
}

/** Torso profile (radius, height above the spine joint): narrow waist, broad chest. */
const TORSO: [number, number][] = [
  [0, -0.14],
  [0.11, -0.13],
  [0.168, -0.09],
  [0.182, -0.02],
  [0.17, 0.07],
  [0.178, 0.15],
  [0.212, 0.25],
  [0.236, 0.33],
  [0.24, 0.385],
  [0.226, 0.44],
  [0.175, 0.495],
  [0.1, 0.535],
  [0, 0.55],
]

/** Breastplate profile: the chest part of the torso, a little proud of it. */
const CHEST: [number, number][] = [
  [0.2, 0.2],
  [0.224, 0.26],
  [0.247, 0.33],
  [0.252, 0.385],
  [0.238, 0.44],
  [0.196, 0.488],
]

const geo = {
  torso: new THREE.LatheGeometry(
    TORSO.map(([r, y]) => new THREE.Vector2(r, y)),
    28,
  ),
  // Front half only (phi -90 to 90 degrees faces +z).
  chestPlate: new THREE.LatheGeometry(
    CHEST.map(([r, y]) => new THREE.Vector2(r, y)),
    20,
    -Math.PI * 0.42,
    Math.PI * 0.84,
  ),
  pelvis: new THREE.SphereGeometry(0.19, 20, 14),
  belt: new THREE.TorusGeometry(0.182, 0.015, 8, 36),
  buckle: new THREE.CylinderGeometry(0.034, 0.034, 0.014, 6),
  emblem: new THREE.CylinderGeometry(0.05, 0.05, 0.012, 6),
  emblemRing: new THREE.TorusGeometry(0.066, 0.006, 4, 6),
  // Back: a curved armour plate (the chest profile, turned to face -z) carrying the node core.
  backPlate: new THREE.LatheGeometry(
    CHEST.map(([r, y]) => new THREE.Vector2(r, y)),
    14,
    Math.PI * 0.76,
    Math.PI * 0.48,
  ),
  backCore: new THREE.CylinderGeometry(0.07, 0.07, 0.014, 6),
  backInset: new THREE.CylinderGeometry(0.047, 0.047, 0.006, 6),
  backDot: new THREE.CylinderGeometry(0.022, 0.022, 0.006, 6),
  backRing: new THREE.TorusGeometry(0.09, 0.007, 4, 6),
  halo: new THREE.PlaneGeometry(0.66, 0.66),
  spineStrip: new THREE.BoxGeometry(0.012, 0.25, 0.008),
  neck: new THREE.CylinderGeometry(0.058, 0.066, 0.13, 16),
  helmet: new THREE.SphereGeometry(0.145, 32, 24),
  visor: new THREE.CylinderGeometry(0.141, 0.148, 0.056, 32, 1, true, -1.3, 2.6),
  crest: new THREE.TorusGeometry(0.159, 0.01, 6, 28, 1.9),
  pod: new THREE.CylinderGeometry(0.038, 0.038, 0.034, 18),
  podRing: new THREE.TorusGeometry(0.029, 0.005, 6, 18),
  pad: new THREE.SphereGeometry(0.09, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
  padRim: new THREE.TorusGeometry(0.089, 0.007, 6, 28),
  upperArm: limb(0.072, 0.058, 0.3),
  forearm: limb(0.062, 0.05, 0.27),
  gauntlet: new THREE.CylinderGeometry(0.066, 0.06, 0.15, 20),
  launcher: new THREE.TorusGeometry(0.058, 0.009, 6, 24),
  palm: new THREE.SphereGeometry(0.058, 16, 12),
  thumb: new THREE.CapsuleGeometry(0.017, 0.045, 4, 8),
  stripArm: new THREE.BoxGeometry(0.009, 0.2, 0.009),
  thigh: limb(0.1, 0.068, 0.44, 0.12),
  shin: limb(0.078, 0.055, 0.4),
  stripThigh: new THREE.BoxGeometry(0.01, 0.26, 0.01),
  stripShin: new THREE.BoxGeometry(0.01, 0.17, 0.01),
  kneePad: new THREE.SphereGeometry(0.05, 16, 12),
  boot: new THREE.CylinderGeometry(0.074, 0.084, 0.17, 20),
  ankle: new THREE.TorusGeometry(0.08, 0.007, 6, 24),
  foot: new THREE.CapsuleGeometry(0.05, 0.13, 6, 14),
  sole: new THREE.BoxGeometry(0.115, 0.02, 0.24),
}

/** Soft radial falloff for the glow behind the back core. */
let haloTex: THREE.CanvasTexture | null = null
function haloTexture() {
  if (haloTex) return haloTex
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return null
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.18, 'rgba(255,255,255,0.6)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.18)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  haloTex = new THREE.CanvasTexture(canvas)
  haloTex.colorSpace = THREE.SRGBColorSpace
  return haloTex
}

/** Fine carbon twill, used as a bump map so the suit reads as woven fabric up close. */
let weave: THREE.CanvasTexture | null = null
function weaveTexture() {
  if (weave) return weave
  const size = 64
  const cell = 8
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return null
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const across = ((x / cell + y / cell) & 3) < 2
      const grad = across ? g.createLinearGradient(x, y, x, y + cell) : g.createLinearGradient(x, y, x + cell, y)
      grad.addColorStop(0, '#585858')
      grad.addColorStop(0.5, '#cfcfcf')
      grad.addColorStop(1, '#585858')
      g.fillStyle = grad
      g.fillRect(x, y, cell, cell)
    }
  }
  weave = new THREE.CanvasTexture(canvas)
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping
  weave.repeat.set(7, 7)
  weave.colorSpace = THREE.NoColorSpace
  return weave
}

/**
 * A small night-city light room (cool sky, red and violet neon) baked into an
 * environment map, so metal and the visor pick up reflections that match the
 * scene. One per renderer; it goes away with the renderer.
 */
const environments = new WeakMap<THREE.WebGLRenderer, THREE.Texture>()
function nightEnvironment(gl: THREE.WebGLRenderer) {
  const cached = environments.get(gl)
  if (cached) return cached
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: '#0a0e1c', side: THREE.BackSide })))
  const panel = (color: string, strength: number, pos: [number, number, number], size: [number, number]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
    )
    mesh.position.set(...pos)
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  panel('#7d97ff', 3, [-6, 7, 5], [9, 4])
  panel('#ff3b4e', 2.4, [8, 1.5, -3], [3, 8])
  panel('#9a6bff', 1.6, [0, 2, -9], [10, 3])
  panel('#ffffff', 1.4, [0, 9.5, 0], [6, 6])
  panel('#36e0c2', 0.9, [-8, -1, -4], [3, 5])
  const pmrem = new THREE.PMREMGenerator(gl)
  const texture = pmrem.fromScene(scene, 0.02).texture
  pmrem.dispose()
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
  })
  environments.set(gl, texture)
  return texture
}

type MaterialKey = 'suit' | 'plate' | 'helmet' | 'accent' | 'glove' | 'glow' | 'core' | 'halo' | 'visor'

function suitMaterials(env: THREE.Texture, bump: THREE.Texture | null): Record<MaterialKey, THREE.Material> {
  return {
    suit: new THREE.MeshPhysicalMaterial({
      color: '#2a2f3c',
      roughness: 0.62,
      metalness: 0.06,
      sheen: 0.75,
      sheenColor: new THREE.Color('#7d93d8'),
      sheenRoughness: 0.45,
      bumpMap: bump,
      bumpScale: 0.7,
      envMap: env,
      envMapIntensity: 0.5,
    }),
    plate: new THREE.MeshPhysicalMaterial({
      side: THREE.DoubleSide,
      color: '#5a6170',
      roughness: 0.38,
      metalness: 0.8,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
      envMap: env,
      envMapIntensity: 1.1,
    }),
    helmet: new THREE.MeshPhysicalMaterial({
      color: '#161a24',
      roughness: 0.22,
      metalness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMap: env,
      envMapIntensity: 1.25,
    }),
    accent: new THREE.MeshStandardMaterial({ color: '#e0283f', roughness: 0.4, metalness: 0.35, envMap: env, envMapIntensity: 0.6 }),
    glove: new THREE.MeshStandardMaterial({ color: '#12151c', roughness: 0.72, metalness: 0.05, envMap: env, envMapIntensity: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ color: '#58f0dc', toneMapped: false }),
    core: new THREE.MeshBasicMaterial({ color: '#c8fff8', toneMapped: false }),
    halo: new THREE.MeshBasicMaterial({
      color: '#58f0dc',
      map: haloTexture(),
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    visor: new THREE.MeshPhysicalMaterial({
      color: '#04121a',
      emissive: new THREE.Color('#1fb8ff'),
      emissiveIntensity: 0.95,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMap: env,
      envMapIntensity: 1,
    }),
  }
}

type Joint = 'spine' | 'head' | 'lSh' | 'lEl' | 'rSh' | 'rEl' | 'lHip' | 'lKnee' | 'rHip' | 'rKnee'

interface Target {
  spine: number
  headX: number
  lShX: number
  lShZ: number
  lEl: number
  rShX: number
  rShZ: number
  rEl: number
  lHip: number
  lKnee: number
  rHip: number
  rKnee: number
  drop: number
}

function poseTarget(mode: AvatarMode, t: number, speed: number): Target {
  const base: Target = {
    spine: 0.04 * Math.sin(t * 1.6),
    headX: 0,
    lShX: 0.05,
    lShZ: 0.14,
    lEl: -0.18,
    rShX: 0.05,
    rShZ: -0.14,
    rEl: -0.18,
    lHip: 0,
    lKnee: 0,
    rHip: 0,
    rKnee: 0,
    drop: 0,
  }
  switch (mode) {
    case 'run': {
      const p = t * (6 + speed * 0.45)
      const s = Math.sin(p)
      return {
        ...base,
        spine: 0.28,
        headX: -0.2,
        lShX: s * 0.9,
        rShX: -s * 0.9,
        lEl: -1.3,
        rEl: -1.3,
        lHip: -s * 0.95,
        rHip: s * 0.95,
        lKnee: Math.max(0, s) * 1.4 + 0.1,
        rKnee: Math.max(0, -s) * 1.4 + 0.1,
        drop: -Math.abs(Math.cos(p)) * 0.06,
      }
    }
    case 'swing':
      return {
        ...base,
        spine: -0.1,
        rShX: -2.95,
        rShZ: -0.15,
        rEl: -0.1,
        lShX: 0.5,
        lShZ: 0.9,
        lEl: -0.6,
        lHip: -0.95 + Math.sin(t * 2) * 0.1,
        lKnee: 1.5,
        rHip: -0.55,
        rKnee: 1.1,
      }
    case 'zip':
      return { ...base, spine: 0.5, rShX: -2.7, rEl: 0, lShX: -2.6, lEl: 0, lHip: 0.2, rHip: 0.3, lKnee: 0.4, rKnee: 0.6 }
    case 'air':
      return {
        ...base,
        spine: 0.2,
        lShX: -0.4,
        lShZ: 1.25,
        rShX: -0.4,
        rShZ: -1.25,
        lEl: -0.3,
        rEl: -0.3,
        lHip: -0.6,
        lKnee: 1.0,
        rHip: 0.25,
        rKnee: 0.5,
      }
    case 'perch':
      return {
        ...base,
        spine: 0.55 + 0.03 * Math.sin(t * 1.4),
        headX: -0.45,
        lShX: -0.55,
        lShZ: 0.35,
        lEl: -0.9,
        rShX: -1.1,
        rShZ: -0.1,
        rEl: -0.4,
        lHip: -1.7,
        lKnee: 2.3,
        rHip: -1.25,
        rKnee: 2.35,
        drop: -0.5,
      }
    case 'climb': {
      // Hand over hand: opposite arm and leg reach together, faster when climbing faster.
      const amp = Math.min(1, speed / 5)
      const s = Math.sin(t * (4 + speed * 0.9)) * amp
      return {
        ...base,
        spine: 0.16,
        headX: -0.42,
        lShX: -2.6 + s * 0.45,
        lShZ: 0.32,
        lEl: -0.75 - Math.max(0, s) * 0.5,
        rShX: -2.6 - s * 0.45,
        rShZ: -0.32,
        rEl: -0.75 - Math.max(0, -s) * 0.5,
        lHip: -0.75 - s * 0.4,
        lKnee: 1.3 + s * 0.35,
        rHip: -0.75 + s * 0.4,
        rKnee: 1.3 - s * 0.35,
        drop: -0.06,
      }
    }
    default:
      return base
  }
}

const HALF_PI = Math.PI / 2

export const Avatar = forwardRef<AvatarHandle, { pose: RefObject<AvatarPose>; variant?: 'suit' | 'holo' }>(
  function Avatar({ pose, variant = 'suit' }, ref) {
    const gl = useThree((s) => s.gl)
    const root = useRef<THREE.Group>(null!)
    const body = useRef<THREE.Group>(null!)
    const hand = useRef<THREE.Object3D>(null!)
    const joints = useRef<Partial<Record<Joint, THREE.Group>>>({})
    const holo = useMemo(() => (variant === 'holo' ? createHoloMaterial('#6fd3ff') : null), [variant])
    const mats = useMemo((): Record<MaterialKey, THREE.Material> => {
      if (holo) return { suit: holo, plate: holo, helmet: holo, accent: holo, glove: holo, glow: holo, core: holo, halo: holo, visor: holo }
      return suitMaterials(nightEnvironment(gl), weaveTexture())
    }, [holo, gl])
    useEffect(() => () => new Set(Object.values(mats)).forEach((m) => m.dispose()), [mats])
    const current = useRef<Target>(poseTarget('idle', 0, 0))
    const backLight = useRef<THREE.PointLight>(null)

    useImperativeHandle(ref, () => ({ hand: hand.current, root: root.current }), [])

    const j = (name: Joint) => (g: THREE.Group | null) => {
      if (g) joints.current[name] = g
    }

    useFrame((state, dt) => {
      const t = state.clock.elapsedTime
      const p = pose.current
      const target = poseTarget(p?.mode ?? 'idle', t, p?.speed ?? 0)
      const c = current.current
      const k = 1 - Math.exp(-dt * 14)
      for (const key of Object.keys(target) as (keyof Target)[]) c[key] += (target[key] - c[key]) * k
      const J = joints.current
      if (J.spine) J.spine.rotation.x = c.spine
      if (J.head) J.head.rotation.x = c.headX
      if (J.lSh) J.lSh.rotation.set(c.lShX, 0, c.lShZ)
      if (J.rSh) J.rSh.rotation.set(c.rShX, 0, c.rShZ)
      if (J.lEl) J.lEl.rotation.x = c.lEl
      if (J.rEl) J.rEl.rotation.x = c.rEl
      if (J.lHip) J.lHip.rotation.x = c.lHip
      if (J.rHip) J.rHip.rotation.x = c.rHip
      if (J.lKnee) J.lKnee.rotation.x = c.lKnee
      if (J.rKnee) J.rKnee.rotation.x = c.rKnee
      body.current.position.y = c.drop
      if (holo) {
        holo.uniforms.uTime.value = t
      } else {
        // The back core breathes: halo and light pulse together.
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.4)
        ;(mats.halo as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * pulse
        if (backLight.current) backLight.current.intensity = 1.4 + 1.4 * pulse
      }
    })

    const arm = (side: 1 | -1) => (
      <group ref={j(side === 1 ? 'lSh' : 'rSh')} position={[side * 0.29, 0.36, 0]}>
        <mesh geometry={geo.pad} material={mats.plate} position-y={0.01} scale={[1.05, 0.78, 1.1]} />
        <mesh geometry={geo.padRim} material={mats.accent} position-y={-0.002} rotation-x={HALF_PI} scale={[1.05, 1.1, 1]} />
        <mesh geometry={geo.upperArm} material={mats.suit} position-y={-0.02} />
        <mesh geometry={geo.stripArm} material={mats.glow} position={[side * 0.073, -0.17, 0]} />
        <group ref={j(side === 1 ? 'lEl' : 'rEl')} position={[0, -0.32, 0]}>
          <mesh geometry={geo.forearm} material={mats.suit} />
          <mesh geometry={geo.gauntlet} material={mats.plate} position-y={-0.2} />
          <mesh geometry={geo.launcher} material={mats.glow} position-y={-0.282} rotation-x={HALF_PI} />
          <mesh geometry={geo.palm} material={mats.glove} position-y={-0.335} scale={[0.55, 1.15, 0.85]} />
          <mesh geometry={geo.thumb} material={mats.glove} position={[0, -0.315, 0.04]} rotation-x={-0.5} />
          {side === -1 && <object3D ref={hand} position={[0, -0.36, 0]} />}
        </group>
      </group>
    )

    const leg = (side: 1 | -1) => (
      <group ref={j(side === 1 ? 'lHip' : 'rHip')} position={[side * 0.11, 0.95, 0]}>
        <mesh geometry={geo.thigh} material={mats.suit} position-y={-0.02} />
        <mesh geometry={geo.stripThigh} material={mats.glow} position={[side * 0.095, -0.22, 0]} />
        <group ref={j(side === 1 ? 'lKnee' : 'rKnee')} position={[0, -0.46, 0]}>
          <mesh geometry={geo.kneePad} material={mats.plate} position={[0, 0, 0.05]} scale={[1, 1.15, 0.55]} />
          <mesh geometry={geo.shin} material={mats.suit} />
          <mesh geometry={geo.stripShin} material={mats.glow} position={[0, -0.14, 0.078]} />
          <mesh geometry={geo.boot} material={mats.plate} position-y={-0.335} />
          <mesh geometry={geo.ankle} material={mats.glow} position-y={-0.255} rotation-x={HALF_PI} />
          <mesh geometry={geo.foot} material={mats.glove} position={[0, -0.445, 0.045]} rotation-x={HALF_PI} scale={[1.15, 1, 0.75]} />
          <mesh geometry={geo.sole} material={mats.plate} position={[0, -0.478, 0.045]} />
        </group>
      </group>
    )

    return (
      <group ref={root}>
        <group ref={body}>
          {leg(1)}
          {leg(-1)}
          <mesh geometry={geo.pelvis} material={mats.suit} position={[0, 0.98, 0]} scale={[1, 0.7, 0.8]} />
          <group ref={j('spine')} position={[0, 1.02, 0]}>
            <mesh geometry={geo.torso} material={mats.suit} scale={[1, 1, 0.7]} />
            <mesh geometry={geo.chestPlate} material={mats.plate} scale={[1, 1, 0.7]} />
            <mesh geometry={geo.belt} material={mats.plate} position-y={-0.01} rotation-x={HALF_PI} scale={[1, 0.72, 1]} />
            <mesh geometry={geo.buckle} material={mats.glow} position={[0, -0.01, 0.142]} rotation-x={HALF_PI} />
            <mesh geometry={geo.emblem} material={mats.glow} position={[0, 0.34, 0.178]} rotation-x={HALF_PI} />
            <mesh geometry={geo.emblemRing} material={mats.glow} position={[0, 0.34, 0.18]} rotation-z={Math.PI / 6} />
            <mesh geometry={geo.backPlate} material={mats.plate} scale={[1, 1, 0.7]} />
            <mesh geometry={geo.backCore} material={mats.glow} position={[0, 0.36, -0.176]} rotation-x={HALF_PI} />
            <mesh geometry={geo.backInset} material={mats.helmet} position={[0, 0.36, -0.185]} rotation-x={HALF_PI} />
            <mesh geometry={geo.backDot} material={mats.core} position={[0, 0.36, -0.189]} rotation-x={HALF_PI} />
            <mesh geometry={geo.backRing} material={mats.core} position={[0, 0.36, -0.171]} rotation-z={Math.PI / 6} />
            {!holo && (
              <>
                <mesh geometry={geo.halo} material={mats.halo} position={[0, 0.36, -0.21]} rotation-y={Math.PI} />
                <pointLight ref={backLight} color="#58f0dc" intensity={2} distance={4} decay={2} position={[0, 0.4, -0.5]} />
              </>
            )}
            <mesh geometry={geo.spineStrip} material={mats.glow} position={[0, 0.175, -0.145]} rotation-x={-0.147} />
            <mesh geometry={geo.neck} material={mats.suit} position-y={0.56} />
            {arm(1)}
            {arm(-1)}
            <group ref={j('head')} position={[0, 0.66, 0]}>
              <mesh geometry={geo.helmet} material={mats.helmet} scale={[0.95, 1.12, 1.05]} />
              <group position-y={0.022} scale={[0.95, 1, 1.05]}>
                <mesh geometry={geo.visor} material={mats.visor} />
              </group>
              <mesh geometry={geo.crest} material={mats.accent} rotation={[0, HALF_PI, HALF_PI - 0.95]} scale={[1, 1.02, 0.97]} />
              {([1, -1] as const).map((s) => (
                <group key={s} position={[s * 0.133, 0, -0.01]}>
                  <mesh geometry={geo.pod} material={mats.plate} rotation-z={HALF_PI} />
                  <mesh geometry={geo.podRing} material={mats.glow} position-x={s * 0.019} rotation-y={HALF_PI} />
                </group>
              ))}
            </group>
          </group>
        </group>
      </group>
    )
  },
)
