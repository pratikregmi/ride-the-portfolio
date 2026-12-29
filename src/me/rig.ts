/**
 * Shared, mutable state between the DOM layer and the 3D scene of the portrait
 * page. Written by pointer handlers, read every frame; no React re-renders.
 */
import type { SectionId } from './intents'

/** The source photo and its plane in the scene. */
export const IMG = { w: 960, h: 1280 }
export const PLANE = { w: 3, h: 4 }

/** Image pixel -> plane coordinates (x right, y up), before depth. */
export function planeXY(x: number, y: number): [number, number] {
  return [(x / IMG.w - 0.5) * PLANE.w, (0.5 - y / IMG.h) * PLANE.h]
}

/** Landmarks measured on the photo (pixels) and their normalised depth (0 far, 1 near). */
export const LANDMARKS = {
  head: { x: 400, y: 455, depth: 0.32 },
  /** Top of the spine, behind the face: the head turns around it. */
  neckPivot: { x: 388, y: 560, depth: 0.12 },
  chest: { x: 470, y: 780, depth: 0.36 },
  speech: { x: 600, y: 330, depth: 0.36 },
  /** Palms, where a web line leaves the hand, and the wrists they bend at. */
  palmL: { x: 72, y: 1138, depth: 0.82 },
  palmR: { x: 896, y: 1072, depth: 0.81 },
  wristL: { x: 26, y: 1062, depth: 0.78 },
  wristR: { x: 924, y: 990, depth: 0.75 },
}

/** Centres of the two lenses (pixels), for what he looks at to show in the glass. */
export const LENSES = [
  { x: 416, y: 451 },
  { x: 502, y: 446 },
]

/** Displacement in scene units for depth = 1. */
export const DEPTH_SCALE = 2.2

export type NodeId = SectionId | 'game' | 'ride'

export interface NodeDef {
  id: NodeId
  label: string
  /** Short line under the label. */
  meta: string
  /** Placement: x and y as fractions of the view at depth z (scene units). */
  at: [number, number, number]
}

export const rig = {
  /** Pointer in normalised device coordinates (-1..1, y up). */
  pointer: { x: 0, y: 0, last: -1e9, inside: false },
  /** Orbit offsets added by dragging. */
  drag: { yaw: 0, pitch: 0, active: false },
  /** Node the visitor is pointing at or has focused. */
  hovered: null as NodeId | null,
  /** True while the pointer is over the person (not the background). */
  overPerson: false,
  /** Seconds (performance clock) of the last tap on the portrait, for the nod. */
  nodAt: -10,
  /** 0..1 while the speech bubble is typing. */
  talking: 0,
  panel: null as SectionId | null,
  /** Layout: nodes float around the portrait, or sit in a dock (narrow screens). */
  docked: false,
  reduced: false,
  /** True once the portrait has fully appeared. */
  revealed: false,
  /** Resting camera position, which the depth displacement is computed from. */
  cam0: { x: 0, y: 0, z: 7 },
  /** The node he was last sent to (seconds, performance clock), and where it is on screen (NDC). */
  focus: { id: null as NodeId | null, at: -10, x: 0, y: 0 },
  /** The last web throw: which hand (L is on the left of the picture) and when. */
  toss: { side: 'L' as Side, at: -10 },
  /** Debug only (?debug&slow=N): stretches the throw and the glance N times, to inspect them. */
  slow: 1,
  /** Screen position (CSS pixels) of each palm, written by the scene every frame. */
  hands: { L: { x: 0, y: 0, ok: false }, R: { x: 0, y: 0, ok: false } },
}

export type Side = 'L' | 'R'

/** Seconds on the clock the rig uses for its timestamps. */
export const now = () => performance.now() / 1000

/** World positions of the nodes, refreshed by the scene every frame. */
export const nodeWorld = new Map<NodeId, { x: number; y: number; z: number }>()

/** DOM elements placed by the scene each frame. */
export const anchors = new Map<string, HTMLElement>()

export function setAnchor(id: string, el: HTMLElement | null) {
  if (el) anchors.set(id, el)
  else anchors.delete(id)
}
