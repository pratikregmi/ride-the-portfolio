/**
 * The picture's last steps, shared by the 3D pages: the scene is drawn in HDR,
 * the background falls out of focus when a shot asks for it, anything brighter
 * than white glows, and one filmic tone map turns it into the image on screen.
 *
 * Materials drawn through it must output linear light. three.js does that by
 * itself for its own materials; custom shaders need the two standard includes
 * (tonemapping_fragment, colorspace_fragment), which do nothing here.
 */
import * as THREE from 'three'

const vertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

/** Half the size, 13 taps. The first step keeps only bright light and tames single hot pixels. */
const downFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uFirst;
uniform float uThreshold;
vec3 take(vec2 o) { return clamp(texture2D(tMap, vUv + o * uTexel).rgb, 0.0, 24.0); }
vec3 bright(vec3 c) {
  float l = max(c.r, max(c.g, c.b));
  float knee = 0.5 * uThreshold;
  float soft = clamp(l - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  return c * max(soft, l - uThreshold) / max(l, 1e-4);
}
vec4 calm(vec3 c) { float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); return vec4(c * w, w); }
void main() {
  vec3 a = take(vec2(-2.0, 2.0)), b = take(vec2(0.0, 2.0)), c = take(vec2(2.0, 2.0));
  vec3 d = take(vec2(-2.0, 0.0)), e = take(vec2(0.0)), f = take(vec2(2.0, 0.0));
  vec3 g = take(vec2(-2.0)), h = take(vec2(0.0, -2.0)), i = take(vec2(2.0, -2.0));
  vec3 j = take(vec2(-1.0, 1.0)), k = take(vec2(1.0, 1.0)), l = take(vec2(-1.0)), m = take(vec2(1.0, -1.0));
  vec3 mid = (j + k + l + m) * 0.25;
  if (uFirst > 0.5) {
    vec4 s = calm(mid) * 0.5 + (calm((a + b + d + e) * 0.25) + calm((b + c + e + f) * 0.25) + calm((d + e + g + h) * 0.25) + calm((e + f + h + i) * 0.25)) * 0.125;
    gl_FragColor = vec4(bright(s.rgb / s.a), 1.0);
  } else gl_FragColor = vec4(mid * 0.5 + e * 0.125 + (b + d + f + h) * 0.0625 + (a + c + g + i) * 0.03125, 1.0);
}
`

const upFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec3 s = texture2D(tMap, vUv).rgb * 4.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (i != 0 || j != 0)
    s += texture2D(tMap, vUv + vec2(float(i), float(j)) * uTexel).rgb * (i == 0 || j == 0 ? 2.0 : 1.0);
  gl_FragColor = vec4(s / 16.0 * uGain, 1.0);
}
`

const DEPTH = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uClip;
uniform float uFocus;
uniform float uBlur;
/** How out of focus a point is, 0 to 1. Only what lies behind the subject blurs. */
float outOfFocus(vec2 uv) {
  float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
  float d = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
  return uBlur * smoothstep(0.0, 0.62, 1.0 - uFocus / max(d, uFocus));
}
`

/** Focus blur: points on a disc, so lamps open into round spots. Sharp things in front never bleed into it. */
const blurFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uSize;
${DEPTH}
void main() {
  float here = outOfFocus(vUv);
  vec3 sum = clamp(texture2D(tMap, vUv).rgb, 0.0, 14.0) * 0.6;
  float w = 0.6;
  if (here > 0.004) {
    float r = here * uSize.y * 0.0085;
    for (int i = 1; i < 56; i++) {
      float a = float(i) * 2.39996323;
      vec2 at = vUv + vec2(cos(a), sin(a)) * sqrt(float(i) / 56.0) * r / uSize;
      float k = smoothstep(0.0, 0.35, outOfFocus(at)) + 1e-3;
      sum += clamp(texture2D(tMap, at).rgb, 0.0, 14.0) * k;
      w += k;
    }
  }
  gl_FragColor = vec4(sum / w, here);
}
`

const finalFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform sampler2D tBloom;
uniform sampler2D tBlur;
uniform float uBloom;
uniform float uExposure;
uniform float uVignette;
uniform float uTime;
uniform float uFocusOn;
${DEPTH}
vec3 fit(vec3 v) { return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); }
vec3 film(vec3 c) {
  const mat3 into = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 back = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  return clamp(back * fit(into * (c / 0.6)), 0.0, 1.0);
}
float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = max(texture2D(tMap, vUv).rgb, vec3(0.0));
  if (uFocusOn > 0.5) {
    // Judged at full size and averaged over a pixel, so the subject keeps a smooth outline.
    vec2 px = 0.7 / vec2(textureSize(tMap, 0));
    float away = 0.0;
    for (int i = 0; i < 4; i++) away += smoothstep(0.02, 0.16, outOfFocus(vUv + px * vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0)));
    c = mix(c, texture2D(tBlur, vUv).rgb, away * 0.25);
  }
  c += texture2D(tBloom, vUv).rgb * uBloom;
  vec2 d = vUv - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.18, 0.62, dot(d, d) * 1.5);
  c = film(c * uExposure);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  // A trace of grain also hides banding in the dark sky.
  c += (grain(gl_FragCoord.xy + fract(uTime) * 517.0) - 0.5) * 0.014;
  gl_FragColor = vec4(c, 1.0);
}
`

export interface PostOptions {
  /** Edge smoothing samples; 0 on slow machines. */
  samples: number
  /** Reserve what focus blur needs. */
  focus?: boolean
  bloom?: number
  threshold?: number
  vignette?: number
}

const LEVELS = 5

export function createPost(gl: THREE.WebGLRenderer, o: PostOptions) {
  const hdr = { type: THREE.HalfFloatType, depthBuffer: false } as const
  const image = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: o.samples })
  if (o.focus) image.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
  const chain = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, hdr))
  const blur = o.focus ? new THREE.WebGLRenderTarget(4, 4, hdr) : null

  const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
    new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra })
  const down = make(downFragment, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThreshold: { value: o.threshold ?? 1 } })
  const up = make(upFragment, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true })
  const depth = { tDepth: { value: image.depthTexture }, uClip: { value: new THREE.Vector2(0.1, 100) }, uFocus: { value: 4 }, uBlur: { value: 0 } }
  const soft = o.focus ? make(blurFragment, { tMap: { value: image.texture }, uSize: { value: new THREE.Vector2() }, ...depth }) : null
  const last = make(finalFragment, {
    tMap: { value: image.texture },
    tBloom: { value: chain[0].texture },
    tBlur: { value: blur?.texture ?? null },
    uBloom: { value: o.bloom ?? 0.5 },
    uExposure: { value: 1 },
    uVignette: { value: o.vignette ?? 0.3 },
    uTime: { value: 0 },
    uFocusOn: { value: 0 },
    ...depth,
  })

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), last)
  quad.frustumCulled = false
  const stage = new THREE.Scene()
  stage.add(quad)
  const flat = new THREE.Camera()
  const size = new THREE.Vector2()
  let w = 0
  let h = 0

  const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = m
    gl.setRenderTarget(to)
    gl.render(stage, flat)
  }

  return {
    /** Draws the scene to the screen. `blur` 0 is all in focus; `focus` is the distance that stays sharp. */
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number, focus = 4, amount = 0) {
      gl.getDrawingBufferSize(size)
      if (size.x !== w || size.y !== h) {
        w = size.x
        h = size.y
        image.setSize(w, h)
        blur?.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
        chain.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
      }
      const auto = gl.autoClear
      gl.autoClear = true
      gl.setRenderTarget(image)
      gl.render(scene, camera)
      // The steps below only draw a flat picture: no shadows to update.
      const shadows = gl.shadowMap.autoUpdate
      gl.shadowMap.autoUpdate = false

      const focusing = !!soft && !!blur && amount > 0.01
      if (focusing) {
        depth.uClip.value.set(camera.near, camera.far)
        depth.uFocus.value = focus
        depth.uBlur.value = amount
        soft.uniforms.uSize.value.set(w, h)
        pass(soft, blur)
      }
      for (let i = 0; i < LEVELS; i++) {
        const from = i ? chain[i - 1] : image
        down.uniforms.tMap.value = from.texture
        down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
        down.uniforms.uFirst.value = i ? 0 : 1
        pass(down, chain[i])
      }
      gl.autoClear = false
      for (let i = LEVELS - 1; i > 0; i--) {
        up.uniforms.tMap.value = chain[i].texture
        up.uniforms.uTexel.value.set(1 / chain[i].width, 1 / chain[i].height)
        up.uniforms.uGain.value = 0.85
        pass(up, chain[i - 1])
      }
      gl.autoClear = true
      last.uniforms.uFocusOn.value = focusing ? 1 : 0
      last.uniforms.uExposure.value = gl.toneMappingExposure
      last.uniforms.uTime.value = (last.uniforms.uTime.value + dt) % 10
      pass(last, null)
      gl.autoClear = auto
      gl.shadowMap.autoUpdate = shadows
    },
    dispose() {
      image.depthTexture?.dispose()
      image.dispose()
      blur?.dispose()
      chain.forEach((t) => t.dispose())
      for (const m of [down, up, soft, last]) m?.dispose()
      quad.geometry.dispose()
    },
  }
}
export type Post = ReturnType<typeof createPost>
