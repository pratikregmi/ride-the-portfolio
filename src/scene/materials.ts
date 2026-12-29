import * as THREE from 'three'

/** Night palette shared by every scene. */
export const FOG_COLOR = new THREE.Color('#070912')
export const FOG_DENSITY = 0.0042

const fogChunk = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  vec3 applyFog(vec3 col, float depth) {
    float f = 1.0 - exp(-uFogDensity * uFogDensity * depth * depth);
    return mix(col, uFogColor, clamp(f, 0.0, 1.0));
  }
`

const hashChunk = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
`

export function fogUniforms(density = FOG_DENSITY) {
  return {
    uFogColor: { value: FOG_COLOR.clone() },
    uFogDensity: { value: density },
  }
}

/**
 * The hand-written materials here give the colour seen on screen. A scene drawn
 * in HDR (post.ts) needs light instead, and lamps brighter than white for the glow.
 */
export function toLight<M extends THREE.ShaderMaterial>(m: M, gain = 1, curve = 2.2): M {
  const end = m.fragmentShader.lastIndexOf('}')
  m.fragmentShader = `${m.fragmentShader.slice(0, end)}
    gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(${curve.toFixed(2)})) * ${gain.toFixed(3)};
  }`
  return m
}

/**
 * Instanced buildings with procedural windows. The geometry is a unit box with
 * its base at y=0, scaled per instance. Per-instance attributes:
 * aSeed (float) and aAccent (vec3).
 */
export function createBuildingMaterial(density = FOG_DENSITY) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms(density), uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute vec3 aAccent;
      varying vec3 vLocal;
      varying vec3 vNormalW;
      varying float vSeed;
      varying vec3 vAccent;
      varying float vHeight;
      varying float vDepth;
      varying vec2 vSize;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        vec3 origin = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        vLocal = world.xyz - origin;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vHeight = length(instanceMatrix[1].xyz);
        vSeed = aSeed;
        vAccent = aAccent;
        vec4 mv = viewMatrix * world;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vLocal;
      varying vec3 vNormalW;
      varying float vSeed;
      varying vec3 vAccent;
      varying float vHeight;
      varying float vDepth;
      varying vec2 vSize;
      ${fogChunk}
      ${hashChunk}
      void main() {
        // Quantise everything that feeds the hash: interpolation noise would
        // otherwise turn into per-pixel static.
        vec3 nq = floor(normalize(vNormalW) + 0.5);
        float seed = floor(vSeed * 997.0 + 0.5);
        float far = smoothstep(90.0, 260.0, vDepth);
        vec3 col;
        if (nq.y > 0.5) {
          // Roof: dark, with a thin accent rim along the parapet.
          col = vec3(0.03, 0.034, 0.05) + vAccent * 0.02;
          float de = min(vSize.x * 0.5 - abs(vLocal.x), vSize.y * 0.5 - abs(vLocal.z));
          col += vAccent * smoothstep(0.45, 0.0, de) * 0.45 * (1.0 - far);
        } else {
          bool xFace = abs(nq.x) > 0.5;
          float shade = 0.6 + 0.4 * max(dot(nq, normalize(vec3(-0.4, 0.3, 0.8))), 0.0);
          col = vec3(0.026, 0.032, 0.052) * shade;
          col += vec3(0.012, 0.016, 0.034) * clamp(vLocal.y / max(vHeight, 1.0), 0.0, 1.0);
          float hc = xFace ? vLocal.z : vLocal.x;
          float halfW = (xFace ? vSize.y : vSize.x) * 0.5;
          vec2 uv = vec2(hc, vLocal.y);
          vec2 cell = vec2(1.7, 2.4);
          vec2 g = uv / cell;
          vec2 id = floor(g);
          vec2 f = fract(g);
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.78);
          float faceSeed = seed * 0.731 + nq.x * 13.0 + nq.z * 7.0;
          float h = hash21(id + faceSeed);
          float lit = step(0.6 - 0.12 * vSeed, h);
          vec3 warm = vec3(1.0, 0.74, 0.46);
          vec3 cool = vec3(0.56, 0.74, 1.0);
          vec3 wc = mix(warm, cool, step(0.55, hash21(id * 1.31 + faceSeed)));
          wc = mix(wc, vAccent, step(0.93, hash21(id * 2.7 + faceSeed)));
          float flicker = 0.88 + 0.12 * sin(uTime * (1.0 + hash21(id + 7.0) * 3.0) + h * 40.0);
          float inside = step(1.0, halfW - abs(hc)) * step(2.6, vLocal.y) * step(vLocal.y, vHeight - 1.4);
          float bright = 0.55 + 0.45 * hash21(id + faceSeed + 3.1);
          vec3 lights = win * inside * (lit * wc * bright * flicker + (1.0 - lit) * vec3(0.02, 0.024, 0.042));
          vec3 avg = mix(warm, cool, 0.5) * 0.15 * (0.55 + vSeed);
          col += mix(lights, avg, far);
          // Corner edges and floor lines give the facade some structure.
          float edge = smoothstep(0.35, 0.0, halfW - abs(hc));
          float dy = abs(fract(vLocal.y / 2.4 + 0.5) - 0.5) * 2.4;
          float floors = 1.0 - smoothstep(0.02, 0.07, dy);
          col += (edge * vec3(0.07, 0.08, 0.13) + floors * vec3(0.018, 0.02, 0.032)) * (1.0 - far);
          float band = smoothstep(0.35, 0.0, abs(vLocal.y - (vHeight - 0.7)));
          col += vAccent * band * 0.9;
          col += vec3(0.25, 0.18, 0.32) * smoothstep(3.0, 0.0, vLocal.y) * 0.25;
        }
        gl_FragColor = vec4(applyFog(col, vDepth), 1.0);
      }
    `,
  })
}

/** Asphalt, sidewalks and lane markings. Streets centred on multiples of `pitch`. */
export function createGroundMaterial(pitch: number, street: number, density = FOG_DENSITY) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms(density), uPitch: { value: pitch }, uStreet: { value: street } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying float vDepth;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vec4 mv = viewMatrix * world;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPitch;
      uniform float uStreet;
      varying vec3 vWorld;
      varying float vDepth;
      ${fogChunk}
      void main() {
        vec2 p = vWorld.xz;
        vec2 d = abs(fract(p / uPitch + 0.5) - 0.5) * uPitch; // distance to street centre lines
        float hw = uStreet * 0.5;
        float roadX = step(d.y, hw); // street running along x
        float roadZ = step(d.x, hw);
        float road = max(roadX, roadZ);
        vec3 col = mix(vec3(0.045, 0.05, 0.07), vec3(0.018, 0.02, 0.028), road);
        float curb = (1.0 - road) * (smoothstep(hw + 1.4, hw + 0.9, min(d.x, d.y)));
        col += curb * vec3(0.05, 0.055, 0.08);
        float inter = roadX * roadZ;
        float dashX = roadX * (1.0 - roadZ) * step(d.y, 0.12) * step(0.5, fract(p.x / 4.0));
        float dashZ = roadZ * (1.0 - roadX) * step(d.x, 0.12) * step(0.5, fract(p.y / 4.0));
        col += (dashX + dashZ) * vec3(0.5, 0.42, 0.25);
        // Warm pools of street light at intersections.
        float pool = inter * smoothstep(hw, 0.0, length(d));
        col += pool * vec3(0.18, 0.12, 0.08);
        float fade = smoothstep(80.0, 320.0, vDepth);
        col = mix(col, vec3(0.02, 0.022, 0.035), fade * 0.6);
        gl_FragColor = vec4(applyFog(col, vDepth), 1.0);
      }
    `,
  })
}

/**
 * Moving head and tail lights. Per-instance aLane = (axis, lineCoord, dir, speed)
 * and aOffset. Geometry is a small box.
 */
export function createTrafficMaterial(extent: number, density = FOG_DENSITY) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms(density), uTime: { value: 0 }, uExtent: { value: extent } },
    vertexShader: /* glsl */ `
      attribute vec4 aLane;
      attribute float aOffset;
      uniform float uTime;
      uniform float uExtent;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        float along = mod(aOffset + uTime * aLane.w, uExtent) - uExtent * 0.5;
        along *= aLane.z;
        vec3 local = position;
        vec3 world;
        if (aLane.x < 0.5) {
          world = vec3(along + local.z, 0.35 + local.y, aLane.y + local.x);
        } else {
          world = vec3(aLane.y + local.x, 0.35 + local.y, along + local.z);
        }
        vColor = aLane.z > 0.0 ? vec3(1.0, 0.12, 0.16) * 1.6 : vec3(1.0, 0.86, 0.62) * 1.5;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vDepth;
      ${fogChunk}
      void main() {
        gl_FragColor = vec4(applyFog(vColor, vDepth * 0.7), 1.0);
      }
    `,
  })
}

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 top = vec3(0.012, 0.016, 0.04);
        vec3 horizon = vec3(0.05, 0.06, 0.13);
        vec3 col = mix(horizon, top, smoothstep(-0.02, 0.45, y));
        // City glow: red on one side of the horizon, blue on the other.
        float az = atan(vDir.z, vDir.x);
        float band = exp(-pow(max(y, 0.0) * 9.0, 1.4)) * step(-0.05, y);
        vec3 glow = mix(vec3(0.42, 0.05, 0.1), vec3(0.08, 0.16, 0.5), 0.5 + 0.5 * sin(az * 1.0 + 0.6));
        col += glow * band * 0.55;
        col = mix(col, vec3(0.03, 0.035, 0.06), smoothstep(0.0, -0.2, y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/** Fresnel + scanline hologram, used for the About profile and skill planets. */
export function createHoloMaterial(color = '#6fd3ff') {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vec4 mv = viewMatrix * world;
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vWorld;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.0);
        float scan = 0.55 + 0.45 * sin(vWorld.y * 38.0 - uTime * 6.0);
        float sweep = smoothstep(0.08, 0.0, abs(fract(vWorld.y * 0.18 - uTime * 0.25) - 0.5));
        float flicker = 0.92 + 0.08 * sin(uTime * 23.0) * sin(uTime * 7.0);
        float a = (0.12 + fres * 0.9) * scan * flicker + sweep * 0.35;
        gl_FragColor = vec4(uColor * a * uOpacity, 1.0);
      }
    `,
  })
}

/** Blinking aviation lights. Per-instance aPhase. */
export function createBeaconMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying float vOn;
      uniform float uTime;
      void main() {
        vOn = smoothstep(0.75, 1.0, sin(uTime * 2.2 + aPhase * 6.283));
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vOn;
      void main() {
        gl_FragColor = vec4(vec3(1.0, 0.12, 0.15) * (0.25 + vOn * 2.0), 1.0);
      }
    `,
  })
}
