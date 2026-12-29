import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Sparkles, Stars } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { SkillZone } from '../content/types'
import { createHoloMaterial } from './materials'
import { capabilities } from '../lib/capabilities'

interface Props {
  zones: SkillZone[]
  selected: string | null
  onSelect: (id: string | null) => void
  active: boolean
  reduced: boolean
}

const ORBIT_R = 6.2

/**
 * Labels are plain DOM nodes over the canvas, positioned every frame from 3D
 * anchor objects. (drei <Html> mounts a nested React root per label, and those
 * roots race React's own teardown whenever the canvas unmounts.)
 */
interface LabelRefs {
  /** Per planet: the 3D point its name hangs from, and the DOM label. */
  planetAnchors: (THREE.Object3D | null)[]
  planets: (HTMLSpanElement | null)[]
  /** Per planet, per technology: the satellite object. */
  satAnchors: (THREE.Object3D | null)[][]
  /** Labels for the selected planet's technologies, in order. */
  sats: (HTMLSpanElement | null)[]
}

function planetMaterial(color: string) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uHot: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        vP = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uHot;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        float fres = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
        float bands = 0.5 + 0.5 * sin(vP.y * 14.0 + sin(vP.x * 5.0 + uTime * 0.6) * 1.5);
        float grid = smoothstep(0.96, 1.0, abs(sin(vP.y * 18.0))) + smoothstep(0.97, 1.0, abs(sin(atan(vP.z, vP.x) * 6.0)));
        vec3 base = uColor * (0.16 + bands * 0.14);
        vec3 col = base + uColor * fres * (1.1 + uHot) + grid * uColor * 0.25 * (0.4 + uHot);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

function Core({ reduced }: { reduced: boolean }) {
  const shell = useRef<THREE.Mesh>(null!)
  const mat = useMemo(() => createHoloMaterial('#ff2d45'), [])
  useFrame((s, dt) => {
    if (!reduced) {
      shell.current.rotation.y += dt * 0.25
      shell.current.rotation.x += dt * 0.1
    }
    mat.uniforms.uTime.value = s.clock.elapsedTime
  })
  return (
    <group>
      <mesh ref={shell} material={mat}>
        <icosahedronGeometry args={[1.35, 1]} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[1.36, 1]} />
        <meshBasicMaterial color="#ff6b7d" wireframe transparent opacity={0.35} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.55, 24, 16]} />
        <meshBasicMaterial color="#ffd5da" toneMapped={false} />
      </mesh>
    </group>
  )
}

interface PlanetProps {
  zone: SkillZone
  index: number
  count: number
  selected: boolean
  dimmed: boolean
  positions: THREE.Vector3[]
  onSelect: (id: string) => void
  reduced: boolean
  labels: LabelRefs
}

function Planet({ zone, index, count, selected, dimmed, positions, onSelect, reduced, labels }: PlanetProps) {
  const group = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Mesh>(null!)
  const sats = useRef<THREE.Group>(null!)
  const material = useMemo(() => planetMaterial(zone.color), [zone.color])
  const [hovered, setHovered] = useState(false)
  const angle0 = (index / count) * Math.PI * 2

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const a = angle0 + (reduced ? 0 : t * 0.035)
    const p = positions[index]
    p.set(Math.cos(a) * ORBIT_R, Math.sin(a * 2 + index) * 1.1, Math.sin(a) * ORBIT_R * 0.72)
    group.current.position.copy(p)
    const target = selected ? 1.45 + Math.sin(t * 3) * 0.04 : hovered ? 1.15 : dimmed ? 0.8 : 1
    const s = THREE.MathUtils.lerp(group.current.scale.x, target, 1 - Math.exp(-dt * 8))
    group.current.scale.setScalar(s)
    body.current.rotation.y += dt * 0.3
    sats.current.rotation.y += dt * (selected ? 0.9 : 0.35)
    material.uniforms.uTime.value = t
    material.uniforms.uHot.value = THREE.MathUtils.lerp(material.uniforms.uHot.value, selected || hovered ? 1 : 0, 0.1)
  })

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6) return // it was a drag
    onSelect(zone.id)
  }

  return (
    <group ref={group}>
      <mesh
        ref={body}
        material={material}
        onClick={click}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          document.body.style.cursor = ''
        }}
      >
        <sphereGeometry args={[0.72, 40, 28]} />
      </mesh>
      <mesh rotation={[Math.PI / 2.4, 0, index]}>
        <torusGeometry args={[1.05, 0.012, 6, 90]} />
        <meshBasicMaterial color={zone.color} transparent opacity={selected ? 0.9 : 0.35} toneMapped={false} />
      </mesh>
      <group ref={sats}>
        {zone.technologies.map((tech, i) => {
          const a = (i / zone.technologies.length) * Math.PI * 2
          const r = 1.35
          return (
            <group
              key={tech.name}
              ref={(el) => void ((labels.satAnchors[index] ??= [])[i] = el)}
              position={[Math.cos(a) * r, Math.sin(a * 2) * 0.25, Math.sin(a) * r]}
            >
              <mesh>
                <sphereGeometry args={[0.07, 10, 8]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>
            </group>
          )
        })}
      </group>
      <group ref={(el) => void (labels.planetAnchors[index] = el)} position={[0, -1.25, 0]} />
    </group>
  )
}

/** Web strands from the core to every planet and around the ring. */
function Strands({ positions }: { positions: THREE.Vector3[] }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions.length * 4 * 3), 3))
    return g
  }, [positions.length])
  useFrame(() => {
    const arr = geo.attributes.position.array as Float32Array
    const n = positions.length
    for (let i = 0; i < n; i++) {
      const p = positions[i]
      const q = positions[(i + 1) % n]
      arr.set([0, 0, 0, p.x, p.y, p.z, p.x, p.y, p.z, q.x, q.y, q.z], i * 12)
    }
    geo.attributes.position.needsUpdate = true
  })
  return (
    <lineSegments geometry={geo} frustumCulled={false}>
      <lineBasicMaterial color="#cfdcff" transparent opacity={0.22} />
    </lineSegments>
  )
}

const projTmp = new THREE.Vector3()

/** Size like drei's distanceFactor: constant world size, floored for legibility. */
function placeLabel(el: HTMLElement | null | undefined, anchor: THREE.Object3D | null | undefined, camera: THREE.Camera, size: { width: number; height: number }, factor: number) {
  if (!el) return
  if (!anchor) {
    el.style.visibility = 'hidden'
    return
  }
  anchor.getWorldPosition(projTmp)
  const dist = projTmp.distanceTo(camera.position)
  projTmp.project(camera)
  if (projTmp.z > 1) {
    el.style.visibility = 'hidden'
    return
  }
  const fov = (camera as THREE.PerspectiveCamera).fov ?? 45
  const scale = THREE.MathUtils.clamp(factor / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(0.1, dist)), 0.74, 1.25)
  const x = (projTmp.x * 0.5 + 0.5) * size.width
  const y = (-projTmp.y * 0.5 + 0.5) * size.height
  el.style.visibility = 'visible'
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`
}

function LabelProjector({ labels, selectedIndex }: { labels: LabelRefs; selectedIndex: number }) {
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld()
    labels.planets.forEach((el, i) => placeLabel(el, labels.planetAnchors[i], camera, size, 11))
    const anchors = selectedIndex >= 0 ? labels.satAnchors[selectedIndex] ?? [] : []
    labels.sats.forEach((el, j) => placeLabel(el, anchors[j], camera, size, 9))
  })
  return null
}

// Half the width the whole system needs on screen: orbit radius, planet, label.
const SYSTEM_HALF_WIDTH = ORBIT_R + 1.4
const BASE_DIST = 15

function Focus({
  selected,
  positions,
  zones,
  reduced,
}: {
  selected: string | null
  positions: THREE.Vector3[]
  zones: SkillZone[]
  reduced: boolean
}) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const target = useMemo(() => new THREE.Vector3(), [])
  const desiredDist = useRef(BASE_DIST)
  // On a narrow (portrait) canvas the horizontal field of view shrinks, so back
  // the camera off until the full orbit fits instead of clipping outer planets.
  const fit = useMemo(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 45
    const halfTan = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    const aspect = size.width / Math.max(1, size.height)
    return Math.max(1, SYSTEM_HALF_WIDTH / (halfTan * aspect) / BASE_DIST)
  }, [camera, size.width, size.height])
  useFrame((_, dt) => {
    if (!controls) return
    const i = selected ? zones.findIndex((z) => z.id === selected) : -1
    if (i >= 0) target.copy(positions[i])
    else target.set(0, 0, 0)
    desiredDist.current = (i >= 0 ? 11.5 : BASE_DIST) * fit
    const k = 1 - Math.exp(-dt * 3)
    controls.target.lerp(target, k)
    const offset = camera.position.clone().sub(controls.target)
    const len = offset.length()
    offset.setLength(THREE.MathUtils.lerp(len, desiredDist.current, k))
    camera.position.copy(controls.target).add(offset)
    // Idle spin only when nothing is selected, and never under reduced motion.
    controls.autoRotate = i < 0 && !reduced
    controls.update()
  })
  return null
}

export default function SkillsUniverse({ zones, selected, onSelect, active, reduced }: Props) {
  const positions = useMemo(() => zones.map(() => new THREE.Vector3()), [zones])
  const labels = useMemo<LabelRefs>(() => ({ planetAnchors: [], planets: [], satAnchors: [], sats: [] }), [])
  const selectedIndex = zones.findIndex((z) => z.id === selected)
  const selectedZone = selectedIndex >= 0 ? zones[selectedIndex] : null
  const touch = capabilities.coarsePointer
  useEffect(() => () => void (document.body.style.cursor = ''), [])

  return (
    <div className="universe">
      <Canvas
        className="universe-canvas"
        dpr={[1, 1.6]}
        frameloop={active ? 'always' : 'never'}
        camera={{ fov: 45, position: [0, 4, 15] }}
        gl={{ antialias: true, alpha: true }}
        style={touch ? { touchAction: 'pan-y' } : undefined}
        onPointerMissed={() => undefined}
      >
        <Stars radius={60} depth={30} count={900} factor={3} fade speed={0.3} />
        {!reduced && <Sparkles count={60} scale={[18, 8, 18]} size={2} speed={0.25} color="#9fc0ff" opacity={0.5} />}
        <Core reduced={reduced} />
        <Strands positions={positions} />
        {zones.map((z, i) => (
          <Planet
            key={z.id}
            zone={z}
            index={i}
            count={zones.length}
            selected={selected === z.id}
            dimmed={selected !== null && selected !== z.id}
            positions={positions}
            onSelect={(id) => onSelect(selected === id ? null : id)}
            reduced={reduced}
            labels={labels}
          />
        ))}
        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={false}
          enableRotate={!touch}
          autoRotate={!reduced}
          autoRotateSpeed={0.45}
          minPolarAngle={Math.PI * 0.25}
          maxPolarAngle={Math.PI * 0.62}
          enableDamping
        />
        <Focus selected={selected} positions={positions} zones={zones} reduced={reduced} />
        <LabelProjector labels={labels} selectedIndex={selectedIndex} />
      </Canvas>
      {/* Positioned every frame by LabelProjector; hidden until first placed. */}
      <div className="universe-labels" aria-hidden="true">
        {zones.map((z, i) => (
          <span
            key={z.id}
            ref={(el) => void (labels.planets[i] = el)}
            className={`universe-label${selected === z.id ? ' is-selected' : ''}`}
            style={{ '--zone': z.color } as CSSProperties}
          >
            {z.name}
          </span>
        ))}
        {selectedZone?.technologies.map((t, j) => (
          <span key={`${selectedZone.id}:${t.name}`} ref={(el) => void (labels.sats[j] = el)} className="universe-sat">
            {t.name}
          </span>
        ))}
      </div>
    </div>
  )
}
