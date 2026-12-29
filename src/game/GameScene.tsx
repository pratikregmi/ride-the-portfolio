import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import * as THREE from 'three'
import { Beacons, Buildings } from '../scene/City'
import { Avatar, type AvatarHandle, type AvatarPose } from '../scene/Avatar'
import { WebLine, createWebLineState } from '../scene/WebLine'
import { createHoloMaterial, createSkyMaterial, toLight } from '../scene/materials'
import { createPost } from '../scene/post'
import { lightScene } from '../lib/capabilities'
import { createFacadeMaterial } from './facade'
import { GameStreet } from './GameStreet'
import { GameTraffic } from './GameTraffic'
import { stepTraffic } from './carSim'
import { districtAt } from './level'
import { CHEST, attach, detach, findAnchor, groundBelow, raycastBoxes, ride, step } from './physics'
import type { GameRuntime } from './runtime'
import { sound } from '../lib/sound'

const FOG = 0.0068
/** A press shorter than this (seconds) sticks the web until the next press. */
const WEB_TAP = 0.22
/** How far the climbing avatar sits in from the collision radius, so hands and feet touch the wall. */
const CLIMB_INSET = 0.16

function Sky() {
  const material = useMemo(() => (lightScene ? createSkyMaterial() : toLight(createSkyMaterial(), 0.75, 1.55)), [])
  return (
    <mesh material={material}>
      <sphereGeometry args={[900, 32, 16]} />
    </mesh>
  )
}

const hexGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.22, 6)
const hexRingGeo = new THREE.TorusGeometry(1.05, 0.04, 6, 6)
const beamGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1, true).translate(0, -0.5, 0)

function BadgesView({ rt }: { rt: GameRuntime }) {
  const groups = useRef<(THREE.Group | null)[]>([])
  const badges = rt.level.badges
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    badges.forEach((b, i) => {
      const g = groups.current[i]
      if (!g) return
      const target = rt.collected.has(b.def.id) ? 0 : 1
      const s = THREE.MathUtils.lerp(g.scale.x, target, 1 - Math.exp(-dt * (target ? 4 : 12)))
      g.scale.setScalar(s < 0.01 && !target ? 0.0001 : s)
      g.visible = s > 0.01
      g.rotation.y += dt * 1.6
      g.position.y = b.pos.y + Math.sin(t * 2 + i) * 0.25
    })
  })
  return (
    <>
      {badges.map((b, i) => (
        <group key={b.def.id} ref={(el) => void (groups.current[i] = el)} position={b.pos}>
          <mesh geometry={hexGeo} rotation-x={Math.PI / 2}>
            <meshBasicMaterial color={b.def.color} toneMapped={false} />
          </mesh>
          <mesh geometry={hexRingGeo}>
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh geometry={beamGeo} scale={[1, b.pos.y, 1]}>
            <meshBasicMaterial color={b.def.color} transparent opacity={0.2} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  )
}

const LABEL_LIFT = 9
const labelTmp = new THREE.Vector3()

function LandmarksView({ rt }: { rt: GameRuntime }) {
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const mats = useMemo(
    () =>
      rt.level.landmarks.map((l) => {
        const m = lightScene ? createHoloMaterial(l.def.color) : toLight(createHoloMaterial(l.def.color))
        m.uniforms.uOpacity.value = 0.55
        return m
      }),
    [rt],
  )
  useFrame((state, dt) => {
    state.camera.updateMatrixWorld()
    rt.level.landmarks.forEach((l, i) => {
      mats[i].uniforms.uTime.value = state.clock.elapsedTime
      const ring = rings.current[i]
      if (ring) ring.rotation.z += dt * 0.8
      // The label is a plain DOM node over the canvas (see WebExplorer): project
      // the point above the tower and move it there, hiding it when off screen.
      const label = rt.hud.labels[i]
      if (!label) return
      const found = rt.discovered.has(l.def.id)
      const text = found ? l.def.name : 'Unknown landmark'
      if (label.textContent !== text) label.textContent = text
      label.dataset.found = found ? '1' : '0'
      labelTmp.set(l.pos.x, l.pos.y + LABEL_LIFT, l.pos.z)
      const dist = labelTmp.distanceTo(state.camera.position)
      labelTmp.project(state.camera)
      const onScreen = labelTmp.z < 1 && Math.abs(labelTmp.x) < 1.2 && Math.abs(labelTmp.y) < 1.2
      if (!onScreen) {
        label.style.visibility = 'hidden'
        return
      }
      const x = (labelTmp.x * 0.5 + 0.5) * state.size.width
      const y = (-labelTmp.y * 0.5 + 0.5) * state.size.height
      const scale = THREE.MathUtils.clamp(48 / Math.max(1, dist), 0.6, 1.15)
      label.style.visibility = 'visible'
      label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`
    })
  })
  return (
    <>
      {rt.level.landmarks.map((l, i) => (
        <group key={l.def.id} position={l.pos}>
          <mesh material={mats[i]} position-y={70}>
            <cylinderGeometry args={[1.4, 2.2, 140, 24, 1, true]} />
          </mesh>
          <mesh ref={(el) => void (rings.current[i] = el)} rotation-x={-Math.PI / 2} position-y={0.15}>
            <ringGeometry args={[4.2, 4.6, 6]} />
            <meshBasicMaterial color={l.def.color} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </>
  )
}

function AnchorMarker({ target }: { target: { pos: THREE.Vector3; visible: boolean } }) {
  const mesh = useRef<THREE.Mesh>(null!)
  useFrame(({ camera, clock }) => {
    mesh.current.visible = target.visible
    if (!target.visible) return
    mesh.current.position.copy(target.pos)
    mesh.current.quaternion.copy(camera.quaternion)
    const d = camera.position.distanceTo(target.pos)
    mesh.current.scale.setScalar(Math.max(0.6, d * 0.03) * (1 + Math.sin(clock.elapsedTime * 8) * 0.08))
  })
  return (
    <mesh ref={mesh} renderOrder={10}>
      <ringGeometry args={[0.55, 0.75, 32]} />
      <meshBasicMaterial color="#eef3ff" transparent opacity={0.85} depthTest={false} toneMapped={false} />
    </mesh>
  )
}

/** A round shadow that fades out at the edge. */
function makeSoftSpot() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 32)
  r.addColorStop(0, 'rgba(0,0,0,1)')
  r.addColorStop(0.45, 'rgba(0,0,0,.6)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function PlayerAndLoop({ rt, touch, reduced }: { rt: GameRuntime; touch: boolean; reduced: boolean }) {
  const avatar = useRef<AvatarHandle>(null!)
  const shadow = useRef<THREE.Mesh>(null!)
  const rim = useRef<THREE.PointLight>(null!)
  const pose = useRef<AvatarPose>({ mode: 'idle', speed: 0 })
  const web = useMemo(() => createWebLineState(), [])
  const marker = useMemo(() => ({ pos: new THREE.Vector3(), visible: false }), [])
  const { camera, gl } = useThree()
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as Record<string, unknown>).__game = { rt, camera, gl }
  }, [rt, camera, gl])
  const persp = camera as THREE.PerspectiveCamera
  const tmp = useMemo(
    () => ({
      dir: new THREE.Vector3(),
      head: new THREE.Vector3(),
      desired: new THREE.Vector3(),
      look: new THREE.Vector3(),
      ray: new THREE.Vector3(),
      hand: new THREE.Vector3(),
      up: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      yawQ: new THREE.Quaternion(),
      miss: new THREE.Vector3(),
    }),
    [],
  )
  const softSpot = useMemo(() => makeSoftSpot(), [])
  useEffect(() => () => softSpot.dispose(), [softSpot])
  const frame = useRef(0)
  const missTimer = useRef(0)
  const lastSecond = useRef(-1)
  const camInit = useRef(false)
  // Tap to stick: a quick press leaves the web attached until the next press (or a jump).
  const webDownAt = useRef(0)
  const sticky = useRef(false)
  const skipRelease = useRef(false)
  // Distance covered since the last footstep or climbing step sound.
  const stride = useRef(0)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const p = rt.player
    const cam = rt.cam
    const playing = rt.status === 'playing'
    const f = rt.input.frame()
    frame.current++

    const wasAttached = p.attached
    const wasGrounded = p.grounded
    const wasWall = p.wall !== null
    const vyBefore = p.vel.y

    // Paused in mid-swing: nothing holds the web on the way back, so keep it until the next tap.
    if (!playing) {
      sticky.current = p.attached
      skipRelease.current = false
    }

    // The traffic runs behind the title screen too, and stops with the game.
    if (playing || rt.status === 'intro') {
      rt.trafficTime += dt
      const inRoad = p.pos.y < 1.2 && !p.carrier
      if (stepTraffic(rt.level.vehicles, rt.trafficTime, dt, inRoad ? p.pos.x : NaN, inRoad ? p.pos.z : NaN)) sound.rideHorn()
      if (playing) cam.yaw += ride(p)
    }

    if (playing) {
      cam.yaw -= f.lookX
      cam.pitch = THREE.MathUtils.clamp(cam.pitch + f.lookY, -0.32, 1.15)
      cam.idle = f.looked ? 0 : cam.idle + dt
      const hs = Math.hypot(p.vel.x, p.vel.z)
      if (p.wall) {
        // Climbing: keep the camera on the open side of the wall (behind it the
        // view would be inside the building) and settle it behind the climber.
        const face = Math.atan2(p.wall.nx, p.wall.nz)
        const off = Math.atan2(Math.sin(cam.yaw - face), Math.cos(cam.yaw - face))
        const limit = 1.3
        if (Math.abs(off) > limit) cam.yaw = face + off + (Math.sign(off) * limit - off) * (1 - Math.exp(-dt * 10))
        else if (cam.idle > 0.5) cam.yaw = face + off * Math.exp(-dt * 2.5)
        if (cam.idle > 0.5) cam.pitch += (0.16 - cam.pitch) * (1 - Math.exp(-dt * 2))
      } else if (cam.idle > (touch ? 0.8 : 1.6) && hs > 4) {
        // Ease the camera behind the direction of travel when nobody is steering it.
        const target = Math.atan2(-p.vel.x, -p.vel.z)
        const diff = Math.atan2(Math.sin(target - cam.yaw), Math.cos(target - cam.yaw))
        cam.yaw += diff * (1 - Math.exp(-dt * (p.attached ? 1.2 : 2)))
      }

      camera.getWorldDirection(tmp.dir)
      if (f.webPressed) {
        webDownAt.current = rt.time
        if (p.attached && sticky.current) {
          // Second tap on a stuck web: let go.
          detach(p, cam.yaw)
          sticky.current = false
          skipRelease.current = true
        } else {
          const anchor = findAnchor(rt.level, p, camera.position, tmp.dir, cam.yaw, true)
          if (anchor) {
            attach(p, anchor)
            sound.webShot()
            sound.webAttach()
            web.active = true
            web.extend = 0
            web.age = 0
            rt.swings++
            missTimer.current = 0
            if (!rt.firstSwing) {
              rt.firstSwing = true
              rt.events.onFirstSwing()
            }
          } else {
            // Visible miss: the web flies out and falls away.
            sound.webMiss()
            missTimer.current = 0.45
            tmp.miss.copy(camera.position).addScaledVector(tmp.dir, 40)
            web.active = true
            web.extend = 0
            web.age = 0
          }
        }
      }
      if (f.webReleased) {
        if (skipRelease.current) skipRelease.current = false
        else if (p.attached) {
          // A quick tap keeps the web stuck; a hold lets go on release.
          if (rt.time - webDownAt.current < WEB_TAP) sticky.current = true
          else detach(p, cam.yaw)
        }
      }

      const ev = step(
        p,
        { move: f.move, camYaw: cam.yaw, jump: f.jump, zipHeld: f.zipHeld, zipPressed: f.zipPressed },
        rt.level,
        dt,
      )
      if (ev.landedOn) {
        if (!rt.roofs.has(ev.landedOn)) {
          rt.roofs.add(ev.landedOn)
          rt.events.onRoof(rt.roofs.size)
        }
        if (ev.landedOn === rt.level.summit && !rt.summitReached) {
          rt.summitReached = true
          rt.events.onSummit()
        }
      }
      if (ev.boarded) {
        sound.land(0.35)
        if (!rt.firstRide && p.carrier && p.carrier.speed > 2) {
          rt.firstRide = true
          rt.events.onFirstRide()
        }
      }
      if (ev.bumped) sound.land(0.6)
      if (p.pos.y < -5) p.pos.copy(rt.level.spawn)

      // Sound for what just happened this frame.
      if (wasAttached && !p.attached) sound.webRelease()
      if (!wasWall && p.wall) sound.wallGrab()
      if (!wasGrounded && p.grounded && !wasWall && vyBefore < -4) sound.land(-vyBefore / 26)
      if ((wasGrounded || wasWall) && !p.grounded && !p.wall && !p.attached && p.vel.y > 6) sound.jump()
      if (p.wall) {
        stride.current += p.vel.length() * dt
        if (stride.current > 0.75) {
          stride.current = 0
          sound.climbStep()
        }
      } else if (p.grounded && hs > 2) {
        stride.current += hs * dt
        if (stride.current > 2.2) {
          stride.current = 0
          sound.footstep()
        }
      }
      // Jumping off, grabbing a wall or vaulting ends a stuck web too.
      if (!p.attached) sticky.current = false
      if (p.wall && !rt.firstClimb) {
        rt.firstClimb = true
        rt.events.onFirstClimb()
      }

      rt.time += dt
      const sec = Math.floor(rt.time)
      if (sec !== lastSecond.current && rt.hud.timer) {
        lastSecond.current = sec
        rt.hud.timer.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
      }

      const cx = p.pos.x
      const cy = p.pos.y + 1
      const cz = p.pos.z
      for (const b of rt.level.badges) {
        if (rt.collected.has(b.def.id)) continue
        const dx = b.pos.x - cx
        const dy = b.pos.y - cy
        const dz = b.pos.z - cz
        if (dx * dx + dy * dy + dz * dz < 3 * 3) {
          rt.collected.add(b.def.id)
          rt.events.onCollect(b)
        }
      }
      for (const l of rt.level.landmarks) {
        if (rt.discovered.has(l.def.id)) continue
        if (Math.hypot(p.pos.x - l.pos.x, p.pos.z - l.pos.z) < 7.5 && p.pos.y > l.pos.y - 0.6) {
          rt.discovered.add(l.def.id)
          rt.events.onDiscover(l)
        }
      }
      const d = districtAt(rt.level, p.pos.x, p.pos.z)
      const zid = d?.zoneId ?? null
      if (zid !== rt.zoneId) {
        rt.zoneId = zid
        rt.events.onZone(d)
      }

      // Preview where a web would land, a few times a second.
      if (!p.attached && frame.current % 4 === 0) {
        const a = findAnchor(rt.level, p, camera.position, tmp.dir, cam.yaw, true)
        marker.visible = !!a
        if (a) marker.pos.copy(a.pos)
        if (rt.hud.reticle) rt.hud.reticle.dataset.valid = a ? '1' : '0'
      }
      if (p.attached) marker.visible = false
    } else {
      marker.visible = false
    }

    // Avatar transform and pose.
    const root = avatar.current?.root
    if (root) {
      root.position.copy(p.pos)
      const hs = Math.hypot(p.vel.x, p.vel.z)
      tmp.yawQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.facing)
      if (p.wall) {
        // Pressed against the facade, facing it.
        root.position.x -= p.wall.nx * CLIMB_INSET
        root.position.z -= p.wall.nz * CLIMB_INSET
        tmp.yawQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(-p.wall.nx, -p.wall.nz))
        root.quaternion.slerp(tmp.yawQ, 1 - Math.exp(-dt * 16))
        pose.current.mode = 'climb'
        pose.current.speed = p.vel.length()
      } else if (p.attached) {
        tmp.up.set(p.anchor.x - p.pos.x, p.anchor.y - p.pos.y - CHEST, p.anchor.z - p.pos.z).normalize()
        tmp.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, tmp.up)
        tmp.q.slerp(new THREE.Quaternion(), 0.25)
        root.quaternion.copy(tmp.q).multiply(tmp.yawQ)
        pose.current.mode = f.zipHeld ? 'zip' : 'swing'
        pose.current.speed = hs
      } else {
        root.quaternion.slerp(tmp.yawQ, 1 - Math.exp(-dt * 10))
        pose.current.mode = p.grounded ? (hs > 1.2 ? 'run' : 'idle') : 'air'
        pose.current.speed = hs
      }
    }

    // Web line.
    if (avatar.current) avatar.current.hand.getWorldPosition(tmp.hand)
    if (p.attached) {
      web.active = true
      web.from.copy(tmp.hand)
      web.to.copy(p.anchor)
      web.extend = Math.min(1, web.extend + dt * 9)
      web.tension = 1
    } else if (missTimer.current > 0) {
      missTimer.current -= dt
      web.from.copy(tmp.hand)
      web.to.copy(tmp.miss)
      web.extend = Math.min(1, web.extend + dt * 5)
      web.tension = 0.2
      if (missTimer.current <= 0) web.active = false
    } else {
      web.active = false
    }

    sound.motion(playing ? p.vel.length() : 0, Math.max(0, p.pos.y))

    rim.current.position.set(p.pos.x + Math.sin(cam.yaw) * 2.5, p.pos.y + 3, p.pos.z + Math.cos(cam.yaw) * 2.5)

    // Blob shadow on whatever is below.
    const gy = groundBelow(rt.level, p.pos.x, p.pos.z, p.pos.y)
    shadow.current.position.set(p.pos.x, gy + 0.06, p.pos.z)
    const h = p.pos.y - gy
    shadow.current.scale.setScalar(Math.max(0.4, 1.2 - h * 0.03))
    ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 - h * 0.018)

    // Chase camera with collision.
    const speed = p.vel.length()
    const dist = 7.2 + Math.min(speed, 40) * 0.07
    tmp.head.set(p.pos.x, p.pos.y + 1.6, p.pos.z)
    tmp.ray.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch))
    const hit = raycastBoxes(rt.level, tmp.head, tmp.ray, dist)
    const d = hit < dist ? Math.max(1.2, hit - 0.5) : dist
    tmp.desired.copy(tmp.head).addScaledVector(tmp.ray, d)
    if (!camInit.current) {
      camera.position.copy(tmp.desired)
      camInit.current = true
    } else {
      camera.position.lerp(tmp.desired, 1 - Math.exp(-dt * (hit < dist ? 30 : 14)))
    }
    tmp.look.copy(tmp.head).setY(tmp.head.y + 1.1)
    camera.lookAt(tmp.look)
    const fov = 62 + (reduced ? 0 : Math.min(speed, 40) * 0.32)
    if (Math.abs(persp.fov - fov) > 0.05) {
      persp.fov += (fov - persp.fov) * (1 - Math.exp(-dt * 4))
      persp.updateProjectionMatrix()
    }
  })

  return (
    <>
      <Avatar ref={avatar} pose={pose} />
      <pointLight ref={rim} intensity={14} distance={9} color="#9fb6ff" />
      <WebLine state={web} width={2.6} />
      <AnchorMarker target={marker} />
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.2, 2.2]} />
        <meshBasicMaterial map={softSpot} color="#000000" transparent opacity={0.5} depthWrite={false} />
      </mesh>
    </>
  )
}

/** Draws the frame: HDR, glow round the lamps and signs, and a filmic tone map. */
function Picture() {
  const { gl } = useThree()
  const post = useMemo(() => createPost(gl, { samples: 4, bloom: 0.5, threshold: 1.1, vignette: 0.28 }), [gl])
  useEffect(() => () => post.dispose(), [post])
  useFrame(({ scene, camera }, dt) => post.render(scene, camera as THREE.PerspectiveCamera, dt), 1)
  return null
}

/** Lowers the resolution a step when the machine cannot keep up. */
function KeepSmooth() {
  const { gl, setDpr } = useThree()
  const seen = useRef({ time: 0, frames: 0 })
  useFrame((_, dt) => {
    // A long gap is a hidden tab or a load, not a slow frame.
    if (dt > 0.25) return
    const s = seen.current
    s.time += dt
    s.frames++
    if (s.time < 1.5) return
    const now = gl.getPixelRatio()
    if (s.time / s.frames > 0.024 && now > 0.8) setDpr(Math.max(0.8, now - 0.2))
    s.time = s.frames = 0
  })
  return null
}

export function GameScene({ rt, touch, reduced }: { rt: GameRuntime; touch: boolean; reduced: boolean }) {
  return (
    <>
      <color attach="background" args={['#04050a']} />
      <fogExp2 attach="fog" args={['#070912', FOG]} />
      <Sky />
      <Stars radius={500} depth={120} count={1500} factor={10} saturation={0} fade speed={0.3} />
      <hemisphereLight args={['#7b93ff', '#1a0d18', 1.15]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[-40, 90, 60]} intensity={1.5} color="#b9c8ff" />
      <Buildings buildings={rt.level.buildings} fogDensity={FOG} make={createFacadeMaterial} />
      <GameStreet rt={rt} fogDensity={FOG} />
      <Beacons buildings={rt.level.buildings} minHeight={40} />
      <BadgesView rt={rt} />
      <PlayerAndLoop rt={rt} touch={touch} reduced={reduced} />
      {/* After the player loop, so labels project with this frame's camera. */}
      <LandmarksView rt={rt} />
      <GameTraffic rt={rt} />
      <KeepSmooth />
      {!lightScene && <Picture />}
    </>
  )
}
