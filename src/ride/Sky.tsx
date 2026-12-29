/**
 * Night sky over the valley: a blue-hour gradient with the last light in the
 * west and the city's glow at the horizon, twinkling stars, the moon, and two
 * rings of mountains: dark forested hills, and behind them a snow range that
 * rises highest to the north, the way the Himalaya stands over Kathmandu.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mulberry32 } from '../scene/cityLayout'
import { COMMON, FINISH, HORIZON, shared } from './shaders'

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`

const skyFragment = /* glsl */ `
${COMMON}
varying vec3 vDir;

// Linear values for ACES: about rgb(36, 36, 54) at the horizon, near black at the zenith.
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 col = mix(${HORIZON}, vec3(0.013, 0.017, 0.036), smoothstep(0.0, 0.22, h));
  col = mix(col, vec3(0.004, 0.006, 0.016), smoothstep(0.18, 0.95, h));
  vec2 flat2 = normalize(d.xz + 1e-5);
  float west = max(flat2.x, 0.0);
  col += vec3(0.05, 0.016, 0.01) * pow(west, 3.0) * exp(-h * 7.0);
  return col;
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float m = dot(d, uMoonDir);
  // moon disc with faint maria, and its halo
  float disc = smoothstep(0.99982, 0.9999, m);
  vec3 tangent = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
  vec3 bit = cross(tangent, uMoonDir);
  vec2 q = vec2(dot(d, tangent), dot(d, bit)) * 70.0;
  float maria = fbm(q * 1.5 + 4.0);
  col += vec3(0.95, 0.93, 0.86) * disc * (1.25 - 0.45 * smoothstep(0.45, 0.7, maria));
  col += vec3(0.08, 0.09, 0.13) * pow(max(m, 0.0), 400.0) + vec3(0.014, 0.016, 0.024) * pow(max(m, 0.0), 10.0);
  // stars
  if (d.y > 0.01) {
    vec3 sd = d * 260.0;
    vec3 cell = floor(sd);
    float r = hash13(cell);
    if (r > 0.982) {
      vec3 c = cell + 0.5 + (vec3(hash13(cell + 1.7), hash13(cell + 2.3), hash13(cell + 3.1)) - 0.5) * 0.6;
      float dd = length(sd - c);
      float tw = 0.65 + 0.35 * sin(uTime * (1.3 + r * 3.0) + r * 60.0);
      float b = (r - 0.982) / 0.018;
      col += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.9, 0.75), hash13(cell + 9.0)) * smoothstep(0.42, 0.0, dd) * tw * (0.12 + 1.2 * b * b) * smoothstep(0.01, 0.25, d.y) * (1.0 - disc);
    }
  }
  gl_FragColor = vec4(col, 1.0);
  ${FINISH}
}
`

const mtnVertex = /* glsl */ `
attribute float aTop;
varying vec3 vWorld;
varying float vTop;
varying float vAng;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vTop = aTop;
  // Measured from the north, where the high peaks are, so the join is behind the low hills in the south.
  vAng = atan(position.x, -position.z);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const mtnFragment = /* glsl */ `
${COMMON}
uniform float uSnow;
uniform vec3 uRock;
uniform float uHaze;
uniform float uRadius;
varying vec3 vWorld;
varying float vTop;
varying float vAng;
/** The mountain's relief at a point on its face, in kilometres along and up: ridges running down from the peaks. */
float relief(vec2 q) {
  float v = 0.0;
  float a = 0.5;
  q.x += 0.12 * sin(q.y * 1.7 + q.x);
  for (int i = 0; i < 5; i++) {
    float r = 1.0 - abs(2.0 * vnoise(q) - 1.0);
    v += a * r * r;
    q = mat2(1.5, 1.1, -1.1, 1.5) * q + 7.3;
    a *= 0.5;
  }
  return v;
}
void main() {
  float y = vWorld.y;
  float rel = clamp(y / max(vTop, 1.0), 0.0, 1.0);
  vec2 q = vec2(vAng * uRadius, y * 0.8) * 0.0042;
  float h = relief(q);
  // Lit from the moon's side: slopes that rise towards it are bright, the far sides fall into blue shade.
  float lit = clamp(0.42 + (h - relief(q + vec2(0.11, 0.09))) * 1.7, 0.0, 1.0);
  float line = 0.4 + 0.22 * (h - 0.4);
  float snow = smoothstep(line, line + 0.16, rel + 0.22 * (h - 0.4)) * uSnow;
  vec3 col = uRock * (0.5 + 1.1 * lit);
  col = mix(col, mix(vec3(0.035, 0.045, 0.085), vec3(0.2, 0.225, 0.29), lit * lit), snow);
  // haze towards the horizon colour, thickest at the foot
  col = mix(col, ${HORIZON}, uHaze * (1.0 - 0.75 * rel * rel));
  gl_FragColor = vec4(col, 1.0);
  ${FINISH}
}
`

/** A ring of peaks: heights from layered 1D noise, tallest to the north (-z). */
function ringGeometry(radius: number, base: number, range: number, northBias: number, seed: number) {
  const rand = mulberry32(seed)
  const N = 2600
  const octaves = [3, 7, 17, 41, 97, 211].map((f) => ({ f, ph: rand() * Math.PI * 2, a: 1 / Math.sqrt(f) }))
  const height = (a: number) => {
    let v = 0
    let norm = 0
    for (const o of octaves) {
      // Whole numbers of waves, so the ring meets itself. The absolute value makes peaks sharp and valleys round.
      v += o.a * (1 - Math.abs(Math.sin(a * o.f + o.ph) * Math.cos(a * Math.round(o.f * 0.37) + o.ph * 1.7)))
      norm += o.a
    }
    v /= norm
    const north = Math.max(0, -Math.cos(a)) // a = 0 is +z (south); pi is north
    const bias = 1 - northBias + northBias * Math.pow(north, 0.8)
    return base + range * bias * Math.pow(v, 1.5)
  }
  const pos = new Float32Array((N + 1) * 2 * 3)
  const top = new Float32Array((N + 1) * 2)
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2
    const r = radius * (1 + 0.06 * Math.sin(a * 5 + seed))
    const x = Math.sin(a) * r
    const z = Math.cos(a) * r
    const h = height(a)
    pos.set([x, -80, z, x, h, z], i * 6)
    top[i * 2] = h
    top[i * 2 + 1] = h
  }
  const index: number[] = []
  for (let i = 0; i < N; i++) {
    const a = i * 2
    index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aTop', new THREE.BufferAttribute(top, 1))
  g.setIndex(index)
  return g
}

export function Sky() {
  const ref = useRef<THREE.Mesh>(null)
  const kit = useMemo(() => {
    const sky = new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: { ...shared }, side: THREE.BackSide, depthWrite: false })
    const far = new THREE.ShaderMaterial({
      vertexShader: mtnVertex,
      fragmentShader: mtnFragment,
      uniforms: { ...shared, uSnow: { value: 1 }, uRock: { value: new THREE.Color().setRGB(0.012, 0.015, 0.025) }, uHaze: { value: 0.62 }, uRadius: { value: 3400 } },
      side: THREE.DoubleSide,
    })
    const near = new THREE.ShaderMaterial({
      vertexShader: mtnVertex,
      fragmentShader: mtnFragment,
      uniforms: { ...shared, uSnow: { value: 0 }, uRock: { value: new THREE.Color().setRGB(0.006, 0.008, 0.01) }, uHaze: { value: 0.35 }, uRadius: { value: 1750 } },
      side: THREE.DoubleSide,
    })
    return {
      sky,
      far,
      near,
      dome: new THREE.SphereGeometry(5000, 48, 24),
      farRing: ringGeometry(3400, 190, 640, 0.7, 11),
      nearRing: ringGeometry(1750, 40, 230, 0.2, 5),
    }
  }, [])
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  useEffect(
    () => () => {
      for (const v of Object.values(kit)) (v as { dispose: () => void }).dispose()
    },
    [kit],
  )
  return (
    <>
      <mesh ref={ref} geometry={kit.dome} material={kit.sky} renderOrder={-10} frustumCulled={false} />
      <mesh geometry={kit.farRing} material={kit.far} frustumCulled={false} />
      <mesh geometry={kit.nearRing} material={kit.near} frustumCulled={false} />
    </>
  )
}
