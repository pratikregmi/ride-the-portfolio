/**
 * The living portrait: the photo on a dense plane, pushed into 3D by a depth
 * map that was estimated from the photo itself (locally, Depth Anything V2
 * Small). Each vertex moves along the ray from the resting camera, so the
 * resting view matches the photo exactly and any camera move shows real
 * parallax.
 *
 * On top of that: the head turns around the top of the spine, the chest
 * breathes, a hand bends at the wrist to throw a web line, the photo keeps its
 * own soft daylight while the scene adds city light from the sides and a thin
 * back light along the silhouette, the glasses mirror what he looks at, and
 * the picture's cut borders fade out.
 */
import * as THREE from 'three'
import { IMG, LANDMARKS, LENSES, PLANE } from './rig'

const f = (n: number) => n.toFixed(3)

const vertex = /* glsl */ `
uniform sampler2D uData;
uniform float uDepth;
uniform vec3 uCam0;
uniform vec3 uPivot;
uniform vec2 uHead;
uniform float uBreath;
uniform vec4 uHandL;
uniform vec4 uHandR;
varying vec2 vUv;
varying vec3 vPosW;
varying float vHeadW;

const vec2 PLANE = vec2(${f(PLANE.w)}, ${f(PLANE.h)});
const vec2 NECK = vec2(${f(LANDMARKS.neckPivot.x / IMG.w)}, ${f(1 - LANDMARKS.neckPivot.y / IMG.h)});

vec3 place(vec2 uv, float z) {
  vec3 p0 = vec3((uv - 0.5) * PLANE, 0.0);
  return uCam0 + (p0 - uCam0) * (1.0 - z / uCam0.z);
}

mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }

// A hand bends at the wrist (xy: angle, lift) around its pivot (zw, in uv).
vec3 bend(vec3 p, float w, vec4 hand) {
  if (w < 0.001 || (hand.x == 0.0 && hand.y == 0.0)) return p;
  vec3 piv = place(hand.zw, texture2D(uData, hand.zw).r * uDepth);
  vec3 q = piv + rotZ(hand.x * w) * (p - piv);
  q.z += hand.y * w;
  q.y += hand.y * w * 0.4;
  return q;
}

void main() {
  vUv = uv;
  vec4 dat = texture2D(uData, uv);
  vec3 p = place(uv, dat.r * uDepth);
  float w = dat.g;
  // The chest rises and widens; the head rides on it as one piece, moved by
  // what the chest does at the neck, so breathing never stretches the face.
  vec2 bu = mix(uv, NECK, w);
  float chest = exp(-pow((bu.x - 0.5) / 0.34, 2.0) - pow((bu.y - 0.36) / 0.2, 2.0));
  p.y += uBreath * chest * 0.011;
  p.x += uBreath * chest * (bu.x - 0.5) * 0.012;
  p = uPivot + rotY(uHead.x * w) * rotX(uHead.y * w) * (p - uPivot);
  float hw = uv.y < 0.5 ? dat.b : 0.0;
  p = uv.x < 0.5 ? bend(p, hw, uHandL) : bend(p, hw, uHandR);
  vHeadW = w;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const fragment = /* glsl */ `
uniform sampler2D uColor;
uniform sampler2D uData;
uniform sampler2D uNormal;
uniform vec2 uHead;
uniform float uTime;
uniform float uReveal;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uRimLeft;
uniform vec3 uRimRight;
uniform float uGlint;
uniform float uHover;
uniform vec3 uLook;
uniform vec3 uLookColor;
uniform vec2 uTexelN;
varying vec2 vUv;
varying vec3 vPosW;
varying float vHeadW;

const vec2 IMG = vec2(${f(IMG.w)}, ${f(IMG.h)});
const vec2 LENS1 = vec2(${f(LENSES[0].x)}, ${f(IMG.h - LENSES[0].y)});
const vec2 LENS2 = vec2(${f(LENSES[1].x)}, ${f(IMG.h - LENSES[1].y)});

mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 toLin(vec3 c) { return c * c; }
vec3 toOut(vec3 c) { return sqrt(max(c, 0.0)); }

void main() {
  // How unevenly the photo is stretched on screen. Where a depth step pulls the mesh into a
  // long sliver at the silhouette, that sliver fades out instead of smearing the edge colour.
  vec2 t = vUv * IMG;
  vec2 jx = dFdx(t);
  vec2 jy = dFdy(t);
  float S = dot(jx, jx) + dot(jy, jy);
  float D = abs(jx.x * jy.y - jx.y * jy.x);
  float root = sqrt(max(S * S - 4.0 * D * D, 0.0));
  float aniso = sqrt((S + root) / max(S - root, 1e-6));

  vec4 tex = texture2D(uColor, vUv);
  float a = tex.a;
  if (a < 0.003) discard;

  // The photo's borders cut through the arms and the knee: fade them out.
  float frame = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x) * smoothstep(0.01, 0.12, vUv.y);

  // Reveal: a scan line climbs the body, a hologram waits above it.
  float scanY = uReveal * 1.25 - 0.1;
  float shown = smoothstep(scanY + 0.006, scanY - 0.006, vUv.y);
  float scan = exp(-pow((vUv.y - scanY) / 0.007, 2.0)) * (1.0 - step(1.0, uReveal));

  vec4 dat = texture2D(uData, vUv);
  vec4 nm = texture2D(uNormal, vUv);
  vec2 nxy = nm.xy * 2.0 - 1.0;
  vec3 N = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.0)));
  N = normalize(rotY(uHead.x * vHeadW) * rotX(uHead.y * vHeadW) * N);
  vec3 V = normalize(cameraPosition - vPosW);

  // Keep the photo's own soft daylight; grade it into the night and add the scene's light.
  vec3 base = toLin(tex.rgb);
  float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  vec3 col = base * vec3(0.86, 0.89, 0.97);
  float wrap = clamp((dot(N, uKeyDir) + 0.45) / 1.45, 0.0, 1.0);
  col *= 0.72 + 0.34 * wrap + 0.06 * uHover;
  col += toLin(uKeyColor) * pow(max(dot(N, normalize(uKeyDir + V)), 0.0), 30.0) * 0.05 * smoothstep(0.12, 0.6, lum);
  // City light from the sides: blue on surfaces facing left, red on those facing right.
  float fl = clamp(-N.x * 1.2, 0.0, 1.0);
  float fr = clamp(N.x * 1.2, 0.0, 1.0);
  col += base * (toLin(uRimLeft) * fl * fl * 0.32 + toLin(uRimRight) * fr * fr * 0.24);

  // Back light: a thin line just inside the silhouette, read from the soft matte.
  vec2 e = uTexelN * 1.5;
  vec2 g = vec2(
    texture2D(uNormal, vUv + vec2(e.x, 0.0)).b - texture2D(uNormal, vUv - vec2(e.x, 0.0)).b,
    texture2D(uNormal, vUv + vec2(0.0, e.y)).b - texture2D(uNormal, vUv - vec2(0.0, e.y)).b
  );
  float gl = length(g);
  vec2 outward = -g / max(gl, 1e-4);
  float lens = vUv.y > 0.5 ? dat.b : 0.0;
  // (not on the glasses: a line round the lens reads as a second frame)
  float band = smoothstep(0.985, 0.6, nm.b) * smoothstep(0.015, 0.1, gl) * (1.0 - smoothstep(0.05, 0.4, lens));
  vec3 rim = toLin(uRimLeft) * smoothstep(0.15, -0.75, outward.x)
    + toLin(uRimRight) * smoothstep(-0.15, 0.75, outward.x) * 0.8
    + vec3(0.42, 0.5, 0.7) * smoothstep(0.25, 0.95, outward.y) * 0.4;
  col += rim * band * (0.3 + 0.15 * uHover);

  // Sunglasses: dark glass reflects the sky with the viewing angle, a glint sweeps across,
  // and whatever he is looking at shows as a small light in each lens.
  // Only the solid middle of the soft lens mask: its blurred rim reaches past the frame into
  // the dark hair, where a passing glint showed as a pale patch beside the glasses.
  float glass = smoothstep(0.55, 0.95, lens) * smoothstep(0.34, 0.12, lum);
  vec3 R = reflect(-V, N);
  vec3 env = mix(vec3(0.22, 0.03, 0.08), vec3(0.06, 0.22, 0.6), smoothstep(-0.3, 0.5, R.y + R.x * 0.3));
  float sweep = smoothstep(0.03, 0.0, abs((vUv.x - 0.45) * 0.9 + (vUv.y - 0.65) * 1.6 - uGlint));
  vec2 d1 = t - LENS1 - uLook.xy;
  vec2 d2 = t - LENS2 - uLook.xy * 0.85;
  vec2 k1 = vec2(1.0 / 90.0, 1.0 / 26.0);
  float spot = exp(-dot(d1 * d1, k1)) + exp(-dot(d2 * d2, k1 * 1.2));
  float core = exp(-dot(d1, d1) / 6.0) + exp(-dot(d2, d2) / 5.0);
  col += glass * (env * 0.2 + sweep * 0.45 + (spot * 0.55 * toLin(uLookColor) + core * 0.35) * uLook.z);

  col = toOut(col);
  vec3 holo = vec3(0.35, 0.8, 1.0) * (0.55 + 0.45 * sin(vUv.y * 1100.0 - uTime * 8.0));
  col = mix(holo, col, shown) + scan * vec3(0.6, 0.95, 1.0) * 1.6;
  // Fine grain, so the photo and the rendered scene share one surface.
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.0) * 61.0) - 0.5) * 0.028;

  float sliver = smoothstep(3.5, 9.0, aniso) * (1.0 - smoothstep(0.95, 0.995, nm.b));
  float alpha = a * frame * (1.0 - sliver) * mix(0.16, 1.0, shown);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`

export function createPortraitMaterial(color: THREE.Texture, data: THREE.Texture, normal: THREE.Texture) {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
    uniforms: {
      uColor: { value: color },
      uData: { value: data },
      uNormal: { value: normal },
      uDepth: { value: 2.2 },
      uCam0: { value: new THREE.Vector3(0, 0, 7) },
      uPivot: { value: new THREE.Vector3() },
      uHead: { value: new THREE.Vector2() },
      uBreath: { value: 0 },
      uHandL: { value: new THREE.Vector4() },
      uHandR: { value: new THREE.Vector4() },
      uTexelN: { value: new THREE.Vector2(2 / IMG.w, 2 / IMG.h) },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uKeyDir: { value: new THREE.Vector3(0.3, 0.4, 0.86).normalize() },
      uKeyColor: { value: new THREE.Color('#fff1e0') },
      uRimLeft: { value: new THREE.Color('#2f6bff') },
      uRimRight: { value: new THREE.Color('#ff2d45') },
      uGlint: { value: -0.3 },
      uHover: { value: 0 },
      uLook: { value: new THREE.Vector3() },
      uLookColor: { value: new THREE.Color('#6fd3ff') },
    },
  })
}

/** Soft glow behind the silhouette, from a small pre-blurred copy of the matte. */
export function createAuraMaterial(glow: THREE.Texture) {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uGlow;
      uniform float uTime;
      uniform float uShow;
      uniform vec3 uLeft;
      uniform vec3 uRight;
      varying vec2 vUv;
      void main() {
        float glow = texture2D(uGlow, vUv).r;
        vec3 c = mix(uLeft, uRight, smoothstep(0.3, 0.75, vUv.x));
        float k = glow * smoothstep(0.22, 0.62, vUv.y) * (0.9 + 0.1 * sin(uTime * 1.1)) * uShow;
        gl_FragColor = vec4(c * k * 0.5, 1.0);
      }
    `,
    uniforms: {
      uGlow: { value: glow },
      uTime: { value: 0 },
      uShow: { value: 0 },
      uLeft: { value: new THREE.Color('#2f6bff') },
      uRight: { value: new THREE.Color('#ff2d45') },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
}
