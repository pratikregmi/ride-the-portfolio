/**
 * The ride's 3D scene and its frame loop: physics in substeps, traffic, the
 * autopilot, cameras (chase, passenger, helmet, roadside cinema, the intro and
 * the one that comes round to his face at a tour stop), the bike's moving parts, sound, and the HUD written straight to the DOM.
 */
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { capabilities } from '../lib/capabilities'
import { sound } from '../lib/sound'
import { gearLabel, IDLE, kmh, REDLINE, stepBike, type Controls, type StepEvents } from './bike'
import { AXLE_F, AXLE_R, BikeModel, createParts, drawDash, type BikeParts } from './BikeModel'
import { City, visitedIds } from './City'
import { makeNightEnvironment } from './env'
import { Ground, surfaceY } from './Ground'
import { readControls, type Action } from './input'
import { drawMinimap } from './minimap'
import { drive } from './route'
import { FOG_COLOR, FOG_DENSITY, LAMP_COLOR, MOON_DIR, shared } from './shaders'
import { Sky } from './Sky'
import { grid, hud, route, showToast, sim, ui, world, type CamMode } from './state'
import { lampHeads, Street } from './Street'
import { Cars } from './Cars'
import { bikeVsCars, stepTraffic } from './traffic'
import { MAX_STOPS, districtAt, type Box } from './world'
import { markRideReady } from './ready'
import { createMirror, NOT_MIRRORED } from '../scene/mirror'
import { createPost } from '../scene/post'

/** Render resolution limits, as multiples of a CSS pixel. */
const MIN_DPR = 0.75
const maxDpr = (lowPower: boolean) => Math.max(MIN_DPR, Math.min(lowPower ? 1.25 : 1.75, window.devicePixelRatio || 1))

export interface SceneProps {
  lowPower: boolean
  reducedMotion: boolean
  onAction: (a: Action) => void
}

export default function RideScene(props: SceneProps) {
  return (
    <Canvas
      className="ride-canvas"
      dpr={maxDpr(props.lowPower)}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 42, near: 0.1, far: 7000, position: [world.spawn.x + 3, 1.3, world.spawn.z - 3] }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1
        scene.fog = new THREE.FogExp2(FOG_COLOR.clone(), FOG_DENSITY)
        scene.background = FOG_COLOR.clone()
      }}
      aria-hidden="true"
    >
      <RideWorld {...props} />
    </Canvas>
  )
}

function RideWorld({ lowPower, reducedMotion, onAction }: SceneProps) {
  const parts = useMemo(createParts, [])
  const heads = useMemo(lampHeads, [])
  const clock = useRef(sim.clock)
  const nextRef = useRef<string | null>(null)
  const lampLight = useRef<THREE.PointLight>(null)
  const stopUniform = useMemo(() => {
    const v = world.stops.map((s) => new THREE.Vector4(s.point.x, s.point.z, 0, 0))
    while (v.length < MAX_STOPS) v.push(new THREE.Vector4(1e5, 1e5, 1, 0))
    return { value: v }
  }, [])
  const { gl, scene } = useThree()
  // The wet road mirrors the street, except on slow machines and phones, where the lamps only glint on it.
  const mirror = useMemo(() => (lowPower || capabilities.coarsePointer ? null : createMirror(gl)), [gl, lowPower])
  useEffect(() => () => mirror?.dispose(), [mirror])

  useEffect(() => {
    const env = makeNightEnvironment(gl)
    scene.environment = env.texture
    return () => {
      scene.environment = null
      env.dispose()
    }
  }, [gl, scene])

  return (
    <>
      <hemisphereLight args={['#2b3d6b', '#0b0c10', 1.1]} />
      <directionalLight position={[MOON_DIR.x * 300, MOON_DIR.y * 300, MOON_DIR.z * 300]} intensity={0.32} color="#a9bce0" />
      <pointLight ref={lampLight} color={LAMP_COLOR} intensity={40} distance={30} decay={1.6} position={[0, 8, 0]} />
      <Sky />
      <Ground stops={world.stops} stopUniform={stopUniform} mirror={mirror} />
      <City world={world} nextRef={nextRef} />
      <Street heads={heads} clock={clock} light={lowPower} />
      <BikeModel parts={parts} />
      <BikeShadow parts={parts} />
      <Loop parts={parts} heads={heads} clock={clock} nextRef={nextRef} stopUniform={stopUniform} lampLight={lampLight} lowPower={lowPower} reducedMotion={reducedMotion} onAction={onAction} />
      {/* After the loop: it needs this frame's traffic and camera. */}
      <Cars cars={sim.cars} board={world.districts[0]?.name ?? ''} lowPower={lowPower} />
      <Picture mirror={mirror} parts={parts} lowPower={lowPower} />
    </>
  )
}

/** Draws each frame: the mirror for the wet road, then the scene through the picture pipeline. */
function Picture({ mirror, parts, lowPower }: { mirror: ReturnType<typeof createMirror> | null; parts: BikeParts; lowPower: boolean }) {
  const { gl, camera } = useThree()
  const post = useMemo(() => createPost(gl, { samples: lowPower && !capabilities.coarsePointer ? 0 : 4, focus: !lowPower, bloom: 0.55, threshold: 1.05, vignette: 0.42 }), [gl, lowPower])
  const st = useRef({ focus: 4, blur: 0 })
  useEffect(() => {
    camera.layers.enable(NOT_MIRRORED)
    return () => post.dispose()
  }, [camera, post])
  useFrame(({ scene }, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    const u = ui.get()
    // Portraits only: before the ride, and when he has stopped to talk. On the move everything stays sharp.
    const still = u.phase === 'intro' || (!!u.card && Math.abs(sim.bike.speed) < 1.2)
    const s = st.current
    s.blur = near(s.blur, still ? 1 : 0, 2.2, Math.min(dt, 0.05))
    if (parts.root) s.focus = Math.max(1, cam.position.distanceTo(parts.root.position) + 0.9)
    // One set of shadows serves both drawings of the scene.
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    mirror?.render(scene, cam)
    post.render(scene, cam, dt, s.focus, s.blur)
  }, 1)
  return null
}

/** A soft contact shadow that stays under the wheels as the bike leans. */
function BikeShadow({ parts }: { parts: BikeParts }) {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 vUv; void main() { vec2 d = (vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.35, 1.0, length(d))) * 0.7; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }`,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(() => {
    const m = ref.current
    const root = parts.root
    if (!m || !root) return
    m.position.set(root.position.x, root.position.y + 0.02, root.position.z)
    m.rotation.set(-Math.PI / 2, 0, root.rotation.y)
  })
  return (
    <mesh ref={ref} material={mat} renderOrder={1}>
      <planeGeometry args={[0.9, 2.5]} />
    </mesh>
  )
}

const UP = new THREE.Vector3(0, 1, 0)
const headQ = new THREE.Quaternion()

interface LoopProps {
  parts: BikeParts
  heads: ReturnType<typeof lampHeads>
  clock: { current: number }
  nextRef: { current: string | null }
  stopUniform: { value: THREE.Vector4[] }
  lampLight: { current: THREE.PointLight | null }
  lowPower: boolean
  reducedMotion: boolean
  onAction: (a: Action) => void
}

function Loop({ parts, heads, clock, nextRef, stopUniform, lampLight, lowPower, reducedMotion, onAction }: LoopProps) {
  const { camera, gl, setDpr } = useThree()
  const st = useMemo(
    () => ({
      manual: { throttle: 0, brake: 0, reverse: 0, steer: 0 } as Controls,
      ev: { skid: 0 } as StepEvents,
      near: [] as Box[],
      pos: new THREE.Vector3(world.spawn.x + 3, 1.3, world.spawn.z - 3),
      look: new THREE.Vector3(world.spawn.x, 0.8, world.spawn.z),
      want: new THREE.Vector3(),
      wantLook: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      rig: createRig(),
      v1: new THREE.Vector3(),
      v2: new THREE.Vector3(),
      orbit: 0,
      y: 0,
      skid: 0,
      dashT: 0,
      hudT: 0,
      lampT: 0,
      district: null as string | null,
      cardFor: null as string | null,
      cardT: 0,
      cin: { pos: new THREE.Vector3(), t: 0, high: false, count: 0 },
      lastCam: 'intro' as View,
      frames: 0,
      frameTime: 0,
      dpr: maxDpr(lowPower),
      /** Seconds of smooth running before trying a higher resolution, and how long that wait is. */
      raiseIn: 3,
      raiseWait: 3,
      lastX: world.spawn.x,
      lastZ: world.spawn.z,
      fov: 42,
      steerVis: 0,
      drawn: 0,
    }),
    [lowPower],
  )

  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as Record<string, unknown>).__ride = { sim, ui, camera, route, view: st, gl }
  }, [camera, gl, st])

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta)
    if (++st.drawn === 3) markRideReady()
    const u = ui.get()
    const b = sim.bike
    const running = u.phase === 'ride'
    shared.uTime.value += dt
    if (u.phase !== 'paused') {
      sim.clock += dt
      clock.current = sim.clock
    }

    // ------------------------------------------------------------- input
    if (running) {
      const active = readControls(dt, st.manual, onAction)
      if (u.auto && active) ui.set({ auto: false })
      if (ui.get().auto) {
        drive(route, sim.pilot, b, sim.cars, sim.clock, dt, sim.visited, (id) => visit(id), sim.controls)
      } else {
        sim.controls.throttle = st.manual.throttle
        sim.controls.brake = st.manual.brake
        sim.controls.reverse = st.manual.reverse
        sim.controls.steer = st.manual.steer
      }
    } else {
      // Still listening for a gamepad's buttons, so Start can start and resume the ride.
      readControls(dt, st.manual, onAction)
      sim.controls.throttle = 0
      sim.controls.reverse = 0
      sim.controls.brake = u.phase === 'intro' ? 1 : sim.controls.brake
      sim.controls.steer = 0
    }

    // ------------------------------------------------------------ physics
    if (u.phase !== 'paused') {
      let shifted: 'up' | 'down' | undefined
      let impact = 0
      let crashed = false
      let skid = 0
      const steps = Math.min(6, Math.max(1, Math.ceil((Math.abs(b.speed) * dt) / 0.45)))
      const h = dt / steps
      for (let k = 0; k < steps; k++) {
        stepBike(b, sim.controls, h, grid.near(b.x, b.z, st.near), st.ev)
        bikeVsCars(b, sim.cars, sim.controls.steer, h, st.ev)
        shifted = st.ev.shifted ?? shifted
        impact = Math.max(impact, st.ev.impact ?? 0)
        crashed = crashed || !!st.ev.crashed
        skid = Math.max(skid, st.ev.skid)
      }
      if (u.phase === 'intro') b.rpm = IDLE + Math.sin(sim.clock * 9) * 40
      const honk = stepTraffic(sim.cars, b, sim.clock, dt)
      if (running) {
        if (shifted) sound.rideShift()
        if (impact > 2.5) sound.rideCrash(impact)
        if (crashed) showToast({ title: 'Ouch', body: crashTip(ui.get().auto), color: '#ff2d45' })
        if (honk) sound.rideHorn()
        st.skid += (skid - st.skid) * Math.min(1, dt * 10)
        sound.rideSkid(st.skid)
        const pace = Math.abs(b.speed)
        sound.rideEngine(b.rpm, b.throttle, pace)
        sound.motion(pace, 1.2)
      }
    }

    // --------------------------------------------------------- the bike
    // Put somewhere else (R, or back to the plaza): everything that follows the bike cuts there too.
    const jumped = Math.hypot(b.x - st.lastX, b.z - st.lastZ) > 6
    st.lastX = b.x
    st.lastZ = b.z
    const root = parts.root
    if (root) {
      const ground = surfaceY(b.x, b.z)
      if (jumped) st.y = st.rig.y = ground
      if (ground > st.y + 0.05 && b.speed > 3 && running) b.shake = Math.min(1, b.shake + 0.12)
      st.y += (ground - st.y) * Math.min(1, dt * 18)
      root.position.set(b.x, st.y, b.z)
      root.rotation.y = b.heading
      let lean = b.lean
      if (b.crashT < 1.1) lean = Math.sin((b.crashT / 1.1) * Math.PI) * 1.15
      if (parts.lean) parts.lean.rotation.z = lean
      // Under braking the nose drops and the fork takes it up, so both wheels stay on the road.
      if (parts.pitch) parts.pitch.rotation.x = b.dive - b.wheelie
      if (parts.front) parts.front.position.y = WHEELBASE * Math.sin(b.dive)
      st.steerVis += (sim.controls.steer * 0.42 * Math.max(0, 1 - Math.abs(b.speed) / 10) - st.steerVis) * Math.min(1, dt * 8)
      if (parts.front) parts.front.rotation.y = -st.steerVis
      if (parts.wheelF) parts.wheelF.rotation.x = b.wheelSpin
      if (parts.wheelR) parts.wheelR.rotation.x = b.wheelSpin
      if (parts.rider) {
        parts.rider.position.x = -b.lean * 0.07
        parts.rider.rotation.z = b.lean * 0.1
      }
      if (parts.head) {
        parts.head.rotation.z = -lean * 0.55
        parts.head.rotation.y = -sim.controls.steer * 0.25
        // Inside the helmet his own head is out of the way, once the camera has glided in.
        parts.head.visible = !(running && u.cam === 'helmet' && st.lastCam === 'helmet' && st.rig.t > 0.8)
      }
      if (parts.tail) parts.tail.color.setRGB(b.brake > 0.12 ? 1.6 : 0.62, b.brake > 0.12 ? 0.1 : 0.04, b.brake > 0.12 ? 0.14 : 0.08)
      st.dashT -= dt
      if (st.dashT <= 0 && parts.dash) {
        st.dashT = 0.1
        drawDash(parts.dash.canvas, kmh(b), gearLabel(b), b.rpm, REDLINE)
        parts.dash.tex.needsUpdate = true
      }
      const hl = parts.headlight
      if (hl) {
        hl.getWorldPosition(shared.uHeadPos.value)
        hl.target.getWorldPosition(st.v1)
        shared.uHeadDir.value.copy(st.v1).sub(shared.uHeadPos.value).normalize()
      }
    }

    // A real light at the nearest street lamp, so the bike and cars pick up its glow as they pass.
    st.lampT -= dt
    if (st.lampT <= 0 && lampLight.current) {
      st.lampT = 0.08
      let best = 0
      let bd = Infinity
      for (let i = 0; i < heads.length; i++) {
        const d = (heads[i].x - b.x) ** 2 + (heads[i].z - b.z) ** 2
        if (d < bd) {
          bd = d
          best = i
        }
      }
      lampLight.current.position.set(heads[best].x, 7.9, heads[best].z)
    }

    // ------------------------------------------------------ stops, areas
    const next = nextStop(u.auto)
    nextRef.current = sim.next = next?.id ?? null
    world.stops.forEach((s, i) => {
      const v = stopUniform.value[i]
      v.z = sim.visited.has(s.id) ? 1 : 0
      v.w = s.id === nextRef.current ? 1 : 0
    })
    if (running) {
      if (!u.auto)
        for (const s of world.stops) {
          if (sim.visited.has(s.id)) continue
          if (Math.hypot(s.point.x - b.x, s.point.z - b.z) < 15) visit(s.id)
        }
      const d = districtAt(world, b.x, b.z)
      if (d && d.id !== st.district) {
        if (st.district !== null) {
          showToast({ title: d.name, body: 'Skills district', color: d.color, chips: d.skills })
          sound.zone()
        }
        st.district = d.id
      }
      // close a stop card once the rider has moved on
      if (u.card) {
        if (st.cardFor !== u.card) {
          st.cardFor = u.card
          st.cardT = 0
        }
        st.cardT += dt
        const s = world.stops.find((x) => x.id === u.card)
        const far = s ? Math.hypot(s.point.x - b.x, s.point.z - b.z) > 45 : true
        if ((far && st.cardT > 4) || st.cardT > 22) ui.set({ card: null })
      }
    }

    // ------------------------------------------------------------ camera
    const cam = camera as THREE.PerspectiveCamera
    const fx = Math.sin(b.heading)
    const fz = Math.cos(b.heading)
    const lx = Math.cos(b.heading)
    const lz = -Math.sin(b.heading)
    const g = st.rig
    // On the tour he pulls up and turns to the visitor: the camera comes round to meet him.
    const meet = running && u.auto && !!u.card && !reducedMotion && (u.cam === 'chase' || u.cam === 'pillion') && Math.abs(b.speed) < (st.lastCam === 'meet' ? 1.5 : 0.6)
    const mode: View = u.phase === 'intro' ? 'intro' : meet ? 'meet' : u.cam
    let fov = 58
    let roll = 0
    let snap = jumped
    if (jumped) resetRig(g, b.heading, b.speed)
    if (mode !== st.lastCam) {
      // The roadside camera stands in the street, so it cuts. Every other change glides round the bike.
      if (reducedMotion || mode === 'cinema' || st.lastCam === 'cinema') snap = true
      else startGlide(g)
      st.lastCam = mode
    }
    // Slower copies of the bike's movement: the bike itself is never smoothed, so it does not swim in the frame.
    if (u.phase !== 'paused') {
      g.speed = near(g.speed, b.speed, 2.6, dt)
      g.lean = near(g.lean, b.lean, 6, dt)
      g.y = near(g.y, st.y, 12, dt)
      g.heading += turn(b.heading - g.heading) * (1 - Math.exp(-(mode === 'chase' ? 5.5 : 11) * dt))
    }
    const v = Math.max(0, Math.min(g.speed, 55))
    const sx = Math.sin(g.heading)
    const sz = Math.cos(g.heading)
    if (mode === 'intro' || mode === 'meet') {
      const wide = cam.aspect > 1.15 && window.innerWidth > 760
      let a: number
      let dist: number
      if (mode === 'intro') {
        // Swing slowly from one side of the bike's nose to the other, so his face stays in view.
        st.orbit += dt * (reducedMotion ? 0 : 0.2)
        a = 0.58 + Math.sin(st.orbit) * 0.36
        dist = wide ? 3.9 : 4.7
        fov = 40
      } else {
        st.orbit += dt * 0.3
        a = 0.5 + Math.sin(st.orbit) * 0.1
        dist = wide ? 3.1 : 4.1
        fov = 40
      }
      a += b.heading
      st.want.set(b.x + Math.sin(a) * dist, st.y + 1.32 + Math.sin(st.orbit * 0.7) * 0.08, b.z + Math.cos(a) * dist)
      // Clear of the words: beside them on a wide screen, above them on a phone.
      const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * dist
      // The stop card is at the right; on a phone on its side at the left, and held upright along the bottom.
      const sideways = window.innerHeight <= 500
      const across = half * cam.aspect * (mode === 'intro' ? (wide ? 0.42 : 0) : sideways ? 0.16 : wide ? -0.3 : -0.14)
      const level = mode === 'intro' ? 0.92 : 1.12
      const drop = wide || cam.aspect > 1.15 ? 0 : half * (mode === 'intro' ? 0.46 : 0.34)
      st.wantLook.set(b.x - Math.cos(a) * across, st.y + level - drop, b.z + Math.sin(a) * across)
    } else if (mode === 'chase') {
      // Backing up: further away and higher, to see where the back wheel is going.
      const back = Math.max(0, Math.min(1, -g.speed / 3))
      const dist = 4.15 + v * 0.036 + back * 1.9
      const height = 1.68 + v * 0.01 + back * 1.1
      const swing = g.lean * 0.7
      st.want.set(b.x - sx * dist + sz * swing, g.y + height, b.z - sz * dist - sx * swing)
      const to = 6 - back * 6
      st.wantLook.set(b.x + sx * to, g.y + 0.98 - back * 0.3, b.z + sz * to)
      fov = 55 + v * 0.18
      roll = reducedMotion ? 0 : -g.lean * 0.16
    } else if (mode === 'pillion') {
      // Riding with him: a passenger's eyes over his shoulder, leaning most of the way with the bike.
      const l = reducedMotion ? 0 : g.lean * 0.7
      const seat = (o: THREE.Vector3, x: number, y: number, z: number) => {
        const X = x * Math.cos(l) - y * Math.sin(l)
        return o.set(b.x + sz * X + sx * z, g.y + x * Math.sin(l) + y * Math.cos(l), b.z - sx * X + sz * z)
      }
      // On an upright phone he sits in the middle; on a wide screen a little to the left, clear of the stop card.
      const tall = cam.aspect < 1
      seat(st.want, tall ? 0.05 : 0.12, tall ? 1.98 : 1.9, tall ? -1.45 : -1.2)
      seat(st.wantLook, tall ? 0 : -0.62, tall ? 0.75 : 1.02, 6)
      fov = 62 + v * 0.22
      roll = -l
    } else if (mode === 'helmet' && parts.head) {
      parts.head.updateWorldMatrix(true, false)
      // Eyes a little behind the face and tilted down, like a chin camera: the screen, mirrors and dash sit at the bottom of the view.
      parts.head.localToWorld(st.want.set(0, 0.1, -0.06))
      parts.head.localToWorld(st.wantLook.set(0, -3.1, 10))
      fov = 72
    } else {
      // roadside camera: set up ahead of the bike, let it pass, then move on
      const c = st.cin
      c.t -= dt
      const dx = c.pos.x - b.x
      const dz = c.pos.z - b.z
      const behind = dx * fx + dz * fz < -16
      if (c.t <= 0 || behind || dx * dx + dz * dz > 70 * 70 || snap) {
        c.count++
        c.high = c.count % 4 === 0
        const ahead = 22 + Math.max(0, Math.min(b.speed, 30)) * 1.2
        const side = (c.count % 2 ? 1 : -1) * (c.high ? 10 : 5.5)
        c.pos.set(b.x + fx * ahead + lx * side, c.high ? 16 : 1.1 + (c.count % 3) * 0.6, b.z + fz * ahead + lz * side)
        if (insideBuilding(c.pos)) c.pos.set(b.x + fx * ahead - lx * side * 0.6, 1.4, b.z + fz * ahead - lz * side * 0.6)
        c.t = 9
        snap = true
      }
      st.want.copy(c.pos)
      st.wantLook.set(b.x + fx * 1.5, st.y + 0.85, b.z + fz * 1.5)
      const d = Math.hypot(c.pos.x - b.x, c.pos.z - b.z)
      fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(3.2 / Math.max(d, 1))), 14, 60)
    }

    if (snap) g.t = 1
    st.pos.copy(st.want)
    st.look.copy(st.wantLook)
    if (g.t < 1) {
      g.t = g.time ? Math.min(1, g.t + dt / g.time) : 0.0001
      glide(g, b, st.y, st.pos, st.look)
      const k = ease(g.t)
      fov = g.fov + (fov - g.fov) * k
      roll = g.roll + (roll - g.roll) * k
    }
    // Keep the camera out of buildings, moving in quickly and back out slowly, and above the street.
    if (mode !== 'cinema') {
      const clear = mode === 'helmet' && g.t >= 1 ? 1 : clearOfBuildings(st.pos, b.x, st.y + 1.2, b.z, st.v2)
      g.pull = snap ? clear : near(g.pull, clear, clear < g.pull ? 16 : 2.5, dt)
      if (g.pull < 0.995) {
        st.pos.set(b.x + (st.pos.x - b.x) * g.pull, st.y + 1.2 + (st.pos.y - st.y - 1.2) * g.pull + (1 - g.pull) * 0.6, b.z + (st.pos.z - b.z) * g.pull)
      }
    }
    st.pos.y = Math.max(st.pos.y, 0.35)
    keepPose(g, b, st.y, st.pos, st.look, roll)
    cam.position.copy(st.pos)
    if (b.shake > 0 && !reducedMotion) {
      // A rattle rather than random jumps, so it reads the same at any frame rate.
      const s = b.shake * 0.035
      const t = shared.uTime.value
      cam.position.x += Math.sin(t * 83) * s
      cam.position.y += Math.sin(t * 97 + 1) * s
      cam.position.z += Math.sin(t * 71 + 2) * s
    }
    if (mode === 'helmet' && parts.head && g.t >= 1) {
      st.up.set(0, 1, 0).applyQuaternion(parts.head.getWorldQuaternion(headQ))
      cam.up.copy(st.up)
    } else {
      st.up.set(Math.sin(roll) * lx, Math.cos(roll), Math.sin(roll) * lz)
      cam.up.copy(st.up)
    }
    cam.lookAt(st.look)
    st.fov = snap || g.t < 1 ? fov : near(st.fov, fov, 4, dt)
    g.lastFov = st.fov
    if (Math.abs(cam.fov - st.fov) > 0.01) {
      cam.fov = st.fov
      cam.updateProjectionMatrix()
    }
    cam.up.copy(UP)

    // ---------------------------------------------------------------- HUD
    st.hudT -= dt
    if (st.hudT <= 0) {
      st.hudT = 0.1
      if (hud.speed) hud.speed.textContent = String(kmh(b))
      if (hud.gear) hud.gear.textContent = gearLabel(b)
      if (hud.rpm) hud.rpm.style.transform = `scaleX(${Math.min(1, b.rpm / REDLINE).toFixed(3)})`
      if (next) {
        const dx = next.point.x - b.x
        const dz = next.point.z - b.z
        const dist = Math.hypot(dx, dz)
        // angle of the stop relative to the heading: 0 ahead, positive to the right
        const fwd = dx * fx + dz * fz
        const right = -(dx * lx + dz * lz)
        const ang = Math.atan2(right, fwd)
        if (hud.nextName) hud.nextName.textContent = next.title
        if (hud.nextDist) hud.nextDist.textContent = dist > 999 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist / 5) * 5} m`
        if (hud.arrow) hud.arrow.style.transform = `rotate(${ang.toFixed(3)}rad)`
      }
      if (hud.map && u.showMap) drawMinimap(hud.map, b, world.stops, sim.visited, nextRef.current, sim.cars, u.auto ? route : null, sim.pilot.idx)
    }

    // ------------------------------------------------- adaptive resolution
    // Loading and one-off stalls (a hidden tab, shaders compiling) say nothing about the machine's speed.
    if (st.drawn > 90 && delta < 0.1) {
      st.frames++
      st.frameTime += delta
    }
    if (st.frameTime > 1.5) {
      const avg = st.frameTime / st.frames
      const max = maxDpr(lowPower)
      let dpr = st.dpr
      if (PIN_DPR) dpr = PIN_DPR
      else if (avg > 0.024 && dpr > MIN_DPR) {
        dpr = Math.max(MIN_DPR, dpr - 0.15)
        // Wait longer after each drop, so it settles instead of see-sawing.
        st.raiseIn = st.raiseWait
        st.raiseWait = Math.min(60, st.raiseWait * 2)
      } else if (avg < 0.0185 && dpr < max) {
        // Smooth on a 60 Hz screen or better.
        st.raiseIn -= st.frameTime
        if (st.raiseIn <= 0) {
          dpr = Math.min(max, dpr + 0.1)
          st.raiseIn = 3
        }
      }
      if (dpr !== st.dpr) {
        st.dpr = dpr
        setDpr(dpr)
      }
      if (hud.fps) hud.fps.textContent = `${Math.round(1 / avg)} fps · ${st.dpr.toFixed(2)}x`
      st.frames = 0
      st.frameTime = 0
    }
  }, -1)

  return null
}

/** The next stop to point at: on the tour, the autopilot's; otherwise the nearest one not yet seen. */
function nextStop(auto: boolean) {
  const b = sim.bike
  const open = world.stops.filter((s) => !sim.visited.has(s.id))
  if (!open.length) return null
  if (auto) {
    const byRoute = route.stops.find((s) => !sim.visited.has(s.id) && s.s >= route.s[sim.pilot.idx] - 4) ?? route.stops.find((s) => !sim.visited.has(s.id))
    if (byRoute) return world.stops.find((s) => s.id === byRoute.id) ?? null
  }
  return open.reduce((a, s) => (Math.hypot(s.point.x - b.x, s.point.z - b.z) < Math.hypot(a.point.x - b.x, a.point.z - b.z) ? s : a))
}

/** What to do after a crash, in terms of the controls at hand. */
const crashTip = (auto: boolean) =>
  auto ? 'The tour carries on in a moment.' : capabilities.coarsePointer ? 'Hold Brake to back up, then carry on.' : 'Hold ↓ to back up, or press R to get back on the road.'

const WHEELBASE = AXLE_F[2] - AXLE_R[2]

/** `?debug&dpr=1.5` pins the render resolution, for sharp still captures on slow machines. */
const PIN_DPR = (() => {
  const q = new URLSearchParams(location.search)
  return q.has('debug') ? Number(q.get('dpr')) || 0 : 0
})()

function visit(id: string) {
  if (sim.visited.has(id)) return
  sim.visited.add(id)
  visitedIds.add(id)
  const visited = [...sim.visited]
  const done = visited.length === world.stops.length
  ui.set({ visited, card: id, done: done || ui.get().done })
  if (done) sound.achievement()
  else sound.landmark()
}

const probe: Box[] = []
function insideBuilding(p: THREE.Vector3, pad = 0.6) {
  for (const b of grid.near(p.x, p.z, probe)) {
    if (p.y > b.h + 0.5) continue
    if (p.x > b.minX - pad && p.x < b.maxX + pad && p.z > b.minZ - pad && p.z < b.maxZ + pad) return true
  }
  return false
}

/** How far out from the bike the camera can stand before it is inside a wall: 1 is all the way. */
function clearOfBuildings(want: THREE.Vector3, tx: number, ty: number, tz: number, tmp: THREE.Vector3) {
  if (!insideBuilding(want)) return 1
  let lo = 0
  let hi = 1
  for (let i = 0; i < 7; i++) {
    const m = (lo + hi) / 2
    tmp.set(tx + (want.x - tx) * m, ty + (want.y - ty) * m, tz + (want.z - tz) * m)
    if (insideBuilding(tmp)) hi = m
    else lo = m
  }
  return lo
}

// --------------------------------------------------------------- camera rig
/** 'intro' is the view before the ride, 'meet' his face at a tour stop. */
type View = CamMode | 'intro' | 'meet'

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
/** Move towards a value at a rate that does not depend on the frame rate. */
const near = (v: number, goal: number, rate: number, dt: number) => v + (goal - v) * (1 - Math.exp(-rate * dt))
/** The short way round to an angle. */
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Where the camera is in the bike's own frame: angle from straight ahead, distance and height, and the point it looks at. */
interface Pose {
  angle: number
  dist: number
  high: number
  look: THREE.Vector3
}
const createPose = (): Pose => ({ angle: 0.6, dist: 4, high: 1.3, look: new THREE.Vector3(0, 0.9, 0) })

function createRig() {
  return {
    speed: 0,
    lean: 0,
    y: 0,
    heading: world.spawn.heading,
    pull: 1,
    /** The last frame's view, and the view a glide starts from. */
    now: createPose(),
    from: createPose(),
    /** Progress of a glide from one view to another (1: none under way), and its length in seconds. */
    t: 1,
    time: 1,
    fov: 40,
    roll: 0,
    lastFov: 40,
    lastRoll: 0,
  }
}
type Rig = ReturnType<typeof createRig>

function resetRig(g: Rig, heading: number, speed: number) {
  g.heading = heading
  g.speed = speed
  g.lean = 0
  g.pull = 1
}

function startGlide(g: Rig) {
  g.from.angle = g.now.angle
  g.from.dist = g.now.dist
  g.from.high = g.now.high
  g.from.look.copy(g.now.look)
  g.fov = g.lastFov
  g.roll = g.lastRoll
  g.t = 0
  g.time = 0
}

/** Remember this frame's view in the bike's frame, so the next glide can start from it. */
function keepPose(g: Rig, b: { x: number; z: number; heading: number }, y: number, pos: THREE.Vector3, look: THREE.Vector3, roll: number) {
  toPose(g.now, b, y, pos, look)
  g.lastRoll = roll
}

function toPose(o: Pose, b: { x: number; z: number; heading: number }, y: number, pos: THREE.Vector3, look: THREE.Vector3) {
  const s = Math.sin(b.heading)
  const c = Math.cos(b.heading)
  const dx = pos.x - b.x
  const dz = pos.z - b.z
  o.angle = Math.atan2(dx * c - dz * s, dx * s + dz * c)
  o.dist = Math.hypot(dx, dz)
  o.high = pos.y - y
  const ex = look.x - b.x
  const ez = look.z - b.z
  o.look.set(ex * c - ez * s, look.y - y, ex * s + ez * c)
}

const goal = createPose()
/** Swing `pos` and `look` round the bike, from the view the glide started in to the one they hold now. */
function glide(g: Rig, b: { x: number; z: number; heading: number }, y: number, pos: THREE.Vector3, look: THREE.Vector3) {
  toPose(goal, b, y, pos, look)
  // Close to the bike's middle (inside the helmet) an angle means nothing: go straight there instead.
  const straight = Math.min(goal.dist, g.from.dist) < 0.7
  const swing = straight ? 0 : turn(goal.angle - g.from.angle)
  // A longer way round takes longer.
  if (!g.time) g.time = 0.9 + Math.abs(swing) * 0.4
  const k = ease(g.t)
  const a = g.from.angle + swing * k + b.heading
  const d = g.from.dist + (goal.dist - g.from.dist) * k
  const high = y + g.from.high + (goal.high - g.from.high) * k
  if (straight) {
    const f = g.from.angle + b.heading
    pos.set(b.x + (Math.sin(f) * g.from.dist) * (1 - k) + (pos.x - b.x) * k, high, b.z + (Math.cos(f) * g.from.dist) * (1 - k) + (pos.z - b.z) * k)
  } else pos.set(b.x + Math.sin(a) * d, high, b.z + Math.cos(a) * d)
  // Keep the bike in the frame on the way: look ahead late when swinging behind it, and back at it early.
  const l = goal.look.z > g.from.look.z ? Math.max(0, (g.t - 0.35) / 0.65) : Math.min(1, g.t / 0.65)
  goal.look.lerpVectors(g.from.look, goal.look, ease(l))
  const s = Math.sin(b.heading)
  const c = Math.cos(b.heading)
  look.set(b.x + goal.look.x * c + goal.look.z * s, y + goal.look.y, b.z - goal.look.x * s + goal.look.z * c)
}
