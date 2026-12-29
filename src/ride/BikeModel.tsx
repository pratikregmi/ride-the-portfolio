/**
 * The superbike and its rider, put together: an original lime-green litre-class
 * bike, built from code, and Pratik riding it. The frame loop in RideScene
 * moves the parts listed in BikeParts; this component keeps the rider alive on
 * top of that: hands on the bars, chest down at speed, a knee out in a bend, a
 * foot down at a stop, and a look round at the visitor. Before the ride his
 * helmet hangs on the bar; he puts it on to set off.
 *
 * Bike space: +z forward, +y up, +x is the rider's left.
 */
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { lightScene } from '../lib/capabilities'
import { AXLE_F, AXLE_R, GRIP, HEAD_STOCK, makeBody, makeFork, makeWheel, RAKE } from './bikeGeometry'
import { makeBikeEnvironment } from './env'
import { block, merge } from './geometry'
import { makeMaterials, type MatName, type Mats, type PartSet } from './bikeMaterials'
import { ANKLE, ARM, HEAD_AT, HIP, LEG, makeBeard, makeHair, makeHead, makeHelmet, makeHips, makeLimbs, makeNeck, makeTorso, SHOULDER, WAIST, WRIST } from './riderGeometry'
import { Occluder } from './shade'
import { sim, ui } from './state'

export { AXLE_F, AXLE_R } from './bikeGeometry'
export { HEAD_AT } from './riderGeometry'
/** The rider's eyes in bike space, for the helmet camera. */
export const EYE: [number, number, number] = [0, 1.41, 0.29]

export interface BikeParts {
  /** World position and heading. */
  root: THREE.Group | null
  /** Rotates about the tyre contact line. */
  lean: THREE.Group | null
  /** Lifts the front about the rear contact patch. */
  pitch: THREE.Group | null
  /** Turns about the steering axis. */
  front: THREE.Group | null
  wheelF: THREE.Group | null
  wheelR: THREE.Group | null
  rider: THREE.Group | null
  head: THREE.Group | null
  dash: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | null
  headlight: THREE.SpotLight | null
  /** Taillight material, brightened when braking. */
  tail: THREE.MeshBasicMaterial | null
}

export function createParts(): BikeParts {
  return { root: null, lean: null, pitch: null, front: null, wheelF: null, wheelR: null, rider: null, head: null, dash: null, headlight: null, tail: null }
}

// ---------------------------------------------------------------- dashboard
/** Draw the instrument panel: rev bar, speed and gear (0 or 'N' is neutral, 'R' backing up). */
export function drawDash(canvas: HTMLCanvasElement, speedKmh: number, gear: number | string, rpm: number, redline: number) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#04060a'
  ctx.fillRect(0, 0, 256, 128)
  const r = Math.min(1, rpm / redline)
  const segs = 24
  for (let i = 0; i < segs; i++) {
    const on = i / segs < r
    ctx.fillStyle = on ? (i > segs * 0.85 ? '#ff2d45' : i > segs * 0.62 ? '#ffb547' : '#7ee000') : '#141a20'
    const h = 6 + i * 0.55
    ctx.fillRect(12 + i * 9.6, 30 - h, 7, h)
  }
  ctx.textAlign = 'right'
  ctx.fillStyle = '#eef1f8'
  ctx.font = '700 56px ui-monospace, Menlo, monospace'
  ctx.fillText(String(speedKmh), 176, 98)
  ctx.font = '600 15px ui-monospace, Menlo, monospace'
  ctx.fillStyle = '#8089a0'
  ctx.fillText('km/h', 176, 118)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#7ee000'
  ctx.font = '700 48px ui-monospace, Menlo, monospace'
  ctx.fillText(gear === 0 ? 'N' : String(gear), 222, 96)
}

// -------------------------------------------------------------------- model
interface Limb {
  a: THREE.Group | null
  b: THREE.Group | null
}

/** Phones and slow machines get fewer shade rays and no live shadow. */
const LOW = lightScene

export function BikeModel({ parts }: { parts: BikeParts }) {
  const gl = useThree((s) => s.gl)
  const kit = useMemo(() => {
    const env = makeBikeEnvironment(gl)
    if (!LOW) {
      gl.shadowMap.enabled = true
      gl.shadowMap.type = THREE.PCFShadowMap
    }
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    drawDash(canvas, 0, 0, 1250, 13500)
    const lightTarget = new THREE.Object3D()
    lightTarget.position.set(0, 0, 14)
    const keyTarget = new THREE.Object3D()
    keyTarget.position.set(0, 0.85, 0)
    const { m, dispose } = makeMaterials(env.texture)
    const fork = makeFork()
    const limbs = makeLimbs()
    const sets: PartSet[] = []
    const keep = (s: PartSet) => {
      sets.push(s)
      return s
    }
    const side = (l: (typeof limbs)['left']) => {
      Object.values(l).forEach(keep)
      return l
    }
    const body = keep(makeBody())
    const torso = keep(makeTorso())
    const hips = keep(makeHips())
    const neck = keep(makeNeck())
    const wf = keep(makeWheel(true))
    const wr = keep(makeWheel(false))
    const steering = keep(fork.steering)
    bakeShade({ body, torso, neck, hips, wf, wr, steering, guard: fork.guard, axle: fork.axle })
    const dashCase = merge([block(0.2, 0.11, 0.024, [0, 0, -0.013], 0.008)])
    return {
      m,
      body,
      torso,
      neck,
      hips,
      dashCase,
      head: keep(makeHead()),
      hair: keep(makeHair(LOW ? 0.4 : 1)),
      beard: keep(makeBeard(LOW ? 0.4 : 1)),
      helmet: keep(makeHelmet()),
      wf,
      wr,
      steering,
      guard: keep(fork.guard),
      axle: fork.axle,
      left: side(limbs.left),
      right: side(limbs.right),
      dash: { canvas, tex },
      dashMat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      lightTarget,
      keyTarget,
      dispose() {
        for (const s of sets) for (const g of Object.values(s)) g.dispose()
        dashCase.dispose()
        env.dispose()
        dispose()
        tex.dispose()
      },
    }
  }, [gl])

  useEffect(() => {
    parts.dash = kit.dash
    parts.tail = kit.m.tail
    return () => {
      parts.dash = null
      parts.tail = null
    }
  }, [kit, parts])

  useEffect(
    () => () => {
      kit.dashMat.dispose()
      kit.dispose()
    },
    [kit],
  )

  const pose = useMemo(
    () => ({
      gaze: null as THREE.Group | null,
      torso: null as THREE.Group | null,
      arms: [{ a: null, b: null }, { a: null, b: null }] as Limb[],
      legs: [{ a: null, b: null }, { a: null, b: null }] as Limb[],
      boots: [null, null] as (THREE.Group | null)[],
      upper: null as THREE.Group | null,
      level: null as THREE.Group | null,
      neck: null as THREE.Group | null,
      hair: null as THREE.Group | null,
      helmet: null as THREE.Group | null,
      hang: null as THREE.Object3D | null,
      gloves: [null, null] as (THREE.Group | null)[],
      grips: [null, null] as (THREE.Object3D | null)[],
      key: null as THREE.SpotLight | null,
      rim: null as THREE.SpotLight | null,
    }),
    [],
  )
  usePose(parts, pose)

  const { m } = kit
  const limb = (set: PartSet, to: Limb, key: 'a' | 'b') => (
    <group ref={(g) => void (to[key] = g)}>
      <Parts set={set} m={m} />
    </group>
  )
  return (
    <group ref={(g) => void (parts.root = g)}>
      {/* The light on him: the street's lamps while riding, brighter when he turns to the visitor. It casts his shadow on the bike. */}
      <spotLight
        ref={(l) => {
          pose.key = l
          if (l) l.target = kit.keyTarget
        }}
        color="#fff0de"
        intensity={0}
        decay={0}
        angle={0.42}
        penumbra={0.7}
        castShadow={!LOW}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1.5}
        shadow-camera-far={9}
        shadow-bias={-0.0006}
        shadow-normalBias={0.012}
        shadow-radius={3}
      />
      <spotLight
        ref={(l) => {
          pose.rim = l
          if (l) l.target = kit.keyTarget
        }}
        color="#a9c6ff"
        intensity={0}
        decay={0}
        angle={0.42}
        penumbra={0.8}
      />
      <primitive object={kit.keyTarget} />
      <group ref={(g) => void (parts.lean = g)}>
        <group position={[0, 0, AXLE_R[2]]}>
          <group ref={(g) => void (parts.pitch = g)}>
            <group position={[0, 0, -AXLE_R[2]]}>
              <Parts set={kit.body} m={m} />
              {/* TFT dash behind the screen: turned round to face the rider, then tilted back. */}
              <group position={[0, 0.99, 0.53]} rotation={[0.72, Math.PI, 0]}>
                <mesh geometry={kit.dashCase} material={m.gloss} />
                <mesh position={[0, 0, 0.001]} material={kit.dashMat}>
                  <planeGeometry args={[0.168, 0.084]} />
                </mesh>
              </group>
              <group ref={(g) => void (parts.wheelR = g)} position={AXLE_R}>
                <Parts set={kit.wr} m={m} />
              </group>
              <group position={HEAD_STOCK} rotation-x={-RAKE}>
                <group ref={(g) => void (parts.front = g)}>
                  <Parts set={kit.steering} m={m} />
                  <group position={[0, kit.axle, 0]} rotation-x={RAKE}>
                    <Parts set={kit.guard} m={m} />
                    <group ref={(g) => void (parts.wheelF = g)}>
                      <Parts set={kit.wf} m={m} />
                    </group>
                  </group>
                  {/* Where the gloves hold the bars, turning with them. */}
                  {[1, -1].map((s, i) => (
                    <object3D key={s} ref={(o) => void (pose.grips[i] = o)} position={[GRIP[0] * s, GRIP[1], GRIP[2]]} rotation={[RAKE - 0.3, 0.2 * s, -0.05 * s]} />
                  ))}
                  {/* His helmet hangs here before the ride. */}
                  <object3D ref={(o) => void (pose.hang = o)} position={[-0.285, 0.135, 0.03]} rotation={[0.25, -0.5, 0.16]} />
                </group>
              </group>
              <primitive object={kit.lightTarget} />
              <spotLight
                ref={(l) => {
                  parts.headlight = l
                  if (l) l.target = kit.lightTarget
                }}
                position={[0, 0.76, 1.0]}
                color="#eef5ff"
                intensity={90}
                distance={70}
                angle={0.46}
                penumbra={0.55}
                decay={1.3}
              />
              <group ref={(g) => void (parts.rider = g)}>
                <Parts set={kit.hips} m={m} />
                {/* The upper body bends at the waist; the head stays level on top of it. */}
                <group ref={(g) => void (pose.upper = g)} position={WAIST}>
                  <group position={[-WAIST[0], -WAIST[1], -WAIST[2]]}>
                    <group ref={(g) => void (pose.torso = g)}>
                      <Parts set={kit.torso} m={m} />
                    </group>
                    <group ref={(g) => void (pose.neck = g)}>
                      <Parts set={kit.neck} m={m} />
                    </group>
                    <group ref={(g) => void (pose.level = g)} position={HEAD_AT}>
                      <group ref={(g) => void (parts.head = g)}>
                        <group ref={(g) => void (pose.gaze = g)}>
                          <Parts set={kit.head} m={m} />
                          <Parts set={kit.beard} m={m} />
                          <group ref={(g) => void (pose.hair = g)}>
                            <Parts set={kit.hair} m={m} />
                          </group>
                        </group>
                      </group>
                    </group>
                  </group>
                </group>
                <group ref={(g) => void (pose.helmet = g)}>
                  <Parts set={kit.helmet} m={m} />
                </group>
                {[kit.left, kit.right].map((l, i) => (
                  <group key={i}>
                    {limb(l.upper, pose.arms[i], 'a')}
                    {limb(l.fore, pose.arms[i], 'b')}
                    {limb(l.thigh, pose.legs[i], 'a')}
                    {limb(l.shin, pose.legs[i], 'b')}
                    <group ref={(g) => void (pose.gloves[i] = g)}>
                      <Parts set={l.glove} m={m} />
                    </group>
                    <group ref={(g) => void (pose.boots[i] = g)}>
                      <Parts set={l.boot} m={m} />
                    </group>
                  </group>
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

function Parts({ set, m }: { set: PartSet; m: Mats }) {
  return (
    <>
      {(Object.entries(set) as [MatName, THREE.BufferGeometry][]).map(([name, g]) => (
        <mesh key={name} geometry={g} material={m[name]} renderOrder={name === 'glass' ? 2 : 0} castShadow={name !== 'glass' && name !== 'lamp'} receiveShadow={name !== 'glass' && name !== 'hair'} />
      ))}
    </>
  )
}

/** Work out the baked shade of the bike and the rider on it, once. */
function bakeShade(p: { body: PartSet; torso: PartSet; neck: PartSet; hips: PartSet; wf: PartSet; wr: PartSet; steering: PartSet; guard: PartSet; axle: number }) {
  const rays = LOW ? 14 : 30
  const front = new THREE.Matrix4().makeTranslation(...AXLE_F)
  const rear = new THREE.Matrix4().makeTranslation(...AXLE_R)
  const head = new THREE.Matrix4().makeTranslation(...HEAD_STOCK).multiply(new THREE.Matrix4().makeRotationX(-RAKE))
  const all = new Occluder()
  const each = (s: PartSet, f: (g: THREE.BufferGeometry, name: MatName) => void) => (Object.entries(s) as [MatName, THREE.BufferGeometry][]).forEach(([n, g]) => n !== 'glass' && f(g, n))
  each(p.body, (g) => all.add(g))
  each(p.torso, (g) => all.add(g))
  each(p.neck, (g) => all.add(g))
  each(p.hips, (g) => all.add(g))
  each(p.steering, (g) => all.add(g, head))
  each(p.guard, (g) => all.add(g, front))
  // The wheels turn, so they shade the rest but only take shade from themselves.
  for (const [w, at] of [[p.wf, front], [p.wr, rear]] as const) {
    const own = new Occluder()
    each(w, (g) => own.add(g, at))
    each(w, (g) => own.shade(g, rays, 0.6, at))
    each(w, (g) => all.add(g, at))
  }
  each(p.body, (g, n) => all.shade(g, rays, n === 'paint' || n === 'livery' ? 0.62 : 0.85))
  each(p.torso, (g) => all.shade(g, rays, 0.6))
  each(p.neck, (g) => all.shade(g, rays, 0.55))
  each(p.hips, (g) => all.shade(g, rays, 0.7))
  each(p.steering, (g) => all.shade(g, rays, 0.7, head))
  each(p.guard, (g) => all.shade(g, rays, 0.5, front))
}

// --------------------------------------------------------------------- pose
interface Pose {
  gaze: THREE.Group | null
  torso: THREE.Group | null
  arms: Limb[]
  legs: Limb[]
  boots: (THREE.Group | null)[]
  upper: THREE.Group | null
  level: THREE.Group | null
  neck: THREE.Group | null
  hair: THREE.Group | null
  helmet: THREE.Group | null
  hang: THREE.Object3D | null
  gloves: (THREE.Group | null)[]
  grips: (THREE.Object3D | null)[]
  key: THREE.SpotLight | null
  rim: THREE.SpotLight | null
}

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const D = new THREE.Vector3()
const X = new THREE.Vector3()
const Y = new THREE.Vector3()
const Z = new THREE.Vector3()
const MX = new THREE.Matrix4()
const INV = new THREE.Matrix4()

/** Point a limb piece from `from` along `to`, its +z towards `pole`. */
function aim(g: THREE.Group, from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3) {
  Y.subVectors(to, from).normalize()
  Z.copy(pole).addScaledVector(Y, -pole.dot(Y)).normalize()
  X.crossVectors(Y, Z)
  g.position.copy(from)
  g.quaternion.setFromRotationMatrix(MX.makeBasis(X, Y, Z))
}

/** Two-bone IK: bend at `pole` so that a joint at `from` reaches `to`. */
function reach(l: Limb, from: THREE.Vector3, to: THREE.Vector3, la: number, lb: number, pole: THREE.Vector3) {
  if (!l.a || !l.b) return
  C.subVectors(to, from)
  const d = Math.min(la + lb - 0.001, Math.max(Math.abs(la - lb) + 0.001, C.length()))
  C.normalize()
  const along = (la * la - lb * lb + d * d) / (2 * d)
  const off = Math.sqrt(Math.max(0, la * la - along * along))
  D.copy(pole).addScaledVector(C, -pole.dot(C)).normalize()
  const joint = B.copy(from).addScaledVector(C, along).addScaledVector(D, off)
  aim(l.a, from, joint, pole)
  aim(l.b, joint, to, pole)
}

const from = new THREE.Vector3()
const to = new THREE.Vector3()
const pole = new THREE.Vector3()
const Q = new THREE.Quaternion()
const Q2 = new THREE.Quaternion()
const ONE = new THREE.Vector3()
const LOCAL = new THREE.Matrix4()
const GROUND: [number, number, number] = [0.31, 0.097, -0.2]
const ease = (t: number) => t * t * (3 - 2 * t)
/** Move towards a value at a rate that does not depend on the frame rate. */
const near = (v: number, goal: number, rate: number, dt: number) => v + (goal - v) * (1 - Math.exp(-rate * dt))

function usePose(parts: BikeParts, pose: Pose) {
  const st = useMemo(() => ({ foot: 1, yaw: 0, pitch: 0, t: 0, bend: -0.17, side: 0, helmet: 0, light: 0, lx: 2, lz: 2 }), [])
  useFrame(({ camera }, delta) => {
    const { rider, front, head, root } = parts
    if (!rider || !front || !head || !root) return
    const dt = Math.min(0.05, delta)
    const u = ui.get()
    if (u.phase === 'paused') return
    st.t += dt
    const b = sim.bike
    const pace = Math.abs(b.speed)
    const intro = u.phase === 'intro'
    const stopped = pace < 0.7 && sim.controls.throttle < 0.1

    // Upper body: upright at a stop, over the tank on the move, down behind the screen at speed.
    const tuck = Math.min(1, Math.max(0, (pace - 14) / 26))
    const bend = (stopped ? -0.17 : 0.02 + 0.13 * tuck) - 0.05 * b.brake * Math.min(1, pace / 6)
    st.bend = near(st.bend, bend, 3.2, dt)
    // In a bend he moves his weight to the inside.
    st.side = near(st.side, b.lean, 6, dt)
    if (pose.upper) {
      pose.upper.rotation.set(st.bend + Math.sin(st.t * 1.5) * 0.004, -st.side * 0.12, st.side * 0.2)
      pose.upper.position.set(WAIST[0] - st.side * 0.05, WAIST[1], WAIST[2])
      pose.upper.updateMatrix()
    }
    pose.level?.rotation.set(-st.bend, 0, -st.side * 0.12)

    if (pose.neck) pose.neck.visible = head.visible

    // The limbs live in the rider's own space.
    rider.updateWorldMatrix(true, false)
    INV.copy(rider.matrixWorld).invert()
    for (const i of [0, 1]) {
      const s = i ? -1 : 1
      const glove = pose.gloves[i]
      const grip = pose.grips[i]
      if (!glove || !grip || !pose.upper) continue
      grip.updateWorldMatrix(true, false)
      LOCAL.multiplyMatrices(INV, grip.matrixWorld).decompose(glove.position, glove.quaternion, ONE)
      to.set(WRIST[0] * s, WRIST[1], WRIST[2]).applyQuaternion(glove.quaternion).add(glove.position)
      from.set(SHOULDER[0] * s - WAIST[0], SHOULDER[1] - WAIST[1], SHOULDER[2] - WAIST[2]).applyMatrix4(pose.upper.matrix)
      // Elbows out and down; further out as he tucks in.
      reach(pose.arms[i], from, to, ARM.upper, ARM.fore, pole.set((0.72 + 0.25 * tuck) * s, -0.72, -0.22))
    }

    // Legs: feet on the pegs, the left one down at a stop, the inside knee out in a bend.
    st.foot = near(st.foot, stopped ? 1 : 0, stopped ? 5 : 6, dt)
    const f = ease(st.foot)
    for (const i of [0, 1]) {
      const s = i ? -1 : 1
      const k = i ? 0 : f
      to.set((ANKLE[0] + (GROUND[0] - ANKLE[0]) * k + 0.05 * Math.sin(k * Math.PI)) * s, ANKLE[1] + (GROUND[1] - ANKLE[1]) * k, ANKLE[2] + (GROUND[2] - ANKLE[2]) * k)
      from.set(HIP[0] * s, HIP[1], HIP[2])
      const knee = Math.max(0, -st.side * s)
      reach(pose.legs[i], from, to, LEG.thigh, LEG.shin, pole.set((0.3 + 0.16 * k + 0.85 * knee) * s, 0.12, 1))
      const boot = pose.boots[i]
      if (boot) {
        boot.position.copy(to)
        // On the peg he stands on the ball of the foot, heel up.
        boot.rotation.set(0.42 * (1 - k), (0.08 + 0.2 * k + 0.25 * knee) * s, 0)
      }
    }

    // He looks round at the visitor before the ride and when he has stopped at a tower.
    const facing = intro || (!!u.card && pace < 1.5)
    let yaw = 0
    let pitch = 0
    A.copy(camera.position)
    if (facing && pose.level) {
      pose.level.updateWorldMatrix(true, false)
      pose.level.worldToLocal(A)
      yaw = Math.atan2(A.x, A.z)
      pitch = -Math.atan2(A.y - 0.01, Math.hypot(A.x, A.z))
      // Only as far as a neck turns; when the camera is behind him he faces ahead again.
      const far = Math.abs(yaw)
      yaw = Math.sign(yaw) * Math.min(far, 1.05) * (far > 2.1 ? Math.max(0, 1 - (far - 2.1) / 0.7) : 1)
      pitch = Math.max(-0.3, Math.min(0.3, pitch))
      // Small movements, as anyone who is talking makes.
      yaw += Math.sin(st.t * 0.9) * 0.035
      pitch += Math.sin(st.t * 1.35) * 0.022
    }
    st.yaw = near(st.yaw, yaw, 3, dt)
    st.pitch = near(st.pitch, pitch, 3, dt)
    pose.gaze?.rotation.set(st.pitch, st.yaw, 0, 'YXZ')

    // Helmet: on the bar before the ride, on his head from the start.
    st.helmet = near(st.helmet, intro ? 0 : 1, 7, dt)
    if (pose.helmet && pose.hang && pose.gaze) {
      const k = st.helmet > 0.995 ? 1 : ease(st.helmet)
      pose.gaze.updateWorldMatrix(true, false)
      LOCAL.multiplyMatrices(INV, pose.gaze.matrixWorld).decompose(to, Q, ONE)
      if (k < 1) {
        pose.hang.updateWorldMatrix(true, false)
        LOCAL.multiplyMatrices(INV, pose.hang.matrixWorld).decompose(from, Q2, ONE)
        to.lerp(from, 1 - k)
        to.y += Math.sin(k * Math.PI) * 0.12
        Q.slerp(Q2, 1 - k)
      }
      pose.helmet.position.copy(to)
      pose.helmet.quaternion.copy(Q)
      pose.helmet.visible = head.visible
      if (pose.hair) pose.hair.visible = k < 0.97
    }

    // The light: beside the camera when he faces the visitor, otherwise high and to one side, as from the lamps.
    if (pose.key) {
      A.copy(camera.position)
      root.updateWorldMatrix(true, false)
      root.worldToLocal(A)
      const flat = Math.hypot(A.x, A.z) || 1
      const x = facing ? (A.x / flat) * 1.7 - (A.z / flat) * 3.7 : 2
      const z = facing ? (A.z / flat) * 1.7 + (A.x / flat) * 3.7 : -1.6
      st.lx = near(st.lx, x, 2.5, dt)
      st.lz = near(st.lz, z, 2.5, dt)
      pose.key.position.set(st.lx, 3.4, st.lz)
      // A cooler edge light from behind him, opposite, so he stands clear of the dark street.
      pose.rim?.position.set(-st.lx * 0.9 - (facing ? (A.x / flat) * 2.4 : 0), 2.9, -st.lz * 0.9 - (facing ? (A.z / flat) * 2.4 : 0))
      st.light = near(st.light, facing ? 2.9 : 0.8, 2.5, dt)
      pose.key.intensity = st.light
      if (pose.rim) pose.rim.intensity = facing || st.light > 1 ? (st.light - 0.8) * 0.85 : 0
    }
  })
}
