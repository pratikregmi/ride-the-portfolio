import { BADGES, LANDMARKS, ZONES, formatTime } from '../game/gameContent'
import { useExplorer } from '../lib/explorer'
import { actions } from '../lib/ui'
import { capabilities } from '../lib/capabilities'

const CONTROLS: [string, string][] = [
  ['W A S D / Arrows', 'Run and steer'],
  ['Mouse', 'Look around'],
  ['Space', 'Jump, or let go of a web'],
  ['Hold click', 'Shoot a web and swing'],
  ['Shift', 'Zip along the web · air dash · sprint'],
  ['Esc', 'Pause'],
]

export function PlaySection() {
  const best = useExplorer((s) => s.bestTime)
  const completed = useExplorer((s) => s.gameCompleted)

  return (
    <section id="play" className="section section--play" aria-labelledby="play-title">
      <div className="section__inner play">
        <div className="play__copy" data-reveal>
          <p className="section__kicker">
            <span aria-hidden="true">//</span> Playable
          </p>
          <h2 id="play-title" className="section__title" tabIndex={-1} data-section-heading>
            Web <em>Explorer</em>
          </h2>
          <p className="section__lede">
            Discover my engineering universe. Swing between rooftops, collect {BADGES.length} skill badges and track
            down {LANDMARKS.length} hidden landmarks in a city built from my real work.
          </p>
          <ul className="play__facts">
            <li>
              <strong>{ZONES.length}</strong> technology districts
            </li>
            <li>
              <strong>{BADGES.length}</strong> skill badges
            </li>
            <li>
              <strong>{LANDMARKS.length}</strong> landmarks
            </li>
          </ul>
          <div className="play__actions">
            {capabilities.webgl ? (
              <button type="button" className="btn btn--primary btn--lg" onClick={actions.openGame}>
                {completed ? 'Play again' : 'Start Web Explorer'}
              </button>
            ) : (
              <p className="notice">Web Explorer needs WebGL, which this browser does not provide.</p>
            )}
            {best !== null && <span className="play__best">Best time this session {formatTime(best)}</span>}
          </div>
        </div>

        <div className="play__controls" data-reveal>
          <h3 className="play__controls-title">Controls</h3>
          <dl className="keys">
            {CONTROLS.map(([k, v]) => (
              <div key={k}>
                <dt>
                  <kbd>{k}</kbd>
                </dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="muted play__touch">On touch screens: joystick to run, drag to look, plus web, jump and zip buttons.</p>
        </div>
      </div>
    </section>
  )
}
