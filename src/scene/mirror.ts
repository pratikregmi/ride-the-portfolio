/**
 * A mirror image of the scene in the flat ground (y = 0), for wet roads and
 * roofs. It is drawn small and with mip levels, so the ground's shader can
 * blur it. Things that would not be missed go on the NOT_MIRRORED layer.
 */
import * as THREE from 'three'

export const NOT_MIRRORED = 2

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

export function createMirror(gl: THREE.WebGLRenderer, height = 420, level = 0) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const cam = new THREE.PerspectiveCamera()
  cam.matrixAutoUpdate = false
  const uniforms = { uMirror: { value: target.texture }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } }
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const z = new THREE.Vector3()
  const at = new THREE.Vector3()
  const plane = new THREE.Plane()
  const clip = new THREE.Vector4()
  const q = new THREE.Vector4()
  return {
    uniforms,
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
      camera.updateMatrixWorld()
      at.setFromMatrixPosition(camera.matrixWorld)
      uniforms.uMirrorOn.value = at.y > level + 0.05 ? 1 : 0
      if (!uniforms.uMirrorOn.value) return
      const w = Math.max(64, Math.round(height * Math.min(2.2, camera.aspect)))
      if (target.width !== w) target.setSize(w, height)
      // The same camera, upside down under the ground.
      camera.matrixWorld.extractBasis(x, y, z)
      x.set(-x.x, x.y, -x.z)
      y.y *= -1
      z.y *= -1
      cam.matrixWorld.makeBasis(x, y, z).setPosition(at.x, 2 * level - at.y, at.z)
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
      cam.matrixWorldAutoUpdate = false
      cam.near = camera.near
      cam.far = camera.far
      cam.projectionMatrix.copy(camera.projectionMatrix)
      uniforms.uMirrorMatrix.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      // Move the near plane onto the ground, so nothing below it is drawn (Lengyel's oblique clipping).
      plane.normal.set(0, 1, 0)
      plane.constant = -level - 0.004
      plane.applyMatrix4(cam.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const p = cam.projectionMatrix.elements
      q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
      clip.multiplyScalar(2 / clip.dot(q))
      p[2] = clip.x
      p[6] = clip.y
      p[10] = clip.z + 1
      p[14] = clip.w
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      const auto = gl.autoClear
      gl.autoClear = true
      gl.setRenderTarget(target)
      gl.render(scene, cam)
      gl.setRenderTarget(null)
      gl.autoClear = auto
    },
    dispose() {
      target.dispose()
    },
  }
}
export type Mirror = ReturnType<typeof createMirror>

/** Shader side: what the wet ground shows at `p`, given how far it is tilted and how rough it is (0 to 1). */
export const MIRROR = /* glsl */ `
uniform sampler2D uMirror;
uniform mat4 uMirrorMatrix;
uniform float uMirrorOn;
vec3 mirrored(vec3 p, vec2 tilt, float rough) {
  vec4 m = uMirrorMatrix * vec4(p, 1.0);
  vec2 uv = m.xy / m.w + tilt;
  float lod = rough * 4.5;
  // Wet ground smears lights towards the viewer, so most of the spread is up and down.
  vec3 sum = vec3(0.0);
  float w = 0.0;
  for (int i = -3; i <= 3; i++) {
    float f = float(i) / 3.0;
    float k = 1.0 - 0.75 * abs(f);
    sum += min(textureLod(uMirror, clamp(uv + vec2(sin(f * 9.0) * 0.004, f * 0.085) * rough, 0.001, 0.999), lod).rgb, vec3(9.0)) * k;
    w += k;
  }
  return sum / w;
}
`
