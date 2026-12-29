/**
 * The ride page: intro with the rider card, the HUD (speed, gear, revs, next
 * stop, minimap), stop cards for each tower, pause menu, touch controls, and
 * a no-WebGL fallback that lists the same stops.
 */
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { SoundToggle } from '../components/SoundToggle'
import { capabilities, prefersReducedMotion } from '../lib/capabilities'
import { sound } from '../lib/sound'
import { channelOf, portfolio, projectById } from '../content/profile'
import { bindKeys, releaseAll, touch, type Action } from './input'
import { mapScale } from './minimap'
import { hud, recoverBike, resetBike, showToast, ui, useUi, world, type CamMode } from './state'
import { markRideReady } from './ready'
import { GuideFace, RideGuide } from './RideGuide'

const RideScene = lazy(() => import('./RideScene'))

const CAMS: CamMode[] = ['chase', 'pillion', 'helmet', 'cinema']
const CAM_LABEL: Record<CamMode, string> = { chase: 'Chase camera', pillion: 'Passenger camera', helmet: 'Helmet camera', cinema: 'Roadside camera' }

const TOUCH = capabilities.coarsePointer
const TAKE_OVER = TOUCH ? 'Touch any pedal or arrow to take over' : 'Press any riding key to take over'

const isRiding = () => ui.get().phase === 'ride'

function act(a: Action) {
  const u = ui.get()
  // A gamepad's Start button also starts the ride; P and Esc only pause and resume.
  if (a === 'pause' || a === 'start') {
    if (u.phase === 'ride') pause()
    else if (u.phase === 'paused') ui.set({ phase: 'ride' })
    else if (a === 'start') start(false)
    return
  }
  if (u.phase !== 'ride') {
    if (a === 'auto' && u.phase === 'intro') start(true)
    return
  }
  if (a === 'horn') sound.rideHorn()
  else if (a === 'camera') {
    const cam = CAMS[(CAMS.indexOf(u.cam) + 1) % CAMS.length]
    ui.set({ cam })
    showToast({ title: CAM_LABEL[cam], body: TOUCH ? 'Tap the camera button to switch' : 'Press C to switch', color: '#6fd3ff' })
  } else if (a === 'auto') {
    ui.set({ auto: !u.auto })
    showToast(u.auto ? { title: 'You have the bike', body: 'Guided tour off', color: '#b6ff5c' } : { title: 'Guided tour', body: 'The bike rides the loop and stops at each tower', color: '#b6ff5c' })
  } else if (a === 'map') ui.set({ showMap: !u.showMap })
  else if (a === 'reset') {
    recoverBike()
    showToast({ title: 'Back on the road', body: 'On the nearest street, keeping left', color: '#6fd3ff' })
  }
}

function start(auto: boolean) {
  releaseAll()
  // On the tour he rides and the visitor sits behind him.
  ui.set({ phase: 'ride', auto, cam: auto ? 'pillion' : 'chase' })
  if (auto) showToast({ title: 'Guided tour', body: TAKE_OVER, color: '#b6ff5c' })
}

function pause() {
  releaseAll()
  sound.rideOff()
  ui.set({ phase: 'paused' })
}

export function RidePage() {
  const u = useUi()
  const webgl = capabilities.webgl
  const lowPower = capabilities.lowPower || capabilities.smallScreen
  const reduced = prefersReducedMotion()
  const coarse = capabilities.coarsePointer
  const [sceneFailed, setSceneFailed] = useState(false)

  useEffect(() => bindKeys(act, isRiding), [])
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && ui.get().phase === 'ride') pause()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  useEffect(() => {
    if (!webgl || sceneFailed) markRideReady()
  }, [webgl, sceneFailed])

  const showScene = webgl && !sceneFailed
  return (
    <div className="ride" data-phase={u.phase} data-cam={u.cam} data-auto={u.auto ? 'on' : 'off'} data-touch={coarse ? 'on' : 'off'}>
      <header className="ride-top">
        <a className="ride-top__link" href="/">
          <span aria-hidden="true">←</span> Portfolio
        </a>
        <a className="ride-top__link ride-top__me" href="/me/">
          Meet me in 3D
        </a>
        <p className="ride-top__title">Ride the portfolio</p>
        <div className="ride-top__tools">
          {u.phase !== 'intro' && showScene && (
            <>
              <button type="button" className="ride-tool" onClick={() => act('camera')} title="Switch camera (C)">
                {CAM_LABEL[u.cam].replace(' camera', '')}
              </button>
              <button type="button" className="ride-tool" onClick={() => act('pause')} aria-pressed={u.phase === 'paused'} title="Pause (P)">
                {u.phase === 'paused' ? 'Resume' : 'Pause'}
              </button>
            </>
          )}
          <SoundToggle className="ride-tool ride-tool--sound" label />
        </div>
      </header>

      <main className="ride-main" id="ride-main">
        {showScene ? (
          <div className="ride-stage">
            <ErrorBoundary fallback={null} onError={() => setSceneFailed(true)}>
              <Suspense fallback={null}>
                <RideScene lowPower={lowPower} reducedMotion={reduced} onAction={act} />
              </Suspense>
            </ErrorBoundary>
          </div>
        ) : (
          <Fallback />
        )}

        {showScene && u.phase === 'intro' && <Intro />}
        {showScene && u.phase !== 'intro' && <Hud auto={u.auto} showMap={u.showMap} visited={u.visited.length} />}
        {showScene && <RideGuide />}
        {showScene && u.phase !== 'intro' && coarse && <TouchPads />}
        {u.card && <StopCard id={u.card} onClose={() => ui.set({ card: null })} />}
        {u.done && !u.card && u.phase === 'ride' && <DoneCard />}
        {u.phase === 'paused' && <Pause />}
        <ToastView />
      </main>
    </div>
  )
}

// -------------------------------------------------------------------- intro
function Intro() {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // Screen readers start here; nothing is ringed until someone uses the keyboard.
    title.current?.focus({ preventScroll: true })
    // The keys that ride also start the ride. Enter takes the tour, unless a button or link has it.
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'KeyW' || e.code === 'ArrowUp') start(false)
      else if (e.code === 'Enter' && !(e.target as HTMLElement).closest('a, button')) start(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const id = portfolio.identity
  return (
    <section className="ride-intro" aria-labelledby="ride-title">
      <div className="ride-intro__card">
        <div className="ride-rider">
          <div className="ride-rider__photo">
            <img src="/portrait/pratik-color.webp" alt={`${id.name}, smiling, in sunglasses and a light-blue jacket`} width={480} height={640} />
          </div>
          <div>
            <p className="ride-rider__name">{id.name}</p>
            <p className="ride-rider__role">
              {id.current.title}, {id.current.organization}
            </p>
          </div>
        </div>
        <h1 id="ride-title" ref={title} tabIndex={-1} className="ride-intro__title">
          Ride through my work
        </h1>
        <p className="ride-intro__lead">
          Hop on behind me. {world.stops.length} towers stand on this loop: the {portfolio.projects.length} projects I built and the job I do now.
        </p>
        <div className="ride-intro__actions">
          <button type="button" className="btn btn--primary" onClick={() => start(true)}>
            Take the guided tour
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => start(false)}>
            Start riding
          </button>
        </div>
        <p className="ride-intro__hint">The tour takes about two and a half minutes. Take the bars whenever you like.</p>
        <ul className="ride-intro__stops" aria-label="Stops on the loop">
          {world.stops.map((s) => (
            <li key={s.id} style={{ '--c': s.color } as CSSProperties}>
              {s.title}
            </li>
          ))}
        </ul>
        <Controls short />
      </div>
    </section>
  )
}

/** `short` leaves out the keys a rider can look up later in the pause menu. */
function Controls({ short = false }: { short?: boolean }) {
  return capabilities.coarsePointer ? (
    <p className="ride-keys__touch">
      Hold the pedals on the right to ride and brake, and the arrows on the left to lean into a turn. Keep holding Brake once stopped to back up.
    </p>
  ) : short ? (
    <dl className="ride-keys ride-keys--short">
      <div>
        <dt>
          <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>
        </dt>
        <dd>or arrows to ride</dd>
      </div>
      <div>
        <dt>
          <kbd>Space</kbd>
        </dt>
        <dd>Brake</dd>
      </div>
      <div>
        <dt>
          <kbd>C</kbd>
        </dt>
        <dd>Camera</dd>
      </div>
      <div>
        <dt>
          <kbd>P</kbd>
        </dt>
        <dd>Pause, and all keys</dd>
      </div>
    </dl>
  ) : (
    <dl className="ride-keys">
      <div>
        <dt>
          <kbd>W</kbd> <kbd>↑</kbd>
        </dt>
        <dd>Throttle</dd>
      </div>
      <div>
        <dt>
          <kbd>S</kbd> <kbd>↓</kbd>
        </dt>
        <dd>Brake, then reverse</dd>
      </div>
      <div>
        <dt>
          <kbd>A</kbd> <kbd>D</kbd> <kbd>←</kbd> <kbd>→</kbd>
        </dt>
        <dd>Lean left, right</dd>
      </div>
      <div>
        <dt>
          <kbd>Space</kbd>
        </dt>
        <dd>Brake and hold</dd>
      </div>
      <div>
        <dt>
          <kbd>R</kbd>
        </dt>
        <dd>Back on the road</dd>
      </div>
      <div>
        <dt>
          <kbd>C</kbd>
        </dt>
        <dd>Camera</dd>
      </div>
      <div>
        <dt>
          <kbd>T</kbd>
        </dt>
        <dd>Guided tour</dd>
      </div>
      <div>
        <dt>
          <kbd>H</kbd>
        </dt>
        <dd>Horn</dd>
      </div>
      <div>
        <dt>
          <kbd>M</kbd>
        </dt>
        <dd>Map</dd>
      </div>
      <div>
        <dt>
          <kbd>P</kbd>
        </dt>
        <dd>Pause</dd>
      </div>
    </dl>
  )
}

// ---------------------------------------------------------------------- HUD
function Hud({ auto, showMap, visited }: { auto: boolean; showMap: boolean; visited: number }) {
  const mapRef = useCallback((c: HTMLCanvasElement | null) => {
    if (!c) return
    hud.map = c
    // The map changes size with the window, for example when a phone is turned round.
    const fit = () => {
      const size = Math.round((c.clientWidth || 180) * mapScale())
      if (c.width === size && c.height === size) return
      c.width = size
      c.height = size
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(c)
    return () => {
      watch.disconnect()
      hud.map = null
    }
  }, [])
  const total = world.stops.length
  return (
    <div className="ride-hud">
      <div className="ride-next" aria-hidden="true">
        <span className="ride-next__arrow" ref={(e) => void (hud.arrow = e)}>
          ↑
        </span>
        <span className="ride-next__text">
          <span className="ride-next__label">Next stop</span>
          <span className="ride-next__name" ref={(e) => void (hud.nextName = e)}>
            {world.stops[0]?.title}
          </span>
        </span>
        <span className="ride-next__dist" ref={(e) => void (hud.nextDist = e)}>
          –
        </span>
      </div>
      <p className="ride-count">
        <strong>{visited}</strong> / {total} stops
      </p>
      {auto && (
        <p className="ride-auto">
          <span className="pulse" aria-hidden="true" /> Guided tour. {TAKE_OVER}.
        </p>
      )}
      {showMap && <canvas className="ride-map" ref={mapRef} aria-hidden="true" />}
      <div className="ride-speedo" aria-hidden="true">
        <div className="ride-speedo__main">
          <span className="ride-speedo__speed" ref={(e) => void (hud.speed = e)}>
            0
          </span>
          <span className="ride-speedo__unit">km/h</span>
        </div>
        <div className="ride-speedo__gear">
          <span className="ride-speedo__glabel">Gear</span>
          <span ref={(e) => void (hud.gear = e)}>N</span>
        </div>
        <div className="ride-speedo__rpm">
          <span ref={(e) => void (hud.rpm = e)} />
        </div>
      </div>
      {new URLSearchParams(location.search).has('debug') && <p className="ride-fps" ref={(e) => void (hud.fps = e)} />}
    </div>
  )
}

function TouchPads() {
  const bind = (key: keyof typeof touch) => ({
    onPointerDown: (e: RPointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      touch[key] = 1
    },
    onPointerUp: () => void (touch[key] = 0),
    onPointerCancel: () => void (touch[key] = 0),
    onLostPointerCapture: () => void (touch[key] = 0),
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
  })
  return (
    <div className="ride-pads">
      <div className="ride-pads__steer">
        <button type="button" className="ride-pad" aria-label="Lean left" {...bind('left')}>
          ◀
        </button>
        <button type="button" className="ride-pad" aria-label="Lean right" {...bind('right')}>
          ▶
        </button>
      </div>
      <div className="ride-pads__pedals">
        <button type="button" className="ride-pad ride-pad--brake" aria-label="Brake, then reverse" {...bind('brake')}>
          Brake
        </button>
        <button type="button" className="ride-pad ride-pad--gas" aria-label="Throttle" {...bind('gas')}>
          Gas
        </button>
      </div>
    </div>
  )
}

// -------------------------------------------------------------------- cards
function StopCard({ id, onClose }: { id: string; onClose: () => void }) {
  const index = world.stops.findIndex((s) => s.id === id)
  const s = world.stops[index]
  if (!s) return null
  const project = s.kind === 'project' ? projectById(s.refId) : undefined
  const job = s.kind === 'experience' ? portfolio.experience.find((e) => e.id === s.refId) : undefined
  const tech = project?.technologies ?? job?.technologies ?? []
  return (
    <aside className="ride-card" style={{ ['--c' as string]: s.color }} aria-live="polite" aria-label={`Stop ${index + 1}: ${s.title}`}>
      <button type="button" className="ride-card__close" onClick={onClose} aria-label="Close">
        ×
      </button>
      <div className="ride-card__by">
        <GuideFace />
        <p className="ride-card__kicker">
          Stop {String(index + 1).padStart(2, '0')} of {String(world.stops.length).padStart(2, '0')} · {s.kind === 'project' ? 'Project' : 'Current role'}
        </p>
      </div>
      <h2 className="ride-card__title">{s.title}</h2>
      <p className="ride-card__sub">{s.subtitle}</p>
      {project && <p className="ride-card__text">{project.description}</p>}
      {job && <p className="ride-card__text">{job.highlights[0]}</p>}
      {tech.length > 0 && (
        <ul className="ride-card__chips">
          {tech.slice(0, 6).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      <div className="ride-card__links">
        <a className="btn btn--primary btn--small" href={s.href}>
          Open in the portfolio
        </a>
        {project?.liveUrl && (
          <a className="btn btn--ghost btn--small" href={project.liveUrl} target="_blank" rel="noreferrer">
            {project.liveLabel ?? 'Live site'}
          </a>
        )}
        {project?.repoUrl && (
          <a className="btn btn--ghost btn--small" href={project.repoUrl} target="_blank" rel="noreferrer">
            Code
          </a>
        )}
        {project && channelOf(project.id) && (
          <a className="btn btn--ghost btn--small" href={channelOf(project.id)?.url} target="_blank" rel="noreferrer">
            YouTube
          </a>
        )}
      </div>
    </aside>
  )
}

function DoneCard() {
  const c = portfolio.contact
  const links = c.links.filter((l) => l.kind === 'linkedin' || l.kind === 'github' || l.kind === 'document').slice(0, 3)
  return (
    <aside className="ride-card ride-card--done" style={{ ['--c' as string]: '#b6ff5c' }} aria-live="polite">
      <p className="ride-card__kicker">Tour complete</p>
      <h2 className="ride-card__title">All {world.stops.length} stops seen</h2>
      <p className="ride-card__sub">Thanks for riding along. If something here is useful to you, I would like to hear about it.</p>
      <div className="ride-card__links">
        <a className="btn btn--primary btn--small" href={`mailto:${c.email}`}>
          Email me
        </a>
        {links.map((l) => (
          <a key={l.url} className="btn btn--ghost btn--small" href={l.url} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
            {l.label}
          </a>
        ))}
      </div>
      <div className="ride-card__links">
        <button type="button" className="btn btn--ghost btn--small" onClick={() => ui.set({ done: false })}>
          Keep riding
        </button>
        <a className="btn btn--ghost btn--small" href="/#contact">
          Back to the portfolio
        </a>
      </div>
    </aside>
  )
}

function Pause() {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus({ preventScroll: true }), [])
  return (
    <section className="ride-pause" role="dialog" aria-modal="false" aria-labelledby="ride-pause-title">
      <div className="ride-pause__card">
        <h2 id="ride-pause-title">Paused</h2>
        <div className="ride-intro__actions">
          <button ref={first} type="button" className="btn btn--primary" onClick={() => ui.set({ phase: 'ride' })}>
            Resume
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              resetBike()
              ui.set({ phase: 'ride' })
            }}
          >
            Back to the plaza
          </button>
          <a className="btn btn--ghost" href="/">
            Leave the ride
          </a>
        </div>
        <Controls />
      </div>
    </section>
  )
}

function ToastView() {
  const { toast } = useUi()
  const [shown, setShown] = useState<number | null>(null)
  useEffect(() => {
    if (!toast) return
    setShown(toast.key)
    const t = window.setTimeout(() => setShown(null), 3600)
    return () => window.clearTimeout(t)
  }, [toast])
  if (!toast || shown !== toast.key) return null
  return (
    <div className="ride-toast" role="status" style={{ ['--c' as string]: toast.color }} key={toast.key}>
      <p className="ride-toast__title">{toast.title}</p>
      <p className="ride-toast__body">{toast.body}</p>
      {toast.chips && (
        <ul className="ride-toast__chips">
          {toast.chips.slice(0, 4).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ----------------------------------------------------------------- fallback
function Fallback() {
  return (
    <section className="ride-fallback" aria-labelledby="ride-fallback-title">
      <h1 id="ride-fallback-title">Ride the portfolio</h1>
      <p>This ride needs WebGL, which this browser has turned off. Here are the stops you would have ridden past.</p>
      <ol>
        {world.stops.map((s) => (
          <li key={s.id}>
            <a href={s.href}>{s.title}</a> <span>{s.subtitle}</span>
          </li>
        ))}
      </ol>
      <p>
        <a className="btn btn--primary" href="/">
          Go to the portfolio
        </a>
      </p>
    </section>
  )
}

