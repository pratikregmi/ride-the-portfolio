import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { NAV_SECTIONS } from '../lib/sections'
import { webTravel } from '../lib/webshot'
import { actions, ui, useUI } from '../lib/ui'
import { sound } from '../lib/sound'
import { SoundToggle } from './SoundToggle'
import { capabilities } from '../lib/capabilities'
import { portfolio } from '../content/profile'
import { BrandMark } from './BrandMark'
import { trapTab } from '../lib/focusTrap'

export function Nav() {
  const active = useUI((s) => s.activeSection)
  const reduced = useUI((s) => s.reducedMotion)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const firstLink = useRef<HTMLAnchorElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    firstLink.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        menuButton.current?.focus()
      } else trapTab(e, menuButton.current, menu.current)
    }
    // On a wide window the menu button is gone, so an open menu could not be closed.
    const wide = window.matchMedia('(min-width: 981px)')
    const onWide = () => wide.matches && setOpen(false)
    window.addEventListener('keydown', onKey)
    wide.addEventListener('change', onWide)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
      wide.removeEventListener('change', onWide)
    }
  }, [open])

  const go = (e: MouseEvent<HTMLElement>, id: string, origin?: Element | null) => {
    e.preventDefault()
    const from = origin ?? e.currentTarget
    if (open) {
      setOpen(false)
      // Let the menu close first so the page can scroll.
      window.setTimeout(() => webTravel(id, menuButton.current ?? from), 60)
    } else {
      webTravel(id, from)
    }
  }

  // Switching sound on at the top of the page replays the hero's entrance, so it lands with sound.
  const onSoundOn = () => {
    const s = ui.get()
    if (!s.gameOpen && !s.reducedMotion && !s.lite && window.scrollY < window.innerHeight * 0.4) actions.replayHero()
    else sound.powerOn()
  }

  return (
    <header className={`nav${scrolled ? ' is-scrolled' : ''}`}>
      <a href="#home" className="nav__brand" onClick={(e) => go(e, 'home')} aria-label={`${portfolio.identity.name}, back to top`}>
        <BrandMark />
        <span className="nav__brand-text">
          <strong>{portfolio.identity.name}</strong>
          <small>{portfolio.identity.current.title}</small>
        </span>
      </a>

      <nav className="nav__links" aria-label="Sections">
        <ol>
          {NAV_SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={active === s.id ? 'location' : undefined}
                onClick={(e) => go(e, s.id)}
              >
                <span className="nav__num" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                {s.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="nav__actions">
        <SoundToggle className="nav__sound" onEnabled={onSoundOn} />
        {portfolio.contact.cvUrl && (
          <a className="nav__cv" href={portfolio.contact.cvUrl} target="_blank" rel="noreferrer" aria-label="Download my CV (PDF)">
            CV
          </a>
        )}
        <a className="nav__ride" href="/ride/">
          <span className="nav__ride-dot" aria-hidden="true" /> Ride
        </a>
        {capabilities.webgl && (
          <button type="button" className="nav__play" onClick={actions.openGame}>
            <span className="nav__play-dot" aria-hidden="true" /> Play
          </button>
        )}
        <button
          ref={menuButton}
          type="button"
          className="nav__menu"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
          <span className={`burger${open ? ' is-open' : ''}`} aria-hidden="true">
            <i />
            <i />
          </span>
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={menu}
            id="mobile-menu"
            className="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            initial={reduced ? { opacity: 0 } : { opacity: 0, clipPath: 'circle(0% at 92% 4%)' }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, clipPath: 'circle(150% at 92% 4%)' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, clipPath: 'circle(0% at 92% 4%)' }}
            transition={{ duration: reduced ? 0.15 : 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <ol>
              {NAV_SECTIONS.map((s, i) => (
                <motion.li
                  key={s.id}
                  initial={reduced ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduced ? 0 : 0.12 + i * 0.045 }}
                >
                  <a
                    ref={i === 0 ? firstLink : undefined}
                    href={`#${s.id}`}
                    aria-current={active === s.id ? 'location' : undefined}
                    onClick={(e) => go(e, s.id)}
                  >
                    <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                    {s.label}
                  </a>
                </motion.li>
              ))}
            </ol>
            {capabilities.webgl && (
              <button
                type="button"
                className="btn btn--primary mobile-menu__play"
                onClick={() => {
                  setOpen(false)
                  actions.openGame()
                }}
              >
                Play Web Explorer
              </button>
            )}
            <div className="mobile-menu__more">
              {portfolio.contact.cvUrl && (
                <a className="btn btn--ghost" href={portfolio.contact.cvUrl} target="_blank" rel="noreferrer">
                  Download CV
                </a>
              )}
              <a className="btn btn--ghost" href="/ride/">
                Ride the portfolio
              </a>
              <a className="btn btn--ghost" href="/me/">
                Meet me in 3D
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
