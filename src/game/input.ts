/** Keyboard, mouse (pointer lock with a drag fallback) and touch in one place. */

export interface InputFrame {
  move: { x: number; y: number }
  lookX: number
  lookY: number
  jump: boolean
  webPressed: boolean
  webReleased: boolean
  webHeld: boolean
  zipHeld: boolean
  zipPressed: boolean
  /** True for the frame in which the player gave any look input. */
  looked: boolean
}

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
}

export class Input {
  private keys = new Set<string>()
  private lookX = 0
  private lookY = 0
  private jumpQueued = false
  private webDown = false
  private webPressedQ = false
  private webReleasedQ = false
  private zipDown = false
  private zipPressedQ = false
  private dragging = false
  private joy = { x: 0, y: 0 }
  private el: HTMLElement | null = null
  locked = false
  /** Mouse capture does not work here, so dragging looks around instead. */
  lockFailed = false
  private everLocked = false
  private retry = 0
  private retried = false
  enabled = false
  sensitivity = 0.0024

  onPause: () => void = () => {}
  onLockChange: (locked: boolean) => void = () => {}

  attach(el: HTMLElement) {
    this.el = el
    window.addEventListener('keydown', this.keydown)
    window.addEventListener('keyup', this.keyup)
    window.addEventListener('blur', this.clear)
    document.addEventListener('pointerlockchange', this.lockchange)
    document.addEventListener('pointerlockerror', this.lockerror)
    window.addEventListener('mousemove', this.mousemove)
    el.addEventListener('mousedown', this.mousedown)
    window.addEventListener('mouseup', this.mouseup)
    el.addEventListener('contextmenu', this.prevent)
  }

  detach() {
    window.removeEventListener('keydown', this.keydown)
    window.removeEventListener('keyup', this.keyup)
    window.removeEventListener('blur', this.clear)
    document.removeEventListener('pointerlockchange', this.lockchange)
    document.removeEventListener('pointerlockerror', this.lockerror)
    window.removeEventListener('mousemove', this.mousemove)
    this.el?.removeEventListener('mousedown', this.mousedown)
    window.removeEventListener('mouseup', this.mouseup)
    this.el?.removeEventListener('contextmenu', this.prevent)
    window.clearTimeout(this.retry)
    this.releaseLock()
  }

  /** Capture the mouse. Call from a click or key press. */
  requestLock() {
    this.retried = false
    this.lock()
  }

  private lock() {
    if (!this.el || this.lockFailed || !this.el.requestPointerLock) return
    try {
      const r = this.el.requestPointerLock() as unknown
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(this.lockerror)
    } catch {
      this.lockerror()
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock()
  }

  // Touch API -------------------------------------------------------------
  setJoystick(x: number, y: number) {
    this.joy.x = x
    this.joy.y = y
  }
  addLook(dx: number, dy: number) {
    this.lookX += dx
    this.lookY += dy
  }
  setWeb(down: boolean) {
    if (down && !this.webDown) this.webPressedQ = true
    if (!down && this.webDown) this.webReleasedQ = true
    this.webDown = down
  }
  pressJump() {
    this.jumpQueued = true
  }
  setZip(down: boolean) {
    if (down && !this.zipDown) this.zipPressedQ = true
    this.zipDown = down
  }

  /** Snapshot for this frame; clears one-shot flags. */
  frame(): InputFrame {
    let x = this.joy.x
    let y = this.joy.y
    for (const k of this.keys) {
      const m = MOVE_KEYS[k]
      if (m) {
        x += m[0]
        y += m[1]
      }
    }
    const len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    const f: InputFrame = {
      move: { x, y },
      lookX: this.lookX,
      lookY: this.lookY,
      jump: this.jumpQueued,
      webPressed: this.webPressedQ,
      webReleased: this.webReleasedQ,
      webHeld: this.webDown,
      zipHeld: this.zipDown,
      zipPressed: this.zipPressedQ,
      looked: this.lookX !== 0 || this.lookY !== 0,
    }
    this.lookX = 0
    this.lookY = 0
    this.jumpQueued = false
    this.webPressedQ = false
    this.webReleasedQ = false
    this.zipPressedQ = false
    return f
  }

  clear = () => {
    this.keys.clear()
    this.joy = { x: 0, y: 0 }
    if (this.webDown) this.webReleasedQ = true
    this.webDown = false
    this.zipDown = false
    this.dragging = false
  }

  private prevent = (e: Event) => e.preventDefault()

  private keydown = (e: KeyboardEvent) => {
    if (!this.enabled || e.metaKey) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      this.onPause()
      return
    }
    if (MOVE_KEYS[e.code] || e.code === 'Space' || e.code.startsWith('Shift')) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Space') this.jumpQueued = true
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.setZip(true)
    if (e.code === 'KeyE' || e.code === 'KeyF') this.setWeb(true)
    this.keys.add(e.code)
  }

  private keyup = (e: KeyboardEvent) => {
    // macOS sends no keyup for keys let go while Cmd is down.
    if (e.key === 'Meta') this.clear()
    this.keys.delete(e.code)
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.setZip(false)
    if (e.code === 'KeyE' || e.code === 'KeyF') this.setWeb(false)
  }

  private mousemove = (e: MouseEvent) => {
    if (!this.enabled) return
    if (this.locked) {
      this.lookX += e.movementX * this.sensitivity
      this.lookY += e.movementY * this.sensitivity
    } else if (this.dragging) {
      this.lookX += e.movementX * this.sensitivity * 1.4
      this.lookY += e.movementY * this.sensitivity * 1.4
    }
  }

  private mousedown = (e: MouseEvent) => {
    if (!this.enabled) return
    if (!this.locked && !this.lockFailed) {
      // First click captures the mouse; it does not fire a web.
      this.requestLock()
      return
    }
    if (e.button === 0) this.setWeb(true)
    if (!this.locked) this.dragging = true
  }

  private mouseup = (e: MouseEvent) => {
    if (e.button === 0) this.setWeb(false)
    this.dragging = false
  }

  private lockchange = () => {
    this.locked = document.pointerLockElement === this.el
    if (this.locked) this.everLocked = true
    else this.clear()
    this.onLockChange(this.locked)
  }

  private lockerror = () => {
    if (!this.everLocked) {
      this.lockFailed = true
      return
    }
    // Browsers refuse to capture the mouse again for about a second after Esc. It has worked here, so
    // ask once more when that has passed; failing that, the next click captures it.
    if (this.retried) return
    this.retried = true
    window.clearTimeout(this.retry)
    this.retry = window.setTimeout(() => {
      if (this.enabled && !this.locked) this.lock()
    }, 1300)
  }
}
