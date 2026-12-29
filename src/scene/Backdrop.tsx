import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line, PerformanceMonitor, Sparkles, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { Beacons, Buildings, Ground, Traffic } from './City'
import { Avatar, type AvatarHandle, type AvatarPose } from './Avatar'
import { WebLine, createWebLineState } from './WebLine'
import { FOG_COLOR, FOG_DENSITY, createHoloMaterial, createSkyMaterial } from './materials'
import { HOLO_SPOT, PERCH, PITCH, STREET, WAYPOINTS, buildBackdropCity } from './backdropLayout'
import { SCENE_SECTIONS, scrollState } from '../lib/sections'
import { capabilities } from '../lib/capabilities'
import { useUI } from '../lib/ui'
import { sound } from '../lib/sound'

const pointer = { x: 0, y: 0 }
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1
    },
    { passive: true },
  )
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

function Sky() {
  const material = useMemo(() => createSkyMaterial(), [])
  return (
    <mesh material={material} renderOrder={-1}>
      <sphereGeometry args={[1200, 32, 16]} />
    </mesh>
  )
}

/** Flies the camera along the section waypoints, driven by scroll. */
function CameraRig({ started, reduced }: { started: boolean; reduced: boolean }) {
  const { camera, size } = useThree()
  const data = useMemo(() => {
    const wps = SCENE_SECTIONS.map((id) => WAYPOINTS[id])
    return {
      pos: new THREE.CatmullRomCurve3(wps.map((w) => w.pos), false, 'centripetal'),
      focus: new THREE.CatmullRomCurve3(wps.map((w) => w.focus), false, 'centripetal'),
      shifts: wps.map((w) => w.shift),
      n: wps.length,
    }
  }, [])
  const tmp = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      focus: new THREE.Vector3(),
      right: new THREE.Vector3(),
      look: new THREE.Vector3(),
      intro: new THREE.Vector3(-9, 7, 20),
    }),
    [],
  )
  const introT = useRef(reduced ? 1 : 0)
  const first = useRef(true)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (started && introT.current < 1) introT.current = Math.min(1, introT.current + dt / 4.8)
    const p = THREE.MathUtils.clamp(scrollState.progress, 0, data.n - 1)
    const u = p / (data.n - 1)
    data.pos.getPoint(u, tmp.pos)
    data.focus.getPoint(u, tmp.focus)
    const i = Math.min(data.n - 2, Math.floor(p))
    let shift = THREE.MathUtils.lerp(data.shifts[i], data.shifts[i + 1], p - i)

    const aspect = size.width / Math.max(1, size.height)
    if (aspect < 0.9) {
      shift *= 0.1
      tmp.pos.sub(tmp.focus).multiplyScalar(1.45).add(tmp.focus)
    }
    tmp.right.subVectors(tmp.focus, tmp.pos).cross(THREE.Object3D.DEFAULT_UP).normalize()
    tmp.focus.addScaledVector(tmp.right, shift)

    const intro = 1 - easeOutCubic(introT.current)
    tmp.pos.addScaledVector(tmp.intro, intro)
    if (!reduced) {
      tmp.pos.x += pointer.x * 0.7
      tmp.pos.y -= pointer.y * 0.4
    }

    if (first.current) {
      camera.position.copy(tmp.pos)
      tmp.look.copy(tmp.focus)
      first.current = false
    } else {
      const k = 1 - Math.exp(-dt * (reduced ? 8 : 3.2))
      camera.position.lerp(tmp.pos, k)
      tmp.look.lerp(tmp.focus, k)
    }
    camera.lookAt(tmp.look)
  })
  return null
}

/** The hero entrance: swing in on a web, flip, land on the tower edge. */
function HeroAvatar({ started, reduced }: { started: boolean; reduced: boolean }) {
  const avatar = useRef<AvatarHandle>(null!)
  const pose = useRef<AvatarPose>({ mode: reduced ? 'perch' : 'swing', speed: 0 })
  const web = useMemo(() => createWebLineState(), [])
  const plan = useMemo(() => {
    const L = 16
    const u = new THREE.Vector3(1, 0, -0.12).normalize()
    const release = 0.55
    const releasePos = PERCH.clone().add(new THREE.Vector3(-2.2, 2.6, 0.4))
    const anchor = releasePos
      .clone()
      .sub(u.clone().multiplyScalar(L * Math.sin(release)))
      .add(new THREE.Vector3(0, L * Math.cos(release), 0))
    return { L, u, release, start: -1.2, releasePos, anchor, swingTime: 1.7, flyTime: 0.6 }
  }, [])
  const t = useRef(0)
  const tmp = useMemo(
    () => ({ p: new THREE.Vector3(), up: new THREE.Vector3(), q: new THREE.Quaternion(), yaw: new THREE.Quaternion(), hand: new THREE.Vector3() }),
    [],
  )
  const restYaw = -0.35
  // Sound cues already played for this take of the entrance.
  const cues = useRef({ swing: false, release: false, land: false })
  const take = useUI((s) => s.heroTake)
  useEffect(() => {
    if (take === 0 || reduced) return
    t.current = 0
    cues.current = { swing: false, release: false, land: false }
    web.extend = 0
  }, [take, reduced, web])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const root = avatar.current?.root
    if (!root) return
    if (!started && !reduced) {
      root.visible = false
      return
    }
    root.visible = true
    root.scale.setScalar(1.25)
    if (reduced) t.current = 99
    else t.current += dt
    const { L, u, start, release, anchor, releasePos, swingTime, flyTime } = plan
    const time = t.current - 0.5

    if (time < 0) {
      root.visible = false
      return
    }

    const c = cues.current
    if (reduced) c.swing = c.release = c.land = true
    if (!c.swing) {
      c.swing = true
      sound.heroSwing(swingTime, swingTime + flyTime)
    }
    if (!c.release && time >= swingTime) {
      c.release = true
      sound.heroRelease()
    }
    if (!c.land && time >= swingTime + flyTime) {
      c.land = true
      sound.heroImpact()
    }

    if (time < swingTime) {
      const k = easeInOutSine(time / swingTime)
      const theta = start + (release - start) * k
      tmp.p.copy(anchor).addScaledVector(u, L * Math.sin(theta))
      tmp.p.y -= L * Math.cos(theta)
      root.position.copy(tmp.p).add(new THREE.Vector3(0, -1.2, 0))
      // Lean the body along the rope while facing the swing direction.
      tmp.up.subVectors(anchor, tmp.p).normalize()
      tmp.yaw.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(u.x, u.z))
      tmp.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, tmp.up)
      root.quaternion.copy(tmp.q).multiply(tmp.yaw)
      pose.current.mode = 'swing'
      avatar.current.hand.getWorldPosition(tmp.hand)
      web.active = true
      web.from.copy(tmp.hand)
      web.to.copy(anchor)
      web.extend = Math.min(1, web.extend + dt * 6)
      web.tension = 1
    } else if (time < swingTime + flyTime) {
      if (web.active) {
        web.active = false
      }
      web.from.lerp(web.to, 0.2)
      const k = (time - swingTime) / flyTime
      const ctrl = releasePos.clone().lerp(PERCH, 0.5).add(new THREE.Vector3(0, 3.2, 0))
      tmp.p
        .copy(releasePos)
        .multiplyScalar((1 - k) * (1 - k))
        .addScaledVector(ctrl, 2 * (1 - k) * k)
        .addScaledVector(PERCH, k * k)
      root.position.copy(tmp.p)
      tmp.yaw.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, THREE.MathUtils.lerp(Math.atan2(u.x, u.z), restYaw, k))
      tmp.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), easeOutCubic(k) * Math.PI * 2)
      root.quaternion.copy(tmp.yaw).multiply(tmp.q)
      pose.current.mode = 'air'
    } else {
      web.active = false
      root.position.copy(PERCH)
      root.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, restYaw)
      pose.current.mode = 'perch'
    }
  })

  return (
    <>
      <Avatar ref={avatar} pose={pose} />
      <WebLine state={web} />
    </>
  )
}

/** About section: a holographic profile projected on a rooftop. */
function Hologram() {
  const pose = useRef<AvatarPose>({ mode: 'idle', speed: 0 })
  const group = useRef<THREE.Group>(null!)
  const ringMat = useMemo(() => createHoloMaterial('#57d8ff'), [])
  const coneMat = useMemo(() => {
    const m = createHoloMaterial('#2f6bff')
    m.uniforms.uOpacity.value = 0.35
    return m
  }, [])
  const rings = useRef<THREE.Group>(null!)
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    group.current.rotation.y = Math.sin(t * 0.25) * 0.5 + 0.4
    rings.current.rotation.y += dt * 0.6
    ringMat.uniforms.uTime.value = t
    coneMat.uniforms.uTime.value = t
  })
  return (
    <group position={HOLO_SPOT}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.05} material={ringMat}>
        <ringGeometry args={[1.6, 2.2, 48]} />
      </mesh>
      <mesh position-y={2.6} material={coneMat}>
        <cylinderGeometry args={[0.6, 2.1, 5.2, 32, 1, true]} />
      </mesh>
      <group ref={rings} position-y={2.2}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} material={ringMat} rotation={[Math.PI / 2 + i * 0.5, i * 1.1, 0]}>
            <torusGeometry args={[2.4 + i * 0.25, 0.012, 6, 80]} />
          </mesh>
        ))}
      </group>
      <group ref={group} scale={2.1} position-y={0.1}>
        <Avatar pose={pose} variant="holo" />
      </group>
    </group>
  )
}

/** A few web strands strung around the hero tower. */
function Strands() {
  const strands = useMemo(() => {
    const sag = (a: THREE.Vector3, b: THREE.Vector3, amount: number) =>
      Array.from({ length: 16 }, (_, i) => {
        const u = i / 15
        return a.clone().lerp(b, u).add(new THREE.Vector3(0, -Math.sin(Math.PI * u) * amount, 0))
      })
    return [
      sag(new THREE.Vector3(7, 58, 25), new THREE.Vector3(-5, 44, 30), 1.5),
      sag(new THREE.Vector3(25, 57, 25), new THREE.Vector3(38, 49, 33), 1.2),
      sag(new THREE.Vector3(-56, 40, 24), new THREE.Vector3(-30, 30, 22), 2),
    ]
  }, [])
  return (
    <>
      {strands.map((pts, i) => (
        <Line key={i} points={pts} color="#dfe8ff" lineWidth={1} transparent opacity={0.35} />
      ))}
    </>
  )
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  const done = useRef(false)
  useFrame(() => {
    frames.current++
    if (!done.current && frames.current > 3) {
      done.current = true
      onReady()
    }
  })
  return null
}

export default function Backdrop({
  paused,
  started,
  reduced,
  onReady,
}: {
  paused: boolean
  started: boolean
  reduced: boolean
  onReady: () => void
}) {
  const small = capabilities.smallScreen || capabilities.lowPower
  const buildings = useMemo(() => buildBackdropCity(small), [small])
  const extent = (small ? 8 : 12) * PITCH
  const lanes = useMemo(() => {
    const n = small ? 4 : 6
    return Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * PITCH)
  }, [small])
  const [dpr, setDpr] = useState<number>(Math.min(window.devicePixelRatio, small ? 1.25 : 1.6))

  return (
    <Canvas
      className="backdrop-canvas"
      aria-hidden="true"
      dpr={dpr}
      frameloop={paused ? 'never' : 'always'}
      gl={{ antialias: !small, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ fov: 50, near: 0.3, far: 2600, position: [0, 80, 200] }}
      onCreated={({ scene }) => {
        scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY)
      }}
    >
      <color attach="background" args={['#04050a']} />
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Sky />
      <Stars radius={600} depth={200} count={small ? 1200 : 2600} factor={14} saturation={0} fade speed={0.4} />
      <hemisphereLight args={['#5a78ff', '#120a14', 0.55]} />
      <directionalLight position={[-60, 120, 80]} intensity={0.9} color="#9db4ff" />
      <pointLight position={[PERCH.x + 4, PERCH.y + 3, PERCH.z + 3]} intensity={60} distance={30} color="#ff3448" />
      <pointLight position={[PERCH.x - 5, PERCH.y + 4, PERCH.z + 5]} intensity={50} distance={30} color="#3a6bff" />
      <Buildings buildings={buildings} />
      <Ground size={extent * 2.4} pitch={PITCH} street={STREET} />
      <Traffic lanes={lanes} extent={extent} count={small ? 160 : 380} />
      <Beacons buildings={buildings} />
      <Strands />
      <HeroAvatar started={started} reduced={reduced} />
      <Hologram />
      {!reduced && (
        <>
          <Sparkles position={[PERCH.x, PERCH.y, PERCH.z]} count={small ? 30 : 70} scale={[34, 16, 34]} size={3} speed={0.3} opacity={0.6} color="#cfe0ff" />
          <Sparkles position={[HOLO_SPOT.x, HOLO_SPOT.y + 3, HOLO_SPOT.z]} count={40} scale={[14, 8, 14]} size={2.4} speed={0.4} color="#6fd3ff" />
        </>
      )}
      <CameraRig started={started} reduced={reduced} />
      <ReadySignal onReady={onReady} />
    </Canvas>
  )
}
