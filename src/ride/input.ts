/**
 * Rider input: keyboard, on-screen touch pads and a gamepad, merged into one
 * set of controls. Steering is smoothed like a real bar input, so a key press
 * leans the bike progressively rather than snapping it over.
 */
import type { Controls } from './bike'

export type Action = 'horn' | 'camera' | 'auto' | 'pause' | 'start' | 'map' | 'reset'

const keys = new Set<string>()
export const touch = { left: 0, right: 0, gas: 0, brake: 0 }
let steerSmooth = 0
let lastPad: boolean[] = []

const THROTTLE = ['ArrowUp', 'KeyW']
/** Brake, and back up once stopped. Space only ever brakes, so it can hold the bike still. */
const BRAKE = ['ArrowDown', 'KeyS']
const HAND_BRAKE = ['Space']
const LEFT = ['ArrowLeft', 'KeyA']
const RIGHT = ['ArrowRight', 'KeyD']
const ACTIONS: Record<string, Action> = { KeyH: 'horn', KeyC: 'camera', KeyT: 'auto', KeyP: 'pause', Escape: 'pause', KeyM: 'map', KeyR: 'reset' }
const DRIVE = new Set([...THROTTLE, ...BRAKE, ...HAND_BRAKE, ...LEFT, ...RIGHT])

const down = (list: string[]) => list.some((k) => keys.has(k))

/**
 * Listen for keys. `onAction` gets the one-shot commands. The riding keys are only taken over while
 * `riding()` is true, so Space and the arrows work on the menus as usual. Returns a cleanup.
 */
export function bindKeys(onAction: (a: Action) => void, riding: () => boolean) {
  const kd = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (DRIVE.has(e.code)) {
      if (!riding()) return
      // Space and the arrows would otherwise scroll or press a focused button.
      e.preventDefault()
      keys.add(e.code)
      return
    }
    const a = ACTIONS[e.code]
    if (a && !e.repeat) {
      e.preventDefault()
      onAction(a)
    }
  }
  const ku = (e: KeyboardEvent) => {
    // macOS sends no keyup for keys let go while Cmd is down, which would leave the throttle open.
    if (e.key === 'Meta') keys.clear()
    // Some browsers press a focused button when Space comes up, not when it goes down.
    if (e.code === 'Space' && keys.has(e.code)) e.preventDefault()
    keys.delete(e.code)
  }
  const clear = () => keys.clear()
  window.addEventListener('keydown', kd)
  window.addEventListener('keyup', ku)
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  return () => {
    window.removeEventListener('keydown', kd)
    window.removeEventListener('keyup', ku)
    window.removeEventListener('blur', clear)
    document.removeEventListener('visibilitychange', clear)
    keys.clear()
  }
}

/**
 * Merge every input into `out`. Returns true when the rider is actively
 * giving input (used to hand control back from the autopilot).
 */
export function readControls(dt: number, out: Controls, onAction: (a: Action) => void): boolean {
  let throttle = down(THROTTLE) ? 1 : 0
  const hold = down(HAND_BRAKE)
  let brake = down(BRAKE) ? 1 : 0
  let steer = (down(RIGHT) ? 1 : 0) - (down(LEFT) ? 1 : 0)
  throttle = Math.max(throttle, touch.gas)
  brake = Math.max(brake, touch.brake)
  steer += touch.right - touch.left

  // Standard-mapping gamepad: left stick steers, right trigger is the throttle, left trigger the brake.
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
  const pad = pads && Array.from(pads).find((p) => p && p.connected)
  let analog = false
  if (pad) {
    const ax = pad.axes[0] ?? 0
    if (Math.abs(ax) > 0.12) {
      steer = ax
      analog = true
    }
    throttle = Math.max(throttle, pad.buttons[7]?.value ?? 0)
    brake = Math.max(brake, pad.buttons[6]?.value ?? 0)
    const pressed = pad.buttons.map((b) => b.pressed)
    const edge = (i: number) => pressed[i] && !lastPad[i]
    if (edge(0)) onAction('horn')
    if (edge(3)) onAction('camera')
    if (edge(2)) onAction('auto')
    if (edge(9)) onAction('start')
    lastPad = pressed
  }

  steer = Math.max(-1, Math.min(1, steer))
  if (analog) steerSmooth = steer
  else steerSmooth += (steer - steerSmooth) * Math.min(1, dt * (steer === 0 ? 7 : 3.4))
  out.throttle = throttle
  // The same lever backs the bike up once it has stopped, unless Space is holding it.
  out.reverse = hold ? 0 : brake
  if (hold) brake = 1
  out.brake = brake
  out.steer = steerSmooth
  return throttle > 0.05 || brake > 0.05 || Math.abs(steer) > 0.05
}

export function releaseAll() {
  keys.clear()
  touch.left = touch.right = touch.gas = touch.brake = 0
  steerSmooth = 0
}
