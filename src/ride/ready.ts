/** Hide the inline loader of the ride page. Safe to call twice. */
export function markRideReady() {
  const boot = document.getElementById('boot')
  if (!boot || boot.classList.contains('is-done')) return
  boot.classList.add('is-done')
  boot.setAttribute('aria-hidden', 'true')
  window.setTimeout(() => boot.remove(), 900)
}
