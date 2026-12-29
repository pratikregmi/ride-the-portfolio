/** Keeps the Tab key inside an open dialog or menu. */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

const usable = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert]')

/**
 * Call from a keydown handler. `roots` are the parts Tab may visit, in order: containers, or single
 * controls such as the button that opened a menu. Focus wraps from the last control to the first.
 */
export function trapTab(e: KeyboardEvent, ...roots: (HTMLElement | null)[]) {
  if (e.key !== 'Tab') return
  const items = roots.flatMap((r) => (!r ? [] : r.matches(FOCUSABLE) ? [r] : [...r.querySelectorAll<HTMLElement>(FOCUSABLE)])).filter(usable)
  if (!items.length) return
  e.preventDefault()
  const at = items.indexOf(document.activeElement as HTMLElement)
  // From outside, start at the near end.
  const next = at < 0 ? (e.shiftKey ? items.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length
  items[next].focus()
}
