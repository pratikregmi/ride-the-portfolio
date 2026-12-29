import { portfolio } from '../content/profile'

/** Everything the game shows comes from the portfolio content. */

export interface BadgeDef {
  id: string
  name: string
  zoneId: string
  zoneName: string
  color: string
  evidence: string
}

export interface LandmarkDef {
  id: string
  kind: 'project' | 'experience'
  refId: string
  name: string
  subtitle: string
  color: string
}

/** Each zone's first few skills become collectible badges; the rest stay in the Skills section. */
export const BADGES_PER_ZONE = 4

export const BADGES: BadgeDef[] = portfolio.skills.flatMap((z) =>
  z.technologies.slice(0, BADGES_PER_ZONE).map((t) => ({
    id: `${z.id}:${t.name}`,
    name: t.name,
    zoneId: z.id,
    zoneName: z.name,
    color: z.color,
    evidence: t.evidence,
  })),
)

export const LANDMARKS: LandmarkDef[] = [
  ...portfolio.projects.map((p) => ({
    id: `project:${p.id}`,
    kind: 'project' as const,
    refId: p.id,
    name: p.name,
    subtitle: p.tagline,
    color: '#36e0c2',
  })),
  ...portfolio.experience
    .filter((e) => e.kind === 'employment')
    .map((e) => ({
      id: `xp:${e.id}`,
      kind: 'experience' as const,
      refId: e.id,
      name: e.organization,
      subtitle: `${e.title}${e.current ? ' · current role' : ''}`,
      color: '#ff3b4e',
    })),
]

export const ZONES = portfolio.skills.map((z) => ({ id: z.id, name: z.name, color: z.color }))

export function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
