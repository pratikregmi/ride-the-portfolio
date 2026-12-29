/**
 * Streets, pavements and kerbs in one procedural shader: four-lane asphalt
 * with worn markings (double yellow centre line, dashed lane lines, edge
 * lines, zebra crossings and stop lines on the approach side, for traffic
 * keeping left), wet from a shower that has just passed: puddles and damp
 * tracks mirror the street (see scene/mirror.ts). Tiled pavements raised on kerbs, the plaza's paving and glowing markers where the tour stops.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MIRROR, type Mirror } from '../scene/mirror'
import { COMMON, FINISH, shared } from './shaders'
import { COLS, EDGE, LINES, MAX_STOPS, ROAD, WALK, type Stop } from './world'

const KERB = 0.15

const vertex = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const fragment = /* glsl */ `
${COMMON}
#ifdef WET
${MIRROR}
#endif
uniform vec4 uStops[${MAX_STOPS}];
uniform vec3 uStopColors[${MAX_STOPS}];
varying vec3 vWorld;
varying vec3 vN;

void lamp(vec3 lp, vec3 p, vec3 n, vec3 V, inout float dif, inout float spec) {
  vec3 L = lp - p;
  float d2 = dot(L, L);
  L *= inversesqrt(d2);
  // Street lamps throw their light down: bright pools under the heads, darker road between them.
  float att = 104.0 / (d2 + 4.0);
  dif += max(dot(n, L), 0.0) * att * L.y * L.y * L.y;
  vec3 H = normalize(L + V);
  spec += pow(max(dot(n, H), 0.0), 60.0) * att * max(L.y, 0.0);
}

/** The two nearest lamps on each side of the nearest road in each direction. */
void streetLamps(vec3 p, vec3 n, vec3 V, out float dif, out float spec) {
  dif = 0.0;
  spec = 0.0;
  float Lx = 36.0 + 72.0 * floor((p.x - 36.0) / 72.0 + 0.5);
  float Lz = 36.0 + 72.0 * floor((p.z - 36.0) / 72.0 + 0.5);
  float bx = 72.0 * floor(p.x / 72.0 + 0.5);
  float bz = 72.0 * floor(p.z / 72.0 + 0.5);
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    if (abs(Lx) < 253.0 && abs(p.x - Lx) < 22.0) {
      float dz = p.z - bz;
      float k = clamp(floor(dz / 18.0 + 0.5), -1.0, 1.0);
      for (int m = 0; m < 2; m++) {
        float kk = m == 0 ? k : k + (dz > 18.0 * k ? 1.0 : -1.0);
        float lz = kk > 1.5 ? bz + 54.0 : (kk < -1.5 ? bz - 54.0 : bz + 18.0 * kk);
        if (abs(lz) < 252.0) lamp(vec3(Lx + s * 7.0, 8.0, lz), p, n, V, dif, spec);
      }
    }
    if (abs(Lz) < 253.0 && abs(p.z - Lz) < 22.0) {
      float dx = p.x - bx;
      float k = clamp(floor(dx / 18.0 + 0.5), -1.0, 1.0);
      for (int m = 0; m < 2; m++) {
        float kk = m == 0 ? k : k + (dx > 18.0 * k ? 1.0 : -1.0);
        float lx = kk > 1.5 ? bx + 54.0 : (kk < -1.5 ? bx - 54.0 : bx + 18.0 * kk);
        if (abs(lx) < 252.0) lamp(vec3(lx, 8.0, Lz + s * 7.0), p, n, V, dif, spec);
      }
    }
  }
}

void main() {
  vec3 p = vWorld;
  vec3 n = normalize(vN);
  vec3 V = normalize(cameraPosition - p);
  float camDist = length(cameraPosition - p);
  float edge = max(abs(p.x), abs(p.z));
  vec3 albedo = vec3(0.05);
  float gloss = 0.0;
  // Water: how damp the surface is, and where it stands in puddles.
  float damp = 0.0;
  float puddle = 0.0;
  vec3 emit = vec3(0.0);

  if (edge > ${EDGE.toFixed(2)} + 0.02) {
    // Outside the city: dark terraced fields running out to the hills.
    float f = fbm(p.xz * 0.012);
    float rows = 0.5 + 0.5 * sin(p.x * 0.09 + f * 9.0);
    albedo = mix(vec3(0.022, 0.026, 0.02), vec3(0.045, 0.05, 0.034), f) * (0.85 + 0.15 * rows);
  } else if (n.y < 0.5) {
    // kerb stone
    albedo = vec3(0.3, 0.29, 0.28) * (0.85 + 0.2 * vnoise(p.xz * 3.0 + p.y * 9.0));
  } else {
    float ox = p.x - 36.0 - 72.0 * floor((p.x - 36.0) / 72.0 + 0.5);
    float oz = p.z - 36.0 - 72.0 * floor((p.z - 36.0) / 72.0 + 0.5);
    float ax = abs(ox);
    float az = abs(oz);
    if (p.y < 0.05 && (ax < 8.0 || az < 8.0)) {
      // asphalt
      float g = fbm(p.xz * 0.35);
      // Fine stone grain, only where the camera is close enough to see it.
      float grain = (vnoise(p.xz * 46.0) + 0.6 * vnoise(p.xz * 97.0 + 5.0) - 0.8) * smoothstep(16.0, 3.0, camDist);
      albedo = vec3(0.038 + 0.026 * g + 0.02 * grain) * vec3(0.97, 0.99, 1.03);
      // Tar lines where the road was mended.
      float seam = abs(vnoise(p.xz * 0.11 + 21.0) - 0.5);
      albedo *= 1.0 - 0.3 * (1.0 - smoothstep(0.0015, 0.005 + fwidth(seam), seam)) * step(0.45, vnoise(p.xz * 0.04));
      float low = fbm(p.xz * 0.085 + 3.7) + 0.16 * vnoise(p.xz * 0.9);
      puddle = smoothstep(0.585, 0.665, low);
      damp = 0.42 + 0.58 * smoothstep(0.36, 0.6, low);
      gloss = 0.3 + 0.5 * damp;
      if (!(ax < 8.0 && az < 8.0)) {
        bool vertical = ax < 8.0;
        float o = vertical ? ox : oz;
        float a = abs(o);
        float along = vertical ? p.z : p.x;
        float across = vertical ? oz : ox;
        float aac = abs(across);
        float aa = max(fwidth(a), 0.002) * 1.2;
        // Where the tyres run it is smoother and a little darker, with no hard edge to it.
        vec4 tr = (vec4(a) - vec4(1.2, 2.3, 4.7, 5.8)) / 0.34;
        float track = dot(exp(-tr * tr), vec4(1.0)) * (0.55 + 0.45 * vnoise(vec2(along * 0.13, o * 0.7)));
        albedo *= 1.0 - 0.13 * track;
        damp = min(1.0, damp + 0.12 * track);
        // Water runs to the gutter.
        puddle = max(puddle, smoothstep(0.42, 0.62, vnoise(vec2(along * 0.17, 3.0)) * 0.7 + 0.3 * vnoise(p.xz * 1.3)) * smoothstep(7.0, 7.9, a));
        vec3 paint = vec3(0.0);
        float pm = 0.0;
        if (aac > 13.0) {
          float yl = band(a, 0.17, 0.06, aa);
          float dash = band(a, 3.5, 0.07, aa) * step(fract(along / 9.0), 0.36);
          float edgeL = band(a, 7.55, 0.08, aa);
          paint = vec3(0.82, 0.62, 0.16) * yl + vec3(0.8) * max(dash, edgeL);
          pm = max(yl, max(dash, edgeL));
        } else {
          float zebra = step(8.8, aac) * step(aac, 11.8) * step(fract((o + 0.25) / 1.0), 0.5) * step(a, 7.4);
          float approach = step(0.0, o * across * (vertical ? -1.0 : 1.0));
          float stopL = band(aac, 12.6, 0.22, aa) * approach * step(a, 7.7);
          float yl = band(a, 0.17, 0.06, aa) * step(11.8, aac);
          paint = vec3(0.8) * max(zebra, stopL) + vec3(0.82, 0.62, 0.16) * yl;
          pm = max(max(zebra, stopL), yl);
        }
        float wear = 0.5 + 0.5 * vnoise(p.xz * 1.7);
        albedo = mix(albedo, paint, pm * wear);
        gloss *= 1.0 - 0.6 * pm;
        damp *= 1.0 - 0.35 * pm;
      }
      // Tour stops: a ring on the road, pulsing for the next one.
      for (int i = 0; i < ${MAX_STOPS}; i++) {
        vec4 s = uStops[i];
        float d = length(p.xz - s.xy);
        if (d < 4.0) {
          float aa2 = fwidth(d) * 1.5;
          float ring = band(d, 2.7, 0.14, aa2) + 0.35 * band(d, 2.1, 0.05, aa2);
          float pulse = s.w > 0.5 ? 0.6 + 0.4 * sin(uTime * 4.0 - d * 2.0) : 0.5;
          float strength = s.z > 0.5 ? 0.25 : 1.0;
          emit += uStopColors[i] * ring * pulse * strength * 1.6;
          emit += uStopColors[i] * smoothstep(2.7, 0.0, d) * 0.06 * strength;
        }
      }
    } else if (ax < 11.5 || az < 11.5 || edge > ${(EDGE - WALK).toFixed(2)}) {
      // pavement: 1.2 m tiles, a pale kerb edge
      vec2 t = fract(p.xz / 1.2);
      float aa = fwidth(p.x) / 1.2 * 1.5;
      float joint = max(band(t.x, 0.0, 0.02, aa) + band(t.x, 1.0, 0.02, aa), band(t.y, 0.0, 0.02, aa) + band(t.y, 1.0, 0.02, aa));
      albedo = vec3(0.15, 0.143, 0.135) * (0.82 + 0.3 * vnoise(floor(p.xz / 1.2) * 3.1)) * (1.0 - 0.45 * joint);
      float k = min(ax, az);
      albedo = mix(albedo, vec3(0.26, 0.25, 0.235), band(k, 8.18, 0.18, aa) * step(k, 9.0));
      gloss = 0.08;
    } else {
      // inside a block: yards and parking between buildings
      albedo = vec3(0.085, 0.08, 0.075) * (0.75 + 0.5 * fbm(p.xz * 0.25));
      if (abs(p.x) < 24.5 && abs(p.z) < 24.5) {
        // the plaza: rings of stone around the stupa, a lit circle
        float r = length(p.xz);
        float ang = atan(p.z, p.x);
        float aa = fwidth(r) * 1.5;
        float rings = step(0.5, fract(r / 2.4));
        float rays = step(0.92, abs(sin(ang * 8.0))) * step(7.0, r);
        albedo = mix(vec3(0.17, 0.16, 0.15), vec3(0.24, 0.23, 0.21), rings) * (1.0 - 0.3 * rays);
        emit += vec3(0.25, 0.62, 0.85) * band(r, 12.0, 0.1, aa) * (0.7 + 0.3 * sin(uTime * 1.5 + ang * 3.0));
        emit += vec3(1.0, 0.72, 0.38) * band(r, 7.0, 0.06, aa) * 0.6;
        gloss = 0.15;
      }
    }
  }

  // Wet stone is darker, not only shinier.
  albedo *= 1.0 - 0.6 * max(damp * 0.75, puddle);
  // Light: sky and moon, street lamps with glossy reflections on wet-looking asphalt, the bike's headlight.
  vec3 col = albedo * (vec3(0.05, 0.06, 0.09) + vec3(0.12, 0.14, 0.2) * max(dot(n, uMoonDir), 0.0));
  if (camDist < 420.0 && edge < ${EDGE.toFixed(2)} + 12.0) {
    float dif;
    float spec;
    streetLamps(p, n, V, dif, spec);
    col += albedo * uLampColor * dif * 2.2;
#ifdef WET
    col += uLampColor * spec * gloss * 0.22;
#else
    col += uLampColor * spec * gloss * 0.7;
#endif
  }
  vec3 Lh;
  float h = headlight(p, n, Lh);
  col += albedo * vec3(1.0, 0.97, 0.92) * h * 34.0;
  col += vec3(1.0, 0.97, 0.92) * h * gloss * pow(max(dot(n, normalize(Lh + V)), 0.0), 40.0) * 4.0;
  col += emit;
#ifdef WET
  if (damp > 0.0 && uMirrorOn > 0.5 && camDist < 260.0) {
    // The stones tilt the mirror where the water is thin; in a puddle it lies flat.
    float rough = 1.0 - puddle;
    vec2 tilt = (vec2(vnoise(p.xz * 21.0), vnoise(p.xz * 21.0 + 37.0)) - 0.5) * 0.05 * rough * smoothstep(40.0, 4.0, camDist);
    float fres = 0.03 + 0.97 * pow(1.0 - max(V.y, 0.0), 5.0);
    vec3 m = mirrored(p, tilt, 0.1 + 0.8 * rough);
    // Lights carry in water; dim walls hardly do.
    float ml = dot(m, vec3(0.3, 0.59, 0.11));
    m *= ml / (ml + 0.13);
    col = mix(col, col * 0.5, puddle * fres) + m * mix(0.75 * damp, 1.15, puddle) * mix(0.24, 1.0, fres) * smoothstep(260.0, 150.0, camDist);
  }
#endif
  gl_FragColor = vec4(fogged(col, p), 1.0);
  ${FINISH}
}
`

/** Raised pavements: one slab per block (pavement plus lots), and strips along the city's outer edge. */
function slabGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const add = (x0: number, x1: number, z0: number, z1: number) => {
    const g = new THREE.BoxGeometry(x1 - x0, KERB, z1 - z0)
    g.translate((x0 + x1) / 2, KERB / 2, (z0 + z1) / 2)
    parts.push(g.toNonIndexed())
    g.dispose()
  }
  const half = ROAD / 2
  for (let i = 0; i < COLS; i++)
    for (let j = 0; j < COLS; j++) add(LINES[i] + half, LINES[i + 1] - half, LINES[j] + half, LINES[j + 1] - half)
  const a = LINES[COLS] + half
  add(a, EDGE, -EDGE, EDGE)
  add(-EDGE, -a, -EDGE, EDGE)
  add(-a, a, a, EDGE)
  add(-a, a, -EDGE, -a)
  const g = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  return g
}

export function Ground({ stops, stopUniform, mirror }: { stops: Stop[]; stopUniform: { value: THREE.Vector4[] }; mirror: Mirror | null }) {
  const { material, plane, slabs } = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: mirror ? { WET: '' } : {},
      uniforms: {
        ...shared,
        ...mirror?.uniforms,
        uStops: stopUniform,
        uStopColors: { value: stops.map((s) => new THREE.Color(s.color)).concat(Array.from({ length: Math.max(0, MAX_STOPS - stops.length) }, () => new THREE.Color(0))) },
      },
    })
    const plane = new THREE.PlaneGeometry(9000, 9000)
    plane.rotateX(-Math.PI / 2)
    return { material, plane, slabs: slabGeometry() }
  }, [stops, stopUniform, mirror])

  useEffect(
    () => () => {
      material.dispose()
      plane.dispose()
      slabs.dispose()
    },
    [material, plane, slabs],
  )

  return (
    <>
      <mesh geometry={plane} material={material} frustumCulled={false} />
      <mesh geometry={slabs} material={material} />
    </>
  )
}

/** Height of the surface under (x, z): the road, or a raised pavement. */
export function surfaceY(x: number, z: number) {
  const o = (v: number) => {
    const t = v - 36
    return Math.abs(t - 72 * Math.round(t / 72))
  }
  const e = Math.max(Math.abs(x), Math.abs(z))
  if (e > EDGE) return 0
  if (e > LINES[COLS] + ROAD / 2) return KERB
  return o(x) > ROAD / 2 && o(z) > ROAD / 2 ? KERB : 0
}
