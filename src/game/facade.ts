/**
 * The buildings of Web Explorer. They are seen from a metre away while climbing
 * and from the street, so they have rooms behind the glass, brick and concrete,
 * lit shops on the ground floor and roofs with gravel and a parapet.
 * Uses the same instance attributes as `createBuildingMaterial`.
 */
import * as THREE from 'three'

export function createFacadeMaterial(density = 0.0068) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFog: { value: new THREE.Color('#070912') }, uDensity: { value: density } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute vec3 aAccent;
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vSeed;
      varying vec3 vAccent;
      varying vec3 vSize;
      varying float vDepth;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vLocal = world.xyz - instanceMatrix[3].xyz;
        vNormalW = normal;
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vSeed = aSeed;
        vAccent = aAccent;
        vec4 mv = viewMatrix * world;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFog;
      uniform float uDensity;
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vSeed;
      varying vec3 vAccent;
      varying vec3 vSize;
      varying float vDepth;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float inside(vec2 p, vec2 half_, float aa) { vec2 d = (half_ - abs(p)) / aa + 0.5; return clamp(min(d.x, d.y), 0.0, 1.0); }
      const float SHOP = 3.6;

      /** A room behind the glass: which wall the eye reaches, and how it is lit. */
      vec3 room(vec2 at, vec2 size, float deep, vec3 ray, float id, vec3 lightAt, out float far) {
        // at: 0..size on the opening. ray.z points into the building.
        vec3 inv = 1.0 / max(abs(ray), 1e-3);
        vec2 to = (step(0.0, ray.xy) * size - at) * sign(ray.xy) * inv.xy;
        float tz = deep * inv.z;
        float t = min(tz, min(to.x, to.y));
        vec3 hit = vec3(at, 0.0) + ray * t;
        far = t;
        vec3 wall = mix(vec3(0.62, 0.52, 0.4), vec3(0.48, 0.54, 0.6), step(0.5, fract(id * 7.13)));
        vec3 c = wall;
        if (t == tz) {
          // Something against the back wall: a shelf or a picture.
          vec2 b = hit.xy / size;
          float shelf = step(abs(b.x - 0.3 - 0.4 * fract(id * 3.7)), 0.2) * step(b.y, 0.35 + 0.35 * fract(id * 5.1));
          c = mix(c, vec3(0.16, 0.11, 0.08), shelf);
        } else if (t == to.y) c = ray.y > 0.0 ? wall * 1.25 : vec3(0.2, 0.14, 0.1);
        else c *= 0.8;
        vec3 l = lightAt - hit;
        return c * (0.25 + 1.6 / (1.0 + dot(l, l) * 0.55));
      }

      void main() {
        vec3 nq = floor(normalize(vNormalW) + 0.5);
        float seed = floor(vSeed * 997.0 + 0.5);
        float far = smoothstep(70.0, 220.0, vDepth);
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 col;
        if (nq.y > 0.5) {
          float grit = noise(vWorld.xz * 14.0) * 0.5 + noise(vWorld.xz * 2.3) * 0.5;
          vec3 base = vec3(0.075, 0.077, 0.085) * (0.6 + 0.7 * grit);
          float puddle = smoothstep(0.6, 0.72, noise(vWorld.xz * 0.45 + seed));
          float de = min(vSize.x * 0.5 - abs(vLocal.x), vSize.z * 0.5 - abs(vLocal.z));
          float edge = smoothstep(0.45, 0.4, de);
          base = mix(base, vec3(0.16, 0.16, 0.165), edge);
          base *= 1.0 - 0.6 * smoothstep(0.75, 0.4, de) * (1.0 - edge);
          col = base * (vec3(0.17, 0.2, 0.33) + vAccent * 0.55 * exp(-de * 0.8));
          col = mix(col, vec3(0.018, 0.022, 0.045), puddle * (1.0 - edge) * 0.6);
          col += vAccent * smoothstep(0.1, 0.02, de) * 1.5 * (1.0 - far * 0.6);
        } else {
          bool xFace = abs(nq.x) > 0.5;
          // Along the wall to the right as seen from outside, and up.
          vec3 right = vec3(nq.z, 0.0, -nq.x);
          float hc = dot(vLocal, right);
          float halfW = (xFace ? vSize.z : vSize.x) * 0.5;
          float y = vLocal.y;
          vec3 ray = -vec3(dot(toEye, right), toEye.y, dot(toEye, nq));
          ray.z = max(-ray.z, 0.04);
          float faceSeed = seed * 0.731 + nq.x * 13.0 + nq.z * 7.0;
          float aa = max(fwidth(hc), fwidth(y)) + 1e-4;

          // Walls: brick, plaster or concrete panels, a different tone for each building.
          float kind = fract(vSeed * 13.7);
          vec3 wall = kind < 0.36 ? vec3(0.2, 0.082, 0.055) : kind < 0.7 ? vec3(0.2, 0.18, 0.15) : vec3(0.13, 0.14, 0.155);
          float near = 1.0 - smoothstep(12.0, 45.0, vDepth);
          float stain = noise(vec2(hc * 0.7, y * 0.16) + faceSeed) * 0.55 + noise(vec2(hc * 5.0, y * 5.0)) * 0.25 + 0.35;
          if (kind < 0.36) {
            vec2 b = vec2(hc / 0.24, y / 0.085);
            b.x += 0.5 * mod(floor(b.y), 2.0);
            vec2 e = abs(fract(b) - 0.5);
            float mortar = max(smoothstep(0.44, 0.49, e.x), smoothstep(0.36, 0.46, e.y));
            wall *= mix(1.0, mix(0.75 + 0.5 * hash(floor(b)), 1.5, mortar * 0.5), near);
          }
          wall *= stain;

          // Light on the wall: the sky, and the street lamps near the ground.
          vec3 light = vec3(0.13, 0.15, 0.27) * (0.75 + 0.25 * dot(nq, normalize(vec3(-0.4, 0.0, 0.8))));
          float along = (xFace ? vWorld.z : vWorld.x);
          float pool = 0.6 + 0.4 * cos((along - 15.0) * 6.2832 / 30.0);
          light += vec3(1.0, 0.68, 0.36) * 0.62 * exp(-max(y - 1.5, 0.0) * 0.2) * smoothstep(-1.0, 2.0, y) * pool;
          light += vAccent * 0.55 * exp(-(vSize.y - y) * 0.6);
          col = wall * light;

          float floors = floor((vSize.y - 1.1 - SHOP) / 2.6);
          float FLOOR = (vSize.y - 1.1 - SHOP) / max(floors, 1.0);
          float bays = max(1.0, floor(halfW * 2.0 / 2.1));
          float bw = halfW * 2.0 / bays;
          float bx = (hc + halfW) / bw;
          float bay = min(floor(bx), bays - 1.0);
          float fx = (bx - bay - 0.5) * bw;

          if (y > SHOP) {
            float fl = floor((y - SHOP) / FLOOR);
            float fy = y - SHOP - (fl + 0.5) * FLOOR;
            vec2 id = vec2(bay, fl);
            if (fl < floors) {
              vec2 half_ = vec2(bw * 0.5 - 0.42, 0.78);
              vec2 q = vec2(fx, fy);
              float frame = inside(q, half_ + 0.09, aa);
              float pane = inside(q, half_, aa);
              // A sill that catches light, and the shade under it.
              float sill = inside(q - vec2(0.0, -half_.y - 0.14), vec2(half_.x + 0.16, 0.06), aa);
              float under = inside(q - vec2(0.0, -half_.y - 0.34), vec2(half_.x + 0.14, 0.14), 0.12);
              col *= 1.0 - 0.45 * under * near;
              col = mix(col, vec3(0.2) * light, sill);
              col = mix(col, vec3(0.03) * light + 0.002, frame);
              float h = hash(id + faceSeed);
              float lit = step(0.6 - 0.12 * vSeed, h);
              vec3 warm = vec3(1.0, 0.66, 0.34);
              vec3 cool = vec3(0.6, 0.78, 1.0);
              vec3 tint = mix(warm, cool, step(0.68, hash(id * 1.31 + faceSeed)));
              tint = mix(tint, vAccent, step(0.95, hash(id * 2.7 + faceSeed)));
              float bright = 0.35 + 0.65 * hash(id + faceSeed + 3.1);
              vec3 view = vec3(0.3);
              if (vDepth < 60.0) {
                float t;
                vec3 look = room(q + half_, half_ * 2.0, 2.6, ray, h * 91.0, vec3(half_.x, half_.y * 2.0 - 0.25, 1.2), t);
                view = mix(look, vec3(0.42), smoothstep(35.0, 60.0, vDepth));
              } else view = vec3(0.42);
              // Curtains at the sides, or a blind part of the way down.
              float cloth = hash(id * 3.3 + faceSeed);
              float drop = cloth < 0.4 ? step(half_.x * (0.45 + 0.4 * cloth), abs(q.x)) : cloth > 0.75 ? step(half_.y * (1.2 - 1.9 * fract(cloth * 9.0)), q.y) : 0.0;
              view = mix(view, vec3(0.5, 0.45, 0.38) * (0.75 + 0.25 * sin(q.x * 38.0) * near), drop * 0.85);
              vec3 glow = view * tint * bright * 1.9 * lit;
              // Dark glass still shows the night behind you.
              float fres = 0.04 + 0.96 * pow(1.0 - max(dot(toEye, nq), 0.0), 5.0);
              vec3 mirror = mix(vec3(0.05, 0.055, 0.12), vec3(0.012, 0.016, 0.04), smoothstep(-0.1, 0.5, -toEye.y));
              vec3 glass = glow * (1.0 - fres) + mirror * (0.35 + 2.0 * fres);
              float bar = max(clamp((0.022 - abs(q.x)) / aa + 0.5, 0.0, 1.0), clamp((0.02 - abs(q.y - half_.y * 0.35)) / aa + 0.5, 0.0, 1.0));
              glass = mix(glass, vec3(0.008), bar * (1.0 - smoothstep(30.0, 80.0, vDepth)));
              glass *= 0.55 + 0.45 * smoothstep(0.0, 0.12, half_.y - q.y);
              vec3 avg = mix(vec3(1.0, 0.72, 0.42), cool, 0.35) * 0.055 * (0.5 + vSeed);
              col = mix(col, glass, pane);
              col = mix(col, avg + wall * light, far * 0.85);
            }
            // A ledge between floors.
            float ledge = clamp((0.05 - abs(y - SHOP - floor((y - SHOP) / FLOOR + 0.5) * FLOOR)) / aa + 0.5, 0.0, 1.0);
            col = mix(col, vec3(0.2) * light, ledge * 0.6 * (1.0 - far));
          } else {
            // The ground floor: shop windows, doors and shutters under a sign board.
            float n = max(1.0, floor(bays / 2.0));
            float sw = halfW * 2.0 / n;
            float sx = (hc + halfW) / sw;
            float shop = min(floor(sx), n - 1.0);
            float q = (sx - shop - 0.5) * sw;
            float h = hash(vec2(shop, 5.0) + faceSeed);
            float open = step(0.34, h);
            vec3 tone = h < 0.55 ? vec3(1.0, 0.8, 0.55) : h < 0.78 ? vec3(0.85, 0.95, 1.0) : mix(vAccent, vec3(1.0), 0.45);
            float hw = sw * 0.5 - 0.22;
            float base = 0.45;
            vec2 w = vec2(q, y - (base + 2.55) * 0.5);
            vec2 half_ = vec2(hw, (2.55 - base) * 0.5);
            float pane = inside(w, half_, aa);
            if (open > 0.5) {
              float t;
              vec3 view = room(w + half_, half_ * 2.0, 3.4, ray, h * 37.0, vec3(hw, 2.0, 1.4), t);
              // Goods on shelves behind the glass.
              vec2 g = vec2((w.x + ray.x / ray.z * 0.7) / 0.34, (w.y + ray.y / ray.z * 0.7) / 0.52);
              vec2 gf = fract(g) - vec2(0.5, 0.0);
              float gh = hash(floor(g) + h * 90.0);
              float item = step(abs(gf.x), 0.18 + 0.2 * gh) * step(gf.y, 0.25 + 0.5 * gh) * step(0.3, gh) * step(floor(g.y), 0.0);
              view = mix(view, mix(vec3(0.3, 0.07, 0.04), vec3(0.05, 0.12, 0.17), hash(floor(g) * 1.7 + h)) * (0.4 + gh), item * near);
              view *= 1.0 - 0.7 * near * step(gf.y, 0.05) * step(floor(g.y), 0.0) * step(abs(w.x), hw * 0.92);
              float door = step(abs(q - hw * 0.62), 0.5);
              vec3 glass = view * tone * 1.7;
              float fres = 0.04 + 0.96 * pow(1.0 - max(dot(toEye, nq), 0.0), 5.0);
              glass = mix(glass, vec3(0.06, 0.055, 0.09), fres);
              float bars = max(clamp((0.035 - abs(abs(q - hw * 0.62) - 0.52)) / aa + 0.5, 0.0, 1.0), clamp((0.025 - abs(q + hw * 0.3)) / aa + 0.5, 0.0, 1.0));
              glass = mix(glass, vec3(0.012), bars);
              col = mix(col, glass, max(pane, door * inside(vec2(q - hw * 0.62, y - 1.3), vec2(0.5, 1.24), aa)));
              // The light that spills on the wall round the window.
              col += wall * tone * 0.35 * (1.0 - pane) * step(y, 2.7);
              // Sign board.
              float board = inside(vec2(q, y - 3.05), vec2(hw, 0.3), aa);
              vec3 paint = mix(vAccent, vec3(0.02), 0.72);
              float marks = step(0.34, hash(vec2(floor(q / 0.16), h * 50.0))) * step(abs(fract(q / 0.16) - 0.5), 0.36) * step(abs(y - 3.05), 0.12) * step(abs(q), hw * 0.62);
              col = mix(col, paint * 0.5 + mix(vAccent, vec3(1.0), 0.6) * marks * 1.15, board);
            } else {
              // Closed: a steel shutter.
              float rib = 0.6 + 0.4 * sin(y * 62.0) * near;
              vec3 steel = mix(vec3(0.1, 0.12, 0.14), vAccent * 0.18, 0.35) * rib * light;
              col = mix(col, steel, inside(vec2(q, y - 1.4), vec2(hw, 1.38), aa));
            }
            col = mix(col, vec3(0.17) * light, clamp((0.09 - abs(y - SHOP + 0.09)) / aa + 0.5, 0.0, 1.0));
            col *= mix(0.5, 1.0, smoothstep(0.0, 0.35, y));
          }
          // The coloured line under the roof marks the district.
          float band = smoothstep(0.16, 0.1, abs(y - (vSize.y - 0.45)));
          col += vAccent * band * 1.8;
        }
        float f = 1.0 - exp(-uDensity * uDensity * vDepth * vDepth);
        gl_FragColor = vec4(mix(col, uFog, f), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}
