import { Suspense, lazy, useEffect } from 'react'
import { BackdropLayer } from './components/BackdropLayer'
import { Nav } from './components/Nav'
import { WebShotOverlay } from './components/WebShotOverlay'
import { ProjectModal } from './components/ProjectModal'
import { Footer } from './components/Footer'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Hero } from './sections/Hero'
import { Brief } from './sections/Brief'
import { RunSection } from './sections/RunSection'
import { About } from './sections/About'
import { Experience } from './sections/Experience'
import { Skills } from './sections/Skills'
import { Projects } from './sections/Projects'
import { PlaySection } from './sections/PlaySection'
import { Achievements } from './sections/Achievements'
import { Contact } from './sections/Contact'
import { startSectionTracking, scrollToSection } from './lib/sections'
import { useReveal } from './lib/useReveal'
import { markReady } from './lib/boot'
import { actions, useUI } from './lib/ui'
import { capabilities } from './lib/capabilities'
import { projectById } from './content/profile'

/** The part of the address after #, or nothing when it is not valid (a mangled link must not stop the page). */
function readHash() {
  try {
    return decodeURIComponent(window.location.hash.slice(1))
  } catch {
    return ''
  }
}

const WebExplorer = lazy(() => import('./game/WebExplorer'))

function GameFallback({ message }: { message: string }) {
  return (
    <div className="game-boot" role="dialog" aria-modal="true" aria-label="Web Explorer">
      <p>{message}</p>
      <button type="button" className="btn btn--primary" onClick={actions.closeGame}>
        Back to the portfolio
      </button>
    </div>
  )
}

export default function App() {
  const gameOpen = useUI((s) => s.gameOpen)
  const reduced = useUI((s) => s.reducedMotion)

  useEffect(() => startSectionTracking(), [])

  useEffect(() => {
    // The words come first. The city fades in behind them when it is ready.
    const t = window.setTimeout(markReady, 700)
    // Honour deep links once layout has settled: /#projects, /#project/<id> (from the 3D pages), /?play.
    const timers: number[] = []
    const follow = () => {
      const hash = readHash()
      const project = hash.startsWith('project/') ? projectById(hash.slice('project/'.length)) : undefined
      if (project) {
        timers.push(window.setTimeout(() => scrollToSection('projects', { instant: true }), 50))
        timers.push(window.setTimeout(() => actions.openProject(project.id), 450))
      } else if (hash && document.getElementById(hash)) {
        timers.push(window.setTimeout(() => scrollToSection(hash, { instant: true }), 50))
      }
    }
    follow()
    window.addEventListener('hashchange', follow)
    if (new URLSearchParams(window.location.search).has('play') && capabilities.webgl) timers.push(window.setTimeout(actions.openGame, 400))
    return () => {
      window.clearTimeout(t)
      timers.forEach((x) => window.clearTimeout(x))
      window.removeEventListener('hashchange', follow)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reduced)
  }, [reduced])

  useReveal()

  return (
    <>
      <a className="skip-link" href="#brief">
        Skip to content
      </a>
      <BackdropLayer />
      <Nav />
      <WebShotOverlay />
      <main id="main">
        <Hero />
        <Brief />
        <RunSection />
        <About />
        <Experience />
        <Skills />
        <Projects />
        <PlaySection />
        <Achievements />
        <Contact />
      </main>
      <Footer />
      <ProjectModal />
      {gameOpen && (
        <ErrorBoundary fallback={<GameFallback message="Web Explorer hit a problem and had to stop." />}>
          <Suspense fallback={<GameFallback message="Loading Web Explorer…" />}>
            <WebExplorer />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  )
}
