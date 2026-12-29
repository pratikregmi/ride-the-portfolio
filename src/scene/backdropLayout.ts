import * as THREE from 'three'
import { generateCity, type Building } from './cityLayout'
import type { SceneSection } from '../lib/sections'

export const PITCH = 32
export const STREET = 10

const RED = '#ff2d45'
const BLUE = '#2f6bff'
const CYAN = '#57d8ff'

export const LANDMARKS = {
  hero: { x: 16, z: 16, w: 18, d: 18, h: 58, seed: 0.42, accent: BLUE, tag: 'hero' },
  holo: { x: -48, z: 16, w: 16, d: 16, h: 40, seed: 0.77, accent: CYAN, tag: 'holo' },
  labA: { x: 75, z: -48, w: 10, d: 20, h: 84, seed: 0.13, accent: BLUE, tag: 'lab' },
  labB: { x: 86.5, z: -44, w: 8, d: 12, h: 66, seed: 0.58, accent: RED, tag: 'lab' },
  spire: { x: -16, z: -80, w: 16, d: 16, h: 112, seed: 0.91, accent: BLUE, tag: 'spire' },
} satisfies Record<string, Building>

/** Where the hero avatar lands: front edge of the hero tower roof. */
export const PERCH = new THREE.Vector3(14, LANDMARKS.hero.h, LANDMARKS.hero.z + LANDMARKS.hero.d / 2 - 0.5)
export const HOLO_SPOT = new THREE.Vector3(LANDMARKS.holo.x, LANDMARKS.holo.h, LANDMARKS.holo.z)

export function buildBackdropCity(small: boolean): Building[] {
  const cols = small ? 8 : 12
  return generateCity({
    cols,
    rows: cols,
    pitch: PITCH,
    street: STREET,
    seed: 20261225,
    landmarks: Object.values(LANDMARKS),
    height: (x, z, rand) => {
      const d = Math.hypot(x, z + 20)
      let h = 6 + Math.pow(rand(), 1.6) * 28 + 34 * Math.exp(-Math.pow(d / 120, 2)) * rand()
      if (rand() < 0.06) h += 28
      return h
    },
    accent: (_x, _z, rand) => {
      const r = rand()
      return r < 0.45 ? RED : r < 0.85 ? BLUE : CYAN
    },
  })
}

export interface Waypoint {
  pos: THREE.Vector3
  focus: THREE.Vector3
  /** Sideways offset of the look target, in world units. Positive pushes the focus left on screen. */
  shift: number
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export const WAYPOINTS: Record<SceneSection, Waypoint> = {
  home: { pos: PERCH.clone().add(v(-4.8, 1.6, 7.6)), focus: PERCH.clone().add(v(0, 0.8, 0)), shift: -3 },
  about: { pos: HOLO_SPOT.clone().add(v(9, 4.4, 12)), focus: HOLO_SPOT.clone().add(v(0, 2.4, 0)), shift: 3.6 },
  experience: { pos: v(0, 72, 150), focus: v(0, 4, -30), shift: 0 },
  skills: { pos: v(120, 150, 160), focus: v(0, 10, -10), shift: 0 },
  projects: { pos: v(22, 100, 66), focus: v(80, 52, -46), shift: -16 },
  play: { pos: v(-4, 2.6, 62), focus: v(9, 34, 12), shift: 0 },
  achievements: { pos: v(46, 74, 54), focus: v(16, 60, 16), shift: 0 },
  contact: { pos: v(-30, 62, 232), focus: v(0, 40, -40), shift: 0 },
}
