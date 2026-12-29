import { useEffect, useRef } from 'react'
import { rig, type Side } from './rig'

export interface Toss {
  side: Side
  /** Where the line sticks, in CSS pixels. */
  to: { x: number; y: number }
  /** Called when the line lands. */
  onAttach: () => void
}

let fire: ((t: Toss) => void) | null = null

/** Throw a web line from a palm of the portrait to a point on screen. False when the layer is not mounted. */
export function tossWeb(t: Toss) {
  if (!fire) return false
  fire(t)
  return true
}

/** The wrist leads, the line flies, sticks, holds, then fades (seconds). */
const LEAD = 0.06
const FLY = 0.2
const HOLD = 0.5
const FADE = 0.4
const SPOKES = 8

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/**
 * SVG layer between the 3D portrait and the floating nodes. The palm positions
 * come from the scene every frame, so the line stays on the hand while it bends.
 */
export function WebLayer() {
  const svg = useRef<SVGSVGElement>(null)
  const main = useRef<SVGPathElement>(null)
  const twin = useRef<SVGPathElement>(null)
  const splat = useRef<SVGGElement>(null)
  const burst = useRef<SVGCircleElement>(null)

  useEffect(() => {
    let raf = 0
    fire = (toss) => {
      cancelAnimationFrame(raf)
      const el = svg.current
      const m = main.current
      const tw = twin.current
      const sp = splat.current
      const bu = burst.current
      if (!el || !m || !tw || !sp || !bu) {
        toss.onAttach()
        return
      }
      const t0 = performance.now()
      const to = toss.to
      let attached = false
      el.style.opacity = '1'
      const tick = () => {
        const s = (performance.now() - t0) / 1000 / rig.slow
        const hand = rig.hands[toss.side]
        const from = hand.ok ? hand : { x: toss.side === 'L' ? 0 : window.innerWidth, y: window.innerHeight }
        const fly = clamp01((s - LEAD) / FLY)
        const ext = 1 - Math.pow(1 - fly, 3)
        const after = Math.max(0, s - LEAD - FLY)
        if (fly >= 1 && !attached) {
          attached = true
          toss.onAttach()
        }
        const dx = to.x - from.x
        const dy = to.y - from.y
        const len = Math.hypot(dx, dy) || 1
        const nx = -dy / len
        const ny = dx / len
        const tipX = from.x + dx * ext
        const tipY = from.y + dy * ext
        const seg = len * ext
        // Taut in flight; after it sticks it shivers, then slackens a little.
        const wob = attached ? Math.sin(after * 42) * Math.exp(-after * 7) * seg * 0.05 : 0
        const sag = seg * (attached ? 0.03 + 0.04 * clamp01(after * 2.5) : 0.025)
        const cx = (from.x + tipX) / 2 + nx * wob
        const cy = (from.y + tipY) / 2 + ny * wob + sag
        m.setAttribute('d', `M${from.x},${from.y} Q${cx},${cy} ${tipX},${tipY}`)
        tw.setAttribute('d', `M${from.x + 1.5},${from.y + 1} Q${cx - nx * 5},${cy - ny * 5 + 2} ${tipX},${tipY}`)
        // A flash at the palm on release, a splat where it sticks.
        const b = clamp01(s / 0.42)
        bu.setAttribute('cx', String(from.x))
        bu.setAttribute('cy', String(from.y))
        bu.setAttribute('r', String(3 + 26 * b))
        bu.style.opacity = String(0.9 * (1 - b))
        const k = attached ? clamp01(after / 0.22) : 0
        const pop = k === 0 ? 0 : 1 + 0.35 * Math.sin(k * Math.PI) * (1 - k * 0.5)
        sp.setAttribute('transform', `translate(${tipX} ${tipY}) scale(${pop.toFixed(3)})`)
        sp.style.opacity = String(k)
        el.style.opacity = String(1 - clamp01((after - HOLD) / FADE))
        if (s < LEAD + FLY + HOLD + FADE) raf = requestAnimationFrame(tick)
        else el.style.opacity = '0'
      }
      raf = requestAnimationFrame(tick)
    }
    return () => {
      fire = null
      cancelAnimationFrame(raf)
    }
  }, [])

  const spokes = Array.from({ length: SPOKES }, (_, i) => {
    const a = (i / SPOKES) * Math.PI * 2
    return `M0,0 L${(Math.cos(a) * 18).toFixed(2)},${(Math.sin(a) * 18).toFixed(2)}`
  }).join(' ')
  const ring = (r: number) =>
    Array.from({ length: SPOKES + 1 }, (_, i) => {
      const a = (i / SPOKES) * Math.PI * 2
      const rr = i % 2 ? r * 0.86 : r
      return `${i === 0 ? 'M' : 'L'}${(Math.cos(a) * rr).toFixed(2)},${(Math.sin(a) * rr).toFixed(2)}`
    }).join(' ')

  return (
    <svg ref={svg} className="me-web" aria-hidden="true">
      <circle ref={burst} className="webshot__burst" r="0" />
      <path ref={main} className="webshot__strand" />
      <path ref={twin} className="webshot__strand webshot__strand--twin" />
      <g ref={splat} className="webshot__splat" style={{ opacity: 0 }}>
        <path d={spokes} />
        <path d={ring(7)} />
        <path d={ring(13)} />
      </g>
    </svg>
  )
}
