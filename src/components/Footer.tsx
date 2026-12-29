import type { MouseEvent } from 'react'
import { portfolio } from '../content/profile'
import { actions, useUI } from '../lib/ui'
import { capabilities } from '../lib/capabilities'
import { webTravel } from '../lib/webshot'
import { BrandMark } from './BrandMark'

export function Footer() {
  const lite = useUI((s) => s.lite)
  const toTop = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    webTravel('home', e.currentTarget)
  }
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand">
          <BrandMark size={28} />
          <span>
            © {new Date().getFullYear()} {portfolio.identity.name}
          </span>
        </div>
        <div className="footer__controls">
          {capabilities.webgl ? (
            <button type="button" className="toggle" aria-pressed={!lite} onClick={() => actions.setLite(!lite)}>
              <span className="toggle__track" aria-hidden="true">
                <i />
              </span>
              3D city {lite ? 'off' : 'on'}
            </button>
          ) : (
            <span className="muted">3D is unavailable in this browser, showing the lite city.</span>
          )}
          <a href="#home" className="footer__top" onClick={toTop}>
            Back to top <span aria-hidden="true">↑</span>
          </a>
        </div>
        <p className="footer__credit">
          An original web-slinger concept, not affiliated with any comic, film or game. Built with React Three Fiber,
          GSAP and Framer Motion.
        </p>
      </div>
    </footer>
  )
}
