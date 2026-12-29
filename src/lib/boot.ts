import { ui } from './ui'

/** Hide the inline HTML loader and start the hero entrance. Safe to call twice. */
export function markReady() {
  if (ui.get().ready) return
  ui.set({ ready: true })
  const boot = document.getElementById('boot')
  if (!boot) return
  boot.classList.add('is-done')
  boot.setAttribute('aria-hidden', 'true')
  window.setTimeout(() => boot.remove(), 900)
}
