import { useRef, type PointerEvent } from 'react'
import type { Input } from './input'

const RADIUS = 56

/** Left half: dynamic joystick. Right half: drag to look. Plus action buttons. */
export function TouchControls({ input }: { input: Input }) {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const joy = useRef<{ id: number | null; ox: number; oy: number }>({ id: null, ox: 0, oy: 0 })
  const look = useRef<{ id: number | null; x: number; y: number }>({ id: null, x: 0, y: 0 })

  const placeBase = (x: number, y: number, active: boolean) => {
    const el = base.current
    if (!el) return
    el.style.left = `${x}px`
    el.style.top = `${y}px`
    el.dataset.active = active ? '1' : '0'
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    if (e.clientX < window.innerWidth * 0.45 && joy.current.id === null) {
      joy.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY }
      placeBase(e.clientX, e.clientY, true)
    } else if (look.current.id === null) {
      look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId === joy.current.id) {
      let dx = e.clientX - joy.current.ox
      let dy = e.clientY - joy.current.oy
      const len = Math.hypot(dx, dy)
      if (len > RADIUS) {
        dx = (dx / len) * RADIUS
        dy = (dy / len) * RADIUS
      }
      if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`
      input.setJoystick(dx / RADIUS, -dy / RADIUS)
    } else if (e.pointerId === look.current.id) {
      input.addLook((e.clientX - look.current.x) * 0.006, (e.clientY - look.current.y) * 0.006)
      look.current.x = e.clientX
      look.current.y = e.clientY
    }
  }

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId === joy.current.id) {
      joy.current.id = null
      input.setJoystick(0, 0)
      if (knob.current) knob.current.style.transform = ''
      placeBase(84, window.innerHeight - 110, false)
    }
    if (e.pointerId === look.current.id) look.current.id = null
  }

  const hold = (set: (down: boolean) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      set(true)
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      set(false)
    },
    onPointerCancel: () => set(false),
  })

  return (
    <div className="touch" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div ref={base} className="touch__joy" style={{ left: 84, top: 'calc(100% - 110px)' }} data-active="0" aria-hidden="true">
        <div ref={knob} className="touch__knob" />
      </div>
      <div className="touch__buttons">
        <button type="button" className="touch__btn touch__btn--zip" aria-label="Zip or dash" {...hold((d) => input.setZip(d))}>
          Zip
        </button>
        <button
          type="button"
          className="touch__btn touch__btn--jump"
          aria-label="Jump"
          onPointerDown={(e) => {
            e.stopPropagation()
            input.pressJump()
          }}
        >
          Jump
        </button>
        <button type="button" className="touch__btn touch__btn--web" aria-label="Hold to shoot a web" {...hold((d) => input.setWeb(d))}>
          Web
        </button>
      </div>
    </div>
  )
}
