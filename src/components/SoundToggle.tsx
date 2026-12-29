import { sound, useSoundEnabled } from '../lib/sound'

/**
 * Sound on/off. Starts audio from the click itself, as browsers require.
 * `onEnabled` runs once sound is actually playing after being turned on.
 */
export function SoundToggle({ className, label = false, onEnabled }: { className: string; label?: boolean; onEnabled?: () => void }) {
  const on = useSoundEnabled()
  if (!sound.available) return null
  return (
    <button
      type="button"
      className={className}
      data-sound-toggle
      aria-pressed={on}
      aria-label={label ? undefined : 'Sound'}
      title={on ? 'Turn sound off' : 'Turn sound on'}
      onClick={() => sound.toggle(onEnabled)}
    >
      <svg className="sound-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path className="sound-icon__body" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        {on ? (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" />
            <path d="M18.2 6.4a7.6 7.6 0 0 1 0 11.2" />
          </>
        ) : (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        )}
      </svg>
      {label && <span>{on ? 'Sound on' : 'Sound off'}</span>}
    </button>
  )
}
