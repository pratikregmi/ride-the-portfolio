import { Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent } from 'react'
import { portfolio } from '../content/profile'
import { capabilities, prefersReducedMotion } from '../lib/capabilities'
import { sound } from '../lib/sound'
import { SoundToggle } from '../components/SoundToggle'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { CLICK_LINES, GREETING, SUGGESTIONS, actionHref, actionLabel, answer, sectionIntro, type Action, type Answer, type SectionId } from './intents'
import { NODES } from './nodes'
import { now, rig, setAnchor, type NodeId, type Side } from './rig'
import { SectionPanel } from './SectionPanel'
import { WebLayer, tossWeb } from './WebLayer'
import { markPortraitReady } from './ready'

const PortraitCanvas = lazy(() => import('./PortraitScene'))

const { identity } = portfolio
const NAV_DELAY = 2600

interface Pending {
  action: Action
  href: string
  label: string
  panel?: SectionId
  /** Same-site moves go automatically; files and other sites wait for a click. */
  auto: boolean
  /** New for every answer, so the countdown bar restarts even when the answer repeats. */
  nonce: number
}

/** After an answer is fully typed: time to finish reading it before an automatic trip leaves. */
function readDelay(text: string) {
  return Math.min(5200, Math.max(NAV_DELAY, text.split(/\s+/).length * 150))
}

function useTypewriter(text: string, reduced: boolean) {
  // The count belongs to one text, so a new answer never shows as already typed.
  const [shown, setShown] = useState({ text, n: reduced ? text.length : 0 })
  useEffect(() => {
    if (reduced) {
      rig.talking = 0
      return
    }
    rig.talking = 1
    let i = 0
    const id = window.setInterval(() => {
      i += 2
      setShown({ text, n: Math.min(text.length, i) })
      if (i >= text.length) {
        window.clearInterval(id)
        rig.talking = 0
      }
    }, 42)
    return () => {
      window.clearInterval(id)
      rig.talking = 0
    }
  }, [text, reduced])
  if (reduced) return text
  return shown.text === text ? text.slice(0, shown.n) : ''
}

function useDocked() {
  const query = '(max-width: 760px), (max-aspect-ratio: 4/5)'
  const [docked, setDocked] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setDocked(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  rig.docked = docked
  return docked
}

/** Without WebGL: the cut-out photo tilts with the pointer in CSS 3D. */
function FlatPortrait() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    markPortraitReady()
    const el = ref.current
    if (!el || prefersReducedMotion()) return
    let raf = 0
    const tick = () => {
      const p = rig.pointer
      el.style.transform = `rotateY(${(p.x * 8).toFixed(2)}deg) rotateX(${(-p.y * 5).toFixed(2)}deg)`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="me-flat" aria-hidden="true">
      <div className="me-flat__halo" />
      <div className="me-flat__card" ref={ref}>
        <img src="/portrait/pratik-color.webp" alt="" width={960} height={1280} />
      </div>
    </div>
  )
}

export function MePage() {
  const reduced = prefersReducedMotion()
  rig.reduced = reduced
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (q.has('debug')) rig.slow = Math.min(20, Math.max(1, Number(q.get('slow')) || 1))
  }, [])
  const docked = useDocked()
  const [panel, setPanelState] = useState<SectionId | null>(null)
  const [speech, setSpeech] = useState(GREETING)
  const [pending, setPending] = useState<Pending | null>(null)
  const [query, setQuery] = useState('')
  const [hovered, setHovered] = useState<NodeId | null>(null)
  const [hit, setHit] = useState<NodeId | null>(null)
  const hitTimer = useRef(0)
  const clickLine = useRef(0)
  const tripNonce = useRef(0)
  const opener = useRef<HTMLElement | null>(null)
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; moved: boolean; id: number } | null>(null)
  const typed = useTypewriter(speech, reduced)
  const typedDone = typed.length >= speech.length
  const tripDelay = readDelay(speech)
  const webgl = capabilities.webgl

  const setPanel = useCallback((id: SectionId | null) => {
    rig.panel = id
    setPanelState(id)
  }, [])

  // Pointer anywhere on the page steers the camera and his gaze.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      rig.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      rig.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1)
      rig.pointer.last = performance.now()
      rig.pointer.inside = true
    }
    const leave = () => {
      rig.pointer.inside = false
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  useEffect(() => () => window.clearTimeout(hitTimer.current), [])

  // Pending trip: once the answer is fully typed, count down, then go. "Stay here" cancels.
  useEffect(() => {
    if (!pending?.auto || !typedDone) return
    const t = window.setTimeout(() => {
      sound.navZip()
      window.location.assign(pending.href)
    }, tripDelay)
    return () => window.clearTimeout(t)
  }, [pending, typedDone, tripDelay])

  // Coming back with the browser's Back button restores the page as it was left: drop the trip that has been made.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setPending(null)
    }
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  const say = useCallback((text: string) => setSpeech(text), [])

  const respond = useCallback(
    (a: Answer) => {
      say(a.text)
      if (a.action) {
        const href = actionHref(a.action)
        const auto = a.action.kind !== 'link'
        tripNonce.current += 1
        setPending({ action: a.action, href, label: actionLabel(a.action), panel: a.panel, auto, nonce: tripNonce.current })
      } else {
        setPending(null)
        if (a.panel) setPanel(a.panel)
      }
    },
    [say, setPanel],
  )

  const ask = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    sound.tick()
    respond(answer(q))
    setQuery('')
  }

  const stayHere = () => {
    const p = pending
    setPending(null)
    if (p?.panel) {
      opener.current = document.activeElement as HTMLElement | null
      setPanel(p.panel)
    }
  }

  const openNode = (id: NodeId, el: HTMLElement) => {
    setPending(null)
    const go = () => {
      if (id === 'game' || id === 'ride') {
        respond(answer(id === 'game' ? 'play the game' : 'ride'))
        return
      }
      opener.current = el
      say(sectionIntro(id).text)
      setPanel(id)
    }
    if (reduced || !webgl) {
      sound.navZip()
      go()
      return
    }
    // He looks at the card, and the hand on that side throws a web line to it.
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const side: Side = cx < window.innerWidth / 2 ? 'L' : 'R'
    const t = now()
    rig.focus = { id, at: t, x: (cx / window.innerWidth) * 2 - 1, y: 1 - (cy / window.innerHeight) * 2 }
    rig.toss = { side, at: t }
    sound.webShot(side === 'L' ? -0.45 : 0.45)
    const to = docked ? { x: cx, y: r.top + 4 } : { x: side === 'L' ? r.right - 4 : r.left + 4, y: cy }
    const thrown = tossWeb({
      side,
      to,
      onAttach: () => {
        sound.webAttach(0)
        setHit(id)
        window.clearTimeout(hitTimer.current)
        hitTimer.current = window.setTimeout(() => setHit(null), 650)
        go()
      },
    })
    if (!thrown) {
      sound.navZip()
      go()
    }
  }

  const closePanel = useCallback(() => {
    setPanel(null)
    const el = opener.current
    opener.current = null
    window.setTimeout(() => el?.focus({ preventScroll: true }), 0)
  }, [setPanel])

  const hover = (id: NodeId | null) => {
    if (id && id !== rig.hovered) sound.tick()
    rig.hovered = id
    setHovered(id)
  }

  // Drag the stage to orbit; a tap on him gets a nod and a line.
  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, yaw: rig.drag.yaw, pitch: rig.drag.pitch, moved: false, id: e.pointerId }
    rig.drag.active = true
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 6) d.moved = true
    // One photo only holds up for small angles: past these, the head reads as a cut-out.
    rig.drag.yaw = Math.max(-0.14, Math.min(0.14, d.yaw - dx * 0.0018))
    rig.drag.pitch = Math.max(-0.05, Math.min(0.08, d.pitch + dy * 0.0013))
  }
  const onStageUp = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    rig.drag.active = false
    if (!d.moved && (rig.overPerson || !webgl)) {
      rig.nodAt = performance.now() / 1000
      sound.tick()
      setPending(null)
      say(CLICK_LINES[clickLine.current % CLICK_LINES.length])
      clickLine.current++
    }
  }

  // Where an answer can take you. Desktop: above the question box. Phone: inside the answer bubble.
  const trip = pending && (
    <div className="me-trip" role="status">
      <p>
        {pending.auto ? (
          <>
            Taking you to <strong>{pending.label}</strong>
          </>
        ) : (
          <>
            Ready: <strong>{pending.label}</strong>
          </>
        )}
      </p>
      {pending.auto && typedDone && (
        <span key={pending.nonce} className="me-trip__bar" style={{ animationDuration: `${tripDelay}ms` }} aria-hidden="true" />
      )}
      <div className="me-trip__actions">
        <a
          className="btn btn--primary btn--small"
          href={pending.href}
          target={pending.auto ? undefined : '_blank'}
          rel="noreferrer"
          aria-label={!pending.auto && docked ? `Open ${pending.label}` : undefined}
          onClick={() => sound.navZip()}
        >
          {pending.auto ? 'Go now' : docked ? 'Open ↗' : `Open ${pending.label}`}
        </a>
        <button type="button" className="btn btn--ghost btn--small" onClick={stayHere}>
          {pending.panel ? 'Show it here' : 'Stay here'}
        </button>
      </div>
    </div>
  )

  return (
    <div className={`me${docked ? ' me--docked' : ''}${panel ? ' me--panel' : ''}${pending ? ' me--trip' : ''}`}>
      <a className="skip-link" href="#me-ask">
        Skip to the question box
      </a>
      <header className="me-top">
        <a className="me-back" href="/">
          <span aria-hidden="true">←</span> Portfolio
        </a>
        <p className="me-top__title" aria-hidden="true">
          <span className="pulse" /> Live 3D portrait
        </p>
        <div className="me-top__actions">
          <a className="me-top__link" href="/ride/">
            Ride
          </a>
          <SoundToggle className="nav__sound" onEnabled={() => sound.powerOn()} />
        </div>
      </header>

      <main className="me-main">
        <div className="me-intro">
          <h1 className="me-name">{identity.name}</h1>
          <p className="me-role">
            {identity.current.title} · {identity.current.organization}
          </p>
          <p className="me-roles">{identity.roles.join(' · ')}</p>
        </div>

        <div
          className="me-stage"
          role="img"
          aria-label={`Interactive 3D portrait of ${identity.name}. He follows your pointer; tap him for a fact about his work.`}
          onPointerDown={onStageDown}
          onPointerMove={onStageMove}
          onPointerUp={onStageUp}
          onPointerCancel={onStageUp}
        >
          {webgl ? (
            <ErrorBoundary fallback={<FlatPortrait />}>
              <Suspense fallback={null}>
                <PortraitCanvas lowPower={capabilities.lowPower || capabilities.smallScreen} />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <FlatPortrait />
          )}
        </div>

        {webgl && <WebLayer />}

        <div className="me-bubble" ref={(el) => setAnchor('speech', el)}>
          <div className="me-bubble__inner">
            <p className="me-bubble__who">{identity.name.split(' ')[0]}</p>
            <p className="me-bubble__text" aria-live="polite">
              <span className="sr-only">{speech}</span>
              <span aria-hidden="true">
                {typed}
                {!typedDone && <i className="me-caret" />}
              </span>
            </p>
            {docked && trip}
          </div>
        </div>

        <nav className="me-nodes" aria-label="Explore">
          <ul>
            {NODES.map((n, i) => (
              <li
                key={n.id}
                ref={(el) => setAnchor(n.id, el)}
                data-side={n.at[0] > 0 ? 'right' : 'left'}
                className={`me-node${hovered === n.id ? ' is-hot' : ''}${panel === n.id ? ' is-open' : ''}${hit === n.id ? ' is-hit' : ''}`}
              >
                <button
                  type="button"
                  className="me-node__btn"
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'touch') hover(n.id)
                  }}
                  onPointerLeave={() => hover(null)}
                  onFocus={() => hover(n.id)}
                  onBlur={() => hover(null)}
                  onClick={(e) => openNode(n.id, e.currentTarget)}
                  aria-expanded={n.id !== 'game' && n.id !== 'ride' ? panel === n.id : undefined}
                >
                  <span className="me-node__num" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="me-node__label">{n.label}</span>
                  <span className="me-node__meta">{n.meta}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="me-console">
          {!docked && trip}
          <form className="me-ask" onSubmit={ask} role="search">
            <label htmlFor="me-ask" className="sr-only">
              Ask {identity.name.split(' ')[0]} a question
            </label>
            <input
              id="me-ask"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={docked ? 'Ask me about my work…' : 'Ask me anything: projects, skills, my job…'}
              autoComplete="off"
              enterKeyHint="send"
              maxLength={160}
            />
            <button type="submit" className="me-ask__send" aria-label="Ask">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M4 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
          </form>
          <ul className="me-suggest" aria-label="Try asking">
            {SUGGESTIONS.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => {
                    sound.tick()
                    respond(answer(s))
                  }}
                >
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {!docked && (
          <p className="me-hint" aria-hidden="true">
            Move to look around · drag to orbit · tap me
          </p>
        )}

        <SectionPanel id={panel} onClose={closePanel} />
      </main>
    </div>
  )
}
