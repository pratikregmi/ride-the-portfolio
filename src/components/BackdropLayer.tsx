import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useUI, actions } from '../lib/ui'
import { markReady } from '../lib/boot'
import { ErrorBoundary } from './ErrorBoundary'
import { mulberry32 } from '../scene/cityLayout'

const Backdrop = lazy(() => import('../scene/Backdrop'))

/** Static SVG skyline for lite mode, reduced data or devices without WebGL. */
function LiteSkyline() {
  const layers = useMemo(() => {
    const rand = mulberry32(7)
    return [0, 1, 2].map((layer) => {
      const buildings: { x: number; w: number; h: number; windows: { x: number; y: number }[] }[] = []
      let x = -20
      while (x < 1460) {
        const w = 30 + rand() * (70 - layer * 10)
        const h = 120 + rand() * (380 - layer * 90) + (layer === 0 && rand() < 0.15 ? 160 : 0)
        const windows: { x: number; y: number }[] = []
        if (layer === 2) {
          for (let wy = 900 - h + 14; wy < 880; wy += 16)
            for (let wx = x + 6; wx < x + w - 6; wx += 10) if (rand() < 0.22) windows.push({ x: wx, y: wy })
        }
        buildings.push({ x, w, h, windows })
        x += w + 4 + rand() * 10
      }
      return buildings
    })
  }, [])
  const fills = ['#0b0f1f', '#090c18', '#070912']
  return (
    <svg className="lite-skyline" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <radialGradient id="glow" cx="50%" cy="100%" r="80%">
          <stop offset="0%" stopColor="#3a0b1c" />
          <stop offset="45%" stopColor="#0d1638" />
          <stop offset="100%" stopColor="#05060b" />
        </radialGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#glow)" />
      {layers.map((buildings, li) => (
        <g key={li} fill={fills[li]}>
          {buildings.map((b, i) => (
            <rect key={i} x={b.x} y={900 - b.h} width={b.w} height={b.h} />
          ))}
          {li === 2 &&
            buildings.flatMap((b, i) =>
              b.windows.map((w, j) => (
                <rect key={`${i}-${j}`} x={w.x} y={w.y} width="4" height="6" fill={j % 7 === 0 ? '#8fb4ff' : '#ffcf8a'} opacity="0.55" />
              )),
            )}
        </g>
      ))}
    </svg>
  )
}

export function BackdropLayer() {
  const lite = useUI((s) => s.lite)
  const reduced = useUI((s) => s.reducedMotion)
  const gameOpen = useUI((s) => s.gameOpen)
  const ready = useUI((s) => s.ready)
  const shade = useRef<HTMLDivElement>(null)
  /** True once the city has drawn its first frames. */
  const [drawn, setDrawn] = useState(false)

  useEffect(() => {
    const onScroll = () => {
      const fade = Math.min(1, window.scrollY / (window.innerHeight * 0.8))
      if (shade.current) shade.current.style.opacity = String(0.08 + fade * 0.5)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (lite) {
      const t = window.setTimeout(markReady, 350)
      return () => window.clearTimeout(t)
    }
  }, [lite])

  const onDrawn = () => {
    setDrawn(true)
    markReady()
  }

  return (
    <div className={`backdrop${lite || drawn ? ' is-drawn' : ''}`} aria-hidden="true">
      {lite ? (
        <LiteSkyline />
      ) : (
        <ErrorBoundary
          fallback={<LiteSkyline />}
          onError={() => {
            actions.setLite(true)
            markReady()
          }}
        >
          <Suspense fallback={null}>
            <Backdrop paused={gameOpen} started={ready && drawn} reduced={reduced} onReady={onDrawn} />
          </Suspense>
        </ErrorBoundary>
      )}
      <div ref={shade} className="backdrop__shade" />
      <div className="backdrop__vignette" />
    </div>
  )
}
