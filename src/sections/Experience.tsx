import { portfolio, projectById } from '../content/profile'
import type { ExperienceItem } from '../content/types'
import { Chips, Section } from '../components/Section'
import { actions } from '../lib/ui'

function when(item: ExperienceItem) {
  if (item.current) return item.start ? `${item.start} to now` : 'Now'
  if (item.start && item.end) return `${item.start} to ${item.end}`
  return item.start ?? item.end ?? ''
}

export function Experience() {
  const items = portfolio.experience
  return (
    <Section
      id="experience"
      index={3}
      kicker="Experience"
      title={<>Professional <em>journey</em></>}
      lede="Where I work now, and what I build on my own."
    >
      <ol className="timeline">
        {items.map((item) => {
          const featured = item.current && item.kind === 'employment'
          const project = item.projectId ? projectById(item.projectId) : undefined
          return (
            <li key={item.id} className={`timeline__item${featured ? ' is-featured' : ''}`} data-reveal>
              <span className="timeline__node" aria-hidden="true">
                {featured && <span className="timeline__ping" />}
              </span>
              <article className="xp-card">
                <header className="xp-card__top">
                  <span className="xp-card__when">{when(item)}</span>
                  <span className={`xp-card__kind xp-card__kind--${item.kind}`}>
                    {item.kind === 'employment' ? 'Role' : 'Independent project'}
                  </span>
                </header>
                <h3 className="xp-card__title">{item.title}</h3>
                <p className="xp-card__org">{item.organization}</p>
                {item.summary && <p className="xp-card__summary">{item.summary}</p>}
                {item.highlights.length > 0 && (
                  <ul className="xp-card__list">
                    {item.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                )}
                <Chips items={item.technologies} tone="blue" />
                {project && (
                  <button type="button" className="link-btn" onClick={() => actions.openProject(project.id)}>
                    Open {project.name} in the lab <span aria-hidden="true">→</span>
                  </button>
                )}
              </article>
            </li>
          )
        })}
      </ol>
    </Section>
  )
}
