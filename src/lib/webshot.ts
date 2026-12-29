import { scrollToSection } from './sections'
import { sound } from './sound'
import { track } from './explorer'
import { ui } from './ui'

export interface Point {
  x: number
  y: number
}

export interface Shot {
  from: Point
  /** Called when the web hits; the page starts travelling then. */
  onAttach: () => void
}

let handler: ((shot: Shot) => void) | null = null

export function registerWebShot(h: (shot: Shot) => void) {
  handler = h
  return () => {
    if (handler === h) handler = null
  }
}

function originOf(source: Element | Point | null | undefined): Point {
  if (!source) return { x: window.innerWidth / 2, y: 0 }
  if ('getBoundingClientRect' in source) {
    const r = source.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  return source
}

/** Shoot a web from `source` and travel to a section when it lands. */
export function webTravel(sectionId: string, source?: Element | Point | null) {
  track.webNav()
  if (!handler || ui.get().reducedMotion) {
    sound.tick()
    scrollToSection(sectionId)
    return
  }
  sound.navZip()
  handler({ from: originOf(source), onAttach: () => scrollToSection(sectionId) })
}
