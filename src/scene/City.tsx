import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Building } from './cityLayout'
import { mulberry32 } from './cityLayout'
import {
  createBeaconMaterial,
  createBuildingMaterial,
  createGroundMaterial,
  createTrafficMaterial,
} from './materials'

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)

export function Buildings({ buildings, fogDensity, make = createBuildingMaterial }: { buildings: Building[]; fogDensity?: number; make?: (density?: number) => THREE.ShaderMaterial }) {
  const material = useMemo(() => make(fogDensity), [fogDensity, make])
  const mesh = useMemo(() => {
    const geo = unitBox.clone()
    const seeds = new Float32Array(buildings.length)
    const accents = new Float32Array(buildings.length * 3)
    const color = new THREE.Color()
    buildings.forEach((b, i) => {
      seeds[i] = b.seed
      color.set(b.accent)
      accents.set([color.r, color.g, color.b], i * 3)
    })
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1))
    geo.setAttribute('aAccent', new THREE.InstancedBufferAttribute(accents, 3))
    const m = new THREE.InstancedMesh(geo, material, buildings.length)
    const mat = new THREE.Matrix4()
    buildings.forEach((b, i) => {
      mat.makeScale(b.w, b.h, b.d).setPosition(b.x, 0, b.z)
      m.setMatrixAt(i, mat)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
    m.frustumCulled = false
    return m
  }, [buildings, material])

  useEffect(
    () => () => {
      mesh.geometry.dispose()
      material.dispose()
    },
    [mesh, material],
  )

  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt
  })

  return <primitive object={mesh} />
}

export function Ground({
  size,
  pitch,
  street,
  fogDensity,
}: {
  size: number
  pitch: number
  street: number
  fogDensity?: number
}) {
  const material = useMemo(() => createGroundMaterial(pitch, street, fogDensity), [pitch, street, fogDensity])
  useEffect(() => () => material.dispose(), [material])
  return (
    <mesh rotation-x={-Math.PI / 2} material={material}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

export function Traffic({
  lanes,
  extent,
  count,
  seed = 7,
  fogDensity,
}: {
  /** Street centre-line coordinates (multiples of the pitch). */
  lanes: number[]
  extent: number
  count: number
  seed?: number
  fogDensity?: number
}) {
  const material = useMemo(() => createTrafficMaterial(extent, fogDensity), [extent, fogDensity])
  const mesh = useMemo(() => {
    const rand = mulberry32(seed)
    const geo = new THREE.BoxGeometry(0.5, 0.35, 1.4)
    const laneAttr = new Float32Array(count * 4)
    const offsetAttr = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const axis = rand() < 0.5 ? 0 : 1
      const dir = rand() < 0.5 ? 1 : -1
      const line = lanes[Math.floor(rand() * lanes.length)] + dir * 1.6
      laneAttr.set([axis, line, dir, 6 + rand() * 10], i * 4)
      offsetAttr[i] = rand() * extent
    }
    geo.setAttribute('aLane', new THREE.InstancedBufferAttribute(laneAttr, 4))
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsetAttr, 1))
    const m = new THREE.InstancedMesh(geo, material, count)
    m.frustumCulled = false
    return m
  }, [lanes, extent, count, seed, material])

  useEffect(
    () => () => {
      mesh.geometry.dispose()
      material.dispose()
    },
    [mesh, material],
  )

  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt
  })
  return <primitive object={mesh} />
}

/** Red aviation lights on top of every tall building. */
export function Beacons({ buildings, minHeight = 42 }: { buildings: Building[]; minHeight?: number }) {
  const material = useMemo(() => createBeaconMaterial(), [])
  const mesh = useMemo(() => {
    const tall = buildings.filter((b) => b.h >= minHeight)
    const geo = new THREE.SphereGeometry(0.35, 8, 6)
    const phase = new Float32Array(tall.length)
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, tall.length))
    const mat = new THREE.Matrix4()
    tall.forEach((b, i) => {
      phase[i] = (b.seed * 7.3) % 1
      mat.makeTranslation(b.x + b.w * 0.35, b.h + 1.2, b.z + b.d * 0.35)
      m.setMatrixAt(i, mat)
    })
    m.count = tall.length
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1))
    m.frustumCulled = false
    return m
  }, [buildings, minHeight, material])

  useEffect(
    () => () => {
      mesh.geometry.dispose()
      material.dispose()
    },
    [mesh, material],
  )

  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt
  })
  return <primitive object={mesh} />
}
