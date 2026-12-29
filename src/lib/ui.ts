import { createStore, useStore } from './store'
import { capabilities, prefersReducedMotion } from './capabilities'
import { track } from './explorer'

export interface UIState {
  /** Project shown in the details dialog, or null. */
  projectId: string | null
  gameOpen: boolean
  /** Visitor turned 3D off, or the device cannot do WebGL. */
  lite: boolean
  reducedMotion: boolean
  activeSection: string
  /** True once the intro loader has finished. */
  ready: boolean
  /** Bumped to play the hero's entrance again (when sound is switched on). */
  heroTake: number
}

const LITE_KEY = 'portfolio-lite-mode'

function initialLite(): boolean {
  if (!capabilities.webgl) return true
  try {
    return localStorage.getItem(LITE_KEY) === '1'
  } catch {
    return false
  }
}

export const ui = createStore<UIState>({
  projectId: null,
  gameOpen: false,
  lite: initialLite(),
  reducedMotion: prefersReducedMotion(),
  activeSection: 'home',
  ready: false,
  heroTake: 0,
})

export const useUI = <S,>(select: (s: UIState) => S) => useStore(ui, select)

if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
    ui.set({ reducedMotion: e.matches })
  })
}

/** The control that opened the game, so closing it can hand focus back. */
let gameOpener: HTMLElement | null = null

export const actions = {
  openProject: (id: string) => {
    track.project(id)
    ui.set({ projectId: id })
  },
  closeProject: () => ui.set({ projectId: null }),
  openGame: () => {
    const el = document.activeElement
    gameOpener = el instanceof HTMLElement && el !== document.body ? el : null
    ui.set({ gameOpen: true })
  },
  closeGame: () => {
    ui.set({ gameOpen: false })
    const opener = gameOpener
    gameOpener = null
    // After the game unmounts. Falls back to the nav's Play button when the
    // opener is gone (e.g. it lived in the mobile menu, which has closed).
    window.setTimeout(() => {
      const target = opener?.isConnected ? opener : document.querySelector<HTMLElement>('.nav__play')
      target?.focus({ preventScroll: true })
    }, 0)
  },
  replayHero: () => ui.set((s) => ({ heroTake: s.heroTake + 1 })),
  setLite: (lite: boolean) => {
    if (!capabilities.webgl) return
    try {
      localStorage.setItem(LITE_KEY, lite ? '1' : '0')
    } catch {
      /* ignore */
    }
    ui.set({ lite })
  },
}
