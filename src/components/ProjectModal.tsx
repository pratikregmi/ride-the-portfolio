import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { channelOf, projectById } from '../content/profile'
import type { Project } from '../content/types'
import { trapTab } from '../lib/focusTrap'
import { actions, useUI } from '../lib/ui'
import { Chips } from './Section'
import { ProjectArt } from './ProjectArt'

function Gallery({ project }: { project: Project }) {
  const [index, setIndex] = useState(0)
  const images = project.images
  if (!images.length) return null
  const img = images[Math.min(index, images.length - 1)]
  const step = (d: number) => setIndex((i) => (i + d + images.length) % images.length)
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowRight') step(1)
    if (e.key === 'ArrowLeft') step(-1)
  }
  return (
    <div className="gallery" role="group" aria-roledescription="gallery" aria-label={`${project.name} screenshots`} onKeyDown={onKey}>
      <figure className={`gallery__frame gallery__frame--${img.orientation ?? 'landscape'}`}>
        <img key={img.src} src={img.src} alt={img.alt} decoding="async" />
        <figcaption>
          <span className="gallery__count">
            {index + 1} / {images.length}
          </span>{' '}
          {img.caption}
        </figcaption>
      </figure>
      {images.length > 1 && (
        <div className="gallery__controls">
          <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="Previous screenshot">
            ←
          </button>
          <div className="gallery__thumbs">
            {images.map((im, i) => (
              <button
                key={im.src}
                type="button"
                className={`gallery__thumb${i === index ? ' is-active' : ''}`}
                onClick={() => setIndex(i)}
                aria-label={`Screenshot ${i + 1}: ${im.caption}`}
                aria-current={i === index ? 'true' : undefined}
              >
                <img src={im.src} alt="" loading="lazy" />
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Next screenshot">
            →
          </button>
        </div>
      )}
    </div>
  )
}

export function ProjectModal() {
  const id = useUI((s) => s.projectId)
  const reduced = useUI((s) => s.reducedMotion)
  const project = id ? projectById(id) : undefined
  const panel = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const lastFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!project) return
    lastFocus.current = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t = window.setTimeout(() => closeBtn.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        actions.closeProject()
        return
      }
      trapTab(e, panel.current)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = prevOverflow
      lastFocus.current?.focus?.({ preventScroll: true })
    }
  }, [project])

  return createPortal(
    <AnimatePresence>
      {project && (
        <motion.div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.1 : 0.25 }}
        >
          <div className="modal__backdrop" onClick={actions.closeProject} />
          <motion.div
            ref={panel}
            className="modal__panel"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 48, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: reduced ? 0.1 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="modal__head">
              <div>
                <p className="modal__kicker">Project file · {project.categories.join(' / ')}</p>
                <h2 id="project-modal-title" className="modal__title">
                  {project.name}
                </h2>
                <p className="modal__tagline">{project.tagline}</p>
              </div>
              <button ref={closeBtn} type="button" className="icon-btn icon-btn--lg" onClick={actions.closeProject} aria-label="Close project details">
                ×
              </button>
            </header>

            {project.images.length > 0 ? (
              <Gallery key={project.id} project={project} />
            ) : (
              project.art && (
                <div className="modal__art">
                  <ProjectArt kind={project.art} />
                </div>
              )
            )}

            <div className="modal__grid">
              <section>
                <h3 className="modal__h">Overview</h3>
                <p>{project.description}</p>
                <h3 className="modal__h">The problem</h3>
                <p>{project.problem}</p>
              </section>
              <section>
                <h3 className="modal__h">My contribution</h3>
                <ul className="modal__list">
                  {project.contribution.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </section>
              <aside className="modal__aside">
                <h3 className="modal__h">Stack</h3>
                <Chips items={project.technologies} tone="blue" />
                <h3 className="modal__h">Status</h3>
                <p>
                  {project.status}
                  {project.period && <span className="muted"> · {project.period}</span>}
                </p>
                {(project.repoUrl || project.liveUrl || channelOf(project.id)) && (
                  <div className="modal__links">
                    {project.repoUrl && (
                      <a className="btn btn--small" href={project.repoUrl} target="_blank" rel="noreferrer">
                        GitHub repository ↗
                      </a>
                    )}
                    {project.liveUrl && (
                      <a className="btn btn--small btn--primary" href={project.liveUrl} target="_blank" rel="noreferrer">
                        {project.liveLabel ?? 'Live demo'} ↗
                      </a>
                    )}
                    {channelOf(project.id) && (
                      <a className="btn btn--small" href={channelOf(project.id)?.url} target="_blank" rel="noreferrer">
                        YouTube · {channelOf(project.id)?.name} ↗
                      </a>
                    )}
                  </div>
                )}
              </aside>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
