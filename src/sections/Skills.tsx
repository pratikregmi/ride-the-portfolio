import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { portfolio, projectById, zoneById } from '../content/profile'
import { Section } from '../components/Section'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { actions, useUI } from '../lib/ui'
import { track } from '../lib/explorer'

const SkillsUniverse = lazy(() => import('../scene/SkillsUniverse'))

const zoneStyle = (color: string) => ({ '--zone': color }) as CSSProperties

/** Lite-mode stage: concentric orbits with one dot per zone. */
function OrbitFallback({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const zones = portfolio.skills
  return (
    <div className="orbit-fallback">
      <div className="orbit-fallback__core" aria-hidden="true" />
      {zones.map((z, i) => {
        const a = (i / zones.length) * Math.PI * 2
        return (
          <button
            key={z.id}
            type="button"
            className={`orbit-fallback__planet${selected === z.id ? ' is-selected' : ''}`}
            style={{ ...zoneStyle(z.color), left: `${50 + Math.cos(a) * 36}%`, top: `${50 + Math.sin(a) * 34}%` }}
            onClick={() => onSelect(z.id)}
            tabIndex={-1}
            aria-hidden="true"
          >
            <span>{z.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Skills() {
  const zones = portfolio.skills
  const lite = useUI((s) => s.lite)
  const reduced = useUI((s) => s.reducedMotion)
  const gameOpen = useUI((s) => s.gameOpen)
  const [selected, setSelected] = useState<string | null>(null)
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const zone = selected ? zoneById(selected) : undefined

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true)
        setInView(entry.intersectionRatio > 0)
      },
      { rootMargin: '400px 0px', threshold: [0, 0.01] },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const select = (id: string | null) => {
    setSelected(id)
    if (id) track.zone(id)
  }

  const totalTech = zones.reduce((n, z) => n + z.technologies.length, 0)

  return (
    <Section
      id="skills"
      index={4}
      kicker="Skills universe"
      title={<>Skills <em>universe</em></>}
      lede="Each planet is a skill zone, holding only tools I have used in real work. Drag to orbit, select a planet to inspect it."
    >
      <div className="skills" data-reveal>
        <div className="skills__list" role="group" aria-label="Skill zones">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              aria-pressed={selected === z.id}
              style={zoneStyle(z.color)}
              onClick={() => select(selected === z.id ? null : z.id)}
            >
              <span className="skills__dot" aria-hidden="true" />
              <span className="skills__name">{z.name}</span>
              <span className="skills__count" aria-label={`${z.technologies.length} skills`}>
                {z.technologies.length}
              </span>
            </button>
          ))}
        </div>

        <div className="skills__stage" ref={stage}>
          {!lite && near ? (
            <ErrorBoundary fallback={<OrbitFallback selected={selected} onSelect={(id) => select(id)} />}>
              <Suspense fallback={<div className="skills__loading">Charting the universe…</div>}>
                <SkillsUniverse
                  zones={zones}
                  selected={selected}
                  onSelect={select}
                  active={inView && !gameOpen}
                  reduced={reduced}
                />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <OrbitFallback selected={selected} onSelect={(id) => select(id)} />
          )}
          <p className="skills__hint" aria-hidden="true">
            {lite ? 'Pick a zone' : 'Drag to orbit · tap a planet'}
          </p>
        </div>

        <div className="skills__panel-wrap" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {zone ? (
              <motion.aside
                key={zone.id}
                className="skill-panel"
                style={zoneStyle(zone.color)}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                aria-label={`${zone.name} details`}
              >
                <header className="skill-panel__head">
                  <span className="skill-panel__planet" aria-hidden="true" />
                  <div>
                    <p className="skill-panel__kicker">Skill zone</p>
                    <h3>{zone.name}</h3>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => select(null)} aria-label="Close skill details">
                    ×
                  </button>
                </header>
                <p className="skill-panel__summary">{zone.summary}</p>
                <h4 className="skill-panel__sub">Used in real work</h4>
                <ul className="skill-panel__techs">
                  {zone.technologies.map((t) => (
                    <li key={t.name}>
                      <strong>{t.name}</strong>
                      <span>{t.evidence}</span>
                    </li>
                  ))}
                </ul>
                {zone.projectIds.length > 0 && (
                  <>
                    <h4 className="skill-panel__sub">Related projects</h4>
                    <div className="skill-panel__projects">
                      {zone.projectIds.map((id) => {
                        const p = projectById(id)
                        return p ? (
                          <button key={id} type="button" className="btn btn--small" onClick={() => actions.openProject(id)}>
                            {p.name} <span aria-hidden="true">→</span>
                          </button>
                        ) : null
                      })}
                    </div>
                  </>
                )}
              </motion.aside>
            ) : (
              <motion.div
                key="empty"
                className="skill-panel skill-panel--empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <p className="skill-panel__kicker">Scanner idle</p>
                <p className="skill-panel__big">
                  {zones.length} zones
                  <br />
                  {totalTech} skills
                </p>
                <p className="muted">
                  Pick a planet or a zone from the list. No percentages here: every skill shows where I actually used it.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Section>
  )
}
