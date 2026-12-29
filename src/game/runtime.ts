import type { Building } from '../scene/cityLayout'
import { Input } from './input'
import { buildLevel, type District, type Level, type PlacedBadge, type PlacedLandmark } from './level'
import { createPlayer, resetPlayer, type Player } from './physics'

export type GameStatus = 'intro' | 'playing' | 'paused' | 'discovery' | 'complete'

export interface GameEvents {
  onCollect: (badge: PlacedBadge) => void
  onDiscover: (landmark: PlacedLandmark) => void
  onFirstSwing: () => void
  onFirstClimb: () => void
  onRoof: (count: number) => void
  onSummit: () => void
  onZone: (district: District | null) => void
}

/** Mutable game state shared by the 3D loop and the React UI. */
export interface GameRuntime {
  level: Level
  player: Player
  input: Input
  status: GameStatus
  collected: Set<string>
  discovered: Set<string>
  roofs: Set<Building>
  swings: number
  time: number
  summitReached: boolean
  firstSwing: boolean
  firstClimb: boolean
  zoneId: string | null
  cam: { yaw: number; pitch: number; idle: number }
  events: GameEvents
  /** DOM nodes the frame loop writes to directly (no React re-render per frame). */
  hud: { timer: HTMLElement | null; reticle: HTMLElement | null; labels: (HTMLElement | null)[] }
}

const noop = () => {}
/** Camera yaw that looks from the spawn roof toward the city centre (+x, +z). */
const START_YAW = -Math.PI * 0.75

export function createRuntime(): GameRuntime {
  const level = buildLevel()
  return {
    level,
    player: createPlayer(level.spawn),
    input: new Input(),
    status: 'intro',
    collected: new Set(),
    discovered: new Set(),
    roofs: new Set(),
    swings: 0,
    time: 0,
    summitReached: false,
    firstSwing: false,
    firstClimb: false,
    zoneId: null,
    cam: { yaw: START_YAW, pitch: 0.28, idle: 0 },
    events: { onCollect: noop, onDiscover: noop, onFirstSwing: noop, onFirstClimb: noop, onRoof: noop, onSummit: noop, onZone: noop },
    hud: { timer: null, reticle: null, labels: [] },
  }
}

export function resetRuntime(rt: GameRuntime) {
  resetPlayer(rt.player, rt.level.spawn)
  rt.collected.clear()
  rt.discovered.clear()
  rt.roofs.clear()
  rt.swings = 0
  rt.time = 0
  rt.summitReached = false
  rt.firstSwing = false
  rt.firstClimb = false
  rt.zoneId = null
  rt.cam.yaw = START_YAW
  rt.cam.pitch = 0.28
  rt.cam.idle = 0
}
