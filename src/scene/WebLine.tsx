import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import type { Line2 } from 'three-stdlib'

/** Mutable state: write to it from game or animation code, the line follows. */
export interface WebLineState {
  active: boolean
  from: THREE.Vector3
  to: THREE.Vector3
  /** 0..1: how far the web has travelled toward `to`. */
  extend: number
  /** Seconds since the web was fired. */
  age: number
  /** 0 = loose and sagging, 1 = taut. */
  tension: number
  opacity: number
}

export function createWebLineState(): WebLineState {
  return {
    active: false,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    extend: 0,
    age: 0,
    tension: 1,
    opacity: 0,
  }
}

const SEGMENTS = 24
const UP = new THREE.Vector3(0, 1, 0)

function buildSplat() {
  const pts: number[] = []
  const spokes = 7
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2
    pts.push(0, 0, 0, Math.cos(a), Math.sin(a), 0)
  }
  for (const r of [0.45, 0.8]) {
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2
      const b = ((i + 1) / spokes) * Math.PI * 2
      pts.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r * 0.92, Math.sin(b) * r * 0.92, 0)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return g
}

export function WebLine({ state, color = '#eef3ff', width = 2.2 }: { state: WebLineState; color?: string; width?: number }) {
  const line = useRef<Line2>(null!)
  const splat = useRef<THREE.LineSegments>(null!)
  const buffer = useMemo(() => new Float32Array((SEGMENTS + 1) * 3), [])
  const initial = useMemo(
    () => Array.from({ length: SEGMENTS + 1 }, (_, i) => new THREE.Vector3(i * 0.01, 0, 0)),
    [],
  )
  const splatGeo = useMemo(buildSplat, [])
  const tmp = useMemo(
    () => ({ tip: new THREE.Vector3(), dir: new THREE.Vector3(), perp: new THREE.Vector3(), p: new THREE.Vector3() }),
    [],
  )

  useFrame(({ camera }, dt) => {
    const s = state
    s.age += dt
    s.opacity += ((s.active ? 1 : 0) - s.opacity) * (1 - Math.exp(-dt * (s.active ? 30 : 10)))
    const visible = s.opacity > 0.02
    line.current.visible = visible
    splat.current.visible = visible && s.extend >= 0.999
    if (!visible) return

    const { tip, dir, perp, p } = tmp
    tip.lerpVectors(s.from, s.to, s.extend)
    dir.subVectors(tip, s.from)
    const len = dir.length()
    dir.normalize()
    perp.crossVectors(dir, UP)
    if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0)
    perp.normalize()
    const sag = (1 - s.tension) * len * 0.08 + (s.extend < 1 ? len * 0.02 : 0)
    const wobbleAmp = Math.min(0.6, len * 0.03) * Math.exp(-s.age * 5)
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS
      const env = Math.sin(Math.PI * u)
      p.lerpVectors(s.from, tip, u)
      p.y -= sag * env
      p.addScaledVector(perp, Math.sin(u * Math.PI * 3 - s.age * 28) * wobbleAmp * env)
      buffer[i * 3] = p.x
      buffer[i * 3 + 1] = p.y
      buffer[i * 3 + 2] = p.z
    }
    line.current.geometry.setPositions(buffer)
    const mat = line.current.material as THREE.Material & { opacity: number }
    mat.opacity = s.opacity

    if (splat.current.visible) {
      splat.current.position.copy(s.to)
      splat.current.quaternion.copy(camera.quaternion)
      const grow = Math.min(1, (s.age - 0.1) * 6)
      splat.current.scale.setScalar(Math.max(0.01, grow) * Math.min(1.4, 0.4 + len * 0.02))
      ;(splat.current.material as THREE.LineBasicMaterial).opacity = s.opacity * 0.9
    }
  })

  return (
    <group>
      <Line ref={line} points={initial} color={color} lineWidth={width} transparent depthWrite={false} toneMapped={false} />
      <lineSegments ref={splat} geometry={splatGeo} frustumCulled={false}>
        <lineBasicMaterial color={color} transparent depthWrite={false} toneMapped={false} />
      </lineSegments>
    </group>
  )
}
