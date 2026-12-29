/** Deterministic procedural city layout shared by the backdrop and the game. */

export interface Building {
  x: number
  z: number
  w: number
  d: number
  h: number
  seed: number
  accent: string
  tag?: string
}

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface CityOptions {
  cols: number
  rows: number
  pitch: number
  street: number
  seed: number
  height: (x: number, z: number, rand: () => number) => number
  accent: (x: number, z: number, rand: () => number) => string
  /** Explicit buildings. Any block they overlap is left otherwise empty. */
  landmarks?: Building[]
  /** Minimum gap between buildings inside a block. */
  lotGap?: number
}

/** Streets run along every multiple of `pitch` on both axes. */
export function generateCity(o: CityOptions): Building[] {
  const rand = mulberry32(o.seed)
  const out: Building[] = []
  const block = o.pitch - o.street
  const gap = o.lotGap ?? 3
  const landmarks = o.landmarks ?? []

  for (let bx = 0; bx < o.cols; bx++) {
    for (let bz = 0; bz < o.rows; bz++) {
      const x0 = (bx - o.cols / 2) * o.pitch + o.street / 2
      const z0 = (bz - o.rows / 2) * o.pitch + o.street / 2
      const taken = landmarks.some(
        (l) =>
          l.x + l.w / 2 > x0 && l.x - l.w / 2 < x0 + block && l.z + l.d / 2 > z0 && l.z - l.d / 2 < z0 + block,
      )
      if (taken) continue

      const add = (cx: number, cz: number, w: number, d: number) => {
        const inset = rand() * 1.2
        out.push({
          x: cx,
          z: cz,
          w: Math.max(3, w - inset),
          d: Math.max(3, d - inset),
          h: Math.max(4, o.height(cx, cz, rand)),
          seed: rand(),
          accent: o.accent(cx, cz, rand),
        })
      }

      const r = rand()
      const cx = x0 + block / 2
      const cz = z0 + block / 2
      if (r < 0.2) {
        add(cx, cz, block - 2, block - 2)
      } else if (r < 0.62) {
        const s = (block - gap) / 2
        for (const ox of [-1, 1]) for (const oz of [-1, 1]) add(cx + (ox * (s + gap)) / 2, cz + (oz * (s + gap)) / 2, s, s)
      } else {
        const s = (block - gap) / 2
        if (rand() < 0.5) {
          add(cx - (s + gap) / 2, cz, s, block)
          add(cx + (s + gap) / 2, cz, s, block)
        } else {
          add(cx, cz - (s + gap) / 2, block, s)
          add(cx, cz + (s + gap) / 2, block, s)
        }
      }
    }
  }
  return [...out, ...landmarks]
}
