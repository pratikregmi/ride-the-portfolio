import { portfolio } from '../content/profile'
import { webTravel } from '../lib/webshot'
import { actions } from '../lib/ui'

/** The short version for someone hiring: three checkable facts, the CV and a way to write. */
export function Brief() {
  const { brief, contact, identity } = portfolio
  const linkedin = contact.links.find((l) => l.kind === 'linkedin')
  if (!brief.length) return null

  return (
    <section id="brief" className="brief" aria-labelledby="brief-title">
      <div className="brief__inner" data-reveal>
        <div className="brief__lead">
          <h2 id="brief-title" className="brief__title" tabIndex={-1} data-section-heading>
            Hiring? Start here.
          </h2>
          <p>
            {identity.current.title} at {identity.current.organization}, based in {identity.location}.
          </p>
          <div className="brief__actions">
            {contact.cvUrl && (
              <a className="btn btn--primary" href={contact.cvUrl} target="_blank" rel="noreferrer">
                Download CV
              </a>
            )}
            {contact.email && (
              <a className="btn btn--ghost" href={`mailto:${contact.email}`}>
                Email me
              </a>
            )}
            {linkedin && (
              <a className="brief__link" href={linkedin.url} target="_blank" rel="noreferrer">
                LinkedIn
              </a>
            )}
          </div>
        </div>
        <ul className="brief__facts">
          {brief.map((f) => (
            <li key={f.title}>
              <a
                href={f.projectId ? `#project/${f.projectId}` : `#${f.section}`}
                onClick={(e) => {
                  e.preventDefault()
                  if (f.projectId) actions.openProject(f.projectId)
                  else if (f.section) webTravel(f.section, e.currentTarget)
                }}
              >
                <strong>{f.title}</strong>
                <span>{f.detail}</span>
                <em>{f.action}</em>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
