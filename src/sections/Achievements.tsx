import { portfolio } from '../content/profile'
import type { Milestone } from '../content/types'
import { Section } from '../components/Section'
import { explorerBadges, useExplorer } from '../lib/explorer'
import { NAV_SECTIONS } from '../lib/sections'

const KIND_LABEL: Record<Milestone['kind'], string> = {
  career: 'Career',
  project: 'Project',
  certification: 'Certification',
  learning: 'Learning',
}

/** Hexagonal medal with a glyph per kind. */
function Medal({ kind }: { kind: Milestone['kind'] }) {
  const glyph = {
    career: 'M22 34h20M26 28h12v-4H26zM24 34v8h16v-8',
    project: 'M24 26h16v16H24zM28 30h8M28 34h8M28 38h5',
    certification: 'M32 24l3 6 6.5 1-4.7 4.6 1.1 6.4L32 39l-5.9 3 1.1-6.4-4.7-4.6 6.5-1z',
    learning: 'M22 30l10-5 10 5-10 5zM26 32v6c4 3 8 3 12 0v-6',
  }[kind]
  return (
    <svg className="medal__icon" viewBox="0 0 64 64" aria-hidden="true">
      <path className="medal__hex" d="M32 4l24.2 14v28L32 60 7.8 46V18z" />
      <path className="medal__hex-inner" d="M32 11l18.2 10.5v21L32 53 13.8 42.5v-21z" />
      <path className="medal__glyph" d={glyph} />
    </svg>
  )
}

export function Achievements() {
  const state = useExplorer((s) => s)
  const milestones = portfolio.milestones
  const unlocked = explorerBadges.filter((b) => b.unlocked(state, NAV_SECTIONS.length)).length

  return (
    <Section
      id="achievements"
      index={6}
      kicker="Achievements"
      title={<>Milestones <em>unlocked</em></>}
      lede="Career and project milestones, plus explorer badges you unlock yourself as you move through this city."
    >
      {milestones.length > 0 && (
        <ul className="medals">
          {milestones.map((m) => (
            <li key={m.id} className={`medal medal--${m.kind}`} data-reveal>
              <Medal kind={m.kind} />
              <p className="medal__kind">{KIND_LABEL[m.kind]}</p>
              <h3 className="medal__title">{m.title}</h3>
              <p className="medal__detail">{m.detail}</p>
              {m.date && <p className="medal__date">{m.date}</p>}
              {m.url && (
                <a className="medal__verify" href={m.url} target="_blank" rel="noreferrer">
                  Verify<span className="sr-only"> {m.title}</span> <span aria-hidden="true">↗</span>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="explorer" data-reveal>
        <header className="explorer__head">
          <h3>Explorer badges</h3>
          <p>
            <strong>{unlocked}</strong> / {explorerBadges.length} unlocked this session
          </p>
          <div className="explorer__bar" role="progressbar" aria-valuemin={0} aria-valuemax={explorerBadges.length} aria-valuenow={unlocked} aria-label="Explorer badges unlocked">
            <i style={{ width: `${(unlocked / explorerBadges.length) * 100}%` }} />
          </div>
        </header>
        <ul className="explorer__grid">
          {explorerBadges.map((b) => {
            const on = b.unlocked(state, NAV_SECTIONS.length)
            return (
              <li key={b.id} className={`xbadge${on ? ' is-on' : ''}`}>
                <svg className="xbadge__icon" viewBox="0 0 40 40" aria-hidden="true">
                  <path d="M20 3l14.7 8.5v17L20 37 5.3 28.5v-17z" />
                  {on ? <path className="xbadge__mark" d="M13 20.5l4.5 4.5L27 15.5" /> : <path className="xbadge__lock" d="M15 19h10v8H15zM17 19v-3a3 3 0 016 0v3" />}
                </svg>
                <div>
                  <strong>{b.title}</strong>
                  <span>
                    <span className="sr-only">{on ? 'Unlocked. ' : 'Locked. '}</span>
                    {b.hint}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </Section>
  )
}
