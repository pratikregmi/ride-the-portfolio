/** Hide the inline loader of the portrait page. Safe to call twice. */
export function markPortraitReady() {
  const boot = document.getElementById('boot')
  if (!boot || boot.classList.contains('is-done')) return
  boot.classList.add('is-done')
  boot.setAttribute('aria-hidden', 'true')
  window.setTimeout(() => boot.remove(), 900)
}
