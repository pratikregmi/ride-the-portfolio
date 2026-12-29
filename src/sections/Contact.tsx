import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { contactEndpoint, portfolio } from '../content/profile'
import type { ContactLink } from '../content/types'
import { Section } from '../components/Section'

type Field = 'name' | 'email' | 'message'
type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'success'; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'manual'; text: string; payload: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function validate(v: Record<Field, string>) {
  const e: Partial<Record<Field, string>> = {}
  const name = v.name.trim()
  if (name.length < 2) e.name = 'Please tell me your name (at least 2 characters).'
  else if (name.length > 80) e.name = 'That name is a bit long: 80 characters at most.'
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'Please enter a valid email address so I can reply.'
  const msg = v.message.trim()
  if (msg.length < 10) e.message = 'A few more words please (at least 10 characters).'
  else if (msg.length > 2000) e.message = 'Please keep it under 2000 characters.'
  return e
}

function LinkIcon({ kind }: { kind: ContactLink['kind'] }) {
  const d = {
    linkedin: 'M6 9h3v9H6zM7.5 4.5a1.7 1.7 0 110 3.4 1.7 1.7 0 010-3.4zM11 9h2.9v1.3c.4-.8 1.4-1.5 2.9-1.5 3 0 3.6 2 3.6 4.5V18h-3v-4.2c0-1 0-2.4-1.5-2.4s-1.8 1.1-1.8 2.3V18H11z',
    github: 'M12 3a9 9 0 00-2.8 17.5c.4.1.6-.2.6-.4v-1.6c-2.5.5-3-1.1-3-1.1-.4-1-1-1.3-1-1.3-.8-.6.1-.6.1-.6.9.1 1.4 1 1.4 1 .8 1.4 2.1 1 2.6.8.1-.6.3-1 .6-1.2-2-.2-4.1-1-4.1-4.4 0-1 .4-1.8 1-2.4-.1-.2-.4-1.2.1-2.4 0 0 .8-.2 2.5.9a8.6 8.6 0 014.6 0c1.7-1.1 2.5-.9 2.5-.9.5 1.2.2 2.2.1 2.4.6.6 1 1.4 1 2.4 0 3.4-2.1 4.2-4.1 4.4.3.3.6.8.6 1.6v2.4c0 .2.2.5.6.4A9 9 0 0012 3z',
    email: 'M3 6h18v12H3zM3 6l9 7 9-7',
    phone: 'M8 3h8v18H8zM11 18h2',
    document: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
    website: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18',
    youtube: 'M3 8a3 3 0 013-3h12a3 3 0 013 3v8a3 3 0 01-3 3H6a3 3 0 01-3-3zM10 9.2v5.6l4.8-2.8z',
    other: 'M10 14l4-4M8 12l-2 2a3 3 0 004 4l2-2M16 12l2-2a3 3 0 00-4-4l-2 2',
  }[kind]
  const filled = kind === 'linkedin' || kind === 'github'
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className={filled ? 'icon-fill' : 'icon-stroke'}>
      <path d={d} />
    </svg>
  )
}

/** mailto: and tel: open an app; everything else, the CV included, opens a new tab. */
const external = (l: ContactLink) => l.kind !== 'email' && l.kind !== 'phone'

const LINK_TITLES: Partial<Record<ContactLink['kind'], string>> = { email: 'Email', phone: 'Phone', document: 'CV' }
const linkTitle = (l: ContactLink) => LINK_TITLES[l.kind] ?? l.label

function linkDetail(l: ContactLink) {
  if (l.kind === 'email' || l.kind === 'phone') return l.label
  if (l.kind === 'document') return 'Download PDF'
  return l.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}

export function Contact() {
  const { contact, identity } = portfolio
  const [values, setValues] = useState<Record<Field | 'website', string>>({ name: '', email: '', message: '', website: '' })
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const refs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    message: useRef<HTMLTextAreaElement>(null),
  }

  const linkedin = contact.links.find((l) => l.kind === 'linkedin')
  const links: ContactLink[] = [
    ...(contact.email ? [{ label: contact.email, url: `mailto:${contact.email}`, kind: 'email' as const }] : []),
    ...contact.links,
  ]
  const channel: 'endpoint' | 'email' | 'linkedin' = contactEndpoint ? 'endpoint' : contact.email ? 'email' : 'linkedin'
  const submitLabel = {
    endpoint: 'Send message',
    email: 'Open in my email app',
    linkedin: 'Copy message & open LinkedIn',
  }[channel]

  const onChange = (field: Field | 'website') => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const next = { ...values, [field]: e.target.value }
    setValues(next)
    if (field !== 'website' && touched[field]) setErrors(validate(next))
    if (status.kind === 'error' || status.kind === 'success') setStatus({ kind: 'idle' })
  }
  const onBlur = (field: Field) => () => {
    setTouched((t) => ({ ...t, [field]: true }))
    setErrors(validate(values))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validate(values)
    setErrors(errs)
    setTouched({ name: true, email: true, message: true })
    const firstBad = (['name', 'email', 'message'] as Field[]).find((f) => errs[f])
    if (firstBad) {
      refs[firstBad].current?.focus()
      return
    }
    if (values.website) {
      // Honeypot filled: almost certainly a bot. Pretend all is well.
      setStatus({ kind: 'success', text: 'Thanks, your message is on its way.' })
      return
    }
    const name = values.name.trim()
    const email = values.email.trim()
    const message = values.message.trim()
    setStatus({ kind: 'sending' })

    if (channel === 'endpoint') {
      try {
        const res = await fetch(contactEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ name, email, message }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        setStatus({ kind: 'success', text: 'Message sent. Thanks for reaching out!' })
        setValues({ name: '', email: '', message: '', website: '' })
        setTouched({})
      } catch {
        setStatus({
          kind: 'error',
          text: `Sorry, the message could not be sent right now. Please try again${linkedin ? ', or reach me on LinkedIn' : ''}.`,
        })
      }
      return
    }

    if (channel === 'email') {
      const subject = encodeURIComponent(`Portfolio message from ${name}`)
      const body = encodeURIComponent(`${message}\n\n${name}\n${email}`)
      window.location.href = `mailto:${contact.email}?subject=${subject}&body=${body}`
      setStatus({ kind: 'success', text: 'Your email app should now be open with the message ready to send.' })
      return
    }

    const payload = `${message}\n\n${name}\n${email}`
    let copied = false
    try {
      await navigator.clipboard.writeText(payload)
      copied = true
    } catch {
      copied = false
    }
    if (linkedin) window.open(linkedin.url, '_blank', 'noopener,noreferrer')
    if (copied) {
      setStatus({
        kind: 'success',
        text: 'Message copied. LinkedIn is opening in a new tab: paste it into a message to me there.',
      })
    } else {
      setStatus({
        kind: 'manual',
        text: 'Your browser blocked copying. Select the text below, copy it, and send it to me on LinkedIn.',
        payload,
      })
    }
  }

  const fieldProps = (field: Field) => ({
    id: `contact-${field}`,
    name: field,
    value: values[field],
    onChange: onChange(field),
    onBlur: onBlur(field),
    'aria-invalid': errors[field] && touched[field] ? true : undefined,
    'aria-describedby': errors[field] && touched[field] ? `contact-${field}-error` : undefined,
  })

  return (
    <Section id="contact" index={7} kicker="Contact" title={<>Send your <em>message</em></>} lede="Questions, opportunities or ideas: the signal reaches me directly.">
      <div className="contact">
        <div className="contact__side" data-reveal>
          <p className="contact__big">
            Let&apos;s build something
            <br />
            <span>worth swinging by.</span>
          </p>
          <ul className="contact__links">
            {links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target={external(l) ? '_blank' : undefined} rel={external(l) ? 'noreferrer' : undefined}>
                  <LinkIcon kind={l.kind} />
                  <span>
                    <strong>{linkTitle(l)}</strong>
                    <small>{linkDetail(l)}</small>
                  </span>
                  <span aria-hidden="true" className="contact__arrow">
                    {external(l) ? '↗' : '→'}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <p className="muted contact__sign">— {identity.name}</p>
        </div>

        <form className="contact__form" onSubmit={onSubmit} noValidate data-reveal>
          <div className={`field${errors.name && touched.name ? ' has-error' : ''}`}>
            <label htmlFor="contact-name">Your name</label>
            <input ref={refs.name} type="text" autoComplete="name" required maxLength={80} {...fieldProps('name')} />
            {errors.name && touched.name && (
              <p id="contact-name-error" className="field__error">
                {errors.name}
              </p>
            )}
          </div>
          <div className={`field${errors.email && touched.email ? ' has-error' : ''}`}>
            <label htmlFor="contact-email">Your email</label>
            <input ref={refs.email} type="email" autoComplete="email" inputMode="email" required {...fieldProps('email')} />
            {errors.email && touched.email && (
              <p id="contact-email-error" className="field__error">
                {errors.email}
              </p>
            )}
          </div>
          <div className={`field${errors.message && touched.message ? ' has-error' : ''}`}>
            <label htmlFor="contact-message">Message</label>
            <textarea ref={refs.message} rows={6} required maxLength={2000} {...fieldProps('message')} />
            <span className="field__count" aria-hidden="true">
              {values.message.trim().length} / 2000
            </span>
            {errors.message && touched.message && (
              <p id="contact-message-error" className="field__error">
                {errors.message}
              </p>
            )}
          </div>
          {/* Honeypot: hidden from people and assistive tech, bots tend to fill it. */}
          <div className="hp" aria-hidden="true">
            <label htmlFor="contact-website">Website</label>
            <input id="contact-website" name="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={onChange('website')} />
          </div>

          <button type="submit" className="btn btn--primary btn--lg contact__submit" disabled={status.kind === 'sending'}>
            {status.kind === 'sending' ? 'Sending…' : submitLabel}
          </button>
          {channel === 'linkedin' && (
            <p className="muted contact__how">
              This copies your message and opens my LinkedIn profile, where you can send it to me.
            </p>
          )}

          <div className="contact__status" role="status" aria-live="polite">
            {status.kind === 'success' && <p className="status status--ok">{status.text}</p>}
            {status.kind === 'error' && <p className="status status--err">{status.text}</p>}
            {status.kind === 'manual' && (
              <div className="status status--warn">
                <p>{status.text}</p>
                <textarea readOnly rows={4} value={status.payload} onFocus={(e) => e.currentTarget.select()} aria-label="Your message, ready to copy" />
              </div>
            )}
          </div>
        </form>
      </div>
    </Section>
  )
}
