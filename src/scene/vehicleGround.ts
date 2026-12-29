/** What a vehicle does to the road: the darkness under it, its headlight beams and the red glow behind it. */
import * as THREE from 'three'
import type { Spec } from './vehicles'

const vertex = /* glsl */ `
attribute vec4 aCar;
varying vec2 vAt;
varying vec4 vCar;
varying float vDepth;
void main() {
  vAt = position.xz;
  vCar = aCar;
  vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

/** Darkness under the vehicle, deepest at the tyres. aCar is half width, half length, braking. */
const shadowFragment = /* glsl */ `
varying vec2 vAt;
varying vec4 vCar;
varying float vDepth;
void main() {
  vec2 q = abs(vAt) - vCar.xy + 0.35;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float a = 0.9 * (1.0 - smoothstep(-0.25, 0.75, d));
  gl_FragColor = vec4(vec3(0.0), a * exp(-vDepth * 0.006));
}
`

/** Two beams ahead, and a red glow behind that brightens with the brakes. */
const glowFragment = /* glsl */ `
varying vec2 vAt;
varying vec4 vCar;
varying float vDepth;
void main() {
  float ahead = vAt.y - vCar.y;
  vec3 c = vec3(0.0);
  if (ahead > 0.0) {
    float reach = smoothstep(0.0, 2.2, ahead) * exp(-ahead * 0.21) * smoothstep(17.0, 9.0, ahead);
    float spread = 0.45 + ahead * 0.17;
    float l = exp(-pow((vAt.x - vCar.x * 0.75 - ahead * 0.03) / spread, 2.0)) + exp(-pow((vAt.x + vCar.x * 0.75 - ahead * 0.03) / spread, 2.0));
    c = vec3(1.0, 0.92, 0.76) * l * reach * 0.3;
  } else {
    float back = -vAt.y - vCar.y;
    if (back > -0.3) c = vec3(1.0, 0.04, 0.05) * exp(-pow(vAt.x / (vCar.x * 1.1), 2.0)) * smoothstep(-0.3, 0.3, back) * exp(-max(back, 0.0) * 0.9) * (0.05 + 0.2 * vCar.z);
  }
  gl_FragColor = vec4(c * exp(-vDepth * vDepth * 0.000046), 1.0);
  #include <colorspace_fragment>
}
`

/** One shadow and one pool of light for each vehicle in `list`, in the same order. */
export function createVehicleGround(list: { spec: Spec }[]) {
  const flat = (w: number, d: number, y: number, forward: number, fragmentShader: string, extra: THREE.ShaderMaterialParameters) => {
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, y, forward)
    const car = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4)
    list.forEach((v, i) => car.setXYZW(i, v.spec.half, v.spec.long / 2, 0, 0))
    geo.setAttribute('aCar', car)
    const mat = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra })
    const mesh = new THREE.InstancedMesh(geo, mat, list.length)
    mesh.frustumCulled = false
    return { geo, mat, mesh, car }
  }
  const shadow = flat(4.6, 11, 0.02, 0, shadowFragment, {})
  const glow = flat(11, 30, 0.035, 6, glowFragment, { blending: THREE.AdditiveBlending })
  shadow.mesh.renderOrder = 1
  glow.mesh.renderOrder = 2
  const at = new THREE.Object3D()
  return {
    shadow: shadow.mesh,
    glow: glow.mesh,
    place(i: number, x: number, z: number, heading: number, braking: boolean) {
      at.position.set(x, 0, z)
      at.rotation.y = heading
      at.updateMatrix()
      shadow.mesh.setMatrixAt(i, at.matrix)
      glow.mesh.setMatrixAt(i, at.matrix)
      glow.car.setZ(i, braking ? 1 : 0)
    },
    update() {
      shadow.mesh.instanceMatrix.needsUpdate = true
      glow.mesh.instanceMatrix.needsUpdate = true
      glow.car.needsUpdate = true
    },
    dispose() {
      for (const f of [shadow, glow]) {
        f.geo.dispose()
        f.mat.dispose()
        f.mesh.dispose()
      }
    },
  }
}
