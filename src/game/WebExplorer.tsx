import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Canvas } from '@react-three/fiber'
import { AnimatePresence, motion } from 'framer-motion'
import { GameScene } from './GameScene'
import { TouchControls } from './TouchControls'
import { createRuntime, resetRuntime, type GameStatus } from './runtime'
import type { District, PlacedLandmark } from './level'
import { BADGES, LANDMARKS, ZONES, formatTime } from './gameContent'
import { portfolio } from '../content/profile'
import { trapTab } from '../lib/focusTrap'
import { actions, useUI } from '../lib/ui'
import { explorer } from '../lib/explorer'
import { capabilities } from '../lib/capabilities'
import { scrollToSection } from '../lib/sections'
import { sound } from '../lib/sound'
import { SoundToggle } from '../components/SoundToggle'
import './game.css'

interface Toast {
  id: number
  kind: 'badge' | 'achievement' | 'zone' | 'tip'
  title: string
  body: string
  meta?: string
  color?: string
}

let toastId = 0

const DESKTOP_CONTROLS: [string, string][] = [
  ['W A S D', 'Run and steer'],
  ['Mouse', 'Look'],
  ['Click', 'Web: tap to stick and tap again to let go, or hold to swing (E works too)'],
  ['Into a wall', 'Run into any building to climb it: W and S climb, A and D move along'],
  ['Space', 'Jump · let go of the web · leap off a wall'],
  ['Shift', 'Zip along the web · air dash · sprint · climb faster'],
  ['M', 'Sound on or off'],
  ['Esc', 'Pause'],
]
const TOUCH_CONTROLS: [string, string][] = [
  ['Left thumb', 'Joystick: run, steer and climb'],
  ['Right thumb', 'Drag to look'],
  ['Web', 'Tap to stick, tap again to let go, or hold to swing'],
  ['Into a wall', 'Push the joystick into a building to climb it'],
  ['Jump', 'Jump · let go of the web · leap off a wall'],
  ['Zip', 'Zip along the web · air dash · climb faster'],
]

const TOAST_META: Record<Toast['kind'], string> = { badge: 'Skill badge', achievement: 'Achievement unlocked', zone: 'District', tip: 'Tip' }

const zoneStyle = (color?: string) => (color ? ({ '--zone': color } as CSSProperties) : undefined)

export default function WebExplorer() {
  const touch = capabilities.coarsePointer
  const reduced = useUI((s) => s.reducedMotion)
  const projectOpen = useUI((s) => s.projectId !== null)
  const rt = useMemo(() => createRuntime(), [])
  const [status, setStatusState] = useState<GameStatus>('intro')
  const [counts, setCounts] = useState({ badges: 0, landmarks: 0 })
  const [zone, setZone] = useState<District | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [discovery, setDiscovery] = useState<PlacedLandmark | null>(null)
  const [hint, setHint] = useState(true)
  const [summary, setSummary] = useState({ time: 0, swings: 0, roofs: 0 })
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const startBtn = useRef<HTMLButtonElement>(null)
  const resumeBtn = useRef<HTMLButtonElement>(null)
  const dialogBtn = useRef<HTMLButtonElement>(null)
  const lastZoneSound = useRef(0)

  const setStatus = useCallback(
    (s: GameStatus) => {
      rt.status = s
      rt.input.enabled = s === 'playing'
      // Whatever is held down (a key, the joystick, the Web button) is let go of when a screen comes up.
      if (s !== 'playing') rt.input.clear()
      setStatusState(s)
    },
    [rt],
  )

  const pushToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++toastId
    setToasts((list) => [...list.slice(-2), { ...t, id }])
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 5200)
  }, [])

  const finish = useCallback(() => {
    rt.input.releaseLock()
    setSummary({ time: rt.time, swings: rt.swings, roofs: rt.roofs.size })
    const best = explorer.get().bestTime
    explorer.set({ gameCompleted: true, bestTime: best === null ? rt.time : Math.min(best, rt.time) })
    setStatus('complete')
  }, [rt, setStatus])

  const allDone = useCallback(
    () => rt.collected.size >= rt.level.badges.length && rt.discovered.size >= rt.level.landmarks.length,
    [rt],
  )

  const pause = useCallback(() => {
    if (rt.status !== 'playing') return
    rt.input.releaseLock()
    setSummary({ time: rt.time, swings: rt.swings, roofs: rt.roofs.size })
    setStatus('paused')
  }, [rt, setStatus])

  const play = useCallback(() => {
    setStatus('playing')
    if (!touch) rt.input.requestLock()
  }, [rt, setStatus, touch])

  // Wire game events to the UI. Re-assigned each render; the loop reads the latest.
  rt.events = {
    onCollect: (b) => {
      setCounts({ badges: rt.collected.size, landmarks: rt.discovered.size })
      sound.badge(ZONES.findIndex((z) => z.id === b.def.zoneId))
      pushToast({ kind: 'badge', title: b.def.name, body: b.def.evidence, meta: `Skill badge · ${b.def.zoneName}`, color: b.def.color })
      const zoneBadges = rt.level.badges.filter((x) => x.def.zoneId === b.def.zoneId)
      if (zoneBadges.length > 1 && zoneBadges.every((x) => rt.collected.has(x.def.id))) {
        sound.achievement()
        pushToast({ kind: 'zone', title: `${b.def.zoneName} complete`, body: 'Every badge in this district collected.', color: b.def.color })
      }
      if (rt.collected.size === rt.level.badges.length) {
        explorer.set({ collectedAll: true })
        pushToast({ kind: 'achievement', title: 'Collector', body: 'All skill badges collected.' })
      }
      if (allDone()) window.setTimeout(finish, 900)
    },
    onDiscover: (l) => {
      setCounts({ badges: rt.collected.size, landmarks: rt.discovered.size })
      if (rt.discovered.size === rt.level.landmarks.length) explorer.set({ discoveredAll: true })
      rt.input.releaseLock()
      sound.landmark()
      setDiscovery(l)
      setStatus('discovery')
    },
    onFirstSwing: () => {
      explorer.set({ firstSwing: true })
      setHint(false)
      sound.achievement()
      pushToast({ kind: 'achievement', title: 'First Swing', body: 'Your first web. Tap again (or jump) to let go and fly.' })
    },
    onFirstRide: () => {
      sound.achievement()
      pushToast({ kind: 'achievement', title: 'Free Ride', body: 'You are on a moving roof. Stay for the trip, or web off it with extra speed.' })
    },
    onFirstClimb: () => {
      sound.tick()
      pushToast({
        kind: 'tip',
        title: 'Wall climbing',
        body: touch
          ? 'Joystick up and down to climb, sideways to move along the wall. Jump to leap off.'
          : 'W and S climb, A and D move along the wall, Shift climbs faster. Space leaps off.',
      })
    },
    onRoof: (n) => {
      if (n === 10) {
        sound.achievement()
        pushToast({ kind: 'achievement', title: 'Rooftop Runner', body: 'Landed on 10 different rooftops.' })
      }
    },
    onSummit: () => {
      sound.achievement()
      pushToast({ kind: 'achievement', title: 'Sky High', body: 'You reached the summit tower.' })
    },
    onZone: (d) => {
      setZone(d)
      const now = performance.now()
      if (d && now - lastZoneSound.current > 3000) {
        lastZoneSound.current = now
        sound.zone()
      }
    },
  }

  // M toggles sound at any time; the mouse is captured while playing, so the HUD button can't be clicked.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) sound.toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      sound.resetMotion()
    }
  }, [])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const input = rt.input
    input.attach(el)
    input.onPause = () => pause()
    input.onLockChange = (locked) => {
      // Esc releases pointer lock in the browser: treat that as pause.
      if (!locked && rt.status === 'playing' && !touch) pause()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      input.detach()
      document.body.style.overflow = prev
    }
  }, [rt, pause, touch])

  // Tab stays in the game, or in the project dialog while one is open on top of it.
  useEffect(() => {
    if (projectOpen) return
    const onKey = (e: KeyboardEvent) => trapTab(e, root.current)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [projectOpen])

  // Back to whatever opened the game once it closes.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    return () => from?.focus?.({ preventScroll: true })
  }, [])

  // Focus the main action of each screen.
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (status === 'intro') startBtn.current?.focus()
      if (status === 'paused' && !projectOpen) resumeBtn.current?.focus()
      if (status === 'discovery' || status === 'complete') dialogBtn.current?.focus()
    }, 60)
    return () => window.clearTimeout(t)
  }, [status, projectOpen])

  useEffect(() => {
    const t = window.setTimeout(() => setHint(false), 25000)
    return () => window.clearTimeout(t)
  }, [])

  const exit = () => {
    rt.input.releaseLock()
    actions.closeGame()
  }
  const restart = () => {
    resetRuntime(rt)
    setCounts({ badges: 0, landmarks: 0 })
    setToasts([])
    setDiscovery(null)
    setZone(null)
    if (rt.hud.timer) rt.hud.timer.textContent = '0:00'
    play()
  }
  const keepExploring = () => {
    setDiscovery(null)
    if (allDone()) finish()
    else play()
  }
  const openLandmark = (l: PlacedLandmark) => {
    if (l.def.kind === 'project') {
      setDiscovery(null)
      if (allDone()) {
        finish()
      } else {
        setSummary({ time: rt.time, swings: rt.swings, roofs: rt.roofs.size })
        setStatus('paused')
      }
      // The pause (or completion) screen is waiting underneath when the dialog closes.
      actions.openProject(l.def.refId)
    } else {
      exit()
      window.setTimeout(() => scrollToSection('experience'), 80)
    }
  }
  const goAchievements = () => {
    exit()
    window.setTimeout(() => scrollToSection('achievements'), 80)
  }

  const controls = touch ? TOUCH_CONTROLS : DESKTOP_CONTROLS
  const experienceFor = (l: PlacedLandmark) => portfolio.experience.find((e) => e.id === l.def.refId)

  return (
    <div ref={root} className="game" role="dialog" aria-modal="true" aria-label="Web Explorer game">
      <div ref={stage} className={`game__stage${status === 'playing' && !touch ? ' is-captured' : ''}`}>
        <Canvas
          className="game__canvas"
          dpr={[1, capabilities.lowPower ? 1.2 : 1.6]}
          gl={{ antialias: !capabilities.lowPower, powerPreference: 'high-performance' }}
          camera={{ fov: 62, near: 0.2, far: 1400, position: [0, 30, 30] }}
          frameloop={status === 'complete' ? 'demand' : 'always'}
        >
          <GameScene rt={rt} touch={touch} reduced={reduced} />
        </Canvas>
        {/* Landmark labels, positioned every frame by GameScene. Empty spans: the
            frame loop owns their text, so React never reconciles it. */}
        <div className="game__labels" aria-hidden="true">
          {rt.level.landmarks.map((l, i) => (
            <span
              key={l.def.id}
              ref={(el) => void (rt.hud.labels[i] = el)}
              className="game-landmark-label"
              data-found="0"
              style={{ '--lm': l.def.color } as CSSProperties}
            />
          ))}
        </div>
      </div>

      {/* HUD */}
      {status !== 'intro' && (
        <div className="hud" aria-hidden={status !== 'playing'} inert={status !== 'playing'}>
          <div className="hud__tl">
            <p className="hud__brand">Web Explorer</p>
            <AnimatePresence mode="wait">
              {zone && (
                <motion.p
                  key={zone.zoneId}
                  className="hud__zone"
                  style={zoneStyle(zone.color)}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <span aria-hidden="true" /> {zone.name} district
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <div className="hud__tr">
            <p className="hud__stat" aria-label={`${counts.badges} of ${BADGES.length} badges`}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 1.5l7.4 4.25v8.5L10 18.5l-7.4-4.25v-8.5z" />
              </svg>
              <strong>{counts.badges}</strong>/{BADGES.length}
            </p>
            <p className="hud__stat hud__stat--lm" aria-label={`${counts.landmarks} of ${LANDMARKS.length} landmarks`}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 2v16M5 7l5-5 5 5" />
              </svg>
              <strong>{counts.landmarks}</strong>/{LANDMARKS.length}
            </p>
            <p
              className="hud__timer"
              ref={(el) => {
                rt.hud.timer = el
                if (el && !el.textContent) el.textContent = '0:00'
              }}
            />
            <SoundToggle className="hud__sound" />
            <button type="button" className="hud__pause" onClick={pause} aria-label="Pause game">
              <span aria-hidden="true">II</span>
            </button>
          </div>
          <div className="hud__progress" aria-hidden="true">
            <i style={{ width: `${((counts.badges + counts.landmarks) / (BADGES.length + LANDMARKS.length || 1)) * 100}%` }} />
          </div>
          {!touch && status === 'playing' && <div className="hud__reticle" ref={(el) => void (rt.hud.reticle = el)} data-valid="0" />}
          <AnimatePresence>
            {hint && status === 'playing' && (
              <motion.p className="hud__hint" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {touch
                  ? 'Tap Web to swing to the ring marker · tap again to fly · push into a wall to climb'
                  : 'Click to web the ring marker · click again to fly · run into a wall to climb'}
              </motion.p>
            )}
          </AnimatePresence>
          <ul className="toasts" aria-live="polite">
            <AnimatePresence initial={false}>
              {toasts.map((t) => (
                <motion.li
                  key={t.id}
                  className={`toast toast--${t.kind}`}
                  style={zoneStyle(t.color)}
                  layout
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <p className="toast__meta">{t.meta ?? TOAST_META[t.kind]}</p>
                  <p className="toast__title">{t.title}</p>
                  <p className="toast__body">{t.body}</p>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      )}

      {status === 'playing' && touch && <TouchControls input={rt.input} />}

      {status === 'playing' && !touch && rt.input.lockFailed && (
        <p className="game__nolock">Mouse capture is unavailable here: drag with the mouse to look, and press E to shoot webs.</p>
      )}

      {/* Screens */}
      <AnimatePresence>
        {status === 'intro' && (
          <motion.div key="intro" className="screen screen--intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="screen__card screen__card--wide">
              <p className="screen__kicker">Playable · {ZONES.length} districts</p>
              <h2 className="screen__title">
                Web <em>Explorer</em>
              </h2>
              <p className="screen__lede">
                Discover my engineering universe. Collect <strong>{BADGES.length} skill badges</strong> across the technology districts and find{' '}
                <strong>{LANDMARKS.length} hidden landmarks</strong>. Each badge is a real skill, each landmark a real project or role.
              </p>
              <dl className="screen__controls">
                {controls.map(([k, v]) => (
                  <div key={k}>
                    <dt>
                      <kbd>{k}</kbd>
                    </dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {!touch && <p className="screen__note">Click Start to capture the mouse. Esc releases it and pauses.</p>}
              <div className="screen__actions">
                <button ref={startBtn} type="button" className="btn btn--primary btn--lg" onClick={play}>
                  Start
                </button>
                <SoundToggle className="btn btn--ghost screen__sound" label />
                <button type="button" className="btn btn--ghost" onClick={exit}>
                  Back to portfolio
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {status === 'paused' && !projectOpen && (
          <motion.div key="pause" className="screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="screen__card">
              <p className="screen__kicker">Paused · {formatTime(summary.time)}</p>
              <h2 className="screen__title">Take a breath</h2>
              <ul className="screen__stats">
                <li>
                  <strong>{counts.badges}</strong>/{BADGES.length} badges
                </li>
                <li>
                  <strong>{counts.landmarks}</strong>/{LANDMARKS.length} landmarks
                </li>
                <li>
                  <strong>{summary.swings}</strong> swings
                </li>
              </ul>
              <div className="screen__actions screen__actions--stack">
                <button ref={resumeBtn} type="button" className="btn btn--primary btn--lg" onClick={play}>
                  Resume
                </button>
                <button type="button" className="btn btn--ghost" onClick={restart}>
                  Restart
                </button>
                <SoundToggle className="btn btn--ghost screen__sound" label />
                <button type="button" className="btn btn--ghost" onClick={exit}>
                  Exit to portfolio
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {status === 'discovery' && discovery && (
          <motion.div key="discovery" className="screen screen--discovery" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div
              className="screen__card discovery"
              style={zoneStyle(discovery.def.color)}
              initial={reduced ? false : { y: 30, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
            >
              <p className="screen__kicker">
                Landmark discovered · {counts.landmarks}/{LANDMARKS.length}
              </p>
              <h2 className="screen__title">{discovery.def.name}</h2>
              <p className="screen__lede">{discovery.def.subtitle}</p>
              {discovery.def.kind === 'experience' && experienceFor(discovery)?.summary && <p>{experienceFor(discovery)?.summary}</p>}
              <div className="screen__actions">
                <button ref={dialogBtn} type="button" className="btn btn--primary" onClick={() => openLandmark(discovery)}>
                  {discovery.def.kind === 'project' ? 'Open project file' : 'View in Experience'}
                </button>
                <button type="button" className="btn btn--ghost" onClick={keepExploring}>
                  Keep exploring
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {status === 'complete' && !projectOpen && (
          <motion.div key="complete" className="screen screen--complete" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="screen__card screen__card--wide">
              <p className="screen__kicker">City explored</p>
              <h2 className="screen__title">
                You found <em>everything</em>
              </h2>
              <ul className="screen__stats">
                <li>
                  <strong>{formatTime(summary.time)}</strong> time
                </li>
                <li>
                  <strong>{summary.swings}</strong> swings
                </li>
                <li>
                  <strong>{summary.roofs}</strong> rooftops
                </li>
              </ul>
              <div className="screen__skills">
                {ZONES.map((z) => {
                  const list = BADGES.filter((b) => b.zoneId === z.id)
                  if (!list.length) return null
                  return (
                    <div key={z.id} className="screen__zone" style={zoneStyle(z.color)}>
                      <p>{z.name}</p>
                      <ul>
                        {list.map((b) => (
                          <li key={b.id}>{b.name}</li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </div>
              <div className="screen__landmarks">
                {rt.level.landmarks.map((l) => (
                  <button key={l.def.id} type="button" className="btn btn--small" onClick={() => openLandmark(l)}>
                    {l.def.name} <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
              <div className="screen__actions">
                <button ref={dialogBtn} type="button" className="btn btn--primary" onClick={goAchievements}>
                  See my achievements
                </button>
                <button type="button" className="btn btn--ghost" onClick={restart}>
                  Play again
                </button>
                <button type="button" className="btn btn--ghost" onClick={exit}>
                  Back to portfolio
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button type="button" className="game__close" onClick={exit} aria-label="Close Web Explorer">
        ×
      </button>
    </div>
  )
}
