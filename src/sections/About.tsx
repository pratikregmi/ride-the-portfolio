import { portfolio } from '../content/profile'
import { Chips, Section } from '../components/Section'

export function About() {
  const { identity, about, education, experience, contact, channels } = portfolio
  const role = experience.find((e) => e.current && e.kind === 'employment')
  const interestGroups = [
    { label: 'Career', items: about.careerInterests, tone: 'red' as const },
    { label: 'Technical', items: about.technicalInterests, tone: 'blue' as const },
    { label: 'Off the clock', items: about.personalInterests, tone: 'plain' as const },
  ].filter((g) => g.items.length)

  return (
    <Section id="about" index={2} kicker="About me" title={<>The engineer <em>behind the mask</em></>}>
      <div className="about">
        <div className="about__stage" aria-hidden="true">
          <span className="about__stage-tag">Holographic profile · projected live</span>
        </div>

        <div className="about__body">
          <div className="holo-card" data-reveal>
            <div className="holo-card__scan" aria-hidden="true" />
            <p className="holo-card__label">
              Profile <span>{identity.monogram}-01</span>
            </p>
            <p className="holo-card__name">{identity.name}</p>
            <dl className="holo-card__facts">
              <div>
                <dt>Role</dt>
                <dd>{identity.current.title}</dd>
              </div>
              <div>
                <dt>Organisation</dt>
                <dd>{identity.current.organization}</dd>
              </div>
              {identity.location && (
                <div>
                  <dt>Based in</dt>
                  <dd>{identity.location}</dd>
                </div>
              )}
              <div>
                <dt>Status</dt>
                <dd>
                  <span className="pulse" aria-hidden="true" /> {role?.start ? `Since ${role.start}` : 'Current role'}
                </dd>
              </div>
            </dl>
            <div className="holo-card__links">
              {contact.cvUrl && (
                <a className="btn btn--ghost btn--small" href={contact.cvUrl} target="_blank" rel="noreferrer">
                  Download CV <span aria-hidden="true">↓</span>
                </a>
              )}
              <a className="btn btn--ghost btn--small" href="/me/">
                Meet me in 3D <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>

          <div className="about__story" data-reveal>
            {about.paragraphs.map((p, i) => (
              <p key={i} className={i === 0 ? 'about__lead' : undefined}>
                {p}
              </p>
            ))}
          </div>

          {channels.length > 0 && (
            <div className="about__channels" data-reveal>
              <h3 className="interest__label">My YouTube channels</h3>
              <ul className="channels">
                {channels.map((c) => (
                  <li key={c.id}>
                    <a className="channel" href={c.url} target="_blank" rel="noreferrer">
                      <span className="channel__play" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="18" height="18">
                          <path d="M9 7.2v9.6l8-4.8z" />
                        </svg>
                      </span>
                      <span className="channel__name">{c.name}</span>
                      <span className="channel__handle">{c.handle}</span>
                      <span className="channel__about">{c.about}</span>
                      <span className="channel__go">
                        Watch on YouTube <span aria-hidden="true">↗</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="about__interests" data-reveal>
            {interestGroups.map((g) => (
              <div key={g.label} className="interest">
                <h3 className="interest__label">{g.label}</h3>
                <Chips items={g.items} tone={g.tone} />
              </div>
            ))}
          </div>

          {education.length > 0 && (
            <div className="about__education" data-reveal>
              <h3 className="interest__label">Education</h3>
              <ul>
                {education.map((e) => (
                  <li key={e.id}>
                    <strong>{e.qualification}</strong>
                    {e.field && <span>, {e.field}</span>}
                    <span className="muted"> · {e.school}</span>
                    {(e.start || e.end) && (
                      <span className="muted">
                        {' '}
                        · {e.start}
                        {e.end ? ` to ${e.end}` : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}
