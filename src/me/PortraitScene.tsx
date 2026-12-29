import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { createAuraMaterial, createPortraitMaterial } from './portraitMaterial'
import { DEPTH_SCALE, IMG, LANDMARKS, PLANE, anchors, nodeWorld, now, planeXY, rig, type Side } from './rig'
import { NODES } from './nodes'
import { markPortraitReady } from './ready'

const FOV = 30
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
const COLOR_URL = '/portrait/pratik-color.webp'
const DATA_URL = '/portrait/pratik-data.png'
const NORMAL_URL = '/portrait/pratik-normal.jpg'
const GLOW_URL = '/portrait/pratik-glow.png'

/** The person in the photo, from the top of the hair to the hands (scene units on the plane). */
const PERSON = { top: (0.5 - 290 / IMG.h) * PLANE.h, bottom: (0.5 - 1130 / IMG.h) * PLANE.h }
/** Hair to collar: what stays in view above an open sheet on a phone. */
const HEAD = { top: (0.5 - 280 / IMG.h) * PLANE.h, bottom: (0.5 - 650 / IMG.h) * PLANE.h }

/**
 * Resting camera for a viewport. Wide screens frame the upper body. Phones
 * frame him between the name at the top and the speech bubble above the dock:
 * the whole figure, hair to hands, when the screen is tall enough; on shorter
 * screens (a phone browser with its toolbars) head and chest, hair just under
 * the name. The photo always fills the width, so its own edges never show.
 */
function restFor(w: number, h: number, panel: boolean, docked: boolean, out: THREE.Vector3) {
  const aspect = w / h
  if (docked && aspect < 0.9) {
    // With a sheet open (70% of the height), keep his face in the strip above it.
    const part = panel ? HEAD : PERSON
    const bandTop = panel ? 64 : 118
    // The bubble sits 204px up and holds up to four lines.
    const bandBottom = panel ? Math.max(bandTop + 110, h * 0.3 - 10) : Math.max(bandTop + 160, h - 330)
    const fitH = ((part.top - part.bottom) * h) / (bandBottom - bandTop) / (2 * TAN)
    const fitW = 2.75 / (2 * TAN * aspect)
    const maxW = 2.8 / (2 * TAN * aspect)
    const d = Math.max(fitW, Math.min(fitH, maxW))
    const visH = 2 * TAN * d
    const fits = ((part.top - part.bottom) * h) / visH <= bandBottom - bandTop + 0.5
    const y = fits
      ? (part.top + part.bottom) / 2 - ((h / 2 - (bandTop + bandBottom) / 2) * visH) / h
      : part.top - ((h / 2 - bandTop) * visH) / h
    return out.set(0, y, d)
  }
  const visH = 3.95
  const dH = visH / (2 * TAN)
  const dW = 2.75 / (2 * TAN * aspect)
  const d = Math.max(dH, dW)
  const portrait = aspect < 0.9
  const y = portrait ? -0.62 : -0.3
  const visW = 2 * TAN * d * aspect
  const x = panel && !portrait ? visW * 0.19 : 0
  return out.set(x, y, d)
}

/** Ray-displaced position of a photo landmark, as the shader computes it. */
function landmark(px: number, py: number, depth: number, cam0: THREE.Vector3, out: THREE.Vector3) {
  const [x, y] = planeXY(px, py)
  const z = depth * DEPTH_SCALE
  const s = 1 - z / cam0.z
  return out.set(cam0.x + (x - cam0.x) * s, cam0.y + (y - cam0.y) * s, cam0.z + (0 - cam0.z) * s)
}

/** Wrist bend of a throw: 0 → 1 fast, a short hold, then back. */
function tossCurve(age: number) {
  if (age < 0 || age > 0.95) return 0
  if (age < 0.11) return 1 - Math.pow(1 - age / 0.11, 3)
  if (age < 0.24) return 1
  const k = (age - 0.24) / 0.71
  return 1 - k * k * (3 - 2 * k)
}
const TOSS_ANGLE = 0.2
const TOSS_LIFT = 0.12
const AURA_BACK = 0.3

/** The same wrist bend as the shader, for one point (the palm). */
function bendPoint(p: THREE.Vector3, piv: THREE.Vector3, angle: number, lift: number) {
  const dx = p.x - piv.x
  const dy = p.y - piv.y
  const c = Math.cos(angle)
  const sn = Math.sin(angle)
  p.x = piv.x + c * dx - sn * dy
  p.y = piv.y + sn * dx + c * dy + lift * 0.4
  p.z += lift
  return p
}

/** Small CPU copy of the matte, to know when the pointer is over the person. */
function useAlphaMap(img: HTMLImageElement | undefined) {
  return useMemo(() => {
    if (!img) return null
    const w = 96
    const h = 128
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    const a = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3]
    return { w, h, a }
  }, [img])
}

function Portrait() {
  const [color, data, normal, glow] = useLoader(THREE.TextureLoader, [COLOR_URL, DATA_URL, NORMAL_URL, GLOW_URL])
  const { size, camera, gl } = useThree()
  const dense = size.width * size.height > 700_000 && !rig.docked

  const material = useMemo(() => {
    color.colorSpace = THREE.NoColorSpace
    color.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
    color.needsUpdate = true
    data.colorSpace = THREE.NoColorSpace
    data.generateMipmaps = false
    data.minFilter = THREE.LinearFilter
    data.magFilter = THREE.LinearFilter
    data.needsUpdate = true
    normal.colorSpace = THREE.NoColorSpace
    normal.needsUpdate = true
    const m = createPortraitMaterial(color, data, normal)
    m.uniforms.uDepth.value = DEPTH_SCALE
    return m
  }, [color, data, normal, gl])
  const aura = useMemo(() => {
    glow.colorSpace = THREE.NoColorSpace
    glow.generateMipmaps = false
    glow.minFilter = THREE.LinearFilter
    glow.needsUpdate = true
    return createAuraMaterial(glow)
  }, [glow])

  const geometry = useMemo(() => new THREE.PlaneGeometry(PLANE.w, PLANE.h, dense ? 240 : 150, dense ? 320 : 200), [dense])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => () => aura.dispose(), [aura])
  const auraRef = useRef<THREE.Mesh>(null)

  const alphaMap = useAlphaMap(color.image as HTMLImageElement | undefined)

  // Animation state kept out of React.
  const st = useRef({
    rest: new THREE.Vector3(0, 0, 7),
    restTarget: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    head: { yaw: 0, pitch: 0, vy: 0, vp: 0 },
    t0: -1,
    glintAt: 2.6,
    hover: 0,
    look: 0,
    lookX: 0,
    lookY: 0,
    sweptFor: -10,
  })
  const tmp = useMemo(
    () => ({
      v: new THREE.Vector3(),
      head: new THREE.Vector3(),
      pivot: new THREE.Vector3(),
      ray: new THREE.Raycaster(),
      plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
      hit: new THREE.Vector3(),
      ndc: new THREE.Vector2(),
      key: new THREE.Vector3(),
      palm: new THREE.Vector3(),
      wrist: new THREE.Vector3(),
    }),
    [],
  )

  useEffect(() => {
    markPortraitReady()
  }, [])

  // ?debug exposes the rig to the console and to tests.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return
    const w = window as unknown as { __me?: unknown }
    w.__me = { rig, view: st.current, camera, material }
    return () => {
      delete w.__me
    }
  }, [camera, material])

  useFrame((state, dt) => {
    const s = st.current
    const t = state.clock.elapsedTime
    const clock = now()
    if (s.t0 < 0) s.t0 = t
    const age = t - s.t0
    const k = 1 - Math.exp(-dt * 3.2)
    const u = material.uniforms

    // Camera: rest framing, pointer parallax and drag orbit.
    restFor(size.width, size.height, !!rig.panel, rig.docked, s.restTarget)
    if (age < 0.1) s.rest.copy(s.restTarget)
    s.rest.lerp(s.restTarget, 1 - Math.exp(-dt * 2.4))
    const p = rig.pointer
    const recent = clock * 1000 - p.last < 4000 && p.inside
    const par = rig.reduced ? 0 : 1
    const yawT = (recent ? -p.x * 0.06 : 0) * par + rig.drag.yaw
    const pitchT = (recent ? p.y * 0.03 : 0) * par + rig.drag.pitch
    s.yaw += (yawT - s.yaw) * k
    s.pitch += (pitchT - s.pitch) * k
    const focusZ = 1.0
    const r = s.rest.z - focusZ
    camera.position.set(
      s.rest.x + r * Math.sin(s.yaw) * Math.cos(s.pitch),
      s.rest.y + r * Math.sin(s.pitch),
      focusZ + r * Math.cos(s.yaw) * Math.cos(s.pitch),
    )
    camera.lookAt(s.rest.x, s.rest.y, focusZ)
    camera.updateMatrixWorld()
    u.uCam0.value.copy(s.rest)
    rig.cam0.x = s.rest.x
    rig.cam0.y = s.rest.y
    rig.cam0.z = s.rest.z
    const aspect = size.width / size.height
    for (const n of NODES) {
      const [fx, fy, nz] = n.at
      const halfH = TAN * (s.rest.z - nz)
      const w = nodeWorld.get(n.id) ?? { x: 0, y: 0, z: 0 }
      w.x = s.rest.x + fx * halfH * aspect
      w.y = s.rest.y + fy * halfH
      w.z = nz
      nodeWorld.set(n.id, w)
    }
    if (!rig.drag.active) {
      const back = Math.exp(-dt * 2.6)
      rig.drag.yaw *= back
      rig.drag.pitch *= back
    }

    // The glow behind him sits further back but lines up with the photo from the resting camera.
    const aMesh = auraRef.current
    if (aMesh) {
      const sc = (s.rest.z + AURA_BACK) / s.rest.z
      aMesh.position.set(s.rest.x * (1 - sc), s.rest.y * (1 - sc), -AURA_BACK)
      aMesh.scale.setScalar(sc)
    }

    // Reveal, breathing, time.
    u.uTime.value = t
    u.uReveal.value = rig.reduced ? 1.2 : Math.min(1.2, age / 2.2)
    if (!rig.revealed && u.uReveal.value >= 1) rig.revealed = true
    u.uBreath.value = rig.reduced ? 0 : Math.sin((t / 4.2) * Math.PI * 2)
    aura.uniforms.uTime.value = t
    aura.uniforms.uShow.value = THREE.MathUtils.smoothstep(u.uReveal.value, 0.6, 1.1)

    // Is the pointer over the person?
    let over = false
    if (alphaMap && p.inside) {
      tmp.ndc.set(p.x, p.y)
      tmp.ray.setFromCamera(tmp.ndc, camera)
      if (tmp.ray.ray.intersectPlane(tmp.plane, tmp.hit)) {
        const uu = tmp.hit.x / PLANE.w + 0.5
        const vv = 0.5 - tmp.hit.y / PLANE.h
        if (uu > 0 && uu < 1 && vv > 0 && vv < 0.78) {
          const ix = Math.floor(uu * alphaMap.w)
          const iy = Math.floor(vv * alphaMap.h)
          over = alphaMap.a[iy * alphaMap.w + ix] > 140
        }
      }
    }
    rig.overPerson = over
    const cursor = rig.drag.active ? 'grabbing' : over ? 'pointer' : 'grab'
    if (gl.domElement.style.cursor !== cursor) gl.domElement.style.cursor = cursor
    s.hover += ((over ? 1 : 0) - s.hover) * k
    u.uHover.value = s.hover

    // Where should he look? The node he was just sent to, a hovered node, the open panel,
    // the pointer, or around the room.
    landmark(LANDMARKS.head.x, LANDMARKS.head.y, LANDMARKS.head.depth, s.rest, tmp.head)
    const headNdc = tmp.v.copy(tmp.head).project(camera)
    const hx = headNdc.x
    const hy = headNdc.y
    let tx: number
    let ty: number
    const sinceFocus = (clock - rig.focus.at) / rig.slow
    const focusing = sinceFocus >= 0 && sinceFocus < 1.9
    const hoveredNode = rig.hovered ? nodeWorld.get(rig.hovered) : undefined
    let lookAmount = 0
    if (focusing) {
      tx = rig.focus.x
      ty = rig.focus.y
      lookAmount = sinceFocus < 0.25 ? 1 : Math.max(0.35, 1 - (sinceFocus - 0.25) / 1.4)
    } else if (hoveredNode && !rig.docked) {
      const v = tmp.v.set(hoveredNode.x, hoveredNode.y, hoveredNode.z).project(camera)
      tx = v.x
      ty = v.y
      lookAmount = 0.55
    } else if (rig.panel && !rig.docked) {
      tx = 0.8
      ty = hy - 0.1
    } else if (rig.panel) {
      // the sheet slides up from below: he reads it
      tx = hx + 0.15
      ty = hy - 0.8
    } else if (recent || rig.drag.active) {
      tx = p.x
      ty = p.y
    } else if (rig.reduced) {
      tx = hx
      ty = hy
    } else {
      tx = hx + 0.2 + Math.sin(t * 0.33) * 0.45
      ty = hy + Math.sin(t * 0.27 + 1.3) * 0.18
    }
    // He faces to the right of the picture: turning right only folds the far cheek away, so he
    // may turn further that way than towards the camera, where the photo has nothing to show.
    // Small on purpose: a few degrees read as a real head; more and the photo bends like a mask.
    // The light in his glasses carries the rest of the gaze.
    let yawHead = THREE.MathUtils.clamp((tx - hx) * 0.5, -0.08, 0.12)
    let pitchHead = THREE.MathUtils.clamp(-(ty - hy) * 0.32, -0.07, 0.06)
    // A double nod when tapped, a small bob while talking.
    const sinceNod = clock - rig.nodAt
    if (sinceNod < 0.9) pitchHead += Math.sin((sinceNod / 0.9) * Math.PI * 2) * 0.05 * (1 - sinceNod / 0.9)
    if (!rig.reduced) pitchHead += Math.sin(t * 15) * 0.008 * rig.talking
    if (rig.reduced) {
      yawHead *= 0.6
      pitchHead *= 0.6
    }
    // Critically damped spring, in fixed substeps so slow frames do not slow the head down.
    const h = s.head
    const kSpring = (focusing ? 70 : 38) / (rig.slow * rig.slow)
    const damp = 2 * Math.sqrt(kSpring) * 0.95
    const span = Math.min(dt, 0.25)
    const n = Math.max(1, Math.ceil(span / (1 / 60)))
    const step = span / n
    for (let i = 0; i < n; i++) {
      h.vy += (kSpring * (yawHead - h.yaw) - damp * h.vy) * step
      h.vp += (kSpring * (pitchHead - h.pitch) - damp * h.vp) * step
      h.yaw += h.vy * step
      h.pitch += h.vp * step
    }
    u.uHead.value.set(h.yaw, h.pitch)
    landmark(LANDMARKS.neckPivot.x, LANDMARKS.neckPivot.y, LANDMARKS.neckPivot.depth, s.rest, u.uPivot.value)

    // What he looks at shows as a small light in his glasses, on the side it is on.
    s.look += (lookAmount - s.look) * (1 - Math.exp(-dt * 8))
    s.lookX += (THREE.MathUtils.clamp((tx - hx) * 16, -19, 19) - s.lookX) * k
    s.lookY += (THREE.MathUtils.clamp((ty - hy) * 12, -11, 11) - s.lookY) * k
    u.uLook.value.set(s.lookX, s.lookY, rig.reduced ? s.look * 0.6 : s.look)

    // Key light follows the pointer a little, like a torch held by the visitor.
    tmp.key.set(0.25 + (recent ? p.x : 0) * 0.5, 0.35 + (recent ? p.y : 0) * 0.35, 0.85).normalize()
    u.uKeyDir.value.lerp(tmp.key, k)

    // A glint crosses the lenses every few seconds, and as soon as he is sent somewhere.
    if (focusing && s.sweptFor !== rig.focus.at) {
      s.sweptFor = rig.focus.at
      s.glintAt = t + 0.15
    }
    if (t > s.glintAt + 1.1) s.glintAt = t + 4.5 + Math.random() * 3
    const g = 1 - (s.glintAt + 1.1 - t) / 1.1
    u.uGlint.value = g >= 0 && g <= 1 ? -0.14 + g * 0.34 : -0.4 + h.vy * 0.05

    // The throwing hand bends at the wrist; both palms report where they are on screen.
    const W = size.width
    const H = size.height
    const toss = rig.reduced ? 0 : tossCurve((clock - rig.toss.at) / rig.slow)
    for (const side of ['L', 'R'] as Side[]) {
      const palm = side === 'L' ? LANDMARKS.palmL : LANDMARKS.palmR
      const wrist = side === 'L' ? LANDMARKS.wristL : LANDMARKS.wristR
      const active = rig.toss.side === side ? toss : 0
      const angle = (side === 'L' ? -TOSS_ANGLE : TOSS_ANGLE) * active
      const lift = TOSS_LIFT * active
      const uniform = side === 'L' ? u.uHandL.value : u.uHandR.value
      uniform.set(angle, lift, wrist.x / IMG.w, 1 - wrist.y / IMG.h)
      landmark(palm.x, palm.y, palm.depth, s.rest, tmp.palm)
      landmark(wrist.x, wrist.y, wrist.depth, s.rest, tmp.wrist)
      if (active > 0) bendPoint(tmp.palm, tmp.wrist, angle, lift)
      tmp.palm.project(camera)
      const out = rig.hands[side]
      out.x = ((tmp.palm.x + 1) / 2) * W
      out.y = ((1 - tmp.palm.y) / 2) * H
      out.ok = true
    }

    // Place the DOM layer: nodes and the speech bubble.
    for (const n of NODES) {
      const el = anchors.get(n.id)
      if (!el) continue
      if (rig.docked) {
        el.style.transform = ''
        continue
      }
      const nw = nodeWorld.get(n.id)
      if (!nw) continue
      const v = tmp.v.set(nw.x, nw.y, nw.z).project(camera)
      const dist = camera.position.distanceTo(tmp.hit.set(nw.x, nw.y, nw.z))
      const scale = THREE.MathUtils.clamp(6.6 / dist, 0.85, 1.12)
      el.style.transform = `translate3d(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`
      el.style.zIndex = String(Math.round(100 - dist * 5))
    }
    const bubble = anchors.get('speech')
    if (bubble) {
      if (rig.docked) bubble.style.transform = ''
      else {
        landmark(LANDMARKS.speech.x, LANDMARKS.speech.y, LANDMARKS.speech.depth, s.rest, tmp.v)
        tmp.v.project(camera)
        // The bubble hangs up from this point; a long answer must not run off the top, under the bar.
        const tall = (bubble.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0
        const by = Math.max(((1 - tmp.v.y) / 2) * H, 76 + tall)
        bubble.style.transform = `translate3d(${((tmp.v.x + 1) / 2) * W}px, ${by}px, 0)`
      }
    }
  })

  return (
    <>
      <mesh ref={auraRef} material={aura} renderOrder={9} frustumCulled={false}>
        <planeGeometry args={[PLANE.w, PLANE.h]} />
      </mesh>
      <mesh geometry={geometry} material={material} renderOrder={10} frustumCulled={false} />
    </>
  )
}

// ---------------------------------------------------------------- backdrop
const backdropFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 p = vUv - vec2(0.47, 0.6);
  p.x *= 1.6;
  float glow = exp(-dot(p, p) * 7.0);
  vec3 col = mix(vec3(0.012, 0.016, 0.03), vec3(0.05, 0.08, 0.2), glow);
  col += vec3(0.25, 0.04, 0.08) * exp(-pow((vUv.x - 0.85) * 3.0, 2.0) - pow((vUv.y - 0.35) * 2.5, 2.0)) * 0.35;
  col += vec3(0.03, 0.08, 0.25) * exp(-pow((vUv.x - 0.12) * 3.0, 2.0) - pow((vUv.y - 0.45) * 2.5, 2.0)) * 0.45;
  gl_FragColor = vec4(col, 1.0);
}
`
const passVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

function Backdrop() {
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: passVert, fragmentShader: backdropFrag, uniforms: { uTime: { value: 0 } }, depthWrite: false }),
    [],
  )
  return (
    <mesh position={[0, 0, -34]} material={mat} renderOrder={-10}>
      <planeGeometry args={[110, 60]} />
    </mesh>
  )
}

/** Giant outlined name behind the portrait, like a magazine cover. */
function NameWall() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 2048
    c.height = 1024
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.NoColorSpace
    const draw = () => {
      const ctx = c.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, c.width, c.height)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `800 400px "Unbounded Variable", "Unbounded", system-ui, sans-serif`
      const grad = ctx.createLinearGradient(0, 0, c.width, 0)
      grad.addColorStop(0, '#2f6bff')
      grad.addColorStop(0.55, '#8a5cff')
      grad.addColorStop(1, '#ff2d45')
      ctx.lineWidth = 5
      ctx.strokeStyle = grad
      ctx.fillStyle = 'rgba(160, 185, 255, 0.05)'
      for (const [word, y] of [
        ['PRATIK', 300],
        ['REGMI', 730],
      ] as const) {
        ctx.fillText(word, c.width / 2, y, c.width - 80)
        ctx.strokeText(word, c.width / 2, y, c.width - 80)
      }
      t.needsUpdate = true
    }
    draw()
    document.fonts?.load('800 100px "Unbounded Variable"').then(draw, () => {})
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[0, 0.9, -5.2]} renderOrder={-5}>
      <planeGeometry args={[12.5, 6.25]} />
      <meshBasicMaterial map={tex} transparent opacity={0.34} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

const haloFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float ring = exp(-pow((r - 0.86) / 0.012, 2.0));
  float ring2 = exp(-pow((r - 0.7) / 0.006, 2.0)) * (0.5 + 0.5 * sin(a * 3.0 + uTime * 0.6));
  float ticks = step(0.92, fract(a * 9.549 + uTime * 0.05)) * exp(-pow((r - 0.93) / 0.02, 2.0));
  float glow = exp(-r * r * 3.2) * 0.32;
  vec3 c = mix(vec3(0.18, 0.42, 1.0), vec3(1.0, 0.18, 0.27), 0.5 + 0.5 * sin(a + uTime * 0.25));
  vec3 col = c * (ring * 0.9 + ring2 * 0.45 + ticks * 0.5) + vec3(0.12, 0.22, 0.6) * glow;
  float alpha = clamp(ring * 0.9 + ring2 * 0.45 + ticks * 0.5 + glow, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`

function Halo() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: passVert,
        fragmentShader: haloFrag,
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  const [hx, hy] = planeXY(LANDMARKS.head.x, LANDMARKS.head.y)
  useFrame((s) => {
    mat.uniforms.uTime.value = rig.reduced ? 0 : s.clock.elapsedTime
  })
  return (
    <mesh position={[hx + 0.05, hy - 0.05, -1.4]} material={mat} renderOrder={-2}>
      <planeGeometry args={[3.6, 3.6]} />
    </mesh>
  )
}

// ----------------------------------------------------------------- skyline
const skyVert = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const skyFrag = /* glsl */ `
uniform float uTime;
varying vec3 vW;
varying vec3 vN;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  vec2 cell = vec2(abs(vN.x) > 0.5 ? vW.z : vW.x, vW.y) * vec2(4.2, 5.6);
  vec2 id = floor(cell);
  vec2 f = fract(cell);
  float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.78);
  float lit = step(0.8, hash(id + floor(vW.x * 0.1)));
  float flick = 0.8 + 0.2 * sin(uTime * 0.7 + hash(id) * 40.0);
  vec3 base = vec3(0.02, 0.028, 0.05) + vec3(0.02, 0.03, 0.07) * clamp(vW.y * 0.05, 0.0, 1.0);
  vec3 warm = mix(vec3(1.0, 0.72, 0.42), vec3(0.55, 0.75, 1.0), hash(id * 1.7));
  vec3 col = base + warm * win * lit * flick * 0.32;
  if (vN.y > 0.5) col = vec3(0.025, 0.03, 0.05);
  float fog = smoothstep(10.0, 30.0, -vW.z);
  col = mix(col, vec3(0.015, 0.02, 0.04), 0.25 + fog * 0.65);
  gl_FragColor = vec4(col, 1.0);
}
`

function Skyline() {
  const count = 90
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: { uTime: { value: 0 } } }),
    [],
  )
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < count; i++) {
      const row = i % 3
      const z = -13 - row * 6 - rnd() * 4
      const x = (rnd() * 2 - 1) * (16 + row * 6)
      const w = 1.2 + rnd() * 2.2
      const d = 1.2 + rnd() * 2
      const h = 3 + rnd() * (row === 0 ? 6 : 11) * (1 - Math.min(0.6, Math.abs(x) / 40))
      m.compose(new THREE.Vector3(x, -3.4 + h / 2, z), q, new THREE.Vector3(w, h, d))
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [])
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} material={mat} renderOrder={-8} frustumCulled={false}>
      <boxGeometry />
    </instancedMesh>
  )
}

// --------------------------------------------------------------- particles
const moteVert = /* glsl */ `
uniform float uTime;
uniform float uPx;
attribute float aSpeed;
attribute float aSeed;
attribute vec3 aColor;
varying vec3 vColor;
varying float vFade;
void main() {
  vec3 p = position;
  float life = fract(aSeed + uTime * aSpeed * 0.08);
  p.y = mix(-2.5, 2.2, life);
  p.x += sin(uTime * 0.6 + aSeed * 30.0) * 0.08;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (2.0 + 4.0 * fract(aSeed * 13.0)) * uPx * (6.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
  vColor = aColor;
  vFade = smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.35, 1.0, life));
}
`
const moteFrag = /* glsl */ `
varying vec3 vColor;
varying float vFade;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d) * vFade;
  gl_FragColor = vec4(vColor * a, a);
}
`

function Motes({ count }: { count: number }) {
  const { gl } = useThree()
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const speed = new Float32Array(count)
    const seed = new Float32Array(count)
    const col = new Float32Array(count * 3)
    const palette = [new THREE.Color('#6fd3ff'), new THREE.Color('#7da2ff'), new THREE.Color('#ff2d45'), new THREE.Color('#c8fff8')]
    for (let i = 0; i < count; i++) {
      const spread = Math.pow(Math.random(), 1.6)
      pos[i * 3] = (Math.random() < 0.5 ? -1 : 1) * spread * 2.6
      pos[i * 3 + 1] = 0
      pos[i * 3 + 2] = -0.8 + Math.random() * 3.0
      speed[i] = 0.6 + Math.random() * 1.4
      seed[i] = Math.random()
      const c = palette[Math.random() < 0.12 ? 2 : Math.floor(Math.random() * 4) % 4 === 2 ? 0 : Math.floor(Math.random() * 4)]
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    return g
  }, [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: moteVert,
        fragmentShader: moteFrag,
        uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  useEffect(() => () => geo.dispose(), [geo])
  useFrame((s) => {
    mat.uniforms.uTime.value = rig.reduced ? 3 : s.clock.elapsedTime
    mat.uniforms.uPx.value = gl.getPixelRatio()
  })
  return <points geometry={geo} material={mat} renderOrder={20} frustumCulled={false} />
}

/** Light disc under the portrait, where it dissolves. */
function Projector() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: passVert,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float r = length(p);
            float ring = exp(-pow((r - 0.8) / 0.03, 2.0)) + exp(-pow((r - 0.55) / 0.015, 2.0)) * 0.5;
            float core = exp(-r * r * 4.0) * 0.35;
            float sweep = 0.6 + 0.4 * sin(atan(p.y, p.x) * 2.0 - uTime * 0.8);
            vec3 col = vec3(0.3, 0.8, 1.0) * (ring * sweep + core);
            gl_FragColor = vec4(col, clamp(ring * sweep + core, 0.0, 1.0));
          }
        `,
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  const ref = useRef<THREE.Mesh>(null)
  useFrame((s) => {
    mat.uniforms.uTime.value = rig.reduced ? 0 : s.clock.elapsedTime
    // On a phone the disc lies behind the bubble and the dock; only its two ends would show.
    if (ref.current) ref.current.visible = !rig.docked
  })
  return (
    <mesh ref={ref} position={[0, -2.05, 0.9]} rotation-x={-Math.PI / 2} material={mat} renderOrder={5}>
      <planeGeometry args={[4.4, 4.4]} />
    </mesh>
  )
}

// -------------------------------------------------------------------- beam
/** Hovering a node: a faint aim line from the hand on that side, before the web is thrown. */
const beamFrag = /* glsl */ `
uniform float uTime;
uniform float uGrow;
varying vec2 vUv;
void main() {
  float x = vUv.x;
  if (x > uGrow) discard;
  float dash = smoothstep(0.35, 0.5, abs(fract(x * 22.0 - uTime * 1.6) - 0.5) * 2.0);
  float pulse = exp(-pow(fract(x * 1.2 - uTime * 0.9) - 0.5, 2.0) * 50.0);
  vec3 col = vec3(0.55, 0.85, 1.0);
  float a = (0.16 + 0.5 * pulse) * (0.45 + 0.55 * dash) * smoothstep(0.0, 0.1, x) * smoothstep(1.0, 0.9, x);
  gl_FragColor = vec4(col * a, a);
}
`

function Beam() {
  const ref = useRef<THREE.Mesh>(null)
  const state = useRef<{ id: string | null; grow: number; rebuild: number }>({ id: null, grow: 0, rebuild: 0 })
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: passVert,
        fragmentShader: beamFrag,
        uniforms: { uTime: { value: 0 }, uGrow: { value: 0 } },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  const start = useMemo(() => new THREE.Vector3(), [])
  const cam0 = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame((s, dt) => {
    const mesh = ref.current
    if (!mesh) return
    const tossing = (now() - rig.toss.at) / rig.slow < 1.3
    const id = rig.docked || tossing ? null : rig.hovered
    const st = state.current
    if (id !== st.id || (id && st.rebuild++ % 10 === 0)) {
      if (id !== st.id) st.grow = 0
      st.id = id
      if (id) {
        const node = nodeWorld.get(id)
        if (node) {
          cam0.set(rig.cam0.x, rig.cam0.y, rig.cam0.z)
          const palm = node.x < rig.cam0.x ? LANDMARKS.palmL : LANDMARKS.palmR
          landmark(palm.x, palm.y, palm.depth, cam0, start)
          const end = new THREE.Vector3(node.x, node.y, node.z)
          const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.35, 0.3))
          const curve = new THREE.QuadraticBezierCurve3(start.clone(), mid, end)
          mesh.geometry.dispose()
          mesh.geometry = new THREE.TubeGeometry(curve, 64, 0.005, 6, false)
        }
      }
    }
    mesh.visible = !!id
    st.grow = Math.min(1, st.grow + dt * 3)
    mat.uniforms.uGrow.value = st.grow
    mat.uniforms.uTime.value = s.clock.elapsedTime
  })
  return <mesh ref={ref} material={mat} renderOrder={15} visible={false} frustumCulled={false} />
}

function Scene({ lowPower }: { lowPower: boolean }) {
  return (
    <>
      <color attach="background" args={['#05060b']} />
      <Backdrop />
      <Skyline />
      <NameWall />
      <Halo />
      <Suspense fallback={null}>
        <Portrait />
      </Suspense>
      <Projector />
      <Beam />
      <Motes count={lowPower ? 220 : 520} />
    </>
  )
}

export default function PortraitCanvas({ lowPower }: { lowPower: boolean }) {
  return (
    <Canvas
      className="me-canvas"
      dpr={[1, lowPower ? 1.4 : 1.8]}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 0.1, far: 90, position: [0, 0, 7] }}
      flat
      aria-hidden="true"
    >
      <Scene lowPower={lowPower} />
    </Canvas>
  )
}

