/**
 * The buildings: every block's buildings in one instanced draw with a
 * procedural facade shader (Kathmandu plaster colours and brick, glass
 * towers, lit and dark windows, shopfronts with signs at street level), the
 * portfolio towers with their signs and searchlights, rooftop screens
 * with Pratik's photo, and the stupa in the plaza with its prayer flags.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Building } from '../scene/cityLayout'
import { portfolio } from '../content/profile'
import { COMMON, FINISH, shared } from './shaders'
import type { Billboard, Stop, World } from './world'

// ---------------------------------------------------------------- buildings
const bVertex = /* glsl */ `
attribute float aSeed;
attribute float aKind;
varying vec3 vLocal;
varying vec3 vSize;
varying vec3 vN;
varying vec3 vWorld;
varying float vSeed;
varying float vKind;
varying vec3 vAccent;
void main() {
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vSize = size;
  vLocal = (position + vec3(0.5, 0.0, 0.5)) * size;
  vN = normal;
  vSeed = aSeed;
  vKind = aKind;
#ifdef USE_INSTANCING_COLOR
  vAccent = instanceColor;
#else
  vAccent = vec3(1.0);
#endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

// A sheet of shop signs. Every word on them is one of his skills.
const SIGN_COLS = 2
const SIGN_ROWS = 23

function signSheet() {
  const words = [...new Set(portfolio.skills.flatMap((z) => z.technologies.map((t) => t.name.replace(/\s*\(.*\)/, '').split(/ & |, /)[0].trim())))].filter((w) => w.length <= 18)
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = SIGN_ROWS * 88
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 8
  const draw = () => {
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let i = 0; i < SIGN_COLS * SIGN_ROWS; i++) {
      const text = words[i % words.length]
      const display = i % 3 !== 1
      let size = 50
      do {
        ctx.font = display ? `700 ${size}px "Unbounded Variable", "Unbounded", system-ui, sans-serif` : `700 ${size + 6}px "Inter Variable", "Inter", system-ui, sans-serif`
        size -= 2
      } while (ctx.measureText(text).width > 450 && size > 20)
      ctx.fillText(text, (i % SIGN_COLS) * 512 + 256, Math.floor(i / SIGN_COLS) * 88 + 46)
    }
    tex.needsUpdate = true
  }
  draw()
  document.fonts
    ?.load('700 50px "Unbounded Variable"')
    .then(draw)
    .catch(() => undefined)
  return tex
}

const bFragment = /* glsl */ `
${COMMON}
varying vec3 vLocal;
varying vec3 vSize;
varying vec3 vN;
varying vec3 vWorld;
varying float vSeed;
varying float vKind;
varying vec3 vAccent;

vec3 plaster(float s) {
  float k = fract(s * 7.31);
  if (k < 0.2) return vec3(0.46, 0.24, 0.16);
  if (k < 0.36) return vec3(0.62, 0.55, 0.43);
  if (k < 0.5) return vec3(0.56, 0.42, 0.24);
  if (k < 0.62) return vec3(0.54, 0.38, 0.4);
  if (k < 0.74) return vec3(0.38, 0.48, 0.44);
  if (k < 0.86) return vec3(0.4, 0.45, 0.53);
  return vec3(0.42, 0.42, 0.41);
}

uniform sampler2D uSigns;

/** A box of half width hw, in metres, softened over one pixel (aa metres). */
float slab(float d, float hw, float aa) {
  return clamp((hw - abs(d)) / max(aa, 1e-4) + 0.5, 0.0, 1.0);
}

/**
 * A room behind a window, as a box the eye looks into: the wall, floor or ceiling its line meets first, lit
 * from a lamp near the ceiling. \`w\` is the point on the window in metres from its middle, \`slope\` the eye's line.
 */
vec3 roomAt(vec2 w, vec2 slope, vec2 hs, float deep, float id, vec3 lamp, bool office) {
  vec2 s = slope + vec2(1e-4);
  vec2 side = (w + sign(s) * hs) / s;
  float t = min(min(side.x, side.y), deep);
  vec3 q = vec3(w - s * t, t);
  float r1 = hash12(vec2(id, 1.7));
  float r2 = hash12(vec2(id, 5.3));
  float r3 = hash12(vec2(id, 9.1));
  vec3 paint = mix(vec3(0.62, 0.56, 0.47), mix(vec3(0.42, 0.5, 0.52), vec3(0.6, 0.42, 0.34), step(0.5, r2)), step(0.55, r1));
  if (office) paint = vec3(0.56, 0.58, 0.6);
  vec3 c = paint;
  vec3 at = office ? vec3(0.0, hs.y - 0.05, deep * 0.45) : vec3((r1 - 0.5) * hs.x, hs.y - 0.45, deep * (0.35 + 0.3 * r2));
  float glow = 0.0;
  if (t >= deep - 1e-3) {
    // back wall: a door, a picture or shelves
    float door = step(abs(q.x - (r3 - 0.5) * hs.x), 0.42) * step(q.y, -hs.y + 2.05);
    float art = step(abs(q.x + (r3 - 0.5) * hs.x), 0.45) * step(abs(q.y - 0.12), 0.3);
    c = mix(c, vec3(0.2, 0.13, 0.08), door * step(0.35, r2));
    c = mix(c, mix(vec3(0.12, 0.2, 0.28), vec3(0.4, 0.16, 0.1), r1), art * (1.0 - door));
  } else if (side.y < side.x) {
    if (q.y < 0.0) c = office ? vec3(0.16, 0.17, 0.19) : vec3(0.3, 0.19, 0.11);
    else {
      c = vec3(0.75);
      if (office) glow = step(abs(fract(q.z / 1.5) - 0.5), 0.12) * step(abs(q.x), hs.x * 0.72);
    }
  }
  vec3 L = at - q;
  float d2 = dot(L, L);
  float light = 1.5 / (0.55 + d2) + 0.16;
  // furniture: a dark shape standing a step into the room
  vec2 f = w - slope * 1.3;
  float high = -hs.y + 0.55 + 0.55 * r2;
  float thing = step(abs(f.x - (r2 - 0.5) * hs.x), 0.35 + 0.5 * r3) * step(f.y, high);
  c = mix(c * light, vec3(0.055, 0.045, 0.04) * (0.7 + light), thing * step(1.3, t));
  // the lamp itself
  vec2 b = w - slope * at.z - at.xy;
  if (!office) glow = max(glow, smoothstep(0.17, 0.1, length(b * vec2(1.0, 1.35))) * step(at.z, t));
  return lamp * (c + glow * 3.2);
}

vec3 skyRefl(vec3 r) {
  float t = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
  return mix(vec3(0.03, 0.028, 0.034), vec3(0.008, 0.012, 0.026), t);
}

void main() {
  vec3 n = normalize(vN);
  vec3 p = vWorld;
  vec3 V = normalize(cameraPosition - p);
  float seed = vSeed;
  bool tower = vKind > 0.5;
  float H = vSize.y;
  vec3 col;
  if (n.y > 0.5) {
    float g = vnoise(vLocal.xz * 0.4 + seed * 40.0);
    col = vec3(0.04, 0.042, 0.05) * (0.8 + 0.4 * g) * (1.0 + 1.6 * max(dot(n, uMoonDir), 0.0));
    if (tower) col += vAccent * 0.06;
  } else if (n.y < -0.5) {
    col = vec3(0.02);
  } else {
    bool xFace = abs(n.x) > 0.5;
    float u = xFace ? vLocal.z : vLocal.x;
    float faceW = xFace ? vSize.z : vSize.x;
    float y = vLocal.y;
    float faceId = xFace ? (n.x > 0.0 ? 1.0 : 2.0) : (n.z > 0.0 ? 3.0 : 4.0);
    float style = fract(seed * 13.7);
    bool glass = tower || (H > 52.0 && style < 0.65) || style < 0.16;
    float floorH = glass ? 3.8 : 3.2;
    float colW = glass ? 1.7 : mix(2.6, 3.4, fract(seed * 5.3));
    float gf = 4.6;
    vec2 cell = vec2(u / colW, (y - gf) / floorH);
    vec2 id = floor(cell);
    vec2 f = fract(cell);
    float rows = floor((H - gf - 1.2) / floorH);
    float inWin = step(gf, y) * step(id.y, rows - 1.0) * step(0.9, u) * step(u, faceW - 0.9);
    float wx = glass ? 0.9 : 0.56;
    float wy = glass ? 0.84 : 0.56;
    float aaU = fwidth(u);
    float aaY = fwidth(y);
    // Where the eye's line runs behind the wall, per metre of depth: windows and rooms sit back from the street.
    vec2 slope = clamp(vec2(xFace ? V.z / max(abs(V.x), 0.05) : V.x / max(abs(V.z), 0.05), V.y / max(xFace ? abs(V.x) : abs(V.z), 0.05)), -3.0, 3.0);
    vec2 w = vec2((f.x - 0.5) * colW, (f.y - 0.52) * floorH);
    vec2 half2 = vec2(wx * colW, wy * floorH) * 0.5;
    float aperture = slab(w.x, half2.x, aaU) * slab(w.y, half2.y, aaY) * inWin;
    vec2 wi = w - slope * (glass ? 0.05 : 0.2);
    float opening = slab(wi.x, half2.x, aaU) * slab(wi.y, half2.y, aaY);
    float rim = glass ? 0.03 : 0.07;
    float pane = slab(wi.x, half2.x - rim, aaU) * slab(wi.y, half2.y - rim, aaY);
    if (!glass) pane *= 1.0 - slab(wi.x, 0.03, aaU);
    float r1 = hash13(vec3(id, faceId + seed * 91.0));
    float litFrac = mix(0.22, 0.58, fract(seed * 3.1));
    // whole floors of offices lit together in glass buildings
    if (glass) r1 = mix(r1, hash13(vec3(id.y, faceId, seed * 17.0)), 0.7);
    float lit = step(r1, litFrac);
    float r2 = hash13(vec3(id.yx, faceId * 7.0 + seed * 13.0));
    vec3 warm = vec3(1.0, 0.72, 0.42);
    vec3 cool = vec3(0.74, 0.84, 1.0);
    vec3 lightCol = r2 < 0.62 ? warm : (r2 < 0.93 ? cool : vec3(0.4, 0.55, 1.0) * (0.75 + 0.25 * sin(uTime * 7.0 + r1 * 40.0)));
    float bright = hash13(vec3(id * 1.7, seed));
    bright = 0.3 + 1.05 * bright * bright;
    // Curtains or blinds in front of the room.
    vec2 q = wi / (half2 * 2.0);
    float r3 = hash13(vec3(id * 3.1 + 7.0, seed * 5.0));
    // Offices are one long room behind several panes; homes have a room to each window.
    vec2 span = glass ? vec2(colW * 1.5, floorH * 0.5) : vec2(colW, floorH) * 0.5;
    vec2 inRoom = glass ? vec2((fract(cell.x / 3.0) - 0.5) * colW * 3.0, w.y) : w;
    float roomId = glass ? floor(cell.x / 3.0) * 7.0 + id.y * 131.0 + faceId * 17.0 + seed * 991.0 : id.x * 7.0 + id.y * 131.0 + faceId * 17.0 + seed * 991.0;
    vec3 winLit = roomAt(inRoom, slope, span - 0.04, glass ? 5.0 : 3.4, roomId, lightCol * bright * 1.25, glass);
    if (glass) {
      float blind = step(fract(r3 * 17.0), 0.4) * step(0.5 - 0.75 * fract(r3 * 29.0), q.y);
      winLit *= 1.0 - blind * (0.35 + 0.15 * sin(q.y * 150.0) * smoothstep(0.03, 0.005, aaY));
    } else {
      float drawn = 0.5 - 0.42 * fract(r3 * 23.0);
      float cloth = smoothstep(drawn - 0.02, drawn + 0.02, abs(q.x)) * step(0.25, fract(r3 * 41.0));
      vec3 dye = mix(vec3(0.95, 0.62, 0.42), vec3(0.62, 0.66, 0.72), step(0.5, fract(r3 * 59.0)));
      float fold = sin(q.x * 38.0 + 2.0 * sin(q.x * 11.0 + r3 * 20.0));
      winLit = mix(winLit, lightCol * dye * bright * (0.34 + 0.14 * fold) * (0.75 + 0.5 * smoothstep(-0.6, 0.5, q.y)), cloth * (0.86 + 0.14 * fold));
    }
    vec3 R = reflect(-V, n);
    vec3 winDark = skyRefl(R) * (glass ? 1.3 : 0.8) + vec3(0.02, 0.018, 0.015) * vnoise(vec2(u, y) * 0.2);
    vec3 win = mix(winDark, winLit, lit);

    vec3 wall;
    if (glass) {
      wall = mix(vec3(0.03, 0.04, 0.055), vec3(0.06, 0.07, 0.09), vnoise(vec2(u * 0.05, y * 0.02) + seed * 5.0));
    } else {
      wall = plaster(seed) * (0.75 + 0.35 * vnoise(vec2(u, y) * 0.35 + seed * 9.0));
      wall *= mix(0.65, 1.0, smoothstep(0.0, 7.0, y));
      // floor bands
      float fy = fract((y - gf) / floorH) * floorH;
      wall *= 1.0 - 0.3 * slab(fy - floorH + 0.28, 0.05, aaY) * step(gf, y);
      wall *= 1.0 + 0.2 * slab(fy - floorH + 0.14, 0.09, aaY) * step(gf, y);
      // sills under the windows, and streaks where the rain runs off them
      float below = slab(w.x, half2.x + 0.08, aaU) * inWin;
      wall *= 1.0 + 0.35 * below * slab(w.y + half2.y + 0.05, 0.05, aaY);
      wall *= 1.0 - 0.22 * below * smoothstep(-half2.y - 0.9, -half2.y, w.y) * step(w.y, -half2.y - 0.1) * vnoise(vec2(u * 9.0, seed * 20.0));
    }
    float moon = max(dot(n, uMoonDir), 0.0);
    vec3 lightW = vec3(0.03, 0.038, 0.062) + vec3(0.08, 0.1, 0.16) * moon;
    // The kerb lamps light the lower floors in pools, one every 18 m along the street.
    float along = xFace ? p.z : p.x;
    float c0 = 72.0 * floor(along / 72.0 + 0.5);
    float dl = min(abs(along - c0), min(abs(along - c0 - 18.0), abs(along - c0 + 18.0)));
    float pool = 0.22 + 0.78 * exp(-dl * dl / 40.0);
    lightW += uLampColor * 0.36 * pool * smoothstep(15.0, 1.0, y) * (0.75 + 0.25 * vnoise(vec2(u * 0.07, seed * 3.0)));
    vec3 Lh;
    lightW += vec3(1.0, 0.97, 0.92) * headlight(p, n, Lh) * 28.0;
    vec3 wallLit = wall * lightW;

    // Far away the windows average into a glow instead of shimmering.
    float fw = max(fwidth(cell.x), fwidth(cell.y));
    float far = smoothstep(0.3, 0.85, fw);
    vec3 avgWin = mix(winDark, mix(warm, cool, 0.3) * 0.42, litFrac);
    // The opening's own sides, the frame, then the glass.
    vec3 reveal = wallLit * (wi.y > half2.y ? 0.25 : 0.55);
    vec3 frame = (glass ? vec3(0.05, 0.055, 0.065) : mix(vec3(0.5, 0.48, 0.45), vec3(0.16, 0.11, 0.08), step(0.5, fract(seed * 31.0)))) * (lightW + 0.03);
    vec3 c = mix(wallLit, mix(reveal, mix(frame, win, pane), opening), aperture);
    c = mix(c, mix(wallLit, avgWin, wx * wy * inWin), far);

    if (y < gf) {
      // street level: shopfronts, shutters, signs
      float bay = floor(u / 6.0);
      float shop = hash13(vec3(bay, faceId, seed * 3.0));
      vec2 sf = vec2(fract(u / 6.0), y / gf);
      vec2 sm = vec2((sf.x - 0.5) * 6.0, y);
      vec2 si = sm - slope * 0.18;
      float front = slab(sm.x, 2.64, aaU) * slab(sm.y - 1.61, 1.43, aaY);
      float glassS = slab(si.x, 2.56, aaU) * slab(si.y - 1.61, 1.35, aaY);
      // Frames between the panes, and a door in one of them.
      float bar = max(slab(abs(si.x) - 0.86, 0.04, aaU), slab(si.y - 2.45, 0.035, aaY));
      vec3 lightS = shop < 0.7 ? warm : vec3(0.85, 0.9, 1.0);
      float power = 0.45 + 0.4 * shop;
      // Inside: a back wall with shelves of goods, a counter, light from the ceiling.
      vec2 b2 = sm - slope * 2.4;
      float near = smoothstep(0.06, 0.02, max(aaU, aaY));
      float shelf = slab(fract(b2.y / 0.5) - 0.06, 0.06, aaY * 2.0) * step(0.7, b2.y) * step(b2.y, 2.5);
      vec2 item = vec2(floor(b2.x / 0.24), floor(b2.y / 0.5));
      float ih = hash13(vec3(item, shop * 31.0));
      vec3 goods = 0.35 + 0.65 * vec3(hash13(vec3(item, 1.0)), hash13(vec3(item, 2.0)), hash13(vec3(item, 3.0)));
      float isItem = step(fract(b2.y / 0.5), 0.35 + 0.5 * ih) * slab((fract(b2.x / 0.24) - 0.5) * 0.24, 0.09, aaU * 2.0) * step(0.7, b2.y) * step(b2.y, 2.5);
      vec3 back = lightS * power * (0.45 + 0.4 * smoothstep(0.0, 3.0, b2.y));
      back = mix(back, back * mix(vec3(0.62), goods, near), isItem * 0.75);
      back *= 1.0 - 0.45 * shelf * near;
      back = mix(back, lightS * vec3(0.28, 0.2, 0.15) * power, step(b2.y, 0.55));
      back += lightS * 0.7 * power * smoothstep(0.35, 0.0, abs(b2.y - 3.0));
      vec3 shopLit = mix(vec3(0.05, 0.045, 0.04), back, glassS * (1.0 - bar));
      vec3 shutter = vec3(0.24) * (0.8 + 0.25 * sin(y * 52.0) * smoothstep(0.05, 0.01, aaY)) * lightW * 1.4;
      c = mix(wallLit, shop < 0.78 ? shopLit : shutter, front);
      // The sign: a light box with a word from the portfolio on it.
      vec2 sg = vec2((sf.x - 0.1) / 0.8, (sf.y - 0.72) / 0.18);
      float sign = slab(sm.x, 2.4, aaU) * slab(y - gf * 0.81, gf * 0.09, aaY) * step(0.3, shop);
      float pick = floor(fract(shop * 53.7 + seed * 11.0) * ${SIGN_COLS * SIGN_ROWS}.0);
      vec2 cellS = vec2(mod(pick, ${SIGN_COLS}.0), floor(pick / ${SIGN_COLS}.0));
      vec2 su = xFace == (n.x + n.z > 0.0) ? vec2(1.0 - sg.x, sg.y) : sg;
      vec2 atlas = vec2((cellS.x + clamp(su.x, 0.01, 0.99)) / ${SIGN_COLS}.0, 1.0 - (cellS.y + 1.0 - clamp(su.y, 0.02, 0.98)) / ${SIGN_ROWS}.0);
      vec2 perM = vec2(1.0 / (4.8 * ${SIGN_COLS}.0), 1.0 / (0.828 * ${SIGN_ROWS}.0));
      float word = textureGrad(uSigns, atlas, vec2(dFdx(u), dFdx(y)) * perM, vec2(dFdy(u), dFdy(y)) * perM).r;
      vec3 signCol = mix(vAccent * 0.3 + 0.012, mix(vec3(1.0, 0.98, 0.94), vAccent, 0.12) * 1.15, word);
      signCol += vAccent * 0.25 * slab(abs(sg.y - 0.5) - 0.47, 0.03, aaY / 0.828);
      c = mix(c, signCol, sign * (1.0 - far));
      // its light on the wall round it
      c += vAccent * 0.05 * exp(-abs(y - gf * 0.81) * 2.2) * step(0.3, shop) * (1.0 - sign);
    }
    if (tower) {
      float strip = max(band(u, 0.35, 0.2, 0.06), band(u, faceW - 0.35, 0.2, 0.06));
      c += vAccent * strip * 1.6;
      float crown = smoothstep(H - 7.0, H - 6.2, y) * (1.0 - smoothstep(H - 1.4, H - 0.8, y));
      c = mix(c, vAccent * 1.5, crown * 0.85);
      c += vAccent * 0.3 * band(fract(y / 36.0 - uTime * 0.06), 0.5, 0.012, 0.008);
    } else {
      c = mix(c, wallLit * 1.35, step(H - 0.6, y));
    }
    col = c;
  }
  gl_FragColor = vec4(fogged(col, p), 1.0);
  ${FINISH}
}
`

function Buildings({ buildings }: { buildings: Building[] }) {
  const mesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    geo.translate(0, 0.5, 0)
    const seeds = new Float32Array(buildings.length)
    const kinds = new Float32Array(buildings.length)
    buildings.forEach((b, i) => {
      seeds[i] = b.seed
      kinds[i] = b.tag?.startsWith('stop:') ? 1 : 0
    })
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1))
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kinds, 1))
    const mat = new THREE.ShaderMaterial({ vertexShader: bVertex, fragmentShader: bFragment, uniforms: { ...shared, uSigns: { value: signSheet() } } })
    const m = new THREE.InstancedMesh(geo, mat, buildings.length)
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    buildings.forEach((b, i) => {
      o.position.set(b.x, 0, b.z)
      o.scale.set(b.w, b.h, b.d)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(b.accent))
    })
    m.computeBoundingSphere()
    return m
  }, [buildings])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.ShaderMaterial).uniforms.uSigns.value.dispose()
      ;(mesh.material as THREE.Material).dispose()
      mesh.dispose()
    },
    [mesh],
  )
  return <primitive object={mesh} />
}

// ----------------------------------------------------------- aviation lights
const glowVertex = /* glsl */ `
attribute vec3 color;
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uPixel;
uniform float uBlink;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float blink = uBlink > 0.5 ? step(0.55, fract(uTime * 0.7 + aPhase)) : 1.0;
  // fade into the haze with distance
  vAlpha = blink * exp(mv.z * 0.0024);
  vColor = color;
  gl_PointSize = clamp(aSize * uPixel / -mv.z, 1.5, 64.0);
}
`
const glowFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = (exp(-r * r * 5.0) * 0.85 + exp(-r * r * 40.0)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * a, a);
}
`

/** Additive glow sprites: lamp heads, signals, aviation lights. */
export function makeGlow(count: number, blink = false) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count), 1))
  geo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(count), 1))
  const mat = new THREE.ShaderMaterial({
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    uniforms: { uTime: shared.uTime, uPixel: { value: 600 }, uBlink: { value: blink ? 1 : 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  return pts
}

function AviationLights({ buildings }: { buildings: Building[] }) {
  const pts = useMemo(() => {
    const tall = buildings.filter((b) => b.h > 55)
    const p = makeGlow(tall.length * 2, true)
    const pos = p.geometry.attributes.position as THREE.BufferAttribute
    const colr = p.geometry.attributes.color as THREE.BufferAttribute
    const size = p.geometry.attributes.aSize as THREE.BufferAttribute
    const phase = p.geometry.attributes.aPhase as THREE.BufferAttribute
    tall.forEach((b, i) => {
      for (let k = 0; k < 2; k++) {
        const s = k === 0 ? 1 : -1
        const j = i * 2 + k
        pos.setXYZ(j, b.x + (s * b.w) / 2.2, b.h + 0.6, b.z + (s * b.d) / 2.2)
        colr.setXYZ(j, 1, 0.08, 0.06)
        size.setX(j, 2.4)
        phase.setX(j, (i * 0.37) % 1)
      }
    })
    return p
  }, [buildings])
  usePixelScale(pts.material as THREE.ShaderMaterial)
  useEffect(() => () => disposePoints(pts), [pts])
  return <primitive object={pts} />
}

export function disposePoints(p: THREE.Points) {
  p.geometry.dispose()
  ;(p.material as THREE.Material).dispose()
}

/** Keep point sprites the same world size across screen sizes and pixel ratios. */
export function usePixelScale(mat: THREE.ShaderMaterial) {
  useFrame(({ size, viewport, camera }) => {
    const cam = camera as THREE.PerspectiveCamera
    const h = size.height * viewport.dpr
    mat.uniforms.uPixel.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2))
  })
}

// ------------------------------------------------------------- tower extras
function signTexture(stop: Stop, index: number) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 320
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  drawSign(c, stop, index)
  // Draw again once the display fonts have loaded.
  document.fonts?.ready
    .then(() => Promise.all([document.fonts.load('700 66px "Unbounded Variable"'), document.fonts.load('500 30px "Inter Variable"')]))
    .then(() => {
      drawSign(c, stop, index)
      tex.needsUpdate = true
    })
    .catch(() => undefined)
  return tex
}

function drawSign(c: HTMLCanvasElement, stop: Stop, index: number) {
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 320)
  ctx.fillStyle = 'rgba(5, 7, 14, 0.92)'
  ctx.fillRect(0, 0, 1024, 320)
  ctx.strokeStyle = stop.color
  ctx.lineWidth = 6
  ctx.strokeRect(10, 10, 1004, 300)
  ctx.fillStyle = stop.color
  ctx.font = '700 120px "Unbounded Variable", "Unbounded", system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(index + 1).padStart(2, '0'), 44, 162)
  ctx.fillStyle = '#eef1f8'
  let size = 66
  ctx.font = `700 ${size}px "Unbounded Variable", "Unbounded", system-ui, sans-serif`
  while (ctx.measureText(stop.title).width > 680 && size > 30) {
    size -= 3
    ctx.font = `700 ${size}px "Unbounded Variable", "Unbounded", system-ui, sans-serif`
  }
  ctx.fillText(stop.title, 300, 128)
  ctx.fillStyle = '#c3c9d8'
  ctx.font = '500 30px "Inter Variable", "Inter", system-ui, sans-serif'
  const words = stop.subtitle.split(' ')
  let line = ''
  let y = 200
  for (const w of words) {
    const t = line ? `${line} ${w}` : w
    if (ctx.measureText(t).width > 680) {
      ctx.fillText(line, 300, y)
      line = w
      y += 38
      if (y > 250) break
    } else line = t
  }
  if (y <= 250) ctx.fillText(line, 300, y)
}

const beamVertex = /* glsl */ `
varying float vH;
void main() {
  vH = uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const beamFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
varying float vH;
void main() {
  float a = (1.0 - vH) * (1.0 - vH) * uStrength;
  gl_FragColor = vec4(uColor * a, a);
}
`

function Towers({ stops, nextRef }: { stops: Stop[]; nextRef: { current: string | null } }) {
  const items = useMemo(
    () =>
      stops.map((s, i) => {
        const t = s.tower
        const tex = signTexture(s, i)
        const sign = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true })
        const beam = new THREE.ShaderMaterial({
          vertexShader: beamVertex,
          fragmentShader: beamFragment,
          uniforms: { uColor: { value: new THREE.Color(s.color) }, uStrength: { value: 0.1 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
        const pillar = beam.clone()
        pillar.uniforms = { uColor: { value: new THREE.Color(s.color) }, uStrength: { value: 0.5 } }
        const ry = Math.atan2(s.face.x, s.face.z)
        const half = s.face.x !== 0 ? t.w / 2 : t.d / 2
        return { s, tex, sign, beam, pillar, ry, signPos: [t.x + s.face.x * (half + 0.4), 15, t.z + s.face.z * (half + 0.4)] as [number, number, number] }
      }),
    [stops],
  )
  const beamGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(9, 0.7, 340, 20, 1, true)
    g.translate(0, 170, 0)
    return g
  }, [])
  const pillarGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(2.7, 2.7, 4.5, 32, 1, true)
    g.translate(0, 2.25, 0)
    return g
  }, [])
  const beams = useRef<(THREE.Mesh | null)[]>([])
  const pillars = useRef<(THREE.Mesh | null)[]>([])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    items.forEach((it, i) => {
      // The marker fades as the camera rides into it, so it never fills the view.
      const d = Math.hypot(camera.position.x - it.s.point.x, camera.position.z - it.s.point.z)
      const k = Math.min(1, Math.max(0, (d - 4) / 10))
      const fade = k * k * (3 - 2 * k)
      const next = nextRef.current === it.s.id
      const visited = visitedIds.has(it.s.id)
      const b = beams.current[i]
      if (b) {
        b.rotation.z = Math.sin(t * 0.25 + i) * 0.16
        b.rotation.x = Math.cos(t * 0.21 + i * 1.7) * 0.16
        ;(b.material as THREE.ShaderMaterial).uniforms.uStrength.value = visited ? 0.0 : next ? 0.2 : 0.06
        b.visible = !visited
      }
      const p = pillars.current[i]
      if (p) {
        ;(p.material as THREE.ShaderMaterial).uniforms.uStrength.value = (visited ? 0.08 : next ? 0.55 + 0.2 * Math.sin(t * 4) : 0.3) * fade
      }
    })
  })

  useEffect(
    () => () => {
      items.forEach((it) => {
        it.tex.dispose()
        it.sign.dispose()
        it.beam.dispose()
        it.pillar.dispose()
      })
      beamGeo.dispose()
      pillarGeo.dispose()
    },
    [items, beamGeo, pillarGeo],
  )

  return (
    <>
      {items.map((it, i) => (
        <group key={it.s.id}>
          <mesh position={it.signPos} rotation-y={it.ry} material={it.sign}>
            <planeGeometry args={[25, 7.8]} />
          </mesh>
          <mesh ref={(m) => void (beams.current[i] = m)} position={[it.s.tower.x, it.s.tower.h, it.s.tower.z]} geometry={beamGeo} material={it.beam} />
          <mesh ref={(m) => void (pillars.current[i] = m)} position={[it.s.point.x, 0.02, it.s.point.z]} geometry={pillarGeo} material={it.pillar} />
        </group>
      ))}
    </>
  )
}

/** Visited stops, mirrored here by the scene so the towers can dim theirs. */
export const visitedIds = new Set<string>()

// ---------------------------------------------------------------- billboards
function useBillboardTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 768
    c.height = 1024
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    const draw = (img?: HTMLImageElement) => {
      const ctx = c.getContext('2d')!
      const g = ctx.createLinearGradient(0, 0, 0, 1024)
      g.addColorStop(0, '#0b1230')
      g.addColorStop(0.55, '#1a1440')
      g.addColorStop(1, '#3a0f2a')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 768, 1024)
      // halo behind the portrait
      const h = ctx.createRadialGradient(384, 560, 40, 384, 560, 420)
      h.addColorStop(0, 'rgba(111, 211, 255, 0.35)')
      h.addColorStop(1, 'rgba(111, 211, 255, 0)')
      ctx.fillStyle = h
      ctx.fillRect(0, 0, 768, 1024)
      if (img) {
        const s = Math.min(720 / img.width, 820 / img.height)
        const w = img.width * s
        const hh = img.height * s
        ctx.drawImage(img, 384 - w / 2, 1024 - hh, w, hh)
      }
      const shade = ctx.createLinearGradient(0, 0, 0, 260)
      shade.addColorStop(0, 'rgba(5, 6, 14, 0.85)')
      shade.addColorStop(1, 'rgba(5, 6, 14, 0)')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, 768, 260)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#eef1f8'
      ctx.font = '800 78px "Unbounded Variable", "Unbounded", system-ui, sans-serif'
      ctx.fillText(portfolio.identity.nameLines[0].toUpperCase(), 384, 104)
      ctx.fillStyle = '#ff2d45'
      ctx.fillText(portfolio.identity.nameLines[1].toUpperCase(), 384, 190)
      ctx.fillStyle = '#c3c9d8'
      ctx.font = '600 30px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
      ctx.fillText(portfolio.identity.current.title.toUpperCase(), 384, 240)
      tex.needsUpdate = true
    }
    draw()
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      // Draw again once the display font is ready too.
      const fonts = document.fonts?.load ? document.fonts.load('800 78px "Unbounded Variable"').catch(() => undefined) : Promise.resolve()
      void fonts.then(() => draw(img))
    }
    img.src = '/portrait/pratik-color.webp'
    return tex
  }, [])
}

function Billboards({ boards }: { boards: Billboard[] }) {
  const tex = useBillboardTexture()
  const screen = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(0.92, 0.92, 0.92) }), [tex])
  const frame = useMemo(() => new THREE.MeshStandardMaterial({ color: '#15171c', metalness: 0.6, roughness: 0.5 }), [])
  const frameGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const add = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d)
      g.translate(x, y, z)
      parts.push(g.toNonIndexed())
      g.dispose()
    }
    add(19, 25, 0.5, 0, 0, -0.3)
    add(0.6, 3, 0.6, -6, -13.5, -0.6)
    add(0.6, 3, 0.6, 6, -13.5, -0.6)
    add(14, 0.5, 0.5, 0, -12.8, -0.6)
    const g = mergeGeometries(parts, false)!
    parts.forEach((p) => p.dispose())
    return g
  }, [])
  useEffect(
    () => () => {
      tex.dispose()
      screen.dispose()
      frame.dispose()
      frameGeo.dispose()
    },
    [tex, screen, frame, frameGeo],
  )
  return (
    <>
      {boards.map((b, i) => (
        <group key={i} position={[b.x, b.y, b.z]} rotation-y={b.ry}>
          <mesh geometry={frameGeo} material={frame} />
          <mesh material={screen}>
            <planeGeometry args={[b.w, b.h]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

// --------------------------------------------------------------------- stupa
function Stupa({ x, z }: { x: number; z: number }) {
  const kit = useMemo(() => {
    const white = new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.8, emissive: new THREE.Color('#4a3418'), emissiveIntensity: 0.55 })
    const gold = new THREE.MeshStandardMaterial({ color: '#d9a43e', metalness: 1, roughness: 0.3, emissive: new THREE.Color('#5a3a08'), emissiveIntensity: 0.5 })
    const base: THREE.BufferGeometry[] = []
    const steps = [
      [11.5, 0.9],
      [9.8, 0.8],
      [8.4, 0.7],
    ]
    let y = 0.15
    for (const [w, h] of steps) {
      const g = new THREE.BoxGeometry(w, h, w)
      g.translate(0, y + h / 2, 0)
      base.push(g.toNonIndexed())
      g.dispose()
      y += h
    }
    const dome = new THREE.SphereGeometry(3.9, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2)
    dome.scale(1, 0.9, 1)
    dome.translate(0, y, 0)
    base.push(dome.toNonIndexed())
    dome.dispose()
    const top = y + 3.9 * 0.9
    const goldParts: THREE.BufferGeometry[] = []
    const harmika = new THREE.BoxGeometry(1.7, 1.2, 1.7)
    harmika.translate(0, top + 0.5, 0)
    goldParts.push(harmika.toNonIndexed())
    harmika.dispose()
    // thirteen tiers tapering to the parasol and finial
    let yy = top + 1.1
    for (let i = 0; i < 13; i++) {
      const r = 0.85 - i * 0.05
      const g = new THREE.CylinderGeometry(r * 0.92, r, 0.36, 20)
      g.translate(0, yy + 0.18, 0)
      goldParts.push(g.toNonIndexed())
      g.dispose()
      yy += 0.38
    }
    const parasol = new THREE.ConeGeometry(0.75, 0.5, 20)
    parasol.translate(0, yy + 0.25, 0)
    goldParts.push(parasol.toNonIndexed())
    parasol.dispose()
    const finial = new THREE.SphereGeometry(0.22, 12, 8)
    finial.translate(0, yy + 0.75, 0)
    goldParts.push(finial.toNonIndexed())
    finial.dispose()
    const peak = new THREE.Vector3(0, yy + 0.5, 0)

    // Prayer flags strung from the spire to the plaza's four corners.
    const flagGeo = new THREE.PlaneGeometry(0.55, 0.42)
    flagGeo.translate(0, -0.21, 0)
    const colors = ['#1f55d6', '#dcdcd6', '#d3141f', '#128a3c', '#f0b400']
    const strings: [THREE.Vector3, THREE.Vector3][] = [
      [peak, new THREE.Vector3(20, 3, 20)],
      [peak, new THREE.Vector3(-20, 3, 20)],
      [peak, new THREE.Vector3(20, 3, -20)],
      [peak, new THREE.Vector3(-20, 3, -20)],
      [new THREE.Vector3(0, top + 2.5, 0), new THREE.Vector3(21, 2.5, 0)],
      [new THREE.Vector3(0, top + 2.5, 0), new THREE.Vector3(-21, 2.5, 0)],
      [new THREE.Vector3(0, top + 2.5, 0), new THREE.Vector3(0, 2.5, 21)],
      [new THREE.Vector3(0, top + 2.5, 0), new THREE.Vector3(0, 2.5, -21)],
    ]
    // Lit from both sides, so the five colours stay true at night.
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.3 })
    flagMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.42;')
    }
    const per = 34
    const flags = new THREE.InstancedMesh(
      flagGeo,
      flagMat,
      strings.length * per,
    )
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    let k = 0
    for (const [a, b] of strings) {
      for (let i = 0; i < per; i++) {
        const t = (i + 0.5) / per
        const p = a.clone().lerp(b, t)
        p.y -= Math.sin(t * Math.PI) * 1.6 // sag
        o.position.copy(p)
        o.lookAt(p.x + (b.z - a.z), p.y, p.z - (b.x - a.x))
        o.updateMatrix()
        flags.setMatrixAt(k, o.matrix)
        flags.setColorAt(k, c.set(colors[i % colors.length]))
        k++
      }
    }
    flags.computeBoundingSphere()
    const cordPts = strings.flatMap(([a, b]) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 24; i++) {
        const t = i / 24
        const p = a.clone().lerp(b, t)
        p.y -= Math.sin(t * Math.PI) * 1.6
        pts.push(p)
      }
      return pts.slice(0, -1).flatMap((p, i) => [p, pts[i + 1]])
    })
    const cords = new THREE.BufferGeometry().setFromPoints(cordPts)
    return {
      white,
      gold,
      base: mergeGeometries(base, false)!,
      spire: mergeGeometries(goldParts, false)!,
      flags,
      cords,
      cordMat: new THREE.LineBasicMaterial({ color: '#6b6250' }),
      dispose: [...base, ...goldParts],
    }
  }, [])
  useEffect(
    () => () => {
      kit.dispose.forEach((g) => g.dispose())
      kit.base.dispose()
      kit.spire.dispose()
      kit.white.dispose()
      kit.gold.dispose()
      kit.flags.geometry.dispose()
      ;(kit.flags.material as THREE.Material).dispose()
      kit.flags.dispose()
      kit.cords.dispose()
      kit.cordMat.dispose()
    },
    [kit],
  )
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={kit.base} material={kit.white} />
      <mesh geometry={kit.spire} material={kit.gold} />
      <primitive object={kit.flags} />
      <lineSegments geometry={kit.cords} material={kit.cordMat} />
    </group>
  )
}

export function City({ world, nextRef }: { world: World; nextRef: { current: string | null } }) {
  return (
    <>
      <Buildings buildings={world.buildings} />
      <AviationLights buildings={world.buildings} />
      <Towers stops={world.stops} nextRef={nextRef} />
      <Billboards boards={world.billboards} />
      <Stupa x={world.plaza.x} z={world.plaza.z} />
    </>
  )
}
