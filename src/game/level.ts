import * as THREE from 'three'
import type { Vehicle } from './carSim'
import { generateCity, mulberry32, type Building } from '../scene/cityLayout'
import { BADGES, LANDMARKS, ZONES, type BadgeDef, type LandmarkDef } from './gameContent'

export const G_PITCH = 30
export const G_STREET = 10
const COLS = 6
const ROWS = 4
export const HALF_X = (COLS / 2) * G_PITCH // 90
export const HALF_Z = (ROWS / 2) * G_PITCH // 60

export interface Box {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  top: number
  b: Building
}

export interface Anchor {
  pos: THREE.Vector3
  box: Box
}

export interface PlacedBadge {
  def: BadgeDef
  pos: THREE.Vector3
}

export interface PlacedLandmark {
  def: LandmarkDef
  building: Building
  pos: THREE.Vector3
}

export interface District {
  zoneId: string
  name: string
  color: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface Level {
  buildings: Building[]
  boxes: Box[]
  anchors: Anchor[]
  badges: PlacedBadge[]
  landmarks: PlacedLandmark[]
  districts: District[]
  summit: Building
  spawn: THREE.Vector3
  /** Traffic, moved by `carSim.ts`. */
  vehicles: Vehicle[]
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
}

/** 3 x 2 grid of districts, one per skill zone (wrapping if there are more zones). */
function districtIndex(x: number, z: number) {
  const dc = Math.min(2, Math.max(0, Math.floor((x + HALF_X) / (G_PITCH * 2))))
  const dr = Math.min(1, Math.max(0, Math.floor((z + HALF_Z) / (G_PITCH * 2))))
  return dr * 3 + dc
}

function blockCenter(bx: number, bz: number) {
  return { x: (bx - COLS / 2) * G_PITCH + G_PITCH / 2, z: (bz - ROWS / 2) * G_PITCH + G_PITCH / 2 }
}

export function buildLevel(): Level {
  const rand = mulberry32(42)
  const zoneColor = (i: number) => ZONES.length ? ZONES[i % ZONES.length].color : '#2f6bff'

  const districts: District[] = Array.from({ length: 6 }, (_, i) => {
    const dc = i % 3
    const dr = Math.floor(i / 3)
    const zone = ZONES.length ? ZONES[i % ZONES.length] : { id: 'none', name: 'City', color: '#2f6bff' }
    return {
      zoneId: zone.id,
      name: zone.name,
      color: zone.color,
      minX: -HALF_X + dc * G_PITCH * 2,
      maxX: -HALF_X + (dc + 1) * G_PITCH * 2,
      minZ: -HALF_Z + dr * G_PITCH * 2,
      maxZ: -HALF_Z + (dr + 1) * G_PITCH * 2,
    }
  })

  // Explicit buildings: spawn, summit and one tower per landmark (corners first).
  const spawnC = blockCenter(2, 1)
  const summitC = blockCenter(3, 2)
  const spawnB: Building = { x: spawnC.x, z: spawnC.z, w: 14, d: 14, h: 34, seed: 0.3, accent: '#ffffff', tag: 'spawn' }
  const summitB: Building = { x: summitC.x, z: summitC.z, w: 12, d: 12, h: 66, seed: 0.8, accent: '#ff2d45', tag: 'summit' }
  // One block per landmark, never shared: corners first, then the edges and inner blocks.
  const landmarkBlocks = [
    blockCenter(0, 0), blockCenter(5, 3), blockCenter(5, 0), blockCenter(0, 3), blockCenter(2, 3), blockCenter(3, 0),
    blockCenter(1, 2), blockCenter(4, 1), blockCenter(4, 3), blockCenter(1, 0), blockCenter(0, 1), blockCenter(5, 2),
  ]
  if (LANDMARKS.length > landmarkBlocks.length) console.warn(`Web Explorer: ${LANDMARKS.length} landmarks but only ${landmarkBlocks.length} blocks; extras share a block.`)
  const landmarkBuildings: Building[] = LANDMARKS.map((l, i) => {
    const c = landmarkBlocks[i % landmarkBlocks.length]
    return { x: c.x, z: c.z, w: 12, d: 12, h: 44 + (i % 2) * 6, seed: 0.5 + i * 0.07, accent: l.color, tag: `landmark:${l.id}` }
  })

  const buildings = generateCity({
    cols: COLS,
    rows: ROWS,
    pitch: G_PITCH,
    street: G_STREET,
    seed: 7331,
    lotGap: 3,
    landmarks: [spawnB, summitB, ...landmarkBuildings],
    height: (x, z, r) => {
      const center = Math.exp(-(x * x + z * z) / 3600)
      return 12 + r() * 20 + center * 10 * r()
    },
    accent: (x, z) => zoneColor(districtIndex(x, z)),
  })

  const boxes: Box[] = buildings.map((b) => ({
    minX: b.x - b.w / 2,
    maxX: b.x + b.w / 2,
    minZ: b.z - b.d / 2,
    maxZ: b.z + b.d / 2,
    top: b.h,
    b,
  }))

  const anchors: Anchor[] = []
  boxes.forEach((box) => {
    const b = box.b
    const add = (x: number, z: number) => anchors.push({ pos: new THREE.Vector3(x, b.h, z), box })
    for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) add(b.x + sx * b.w, b.z + sz * b.d)
    if (b.w > 9) for (const sz of [-0.5, 0.5]) add(b.x, b.z + sz * b.d)
    if (b.d > 9) for (const sx of [-0.5, 0.5]) add(b.x + sx * b.w, b.z)
  })

  // Badges: spread each zone's badges over its district, alternating rooftop and mid-air.
  const special = new Set<Building>([spawnB, summitB, ...landmarkBuildings])
  const badges: PlacedBadge[] = []
  const zoneIdx = new Map(ZONES.map((z, i) => [z.id, i]))
  const usedRoofs = new Set<Building>()
  const byZone = new Map<string, BadgeDef[]>()
  BADGES.forEach((b) => byZone.set(b.zoneId, [...(byZone.get(b.zoneId) ?? []), b]))
  for (const [zoneId, defs] of byZone) {
    const districtsForZone = districts.filter((_, i) => i % Math.max(1, ZONES.length) === (zoneIdx.get(zoneId) ?? 0) % 6)
    const d = districtsForZone[0] ?? districts[0]
    const roofs = buildings
      .filter((b) => !special.has(b) && b.x > d.minX && b.x < d.maxX && b.z > d.minZ && b.z < d.maxZ)
      .sort(() => rand() - 0.5)
    defs.forEach((def, i) => {
      const roof = roofs.find((r) => !usedRoofs.has(r))
      if (i % 3 !== 2 && roof) {
        usedRoofs.add(roof)
        badges.push({ def, pos: new THREE.Vector3(roof.x, roof.h + 1.8, roof.z) })
      } else {
        // Over a street inside the district, at swinging height.
        const streetX = Math.round(((d.minX + d.maxX) / 2) / G_PITCH) * G_PITCH
        const z = d.minZ + 8 + rand() * (d.maxZ - d.minZ - 16)
        const alongX = rand() < 0.5
        const pos = alongX
          ? new THREE.Vector3(d.minX + 8 + rand() * (d.maxX - d.minX - 16), 12 + rand() * 12, Math.round(((d.minZ + d.maxZ) / 2) / G_PITCH) * G_PITCH)
          : new THREE.Vector3(streetX, 12 + rand() * 12, z)
        badges.push({ def, pos })
      }
    })
  }

  const landmarks: PlacedLandmark[] = LANDMARKS.map((def, i) => {
    const b = landmarkBuildings[i]
    return { def, building: b, pos: new THREE.Vector3(b.x, b.h, b.z) }
  })

  return {
    buildings,
    boxes,
    anchors,
    badges,
    landmarks,
    districts,
    summit: summitB,
    vehicles: [],
    spawn: new THREE.Vector3(spawnB.x, spawnB.h, spawnB.z),
    bounds: { minX: -HALF_X - 12, maxX: HALF_X + 12, minZ: -HALF_Z - 12, maxZ: HALF_Z + 12 },
  }
}

export function districtAt(level: Level, x: number, z: number): District | null {
  return level.districts.find((d) => x >= d.minX && x < d.maxX && z >= d.minZ && z < d.maxZ) ?? null
}
