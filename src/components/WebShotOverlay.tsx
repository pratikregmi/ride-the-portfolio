import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { registerWebShot } from '../lib/webshot'

const SPOKES = 8

/**
 * Full-screen SVG layer. When navigation fires a web, a strand travels from
 * the clicked control to the middle of the screen, sticks with a splat, then
 * reels in while the page travels to the destination.
 */
export function WebShotOverlay() {
  const svg = useRef<SVGSVGElement>(null)
  const main = useRef<SVGPathElement>(null)
  const twin = useRef<SVGPathElement>(null)
  const splat = useRef<SVGGElement>(null)
  const burst = useRef<SVGCircleElement>(null)
  const timeline = useRef<gsap.core.Timeline | null>(null)

  useEffect(
    () =>
      registerWebShot((shot) => {
        const el = svg.current
        if (!el || !main.current || !twin.current || !splat.current || !burst.current) {
          shot.onAttach()
          return
        }
        timeline.current?.progress(1).kill()
        const W = window.innerWidth
        const H = window.innerHeight
        const from = shot.from
        const to = { x: W * (0.4 + Math.random() * 0.2), y: H * (0.6 + Math.random() * 0.08) }
        const st = { ext: 0, wob: 1, retract: 0, lift: 0 }
        const dx = to.x - from.x
        const dy = to.y - from.y
        const len = Math.hypot(dx, dy) || 1
        const nx = -dy / len
        const ny = dx / len

        const draw = () => {
          const tipX = from.x + dx * st.ext
          const tipY = from.y + dy * st.ext - st.lift * H * 0.35
          const ox = from.x + (tipX - from.x) * st.retract
          const oy = from.y + (tipY - from.y) * st.retract
          const mx = (ox + tipX) / 2
          const my = (oy + tipY) / 2
          const segLen = Math.hypot(tipX - ox, tipY - oy)
          const sag = segLen * 0.06 * (1 - st.retract)
          const wob = Math.sin(st.wob * 14) * st.wob * segLen * 0.08
          const cx = mx + nx * wob
          const cy = my + ny * wob + sag
          main.current!.setAttribute('d', `M${ox},${oy} Q${cx},${cy} ${tipX},${tipY}`)
          twin.current!.setAttribute('d', `M${ox + 1.5},${oy} Q${cx - nx * 6},${cy - ny * 6 + 2} ${tipX},${tipY}`)
          splat.current!.setAttribute('transform', `translate(${tipX} ${tipY})`)
        }

        gsap.set(el, { opacity: 1 })
        gsap.set(splat.current, { scale: 0, opacity: 0, transformOrigin: '0 0' })
        gsap.set(burst.current, { attr: { cx: from.x, cy: from.y, r: 2 }, opacity: 0.9 })
        draw()
        timeline.current = gsap
          .timeline({ onComplete: () => void gsap.set(el, { opacity: 0 }) })
          .to(burst.current, { attr: { r: 26 }, opacity: 0, duration: 0.45, ease: 'power2.out' }, 0)
          .to(st, { ext: 1, duration: 0.24, ease: 'power2.out', onUpdate: draw }, 0)
          .add(() => shot.onAttach())
          .to(splat.current, { scale: 1, opacity: 1, duration: 0.25, ease: 'back.out(3)' })
          .to(st, { wob: 0, duration: 0.6, ease: 'power3.out', onUpdate: draw }, '<')
          .to(st, { retract: 1, lift: 1, duration: 0.85, ease: 'power2.inOut', onUpdate: draw }, '<0.12')
          .to(el, { opacity: 0, duration: 0.3 }, '-=0.3')
      }),
    [],
  )

  const spokes = Array.from({ length: SPOKES }, (_, i) => {
    const a = (i / SPOKES) * Math.PI * 2
    return `M0,0 L${Math.cos(a) * 22},${Math.sin(a) * 22}`
  }).join(' ')
  const ring = (r: number) =>
    Array.from({ length: SPOKES + 1 }, (_, i) => {
      const a = (i / SPOKES) * Math.PI * 2
      const rr = i % 2 ? r * 0.86 : r
      return `${i === 0 ? 'M' : 'L'}${Math.cos(a) * rr},${Math.sin(a) * rr}`
    }).join(' ')

  return (
    <svg ref={svg} className="webshot" aria-hidden="true" style={{ opacity: 0 }}>
      <circle ref={burst} className="webshot__burst" r="0" />
      <path ref={main} className="webshot__strand" />
      <path ref={twin} className="webshot__strand webshot__strand--twin" />
      <g ref={splat} className="webshot__splat">
        <path d={spokes} />
        <path d={ring(9)} />
        <path d={ring(16)} />
      </g>
    </svg>
  )
}
