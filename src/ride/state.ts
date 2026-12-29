/**
 * Shared state for the ride. The simulation lives in plain mutable objects
 * that the frame loop updates; the few things React shows (phase, camera,
 * cards, toasts) go through a tiny external store.
 */
import { useSyncExternalStore } from 'react'
import { createBike, type Controls } from './bike'
import { createPilot, buildRoute } from './route'
import { createTraffic } from './traffic'
import { buildGrid, buildWorld, EDGE, HALF, keepLeft } from './world'

export const world = buildWorld()
export const grid = buildGrid(world.boxes)
export const route = buildRoute(world)

/** 'pillion' is the passenger's seat behind the rider. */
export type CamMode = 'chase' | 'pillion' | 'helmet' | 'cinema'
export type Phase = 'intro' | 'ride' | 'paused'

export const sim = {
  bike: createBike(world.spawn.x, world.spawn.z, world.spawn.heading),
  controls: { throttle: 0, brake: 0, reverse: 0, steer: 0 } as Controls,
  pilot: createPilot(),
  cars: createTraffic(46, world.spawn.x, world.spawn.z),
  visited: new Set<string>(),
  /** Signal clock (s). Starts so the first light out of the plaza is green. */
  clock: 3,
  /** Stop the rider is at, if any. */
  near: null as string | null,
  district: null as string | null,
  /** Stop the arrow points to, written by the scene. */
  next: null as string | null,
  /** What the guide has said: hello, and the last stop he introduced. */
  greeted: false,
  introduced: null as string | null,
}

export interface Toast {
  key: number
  title: string
  body: string
  color: string
  chips?: string[]
}

export interface UiState {
  phase: Phase
  cam: CamMode
  auto: boolean
  visited: string[]
  /** Stop card on screen. */
  card: string | null
  toast: Toast | null
  done: boolean
  showMap: boolean
}

let state: UiState = { phase: 'intro', cam: 'chase', auto: false, visited: [], card: null, toast: null, done: false, showMap: true }
const listeners = new Set<() => void>()

export const ui = {
  get: () => state,
  set(patch: Partial<UiState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  },
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
}

export function useUi() {
  return useSyncExternalStore(ui.subscribe, ui.get, ui.get)
}

let toastKey = 0
export function showToast(t: Omit<Toast, 'key'>) {
  ui.set({ toast: { ...t, key: ++toastKey } })
}

/** DOM nodes the frame loop writes straight into, so the HUD never re-renders React. */
export const hud = {
  speed: null as HTMLElement | null,
  gear: null as HTMLElement | null,
  rpm: null as HTMLElement | null,
  nextName: null as HTMLElement | null,
  nextDist: null as HTMLElement | null,
  arrow: null as HTMLElement | null,
  map: null as HTMLCanvasElement | null,
  signal: null as HTMLElement | null,
  fps: null as HTMLElement | null,
}

/** Put the bike back on its line at the spawn, facing out of the plaza. */
export function resetBike() {
  const b = createBike(world.spawn.x, world.spawn.z, world.spawn.heading)
  Object.assign(sim.bike, b)
  sim.pilot = createPilot()
}

/** Stand the bike up on the left-hand side of the nearest street, facing the way it was going, clear of traffic. */
export function recoverBike() {
  const b = sim.bike
  // Out by the barrier, face back into the city.
  const fx = Math.abs(b.x) > HALF - 8 ? -b.x : Math.sin(b.heading)
  const fz = Math.abs(b.z) > HALF - 8 ? -b.z : Math.cos(b.heading)
  const ways = [keepLeft(b.x, b.z, 0, fz < 0 ? -1 : 1, Infinity), keepLeft(b.x, b.z, fx < 0 ? -1 : 1, 0, Infinity)]
  const alongZ = Math.abs(ways[0]!.x - b.x) <= Math.abs(ways[1]!.z - b.z)
  const p = ways[alongZ ? 0 : 1]!
  const dir = (alongZ ? fz : fx) < 0 ? -1 : 1
  const from = alongZ ? p.z : p.x
  const end = EDGE - 8
  // Back along the street, then ahead, until no car is close.
  for (const off of [0, -8, 8, -16, 16, -24, 24, -32, 32]) {
    const u = Math.max(-end, Math.min(end, from + off * dir))
    const x = alongZ ? p.x : u
    const z = alongZ ? u : p.z
    const free = sim.cars.every((c) => Math.hypot(c.x - x, c.z - z) > c.spec.long / 2 + 4.7)
    if (!free && off !== 32) continue
    const heading = alongZ ? (dir > 0 ? 0 : Math.PI) : (dir * Math.PI) / 2
    Object.assign(b, createBike(x, z, heading), { odometer: b.odometer, topSpeed: b.topSpeed })
    break
  }
  sim.pilot.stuck = 0
  sim.pilot.back = 0
}
