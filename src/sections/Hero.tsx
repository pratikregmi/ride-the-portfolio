import { type CSSProperties, type MouseEvent } from 'react'
import { portfolio } from '../content/profile'
import { useUI } from '../lib/ui'
import { webTravel } from '../lib/webshot'

/**
 * The entrance runs in CSS, not in script: the 3D city is still loading while it
 * plays, and compositor animations stay smooth and on time when the page is busy.
 */
export function Hero() {
  const { identity, contact } = portfolio
  const ready = useUI((s) => s.ready)
  const reduced = useUI((s) => s.reducedMotion)

  const travel = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    webTravel(id, e.currentTarget)
  }
  const at = (ms: number) => ({ '--in': `${ms}ms` }) as CSSProperties
  let letter = 0

  return (
    <section id="home" className={`hero${ready ? ' is-in' : ''}${reduced ? ' is-still' : ''}`} aria-labelledby="hero-title">
      <div className="hero__inner">
        <p className="hero__eyebrow" style={at(0)}>
          <span className="pulse" aria-hidden="true" />
          Currently {identity.current.title} at {identity.current.organization}
        </p>
        <h1 id="hero-title" className="hero__name" aria-label={identity.name}>
          {identity.nameLines.map((line, li) => (
            <span key={line} className={`hero__line hero__line--${li}`} aria-hidden="true">
              {[...line].map((c, ci) => (
                <span key={ci} className="hero__char-wrap">
                  <span className="hero__char" style={at(60 + letter++ * 32)}>
                    {c}
                  </span>
                </span>
              ))}
            </span>
          ))}
        </h1>
        <p className="hero__headline" style={at(320)}>
          {identity.headline}
        </p>
        <p className="hero__intro" style={at(400)}>
          {identity.intro}
        </p>
        <div className="hero__actions" style={at(480)}>
          <a href="#run" className="btn btn--primary" onClick={travel('run')}>
            <span>Watch a real run</span>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M4 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </a>
          {contact.cvUrl && (
            <a href={contact.cvUrl} className="btn btn--ghost" target="_blank" rel="noreferrer">
              Download CV
            </a>
          )}
        </div>
        <p className="hero__more" style={at(560)}>
          <span>Also in 3D</span>
          <a href="/ride/" className="hero__more-ride">
            Ride through my work
          </a>
          <a href="/me/" className="hero__more-me">
            Meet me in 3D
          </a>
        </p>
      </div>

      <a href="#brief" className="scroll-cue" onClick={travel('brief')}>
        <span className="scroll-cue__line" aria-hidden="true">
          <i />
        </span>
        <span className="scroll-cue__label">Scroll</span>
      </a>
    </section>
  )
}
