/**
 * The streets of Web Explorer: asphalt with worn paint and crossings, pavements,
 * street lamps that light the road in pools, and signals on a real cycle.
 */
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { KERB, LINES_X, LINES_Z, hasSignals, lightAt } from './carSim'
import { G_PITCH, HALF_X, HALF_Z } from './level'
import { lightScene } from '../lib/capabilities'
import type { GameRuntime } from './runtime'

/** Lamps stand this far past a crossing, on alternating sides, and hang this far from the middle of the street. */
const LAMP_A = 11
const LAMP_B = 19
const LAMP_OUT = 2.9
const LAMP_UP = 7

const groundVertex = /* glsl */ `
varying vec3 vWorld;
varying float vDepth;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mv = viewMatrix * world;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

const groundFragment = /* glsl */ `
uniform vec3 uFog;
uniform float uDensity;
varying vec3 vWorld;
varying float vDepth;
const vec2 HALF = vec2(${HALF_X.toFixed(1)}, ${HALF_Z.toFixed(1)});
const float PITCH = ${G_PITCH.toFixed(1)};
const float KERB = ${KERB.toFixed(2)};
const float CORNER = 3.4;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** A painted line of half width w, smooth at any distance. */
float line(float x, float w) { float a = max(fwidth(x), 1e-4); return clamp((w - abs(x)) / a + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / a); }
float between(float x, float lo, float hi) { return line(x - (lo + hi) * 0.5, (hi - lo) * 0.5); }

/** Paint on one street: c.x is across it, c.y along it from the nearest crossing. */
float paint(vec2 c, float along, float approach, float signals) {
  float a = abs(c.y);
  float u = c.x / 0.95;
  float stripes = clamp((0.27 - abs(fract(u) - 0.5)) / max(fwidth(u), 1e-4) + 0.5, 0.0, 1.0);
  stripes = mix(stripes, 0.54, clamp(fwidth(c.x) * 1.4, 0.0, 1.0));
  float m = between(a, 4.7, 7.3) * stripes * step(abs(c.x), 3.45);
  m = max(m, between(a, 8.0, 8.35) * step(0.0, approach) * step(abs(c.x), 3.6) * signals);
  float dash = max(step(a, 11.5), step(fract(along / 3.0), 0.5));
  m = max(m, line(c.x, 0.055) * dash * step(8.0, a));
  return m;
}

const vec3 LAMP = vec3(1.0, 0.68, 0.36);
vec3 gLight;
vec3 gShine;
void lamp(vec2 at, vec3 toEye, float rough) {
  vec3 l = vec3(at.x - vWorld.x, ${LAMP_UP.toFixed(1)}, at.y - vWorld.z);
  float d2 = dot(l, l);
  l /= sqrt(d2);
  // Street lamps throw most of their light down.
  float e = 62.0 * l.y * smoothstep(0.22, 0.75, l.y) / d2;
  gLight += LAMP * e;
#ifdef SHINE
  float a = rough * rough;
  float nh = normalize(l + toEye).y;
  float k = nh * nh * (a * a - 1.0) + 1.0;
  gShine += LAMP * 46.0 / d2 * a * a / (3.1416 * k * k) * 0.25 / max(0.12, max(l.y, toEye.y));
#endif
}
void street(float lineAt, float along, float limit, bool alongZ, vec3 toEye, float rough) {
  float base = floor(along / PITCH) * PITCH;
  for (int i = 0; i < 4; i++) {
    float at = base + (i == 0 ? ${LAMP_A.toFixed(1)} : i == 1 ? ${LAMP_B.toFixed(1)} : i == 2 ? PITCH + ${LAMP_A.toFixed(1)} : ${LAMP_B.toFixed(1)} - PITCH);
    float off = (i == 0 || i == 2) ? ${LAMP_OUT.toFixed(1)} : -${LAMP_OUT.toFixed(1)};
    if (abs(at) < limit) lamp(alongZ ? vec2(lineAt + off, at) : vec2(at, lineAt + off), toEye, rough);
  }
}

void main() {
  vec2 p = vWorld.xz;
  vec2 k = clamp(floor(p / PITCH + 0.5), -HALF / PITCH, HALF / PITCH);
  vec2 c = p - k * PITCH;
  vec2 d = abs(c);
  bvec2 past = greaterThan(abs(p), HALF);
  // Distance from the kerb: negative on the road, positive on the pavement.
  float sd;
  vec2 q = KERB + CORNER - d;
  if (past.x && past.y) sd = length(d) - KERB;
  else if (past.x) sd = d.x - KERB;
  else if (past.y) sd = d.y - KERB;
  else if (q.x > 0.0 && q.y > 0.0) sd = CORNER - length(q);
  else sd = min(d.x, d.y) - KERB;

  float near = 1.0 - smoothstep(20.0, 70.0, vDepth);
  float grit = mix(0.5, noise(p * 9.0) * 0.55 + noise(p * 37.0) * 0.45, near);
  float patchy = noise(p * 0.32 + 7.0) * 0.6 + noise(p * 1.3) * 0.4;
  float road = clamp(0.5 - sd / max(fwidth(sd), 1e-4), 0.0, 1.0);

  // Pavement slabs, darker towards the walls.
  vec2 slab = p / 0.9;
  vec2 cell = abs(fract(slab) - 0.5);
  vec2 jw = max(fwidth(slab), 1e-4);
  vec2 jl = clamp((0.012 - (0.5 - cell)) / jw + 0.5, 0.0, 1.0) * min(vec2(1.0), 0.024 / jw);
  float joint = max(jl.x, jl.y) * near;
  vec3 stone = vec3(0.098, 0.098, 0.1) * (0.8 + 0.3 * hash(floor(slab)) + 0.25 * (grit - 0.5)) * (0.75 + 0.4 * patchy);
  stone *= 1.0 - 0.55 * joint;
  // The kerb: a pale edge stone and the dark line of its shadow.
  stone = mix(stone, vec3(0.2, 0.195, 0.185) * (0.85 + 0.3 * grit), between(sd, 0.02, 0.2) * step(0.0, sd));

  vec3 tar = vec3(0.026, 0.027, 0.031) * (0.6 + 0.65 * grit) * (0.7 + 0.6 * patchy);
  // Repairs: squares of newer, darker tar.
  vec2 rp = floor(p / vec2(5.2, 4.1));
  vec2 rf = abs(fract(p / vec2(5.2, 4.1)) - 0.5);
  tar *= 1.0 - 0.35 * step(0.86, hash(rp + 3.0)) * step(max(rf.x, rf.y), 0.36);
  // Tyres polish two tracks in every lane.
  bool alongZ = d.x < d.y;
  float across = alongZ ? c.x : c.y;
  float track = exp(-pow((abs(abs(across) - ${(1.95).toFixed(2)}) - 0.68) * 3.6, 2.0));
  tar *= 1.0 + 0.25 * track;
  tar *= 1.0 - 0.6 * smoothstep(-0.5, 0.0, sd);

  float corner = step(HALF.x - 1.0, abs(k.x * PITCH)) * step(HALF.y - 1.0, abs(k.y * PITCH));
  float marks = 0.0;
  if (alongZ && !past.y) marks = paint(c, p.y, -c.x * c.y, 1.0 - corner);
  else if (!alongZ && !past.x) marks = paint(c.yx, p.x, c.x * c.y, 1.0 - corner);
  marks *= smoothstep(0.16, 0.42, patchy * 0.7 + grit * 0.45);
  tar = mix(tar, vec3(0.5, 0.49, 0.46), marks * 0.8);

  float wet = smoothstep(0.42, 0.72, noise(p * 0.21 + 31.0)) * road;
  vec3 base = mix(stone, tar, road);
  float rough = mix(mix(0.62, 0.5 - 0.06 * track + 0.1 * (grit - 0.5), road), 0.3, wet * 0.8);
  vec3 toEye = normalize(cameraPosition - vWorld);
  gLight = vec3(0.0);
  gShine = vec3(0.0);
  street(k.x * PITCH, p.y, HALF.y, true, toEye, rough);
  street(k.y * PITCH, p.x, HALF.x, false, toEye, rough);
  // What the sky and the lit windows add.
  vec3 sky = mix(vec3(0.26, 0.2, 0.3), vec3(0.17, 0.2, 0.36), patchy);
  vec3 col = base * (sky + gLight);
  col += gShine * mix(0.045, 0.09, wet) * (road * 0.8 + 0.2);
  float fres = pow(1.0 - max(toEye.y, 0.0), 5.0);
  col += vec3(0.05, 0.05, 0.085) * fres * mix(0.25, 0.7, wet) * road;
  // Beyond the last street the ground falls dark.
  vec2 out2 = max(abs(p) - HALF - 9.0, 0.0);
  col *= 1.0 - 0.55 * smoothstep(0.0, 14.0, length(out2));
  float f = 1.0 - exp(-uDensity * uDensity * vDepth * vDepth);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function Ground({ fogDensity }: { fogDensity: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: groundVertex,
        fragmentShader: groundFragment,
        defines: lightScene ? {} : { SHINE: 1 },
        uniforms: { uFog: { value: new THREE.Color('#070912') }, uDensity: { value: fogDensity } },
      }),
    [fogDensity],
  )
  useEffect(() => () => material.dispose(), [material])
  return (
    <mesh rotation-x={-Math.PI / 2} material={material}>
      <planeGeometry args={[HALF_X * 6, HALF_X * 6]} />
    </mesh>
  )
}

/** The rest of the city: a ring of far buildings, so the edge of the map is not empty. */
function Skyline() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec3 vAt;
          float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          void main() {
            float turn = atan(vAt.z, vAt.x) / 6.28318 + 0.5;
            float y = vAt.y;
            vec3 col = vec3(0.0);
            bool found = false;
            // Three rows of buildings, the nearest first.
            for (int i = 0; i < 3 && !found; i++) {
              float r = float(i);
              float n = 74.0 + r * 34.0;
              float u = turn * n + r * 0.37;
              float id = mod(floor(u), n);
              float high = 14.0 + r * 11.0 + hash(vec2(id, r + 3.0)) * (22.0 + r * 10.0);
              if (y > high) continue;
              found = true;
              vec2 g = vec2(fract(u) * 9.0, y / 2.9);
              vec2 f = abs(fract(g) - 0.5);
              float h = hash(floor(g) + vec2(id * 13.0, r * 71.0));
              float win = step(0.7, h) * (1.0 - smoothstep(0.2, 0.42, f.x)) * (1.0 - smoothstep(0.18, 0.4, f.y)) * step(0.5, g.x) * step(g.x, 8.5) * step(y, high - 2.0);
              vec3 tint = mix(vec3(1.0, 0.64, 0.34), vec3(0.5, 0.68, 1.0), step(0.75, hash(vec2(h * 91.0, id))));
              col = vec3(0.007, 0.009, 0.019) * (1.0 + r) + tint * win * (0.24 - 0.07 * r) * (0.15 + 1.1 * fract(h * 37.0));
              col += vec3(0.05, 0.03, 0.035) * exp(-y * 0.12);
            }
            if (!found) discard;
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])
  return (
    <mesh material={material} position-y={-1} scale={[0.72, 0.85, 0.6]}>
      <cylinderGeometry args={[262, 262, 90, 96, 1, true]} onUpdate={(g) => void (g.userData.up || (g.translate(0, 45, 0), (g.userData.up = true)))} />
    </mesh>
  )
}

// ------------------------------------------------------- lamps and signals

/** -1 is plain metal; 0, 1, 2 the green, amber and red lamps; 3 is always lit. */
function part(g: THREE.BufferGeometry, tone: [number, number, number], bulb = -1) {
  const out = g.index ? g.toNonIndexed() : g
  if (out !== g) g.dispose()
  out.deleteAttribute('uv')
  const n = out.attributes.position.count
  out.setAttribute('aBulb', new THREE.BufferAttribute(new Float32Array(n).fill(bulb), 1))
  const tones = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) tones.set(tone, i * 3)
  out.setAttribute('aTone', new THREE.BufferAttribute(tones, 3))
  return out
}
const join = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  return g
}
const STEEL: [number, number, number] = [0.045, 0.043, 0.04]
const BLACK: [number, number, number] = [0.012, 0.012, 0.014]
const tube = (r: number, len: number, seg = 8) => new THREE.CylinderGeometry(r, r, len, seg)

/** Stands on the kerb at the origin; the arm reaches along -x over the road, traffic comes from -z. */
function signalGeometry() {
  const parts = [
    part(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 10).translate(0, 2.7, 0), STEEL),
    part(new THREE.CylinderGeometry(0.16, 0.18, 0.3, 10).translate(0, 0.15, 0), STEEL),
    part(tube(0.05, 3.1).rotateZ(Math.PI / 2).translate(-1.5, 5.3, 0), STEEL),
  ]
  for (const [x, y] of [[-2.7, 4.85], [-0.28, 2.75]]) {
    parts.push(part(new THREE.BoxGeometry(0.36, 1.04, 0.2).translate(x, y, 0), BLACK))
    parts.push(part(new THREE.BoxGeometry(0.52, 1.2, 0.02).translate(x, y, 0.08), BLACK))
    for (let i = 0; i < 3; i++) {
      const at = y - 0.32 + i * 0.32
      parts.push(part(new THREE.CircleGeometry(0.115, 16).rotateY(Math.PI).translate(x, at, -0.105), BLACK, i))
      // A hood over each lamp.
      parts.push(part(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 12, 1, true, Math.PI * 0.5, Math.PI).rotateX(Math.PI / 2).translate(x, at, -0.18), BLACK))
    }
  }
  return join(parts)
}

/** The arm reaches along -x. */
function lampGeometry() {
  const reach = KERB + 0.45 - LAMP_OUT
  return join([
    part(new THREE.CylinderGeometry(0.055, 0.09, LAMP_UP, 10).translate(0, LAMP_UP / 2, 0), STEEL),
    part(new THREE.CylinderGeometry(0.13, 0.15, 0.8, 10).translate(0, 0.4, 0), STEEL),
    part(tube(0.035, reach + 0.1).rotateZ(Math.PI / 2 - 0.12).translate(-reach / 2, LAMP_UP + 0.02, 0), STEEL),
    part(new THREE.BoxGeometry(0.7, 0.09, 0.26).translate(-reach, LAMP_UP + 0.1, 0), STEEL),
    part(new THREE.BoxGeometry(0.56, 0.03, 0.2).translate(-reach, LAMP_UP + 0.045, 0), BLACK, 3),
  ])
}

function furnitureMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBulb;\nattribute vec3 aTone;\nattribute float aLight;\nvarying float vBulb;\nvarying vec3 vTone;\nvarying float vLight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBulb = aBulb; vTone = aTone; vLight = aLight;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBulb;\nvarying vec3 vTone;\nvarying float vLight;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;')
      .replace(
        '#include <emissivemap_fragment>',
        `if (vBulb > 2.5) totalEmissiveRadiance += vec3(9.0, 6.2, 3.3);
        else if (vBulb > -0.5) {
          vec3 lamp = vBulb < 0.5 ? vec3(0.1, 5.5, 2.4) : vBulb < 1.5 ? vec3(7.0, 3.0, 0.2) : vec3(7.5, 0.25, 0.16);
          totalEmissiveRadiance += lamp * (abs(vBulb - vLight) < 0.5 ? 1.0 : 0.012);
        }`,
      )
  }
  return m
}

interface Approach {
  i: number
  j: number
  alongZ: boolean
}

function Furniture({ rt }: { rt: GameRuntime }) {
  const kit = useMemo(() => {
    const material = furnitureMaterial()
    const at = new THREE.Object3D()
    const lamps: [number, number, number][] = []
    const stand = KERB + 0.45
    const sides: [number, number][] = [[LAMP_A, 1], [LAMP_B, -1]]
    for (const x of LINES_X) for (let j = 0; j < LINES_Z.length - 1; j++) for (const [o, s] of sides) lamps.push([x + s * stand, LINES_Z[j] + o, s > 0 ? 0 : Math.PI])
    for (const z of LINES_Z) for (let i = 0; i < LINES_X.length - 1; i++) for (const [o, s] of sides) lamps.push([LINES_X[i] + o, z + s * stand, s > 0 ? -Math.PI / 2 : Math.PI / 2])
    const lampGeo = lampGeometry()
    lampGeo.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(lamps.length), 1))
    const lampMesh = new THREE.InstancedMesh(lampGeo, material, lamps.length)
    lamps.forEach(([x, z, r], n) => {
      at.position.set(x, 0, z)
      at.rotation.y = r
      at.updateMatrix()
      lampMesh.setMatrixAt(n, at.matrix)
    })

    const approaches: Approach[] = []
    const places: [number, number, number][] = []
    LINES_X.forEach((x, i) =>
      LINES_Z.forEach((z, j) => {
        if (!hasSignals(i, j)) return
        for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          // Only where a street arrives from that side.
          const from = [i - fx, j - fz]
          if (from[0] < 0 || from[1] < 0 || from[0] >= LINES_X.length || from[1] >= LINES_Z.length) continue
          // Facing along the street, left is (fz, -fx).
          places.push([x - fx * 7.65 + fz * stand, z - fz * 7.65 - fx * stand, Math.atan2(fx, fz)])
          approaches.push({ i, j, alongZ: fz !== 0 })
        }
      }),
    )
    const signalGeo = signalGeometry()
    const light = new THREE.InstancedBufferAttribute(new Float32Array(approaches.length).fill(2), 1)
    signalGeo.setAttribute('aLight', light)
    const signalMesh = new THREE.InstancedMesh(signalGeo, material, approaches.length)
    places.forEach(([x, z, r], n) => {
      at.position.set(x, 0, z)
      at.rotation.y = r
      at.updateMatrix()
      signalMesh.setMatrixAt(n, at.matrix)
    })
    lampMesh.frustumCulled = signalMesh.frustumCulled = false
    return { material, lampMesh, signalMesh, light, approaches }
  }, [])
  useEffect(
    () => () => {
      kit.material.dispose()
      for (const m of [kit.lampMesh, kit.signalMesh]) {
        m.geometry.dispose()
        m.dispose()
      }
    },
    [kit],
  )
  useFrame(() => {
    let changed = false
    kit.approaches.forEach((a, n) => {
      const l = lightAt(a.i, a.j, a.alongZ, rt.trafficTime)
      if (kit.light.getX(n) !== l) {
        kit.light.setX(n, l)
        changed = true
      }
    })
    if (changed) kit.light.needsUpdate = true
  })
  return (
    <>
      <primitive object={kit.lampMesh} />
      <primitive object={kit.signalMesh} />
    </>
  )
}

export function GameStreet({ rt, fogDensity }: { rt: GameRuntime; fogDensity: number }) {
  return (
    <>
      <Ground fogDensity={fogDensity} />
      <Skyline />
      <Furniture rt={rt} />
    </>
  )
}
