import { createStore, useStore } from './store'

/**
 * What the visitor has done in this browser session. Drives the explorer
 * badges in the Achievements section. Nothing here is a claim about Pratik.
 */
export interface ExplorerState {
  visited: string[]
  usedWebNav: boolean
  openedProjects: string[]
  inspectedZones: string[]
  firstSwing: boolean
  collectedAll: boolean
  discoveredAll: boolean
  gameCompleted: boolean
  bestTime: number | null
}

const KEY = 'web-explorer-progress'

const empty: ExplorerState = {
  visited: [],
  usedWebNav: false,
  openedProjects: [],
  inspectedZones: [],
  firstSwing: false,
  collectedAll: false,
  discoveredAll: false,
  gameCompleted: false,
  bestTime: null,
}

function load(): ExplorerState {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (raw) return { ...empty, ...(JSON.parse(raw) as Partial<ExplorerState>) }
  } catch {
    /* storage unavailable: start fresh */
  }
  return empty
}

export const explorer = createStore<ExplorerState>(load(), (s) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* ignore quota / privacy mode */
  }
})

export const useExplorer = <S,>(select: (s: ExplorerState) => S) => useStore(explorer, select)

function addUnique(list: string[], value: string) {
  return list.includes(value) ? list : [...list, value]
}

export const track = {
  visit: (id: string) => {
    if (!explorer.get().visited.includes(id)) explorer.set((s) => ({ visited: addUnique(s.visited, id) }))
  },
  webNav: () => {
    if (!explorer.get().usedWebNav) explorer.set({ usedWebNav: true })
  },
  project: (id: string) => explorer.set((s) => ({ openedProjects: addUnique(s.openedProjects, id) })),
  zone: (id: string) => explorer.set((s) => ({ inspectedZones: addUnique(s.inspectedZones, id) })),
}

export interface ExplorerBadge {
  id: string
  title: string
  hint: string
  unlocked: (s: ExplorerState, sectionCount: number) => boolean
}

export const explorerBadges: ExplorerBadge[] = [
  { id: 'web-nav', title: 'Web Slinger', hint: 'Travel by web: use the navigation.', unlocked: (s) => s.usedWebNav },
  {
    id: 'cartographer',
    title: 'Cartographer',
    hint: 'Visit every section of the city.',
    unlocked: (s, n) => s.visited.length >= n,
  },
  { id: 'lab', title: 'Lab Visitor', hint: 'Open a project in the lab.', unlocked: (s) => s.openedProjects.length > 0 },
  {
    id: 'scientist',
    title: 'Skill Scientist',
    hint: 'Inspect three skill zones.',
    unlocked: (s) => s.inspectedZones.length >= 3,
  },
  { id: 'first-swing', title: 'First Swing', hint: 'Fire a web in Web Explorer.', unlocked: (s) => s.firstSwing },
  { id: 'collector', title: 'Collector', hint: 'Collect every skill badge in the game.', unlocked: (s) => s.collectedAll },
  { id: 'pathfinder', title: 'Pathfinder', hint: 'Discover every landmark in the game.', unlocked: (s) => s.discoveredAll },
  { id: 'explorer', title: 'Web Explorer', hint: 'Finish the game.', unlocked: (s) => s.gameCompleted },
]
