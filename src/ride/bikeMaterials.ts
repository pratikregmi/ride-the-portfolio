/**
 * Paint, metal, rubber and cloth for the bike and its rider. Every texture is
 * drawn here in code, except the rider's face, which is baked from Pratik's own
 * photo by tools/portrait/build_rider_face.py.
 */
import * as THREE from 'three'
import { mulberry32 } from '../scene/cityLayout'
import { portfolio } from '../content/profile'

export const LIME = '#69c600'

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function tile(c: HTMLCanvasElement, x: number, y: number, color = false) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(x, y)
  t.anisotropy = 8
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** His first name in capitals, where a factory bike carries its maker's name. */
const NAME = portfolio.identity.name.split(' ')[0].toUpperCase()

/**
 * The fairing's paint. The left half of the picture is the left panel, front
 * edge first; the right half is the right panel, front edge last, so the name
 * reads the right way round on both sides.
 */
function livery() {
  const [c, g] = canvas(2048, 1024)
  for (const right of [false, true]) {
    g.save()
    g.beginPath()
    g.rect(right ? 1024 : 0, 0, 1024, 1024)
    g.clip()
    g.fillStyle = LIME
    g.fillRect(right ? 1024 : 0, 0, 1024, 1024)
    if (right) {
      g.translate(2048, 0)
      g.scale(-1, 1)
    }
    const shape = (pts: [number, number][], fill: string) => {
      g.fillStyle = fill
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.fill()
    }
    // A black lower half that rises to the back, a white blade above it and a darker lime one.
    shape([[-10, 690], [420, 560], [1034, 300], [1034, 1034], [-10, 1034]], '#0a0c10')
    shape([[-10, 652], [410, 524], [1034, 254], [1034, 282], [420, 548], [-10, 678]], '#eef2f5')
    shape([[180, -10], [330, -10], [1034, 130], [1034, 190]], '#4f9d00')
    shape([[380, -10], [410, -10], [1034, 100], [1034, 116]], '#0a0c10')
    g.restore()
    g.save()
    g.translate(right ? 1536 - 10 : 512 + 10, 742)
    // Follow the white blade upwards towards the tail.
    g.transform(1, right ? 0.36 : -0.36, right ? -0.2 : -0.24, 1, 0, 0)
    g.font = 'italic 900 250px "Helvetica Neue", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#f3f6f8'
    g.fillText(NAME, 0, 0, 780)
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** The number plate: his name in white on red, the colour of private plates in Nepal. */
function numberPlate() {
  const [c, g] = canvas(384, 224)
  g.fillStyle = '#b3131f'
  g.fillRect(0, 0, 384, 224)
  g.strokeStyle = '#f3f3f0'
  g.lineWidth = 8
  g.strokeRect(12, 12, 360, 200)
  g.fillStyle = '#f7f7f4'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '800 86px "Helvetica Neue", Arial, sans-serif'
  g.fillText(NAME, 192, 118, 320)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Tread: angled sipes either side of a slick centre. One tile covers a twelfth of the tyre. */
function tread() {
  const [c, g] = canvas(256, 512)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 256, 512)
  g.lineCap = 'round'
  g.strokeStyle = '#000'
  for (const s of [1, -1]) {
    const y = (v: number) => 256 + s * v
    g.lineWidth = 11
    g.beginPath()
    g.moveTo(30, y(18))
    g.quadraticCurveTo(80, y(70), 200, y(120))
    g.stroke()
    g.lineWidth = 9
    g.beginPath()
    g.moveTo(150, y(48))
    g.quadraticCurveTo(190, y(92), 250, y(116))
    g.stroke()
    // the ribs on the sidewall
    g.lineWidth = 3
    g.strokeStyle = '#999'
    for (const v of [176, 186, 224]) {
      g.beginPath()
      g.moveTo(-5, y(v))
      g.lineTo(261, y(v))
      g.stroke()
    }
    g.strokeStyle = '#000'
  }
  return tile(c, 12, 1)
}

/** Radiator core: rows of tubes with fine fins between them. */
function core() {
  const [c, g] = canvas(256, 256)
  g.fillStyle = '#101216'
  g.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 16) {
    g.fillStyle = '#4a4f57'
    g.fillRect(0, y, 256, 4)
    g.fillStyle = '#262a30'
    for (let x = 0; x < 256; x += 6) g.fillRect(x, y + 4, 2, 12)
  }
  return tile(c, 1, 1, true)
}

/** Carbon fibre, a two by two twill. */
function weave() {
  const [c, g] = canvas(64, 64)
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const over = (x + y) % 4 < 2
      const s = g.createLinearGradient(x * 8, y * 8, x * 8 + (over ? 8 : 0), y * 8 + (over ? 0 : 8))
      s.addColorStop(0, over ? '#24272c' : '#0e1013')
      s.addColorStop(0.5, over ? '#3a3e45' : '#1a1c20')
      s.addColorStop(1, over ? '#24272c' : '#0e1013')
      g.fillStyle = s
      g.fillRect(x * 8, y * 8, 8, 8)
    }
  return tile(c, 14, 14, true)
}

/** A height map for cloth: long soft creases, with the grain of the weave on top. */
function cloth(kind: 'denim' | 'jacket') {
  const size = 1024
  const [c, g] = canvas(size, size)
  const rand = mulberry32(kind === 'denim' ? 3 : 8)
  g.fillStyle = '#808080'
  g.fillRect(0, 0, size, size)
  g.lineCap = 'round'
  const n = kind === 'denim' ? 70 : 90
  for (let i = 0; i < n; i++) {
    // A crease is a bright ridge beside a dark valley, built up from soft strokes.
    const x = rand() * size
    const y = rand() * size
    const a = (kind === 'denim' ? 1.35 : 1.2) + (rand() - 0.5) * 1.1
    const len = 70 + rand() * 190
    const bend = (rand() - 0.5) * 90
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    for (const [off, v] of [[0, 255], [9, 0]] as const)
      for (let w = 26; w > 3; w -= 5) {
        g.strokeStyle = `rgba(${v},${v},${v},${0.035 + rand() * 0.012})`
        g.lineWidth = w
        // Drawn again across the borders, so the map tiles.
        for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
          g.beginPath()
          g.moveTo(x + ox - dy * off, y + oy + dx * off)
          g.quadraticCurveTo(x + ox + dx * len * 0.5 - dy * (off + bend), y + oy + dy * len * 0.5 + dx * (off + bend), x + ox + dx * len - dy * off, y + oy + dy * len + dx * off)
          g.stroke()
        }
      }
  }
  const px = g.getImageData(0, 0, size, size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const grain = kind === 'denim' ? ((x + y) % 6 < 3 ? 7 : -7) + (rand() - 0.5) * 12 : (rand() - 0.5) * 13
      px.data[i] = px.data[i + 1] = px.data[i + 2] = px.data[i] + grain
    }
  g.putImageData(px, 0, 0)
  return tile(c, 1, 1)
}

/** Worn denim: paler down the front of the leg, like the jeans in the photo, with a stitched outer seam. */
function denimColor() {
  const [c, g] = canvas(512, 512)
  const rand = mulberry32(21)
  g.fillStyle = '#233f60'
  g.fillRect(0, 0, 512, 512)
  // The front of the leg is three quarters of the way down this picture.
  for (let r = 150; r > 10; r -= 10) {
    g.fillStyle = 'rgba(150,185,220,0.028)'
    g.beginPath()
    g.ellipse(230, 384, 270 * (r / 150) + 40, r * 0.62, 0, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rand() > 0.5 ? 'rgba(185,210,235,0.05)' : 'rgba(6,16,36,0.07)'
    g.fillRect(rand() * 512, rand() * 512, 2 + rand() * 14, 1)
  }
  return tile(c, 1, 1, true)
}

/** Fine skin: pores, and nothing that shows from further away. */
function pores() {
  const [c, g] = canvas(256, 256)
  const rand = mulberry32(5)
  const px = g.createImageData(256, 256)
  for (let i = 0; i < px.data.length; i += 4) {
    const v = 128 + (rand() - 0.5) * 40 - (rand() > 0.95 ? 45 + rand() * 50 : 0)
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v
    px.data[i + 3] = 255
  }
  g.putImageData(px, 0, 0)
  return tile(c, 11, 11)
}

/**
 * Living skin. Light enters it and comes out a little way off, redder, so the edge
 * of a shadow on a face is soft and warm rather than grey. The brow, nose and chin
 * are a little oily and shine; the cheeks do not.
 */
function living(m: THREE.MeshPhysicalMaterial, zones: boolean) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        /vec3 irradiance = dotNL \* directLight\.color;/,
        `vec3 seep = vec3( 0.22, 0.09, 0.055 );
        vec3 irradiance = dotNL * directLight.color;
        vec3 through = saturate( ( vec3( dot( geometryNormal, directLight.direction ) ) + seep ) / ( 1.0 + seep ) ) * directLight.color;`,
      ).replace(/directDiffuse \+= irradiance \* diffuseBRDF/, 'directDiffuse += through * diffuseBRDF'))
    if (zones)
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 at = vMapUv - vec2( 0.5, 0.0 );
        float oil = exp( -pow( at.x / 0.05, 2.0 ) ) * smoothstep( 0.37, 0.5, at.y ) + 0.8 * exp( -pow( at.x / 0.16, 2.0 ) - pow( ( at.y - 0.82 ) / 0.09, 2.0 ) ) + 0.5 * exp( -pow( ( abs( at.x ) - 0.16 ) / 0.05, 2.0 ) - pow( ( at.y - 0.55 ) / 0.05, 2.0 ) );
        roughnessFactor = mix( 0.62, 0.4, clamp( oil, 0.0, 1.0 ) );
        // The lips are a little moist, the lower one most.
        float lips = smoothstep( 1.0, 0.7, length( vec2( at.x / 0.078, ( at.y - 0.318 ) / 0.045 ) ) );
        roughnessFactor = mix( roughnessFactor, mix( 0.46, 0.38, smoothstep( 0.34, 0.32, at.y ) ), lips );`)
  }
  m.customProgramCacheKey = () => (zones ? 'skin-face' : 'skin')
  return m
}

/** Strands of hair along the combing direction. */
function strands() {
  const [c, g] = canvas(256, 256)
  const rand = mulberry32(12)
  g.fillStyle = '#777'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 520; i++) {
    const v = Math.floor(rand() * 255)
    g.strokeStyle = `rgba(${v},${v},${v},0.5)`
    g.lineWidth = 0.6 + rand() * 1.6
    const y = rand() * 256
    g.beginPath()
    g.moveTo(-4, y)
    g.bezierCurveTo(80, y + (rand() - 0.5) * 10, 170, y + (rand() - 0.5) * 10, 260, y)
    g.stroke()
  }
  return tile(c, 1, 3)
}

/** Leather and seat vinyl: a pebbled grain. */
function leather() {
  const [c, g] = canvas(128, 128)
  const rand = mulberry32(31)
  g.fillStyle = '#808080'
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 900; i++) {
    const v = Math.floor(60 + rand() * 150)
    g.fillStyle = `rgba(${v},${v},${v},0.55)`
    g.beginPath()
    g.ellipse(rand() * 128, rand() * 128, 1 + rand() * 2.2, 1 + rand() * 1.6, rand() * 3, 0, 7)
    g.fill()
  }
  return tile(c, 7, 7)
}

export function makeMaterials(env: THREE.Texture | null = null) {
  const maps = { livery: livery(), plate: numberPlate(), tread: tread(), core: core(), weave: weave(), denim: cloth('denim'), jacket: cloth('jacket'), jeans: denimColor(), pores: pores(), strands: strands(), grain: leather() }
  const face = new THREE.TextureLoader().load('/portrait/rider-face.webp')
  face.colorSpace = THREE.SRGBColorSpace
  face.anisotropy = 8
  const paint = { metalness: 0.45, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.03 }
  const m = {
    paint: new THREE.MeshPhysicalMaterial({ ...paint, color: LIME }),
    livery: new THREE.MeshPhysicalMaterial({ ...paint, map: maps.livery }),
    gloss: new THREE.MeshPhysicalMaterial({ color: '#0b0d11', metalness: 0.15, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.22 }),
    matte: new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.8, envMapIntensity: 0.6 }),
    seat: new THREE.MeshStandardMaterial({ color: '#17181c', roughness: 0.66, bumpMap: maps.grain, bumpScale: 0.5 }),
    white: new THREE.MeshPhysicalMaterial({ color: '#e9edf2', roughness: 0.3, clearcoat: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: 0.24 }),
    alloy: new THREE.MeshStandardMaterial({ color: '#8f959e', metalness: 0.9, roughness: 0.42, envMapIntensity: 0.9 }),
    cast: new THREE.MeshStandardMaterial({ color: '#3a3e45', metalness: 0.75, roughness: 0.52, envMapIntensity: 0.75 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d9a43e', metalness: 1, roughness: 0.24 }),
    titanium: new THREE.MeshPhysicalMaterial({ color: '#a99c93', metalness: 1, roughness: 0.3, iridescence: 0.22, iridescenceIOR: 1.5 }),
    carbon: new THREE.MeshPhysicalMaterial({ color: '#cfd3da', map: maps.weave, metalness: 0.4, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 }),
    radiator: new THREE.MeshStandardMaterial({ map: maps.core, metalness: 0.6, roughness: 0.55, envMapIntensity: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#101113', roughness: 0.92, envMapIntensity: 0.5 }),
    tyre: new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.86, bumpMap: maps.tread, bumpScale: 5, envMapIntensity: 0.6 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#141d26', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
    mirror: new THREE.MeshStandardMaterial({ color: '#dfe6ee', metalness: 1, roughness: 0.03 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#0a0e14', metalness: 0.4, roughness: 0.06, clearcoat: 1, envMapIntensity: 1.6 }),
    plate: new THREE.MeshStandardMaterial({ map: maps.plate, roughness: 0.45, emissive: '#ffffff', emissiveMap: maps.plate, emissiveIntensity: 0.32 }),
    // Brighter than white, so they glow (see scene/post.ts).
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#e9f3ff').multiplyScalar(7), toneMapped: false }),
    tail: new THREE.MeshBasicMaterial({ color: '#c3122a', toneMapped: false }),
    amber: new THREE.MeshStandardMaterial({ color: '#c96a08', emissive: '#ff8a14', emissiveIntensity: 0.35, roughness: 0.25 }),
    // The rider, dressed as in the photo.
    jacket: new THREE.MeshPhysicalMaterial({ color: '#8299b3', roughness: 0.82, bumpMap: maps.jacket, bumpScale: 1.6, envMapIntensity: 0.42, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#dfeaf7'), side: THREE.DoubleSide }),
    seam: new THREE.MeshStandardMaterial({ color: '#66798e', roughness: 0.9, envMapIntensity: 0.4 }),
    tee: new THREE.MeshStandardMaterial({ color: '#1b212b', roughness: 0.9, bumpMap: maps.jacket, bumpScale: 1.5, envMapIntensity: 0.4 }),
    jeans: new THREE.MeshStandardMaterial({ map: maps.jeans, roughness: 0.9, bumpMap: maps.denim, bumpScale: 1.7, envMapIntensity: 0.4 }),
    // Skin: soft and slightly moist, with a warm edge where light passes through.
    face: living(new THREE.MeshPhysicalMaterial({ map: face, color: '#ecd0ba', roughness: 0.52, bumpMap: maps.pores, bumpScale: 0.45, envMapIntensity: 0.62, sheen: 0.14, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffb08c'), specularIntensity: 0.6 }), true),
    // The face's plain skin colour under the same tint, so ears and neck match it.
    skin: living(new THREE.MeshPhysicalMaterial({ color: new THREE.Color('rgb(225, 183, 172)').multiply(new THREE.Color('#ecd0ba')), roughness: 0.54, bumpMap: maps.pores, bumpScale: 0.45, envMapIntensity: 0.62, sheen: 0.14, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffb08c'), specularIntensity: 0.55 }), false),
    hair: new THREE.MeshStandardMaterial({ color: '#0b0a0c', roughness: 0.58, envMapIntensity: 0.45, bumpMap: maps.strands, bumpScale: 1.1 }),
    shades: new THREE.MeshPhysicalMaterial({ color: '#05070a', metalness: 0.55, roughness: 0.05, clearcoat: 1, envMapIntensity: 2 }),
    helmet: new THREE.MeshPhysicalMaterial({ color: '#0d0f13', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide }),
    leather: new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.5, bumpMap: maps.grain, bumpScale: 0.6 }),
  }
  for (const x of Object.values(m)) {
    if (!(x instanceof THREE.MeshStandardMaterial)) continue
    // The baked shade lives in the vertex colours (see shade.ts).
    x.vertexColors = true
    if (env) x.envMap = env
  }
  return {
    m,
    dispose() {
      Object.values(m).forEach((x) => x.dispose())
      Object.values(maps).forEach((x) => x.dispose())
      face.dispose()
    },
  }
}

export type Mats = ReturnType<typeof makeMaterials>['m']
export type MatName = keyof Mats
/** Geometry for one moving part, by material. */
export type PartSet = Partial<Record<MatName, THREE.BufferGeometry>>
