/**
 * Shared shader pieces for the ride: one set of uniforms (time, the bike's
 * headlight, fog, moon) referenced by every custom material, so a single
 * update per frame reaches them all.
 */
import * as THREE from 'three'

/** Sky colour at the horizon, shared by the sky, the haze on the mountains and the fog. */
export const HORIZON = /* glsl */ `vec3(0.044, 0.043, 0.062)`

/** Moon over the Himalaya to the north-east (north is -z). */
export const MOON_DIR = new THREE.Vector3(0.36, 0.3, -0.88).normalize()
/** Linear values, tuned for ACES tone mapping: the haze matches the sky at the horizon. */
export const FOG_COLOR = new THREE.Color().setRGB(0.044, 0.043, 0.062)
export const FOG_DENSITY = 0.0031
/** Warm-white street lamps (a mix of old sodium and newer LED heads). */
export const LAMP_COLOR = new THREE.Color('#ffd8ae')

export const shared = {
  uTime: { value: 0 },
  uHeadPos: { value: new THREE.Vector3(0, 0.8, 0) },
  uHeadDir: { value: new THREE.Vector3(0, -0.05, 1) },
  uHeadOn: { value: 1 },
  uFogColor: { value: FOG_COLOR.clone() },
  uFogDensity: { value: FOG_DENSITY },
  uMoonDir: { value: MOON_DIR.clone() },
  uLampColor: { value: LAMP_COLOR.clone() },
}

export const COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uHeadPos;
uniform vec3 uHeadDir;
uniform float uHeadOn;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uMoonDir;
uniform vec3 uLampColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}
float band(float x, float c, float hw, float aa) {
  return 1.0 - smoothstep(hw - aa, hw + aa, abs(x - c));
}

/** The bike's headlight: a soft cone with a hot centre. Returns irradiance; L is the light direction. */
float headlight(vec3 p, vec3 n, out vec3 L) {
  vec3 d = uHeadPos - p;
  float dist = length(d);
  L = d / max(dist, 1e-3);
  float c = dot(-L, uHeadDir);
  float cone = smoothstep(0.84, 0.95, c) * (0.45 + 0.55 * smoothstep(0.93, 0.995, c));
  float att = 1.0 / (1.0 + 0.0032 * dist * dist);
  return cone * att * max(dot(n, L), 0.0) * uHeadOn;
}

vec3 fogged(vec3 col, vec3 p) {
  float d = length(p - cameraPosition);
  float f = 1.0 - exp(-d * d * uFogDensity * uFogDensity);
  return mix(col, uFogColor, f);
}
`

export const FINISH = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`
