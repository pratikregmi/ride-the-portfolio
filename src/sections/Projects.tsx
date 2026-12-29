import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { portfolio } from '../content/profile'
import type { Project } from '../content/types'
import { Chips, Section } from '../components/Section'
import { ProjectArt } from '../components/ProjectArt'
import { actions, useUI } from '../lib/ui'

function ProjectCard({ project, index }: { project: Project; index: number }) {
  const ref = useRef<HTMLElement>(null)
  const reduced = useUI((s) => s.reducedMotion)
  // A landscape screenshot makes the best cover; a lone phone-shaped image only if there is no illustration.
  const cover = project.images.find((i) => i.orientation !== 'portrait') ?? (project.art ? undefined : project.images[0])

  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType !== 'mouse' || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    ref.current.style.setProperty('--rx', `${(0.5 - y) * 6}deg`)
    ref.current.style.setProperty('--ry', `${(x - 0.5) * 8}deg`)
    ref.current.style.setProperty('--mx', `${x * 100}%`)
    ref.current.style.setProperty('--my', `${y * 100}%`)
  }
  const onLeave = () => {
    ref.current?.style.setProperty('--rx', '0deg')
    ref.current?.style.setProperty('--ry', '0deg')
  }

  return (
    <article ref={ref} className="project-card" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="project-card__portal">
        {cover ? <img src={cover.src} alt="" loading="lazy" decoding="async" /> : project.art && <ProjectArt kind={project.art} />}
        <span className="project-card__glare" aria-hidden="true" />
        <span className="project-card__index" aria-hidden="true">
          P-{String(index + 1).padStart(2, '0')}
        </span>
      </div>
      <div className="project-card__body">
        <p className="project-card__meta">
          {[project.period, project.status].filter(Boolean).join(' · ')}
        </p>
        <h3 className="project-card__title">
          <button type="button" className="stretched" onClick={() => actions.openProject(project.id)}>
            {project.name}
          </button>
        </h3>
        <p className="project-card__tagline">{project.tagline}</p>
        <p className="project-card__desc">{project.description}</p>
        <Chips items={project.technologies.slice(0, 7)} />
        <span className="project-card__cta" aria-hidden="true">
          Open project file <span>→</span>
        </span>
      </div>
    </article>
  )
}

export function Projects() {
  const projects = portfolio.projects
  const reduced = useUI((s) => s.reducedMotion)
  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    projects.forEach((p) => p.categories.forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1)))
    return [{ name: 'All', count: projects.length }, ...[...counts].map(([name, count]) => ({ name, count }))]
  }, [projects])
  const [filter, setFilter] = useState('All')
  const shown = filter === 'All' ? projects : projects.filter((p) => p.categories.includes(filter))

  if (!projects.length) return null

  return (
    <Section
      id="projects"
      index={5}
      kicker="Projects"
      title={<>Engineering <em>lab</em></>}
      lede="Real projects only. Open one to see the problem, what I built and how."
    >
      <div className="filters" role="group" aria-label="Filter projects by category" data-reveal>
        {categories.map((c) => (
          <button key={c.name} type="button" aria-pressed={filter === c.name} onClick={() => setFilter(c.name)}>
            {c.name} <span className="filters__count">{c.count}</span>
          </button>
        ))}
      </div>
      <motion.ul className={`projects projects--${shown.length === 1 ? 'single' : 'grid'}`} layout={!reduced} data-reveal>
        <AnimatePresence mode="popLayout">
          {shown.map((p) => (
            <motion.li
              key={p.id}
              layout={!reduced}
              initial={reduced ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.35 }}
            >
              <ProjectCard project={p} index={projects.indexOf(p)} />
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </Section>
  )
}
