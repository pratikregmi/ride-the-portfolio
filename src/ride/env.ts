/**
 * A night-city environment map for reflections on the bike and the cars: a
 * dark sky dome ringed by small bright windows, signs and street lamps, run
 * through PMREM once. It gives clearcoat paint and chrome real highlights
 * without lighting the scene as if it were day.
 */
import * as THREE from 'three'
import { mulberry32 } from '../scene/cityLayout'

export function makeNightEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  const disposables: { dispose: () => void }[] = []
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 up = mix(vec3(0.05, 0.048, 0.07), vec3(0.006, 0.009, 0.022), smoothstep(0.0, 0.6, d.y));
        vec3 down = vec3(0.012, 0.011, 0.012);
        gl_FragColor = vec4(d.y > 0.0 ? up : mix(vec3(0.05, 0.048, 0.07), down, smoothstep(0.0, 0.15, -d.y)), 1.0);
      }
    `,
  })
  const domeGeo = new THREE.SphereGeometry(60, 32, 16)
  scene.add(new THREE.Mesh(domeGeo, domeMat))
  disposables.push(domeMat, domeGeo)

  const rand = mulberry32(5)
  const box = new THREE.BoxGeometry(1, 1, 1)
  disposables.push(box)
  const palette = [
    [3.2, 2.1, 1.1],
    [2.6, 2.4, 2.2],
    [1.2, 1.6, 3.0],
    [3.0, 0.6, 0.8],
    [0.8, 2.6, 1.6],
  ]
  for (let i = 0; i < 140; i++) {
    const a = rand() * Math.PI * 2
    const r = 34 + rand() * 12
    const c = palette[Math.floor(rand() * palette.length)]
    const mat = new THREE.MeshBasicMaterial()
    mat.color.setRGB(c[0] * 0.6, c[1] * 0.6, c[2] * 0.6)
    const m = new THREE.Mesh(box, mat)
    m.position.set(Math.sin(a) * r, 1 + rand() * rand() * 16, Math.cos(a) * r)
    m.scale.set(0.6 + rand() * 3, 0.3 + rand() * 1.6, 0.6 + rand() * 3)
    m.lookAt(0, m.position.y, 0)
    scene.add(m)
    disposables.push(mat)
  }
  // overhead street lamps
  const lampMat = new THREE.MeshBasicMaterial()
  lampMat.color.setRGB(9, 6, 3.4)
  disposables.push(lampMat)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const m = new THREE.Mesh(box, lampMat)
    m.position.set(Math.sin(a) * 14, 22, Math.cos(a) * 14)
    m.scale.set(1.4, 0.2, 0.7)
    scene.add(m)
  }

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.035)
  pmrem.dispose()
  disposables.forEach((d) => d.dispose())
  return target
}

/**
 * What the bike and its rider reflect: the same night street, but lit as a
 * photographer would light it, with long soft strips overhead and a glow along
 * the horizon. The strips draw the clean lines along the paint and keep his
 * face bright. Only the bike uses it, so the city stays dark.
 */
export function makeBikeEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  const mats: THREE.Material[] = []
  const box = new THREE.BoxGeometry(1, 1, 1)
  const dome = new THREE.SphereGeometry(60, 32, 16)
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 glow = mix(vec3(0.62, 0.5, 0.42), vec3(0.3, 0.38, 0.6), 0.5 + 0.5 * d.x);
        vec3 up = mix(glow, vec3(0.1, 0.13, 0.22), smoothstep(0.0, 0.55, d.y));
        vec3 down = mix(glow * 0.42, vec3(0.05, 0.047, 0.045), smoothstep(0.0, 0.3, -d.y));
        gl_FragColor = vec4(d.y > 0.0 ? up : down, 1.0);
      }
    `,
  })
  mats.push(sky)
  scene.add(new THREE.Mesh(dome, sky))
  const add = (rgb: [number, number, number], at: [number, number, number], size: [number, number, number]) => {
    const m = new THREE.MeshBasicMaterial()
    m.color.setRGB(...rgb)
    mats.push(m)
    const mesh = new THREE.Mesh(box, m)
    mesh.position.set(...at)
    mesh.scale.set(...size)
    scene.add(mesh)
  }
  // Two strips above and one long, low light either side: warm on one, cool on the other.
  for (const [x, rgb] of [[-8, [7, 6.4, 5.6]], [8, [5.6, 6.2, 7]]] as [number, [number, number, number]][]) {
    add(rgb, [x, 15, 0], [2.6, 0.3, 46])
    add([rgb[0] * 0.42, rgb[1] * 0.42, rgb[2] * 0.42], [x * 3, 7, 0], [0.3, 2.4, 40])
  }
  for (const z of [-24, 24]) add([3.4, 3.2, 3], [0, 9, z], [18, 4, 0.3])
  // City lights in between.
  const rand = mulberry32(9)
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2
    const w = rand()
    add(w > 0.6 ? [1.9, 1.3, 0.7] : w > 0.3 ? [0.7, 1, 1.9] : [1.6, 1.5, 1.4], [Math.sin(a) * 40, 0.5 + rand() * 6, Math.cos(a) * 40], [1 + rand() * 2, 0.4 + rand(), 1 + rand() * 2])
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.02)
  pmrem.dispose()
  mats.forEach((m) => m.dispose())
  box.dispose()
  dome.dispose()
  return target
}
