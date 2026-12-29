import { useCallback, useEffect, useRef, useState } from 'react'
import { Section } from '../components/Section'
import { ASKS, RUNS, type Run } from '../content/runs'
import { projectById } from '../content/profile'
import { actions, useUI } from '../lib/ui'

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (s: number) => `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(Math.floor(s % 60))}`
const length = (s: number) => (s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${pad(Math.round(s % 60))}s`)

const VERDICT = { work: 'Done', refused: 'Refused', passed: 'Passed' } as const

/**
 * The replay's position, in real seconds of the run. It plays by itself the
 * first time it is seen, then rests on the finished run.
 */
function useReplay(run: Run, reduced: boolean) {
  const [t, setT] = useState(run.total)
  const [playing, setPlaying] = useState(false)
  const at = useRef(run.total)

  const seek = (s: number) => {
    at.current = Math.max(0, Math.min(run.total, s))
    setT(at.current)
  }

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      // A long gap means the tab was hidden: carry on from where it was.
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      at.current = Math.min(run.total, at.current + dt * run.speed)
      setT(at.current)
      if (at.current >= run.total) setPlaying(false)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, run])

  const play = () => {
    if (at.current >= run.total) seek(0)
    setPlaying(true)
  }
  return { t, playing: playing && !reduced, play, pause: () => setPlaying(false), seek }
}

function Replay({ run, autoplay, onSeen }: { run: Run; autoplay: boolean; onSeen: (id: string) => void }) {
  const reduced = useUI((s) => s.reducedMotion)
  const { t, playing, play, pause, seek } = useReplay(run, reduced)
  const box = useRef<HTMLDivElement>(null)
  const done = t >= run.total
  const step = run.steps.find((s) => t < s.to) ?? run.steps[run.steps.length - 1]
  const wait = run.waiting.find((w) => t < w.until)
  const project = projectById(run.projectId)
  const lines = run.log.filter((l) => l.at <= t).slice(-4)
  const { output } = run

  // Play once, when most of the panel is on screen. Never again by itself.
  const start = useRef(play)
  start.current = play
  useEffect(() => {
    if (!autoplay || reduced || !box.current) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        onSeen(run.id)
        start.current()
      },
      { rootMargin: '0px 0px -30% 0px' },
    )
    io.observe(box.current)
    return () => io.disconnect()
    // `autoplay` turns false as soon as the run is marked as seen; the replay itself carries on.
  }, [autoplay, reduced, onSeen, run.id])

  return (
    <div className="run" ref={box}>
      <div className="run__top">
        <p className="run__cmd">
          <span aria-hidden="true">$ </span>
          {run.command}
        </p>
        <p className="run__clock">
          <span className="sr-only">Time in the run: </span>
          <strong>{clock(run.startClock + t)}</strong>
          <span>{done ? `${length(run.total)} in all` : `${length(t)} in`}</span>
        </p>
      </div>

      <div className="run__line">
        <div className="run__track" aria-hidden="true">
          {run.steps.map((s) => (
            <span key={s.name} className={`run__seg is-${s.kind}`} style={{ flexGrow: s.to - s.from }}>
              <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, (t - s.from) / (s.to - s.from)))})` }} />
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={run.total}
          step={1}
          value={Math.round(t)}
          aria-label="Move through the run"
          aria-valuetext={done ? 'Finished' : `${length(t)} in: ${step.name}`}
          onChange={(e) => {
            pause()
            seek(Number(e.target.value))
          }}
        />
        <span className="run__head" aria-hidden="true" style={{ left: `${(t / run.total) * 100}%` }} />
      </div>

      {run.log.length > 0 && (
        <ol className="run__log" aria-hidden="true">
          {lines.map((l) => (
            <li key={`${l.at}${l.text}`} className={l.tone ? `is-${l.tone}` : undefined}>
              <span>{clock(run.startClock + l.at)}</span> {l.text}
            </li>
          ))}
        </ol>
      )}

      <div className="run__controls">
        {reduced ? (
          <span className="run__hint">Drag the line to move through the run.</span>
        ) : (
          <button type="button" className="btn btn--small" onClick={playing ? pause : play}>
            {playing ? 'Pause' : done ? 'Replay the run' : 'Play'}
          </button>
        )}
        <span className="run__note">
          Real run, {run.date}. Times and results come from its log, {run.speed} times faster here.
        </span>
      </div>

      <div className="run__body">
        <div className="run__story">
          <h3>{run.headline}</h3>
          <p>{run.story}</p>
          <ol className="run__steps">
            {run.steps.map((s) => {
              const state = t >= s.to ? 'past' : t >= s.from && !done ? 'now' : 'next'
              return (
                <li key={s.name} className={`is-${s.kind} is-${state}`}>
                  <span className="run__verdict">{state === 'past' ? VERDICT[s.kind] : state === 'now' ? 'Running' : ''}</span>
                  <span className="run__name">{s.name}</span>
                  <span className="run__result">{state === 'past' ? s.result : ''}</span>
                  <span className="run__time">{length(s.to - s.from)}</span>
                </li>
              )
            })}
          </ol>
        </div>

        <div className={`run__out${output.frame.portrait ? '' : ' run__out--wide'}${done ? ' is-done' : ''}`}>
          <div className="run__frame">
            <img src={output.frame.src} alt={done ? output.frame.alt : ''} loading="lazy" decoding="async" />
            {!done && <p>{wait?.text}</p>}
          </div>
          {output.extras.length > 0 && (
            <ul className="run__extras">
              {output.extras.map((x) => (
                <li key={x.src}>
                  <img src={x.src} alt={done ? x.alt : ''} loading="lazy" decoding="async" />
                </li>
              ))}
            </ul>
          )}
          <div className="run__caption">
            <strong>{output.title}</strong>
            <span>{output.detail}</span>
            <div className="run__links">
              <a className="btn btn--small btn--primary" href={output.link.url} target="_blank" rel="noreferrer">
                {output.link.label}
              </a>
              {project && (
                <button type="button" className="btn btn--small" onClick={() => actions.openProject(project.id)}>
                  How it works
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Ask() {
  const [i, setI] = useState(0)
  const ask = ASKS[i]
  return (
    <div className="ask" data-reveal>
      <div className="ask__intro">
        <h3>The model suggests. Code decides.</h3>
        <p>
          The same rule runs in Ask YatraOne, the search I'm building for my Nepal tourism marketplace. Rules read a plain sentence first, a local model may fill the
          gaps, and every value it suggests is checked. Listings and prices only ever come from the database.
        </p>
        <button type="button" className="btn btn--small" onClick={() => actions.openProject('yatraone')}>
          About YatraOne
        </button>
      </div>
      <div className="ask__demo">
        <div className="ask__picks" role="group" aria-label="Example searches">
          {ASKS.map((a, k) => (
            <button key={a.id} type="button" aria-pressed={i === k} onClick={() => setI(k)}>
              {a.parts[0].words} {a.parts[1].words}
            </button>
          ))}
        </div>
        <ul key={ask.id} className="ask__parts" aria-live="polite">
          {ask.parts.map((p, k) => (
            <li key={p.words} style={{ animationDelay: `${k * 90}ms` }}>
              <span className="ask__words">{p.words}</span>
              <span className="sr-only">is read as</span>
              <span className="ask__filters">
                {p.filters.map((f) => (
                  <b key={f}>{f}</b>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="ask__note">What the rules returned on 28 December 2026, with no model running. The feature is still in progress.</p>
      </div>
    </div>
  )
}

/** Pratik's pipelines, replayed from their own logs. */
export function RunSection() {
  const [i, setI] = useState(0)
  // Each run plays by itself once: when it is first scrolled to, or first chosen.
  const [seen, setSeen] = useState<string[]>([])
  const run = RUNS[i]
  const markSeen = useCallback((id: string) => setSeen((s) => (s.includes(id) ? s : [...s, id])), [])

  return (
    <Section
      id="run"
      index={1}
      kicker="Automation"
      title={
        <>
          One command. <em>Finished video.</em>
        </>
      }
      lede="I build pipelines that run end to end after one script starts. These are real runs, replayed."
    >
      <div className="run-tabs" role="group" aria-label="Choose a pipeline" data-reveal>
        {RUNS.map((r, k) => (
          <button key={r.id} type="button" aria-pressed={i === k} onClick={() => setI(k)}>
            <strong>{r.tab}</strong>
            <span>{r.promise}</span>
          </button>
        ))}
      </div>
      <Replay key={run.id} run={run} autoplay={!seen.includes(run.id)} onSeen={markSeen} />
      <Ask />
    </Section>
  )
}
