import type { ReactNode } from 'react'

interface Props {
  id: string
  index: number
  kicker: string
  title: ReactNode
  lede?: ReactNode
  className?: string
  children: ReactNode
}

/** Shared section frame: oversized index, kicker and a focusable heading. */
export function Section({ id, index, kicker, title, lede, className = '', children }: Props) {
  return (
    <section id={id} className={`section section--${id} ${className}`} aria-labelledby={`${id}-title`}>
      <div className="section__inner">
        <header className="section__head" data-reveal>
          <span className="section__index" aria-hidden="true">
            {String(index).padStart(2, '0')}
          </span>
          <p className="section__kicker">
            <span aria-hidden="true">//</span> {kicker}
          </p>
          <h2 id={`${id}-title`} className="section__title" tabIndex={-1} data-section-heading>
            {title}
          </h2>
          {lede && <p className="section__lede">{lede}</p>}
        </header>
        {children}
      </div>
    </section>
  )
}

export function Chips({ items, tone }: { items: string[]; tone?: 'red' | 'blue' | 'plain' }) {
  if (!items.length) return null
  return (
    <ul className={`chips chips--${tone ?? 'plain'}`}>
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  )
}
