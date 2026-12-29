/**
 * Pratik as the guide: his photo and a line in his own voice while he rides
 * the visitor round. Everything he says is put together from profile.ts.
 */
import { useEffect, useState } from 'react'
import { portfolio } from '../content/profile'
import { sim, useUi, world } from './state'
import './guide.css'

const first = portfolio.identity.name.split(' ')[0]
/** How long a line stays up, in milliseconds. */
const STAY = 7500

/** Small screens have room for either a message at the top or his line, not both. */
const waiting = () => window.matchMedia('(max-width: 760px), (max-height: 500px)').matches && !!document.querySelector('.ride-toast')

const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`)

function hello(auto: boolean) {
  const n = portfolio.projects.length
  const lead = `Hop on, I'm ${first}. ${world.stops.length} stops: the job I do now and ${n} projects I built.`
  return auto ? `${lead} Sit back, I'll ride.` : `${lead} The green arrow points to the nearest one.`
}

function about(id: string) {
  const s = world.stops.find((x) => x.id === id)
  if (!s) return null
  return s.kind === 'project' ? `Next stop: ${s.title}. ${sentence(s.subtitle)}` : `Next stop: ${s.title}, where I work now. ${sentence(s.subtitle)}`
}

/** His photo in a small round frame. */
export function GuideFace({ className = '' }: { className?: string }) {
  return (
    <span className={`guide-face ${className}`}>
      <img src="/portrait/pratik-color.webp" alt="" width={48} height={64} />
    </span>
  )
}

export function RideGuide() {
  const { phase, auto, card, done } = useUi()
  const [line, setLine] = useState<{ key: number; text: string } | null>(null)
  const riding = phase === 'ride'

  // Greet once the ride starts, then introduce each stop when it becomes the next one.
  useEffect(() => {
    if (!riding || done) return
    let said = sim.introduced
    let quietUntil = 0
    const say = (text: string) => {
      setLine({ key: performance.now(), text })
      quietUntil = performance.now() + STAY + 1500
    }
    const greet = () => {
      if (sim.greeted || waiting()) return
      sim.greeted = true
      say(hello(auto))
    }
    greet()
    const t = window.setInterval(() => {
      if (waiting()) {
        // His line is hidden meanwhile, so the time does not count.
        quietUntil += 400
        return
      }
      if (!sim.greeted) return greet()
      if (performance.now() > quietUntil - 1500) setLine(null)
      if (card || performance.now() < quietUntil || !sim.next || sim.next === said) return
      said = sim.introduced = sim.next
      const text = about(sim.next)
      if (text) say(text)
    }, 400)
    return () => window.clearInterval(t)
  }, [riding, auto, card, done])

  if (!riding || !line || card || done) return null
  return (
    <div className="guide" role="status" key={line.key}>
      <GuideFace />
      <p className="guide__text">
        <span className="guide__name">{first}</span>
        {line.text}
      </p>
    </div>
  )
}
