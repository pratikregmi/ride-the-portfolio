import { useEffect, useRef, useState } from 'react'
import { channelOf, portfolio } from '../content/profile'
import { SECTION_LABEL, type SectionId } from './intents'

const { identity, about, experience, education, skills, projects, milestones, contact, channels } = portfolio

function Open({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="me-panel__open" href={href}>
      {children} <span aria-hidden="true">→</span>
    </a>
  )
}

function AboutList() {
  return (
    <>
      <dl className="me-facts">
        <div>
          <dt>Role</dt>
          <dd>{identity.current.title}</dd>
        </div>
        <div>
          <dt>At</dt>
          <dd>{identity.current.organization}</dd>
        </div>
        {identity.location && (
          <div>
            <dt>Based in</dt>
            <dd>{identity.location}</dd>
          </div>
        )}
      </dl>
      {about.paragraphs.slice(0, 2).map((p, i) => (
        <p key={i} className="me-panel__text">
          {p}
        </p>
      ))}
      {channels.length > 0 && (
        <>
          <h3 className="me-panel__sub">On YouTube</h3>
          <ul className="me-rows">
            {channels.map((c) => (
              <li key={c.id}>
                <a href={c.url} target="_blank" rel="noreferrer">
                  <strong>{c.name} ↗</strong>
                </a>
                <span>
                  {c.handle} · {c.tagline}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="me-panel__sub">Off the clock</h3>
      <ul className="me-chips">
        {about.personalInterests.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      {education.length > 0 && (
        <>
          <h3 className="me-panel__sub">Education</h3>
          <ul className="me-rows">
            {education.map((e) => (
              <li key={e.id}>
                <strong>{e.qualification}</strong>
                <span>
                  {e.school}
                  {e.end ? ` · ${e.end}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function ExperienceList() {
  return (
    <ol className="me-timeline">
      {experience.map((e) => (
        <li key={e.id}>
          <p className="me-timeline__when">
            {e.start}
            {e.current ? ' to now' : e.end ? ` to ${e.end}` : ''}
          </p>
          <p className="me-timeline__title">
            {e.title} <span>· {e.organization}</span>
          </p>
          {e.summary && <p className="me-panel__text">{e.summary}</p>}
          {e.projectId && (
            <a className="me-link" href={`/#project/${e.projectId}`}>
              See the project <span aria-hidden="true">→</span>
            </a>
          )}
        </li>
      ))}
    </ol>
  )
}

function SkillsList() {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="me-zones">
      {skills.map((z) => (
        <section key={z.id} className="me-zone" style={{ '--zone': z.color } as React.CSSProperties}>
          <h3>{z.name}</h3>
          <ul className="me-chips">
            {z.technologies.map((t) => {
              const key = `${z.id}:${t.name}`
              return (
                <li key={key}>
                  <button type="button" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
                    {t.name}
                  </button>
                </li>
              )
            })}
          </ul>
          {z.technologies.map((t) =>
            open === `${z.id}:${t.name}` ? (
              <p key={t.name} className="me-evidence" role="status">
                <strong>{t.name}:</strong> {t.evidence}
              </p>
            ) : null,
          )}
        </section>
      ))}
    </div>
  )
}

function ProjectsList() {
  return (
    <ul className="me-projects">
      {projects.map((p, i) => (
        <li key={p.id}>
          <a href={`/#project/${p.id}`} className="me-project">
            <span className="me-project__num" aria-hidden="true">
              P-{String(i + 1).padStart(2, '0')}
            </span>
            <span className="me-project__name">{p.name}</span>
            <span className="me-project__tag">{p.tagline}</span>
            <span className="me-project__meta">
              {p.status}
              {p.categories.length ? ` · ${p.categories.join(', ')}` : ''}
            </span>
          </a>
          {(p.liveUrl || p.repoUrl || channelOf(p.id)) && (
            <p className="me-project__links">
              {p.liveUrl && (
                <a href={p.liveUrl} target="_blank" rel="noreferrer">
                  {p.liveLabel ?? 'Live site'} ↗
                </a>
              )}
              {p.repoUrl && (
                <a href={p.repoUrl} target="_blank" rel="noreferrer">
                  Code ↗
                </a>
              )}
              {channelOf(p.id) && (
                <a href={channelOf(p.id)?.url} target="_blank" rel="noreferrer">
                  YouTube ↗
                </a>
              )}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

function AchievementsList() {
  return (
    <ul className="me-rows me-rows--milestones">
      {milestones.map((m) => (
        <li key={m.id}>
          <strong>{m.url ? <a href={m.url} target="_blank" rel="noreferrer">{m.title} ↗</a> : m.title}</strong>
          <span>{m.detail}</span>
          {m.date && <span className="me-muted">{m.date}</span>}
        </li>
      ))}
    </ul>
  )
}

function ContactList() {
  return (
    <ul className="me-contact">
      {contact.email && (
        <li>
          <a href={`mailto:${contact.email}`}>
            <span>Email</span>
            {contact.email}
          </a>
        </li>
      )}
      {contact.links.map((l) => (
        <li key={l.url}>
          <a href={l.url} target={l.kind === 'phone' || l.kind === 'email' ? undefined : '_blank'} rel="noreferrer">
            <span>{l.kind === 'document' ? 'Download' : l.kind === 'phone' ? 'Phone' : l.label.split(' ')[0]}</span>
            {l.kind === 'phone' || l.kind === 'document'
              ? l.label
              : l.kind === 'youtube'
                ? l.label.replace(/^YouTube · /, '')
                : l.url.replace(/^https?:\/\/(www\.)?/, '')}
          </a>
        </li>
      ))}
    </ul>
  )
}

const BODY: Record<SectionId, () => React.ReactElement> = {
  about: AboutList,
  experience: ExperienceList,
  skills: SkillsList,
  projects: ProjectsList,
  achievements: AchievementsList,
  contact: ContactList,
}

export function SectionPanel({ id, onClose }: { id: SectionId | null; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (id) heading.current?.focus({ preventScroll: true })
  }, [id])
  useEffect(() => {
    if (!id) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, onClose])

  if (!id) return null
  const Body = BODY[id]
  return (
    <aside className="me-panel" aria-labelledby="me-panel-title" key={id}>
      <header className="me-panel__head">
        <p className="me-panel__kicker">On this page</p>
        <h2 id="me-panel-title" ref={heading} tabIndex={-1}>
          {SECTION_LABEL[id]}
        </h2>
        <button type="button" className="me-panel__close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" fill="none" />
          </svg>
        </button>
      </header>
      <div className="me-panel__body">
        <Body />
      </div>
      <footer className="me-panel__foot">
        <Open href={`/#${id}`}>
          Open in the full portfolio<span className="sr-only">: {SECTION_LABEL[id]}</span>
        </Open>
      </footer>
    </aside>
  )
}
