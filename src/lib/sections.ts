import { gsap } from 'gsap'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { ui } from './ui'
import { track } from './explorer'

gsap.registerPlugin(ScrollToPlugin)

/** The seven navigation destinations. */
export const NAV_SECTIONS = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About Me' },
  { id: 'experience', label: 'Experience' },
  { id: 'skills', label: 'Skills' },
  { id: 'projects', label: 'Projects' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'contact', label: 'Contact' },
] as const

/** Sections in page order. Each one has a camera waypoint in the city. */
export const SCENE_SECTIONS = ['home', 'about', 'experience', 'skills', 'projects', 'play', 'achievements', 'contact'] as const
export type SceneSection = (typeof SCENE_SECTIONS)[number]

/**
 * Read every frame by the 3D camera rig. `progress` is a float in waypoint
 * units: 2.5 means halfway from waypoint 2 to waypoint 3.
 */
export const scrollState = { progress: 0, heroFade: 0 }

let tops: number[] = []

function measure() {
  tops = SCENE_SECTIONS.map((id) => {
    const el = document.getElementById(id)
    return el ? el.getBoundingClientRect().top + window.scrollY : 0
  })
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function update() {
  if (!tops.length) measure()
  const line = window.scrollY + window.innerHeight * 0.45
  let i = 0
  while (i < tops.length - 1 && line >= tops[i + 1]) i++
  const start = tops[i]
  const end = i < tops.length - 1 ? tops[i + 1] : document.documentElement.scrollHeight
  const frac = end > start ? (line - start) / (end - start) : 0
  // Hold on the waypoint for most of a section, fly while the next one arrives.
  scrollState.progress = i < tops.length - 1 ? i + smooth(0.3, 1, frac) : i
  scrollState.heroFade = Math.min(1, window.scrollY / (window.innerHeight * 0.8))

  const id = SCENE_SECTIONS[i]
  const navId = id === 'play' ? 'projects' : id
  if (ui.get().activeSection !== navId) ui.set({ activeSection: navId })
  track.visit(navId)
}

/** Installs scroll and resize listeners. Returns a cleanup function. */
export function startSectionTracking(): () => void {
  let raf = 0
  const onScroll = () => {
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      update()
    })
  }
  const onResize = () => {
    measure()
    update()
  }
  const ro = new ResizeObserver(onResize)
  ro.observe(document.body)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize)
  onResize()
  return () => {
    ro.disconnect()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onResize)
    cancelAnimationFrame(raf)
  }
}

let activeTween: gsap.core.Tween | null = null

export function scrollToSection(id: string, opts: { instant?: boolean } = {}) {
  const el = document.getElementById(id)
  if (!el) return
  const y = id === 'home' ? 0 : el.getBoundingClientRect().top + window.scrollY
  const focusHeading = () => {
    const heading = el.querySelector<HTMLElement>('[data-section-heading]')
    heading?.focus({ preventScroll: true })
  }
  if (history.replaceState) history.replaceState(null, '', id === 'home' ? '#' : `#${id}`)
  activeTween?.kill()
  if (opts.instant || ui.get().reducedMotion) {
    window.scrollTo({ top: y, behavior: 'auto' })
    focusHeading()
    return
  }
  const distance = Math.abs(window.scrollY - y)
  activeTween = gsap.to(window, {
    scrollTo: { y, autoKill: true },
    duration: Math.min(1.9, Math.max(0.8, distance / 2600)),
    ease: 'power3.inOut',
    onComplete: focusHeading,
  })
}
