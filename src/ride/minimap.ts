/**
 * Heading-up minimap: the street grid, the towers, traffic and, on the guided
 * tour, the route ahead, with the bike fixed at the centre.
 */
import type { Bike } from './bike'
import type { Route } from './route'
import type { Car } from './traffic'
import { EDGE, LINES, ROAD, type Stop } from './world'

const RANGE = 170

/** Canvas pixels per CSS pixel. */
export const mapScale = () => Math.min(2, window.devicePixelRatio || 1)

export function drawMinimap(
  canvas: HTMLCanvasElement,
  b: Bike,
  stops: Stop[],
  visited: Set<string>,
  next: string | null,
  cars: Car[],
  route: Route | null,
  routeIdx: number,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const W = canvas.width
  const s = W / (RANGE * 2)
  // Markers are sized in CSS pixels, a little smaller on a small map, whatever the screen's resolution.
  const u = mapScale() * Math.max(0.8, Math.min(1, W / mapScale() / 180))
  const ch = Math.cos(b.heading)
  const sh = Math.sin(b.heading)
  // world -> map: forward is up, right is right
  const mx = (x: number, z: number) => (-(x - b.x) * ch + (z - b.z) * sh) * s + W / 2
  const my = (x: number, z: number) => -((x - b.x) * sh + (z - b.z) * ch) * s + W / 2

  ctx.clearRect(0, 0, W, W)
  ctx.save()
  ctx.beginPath()
  ctx.arc(W / 2, W / 2, W / 2 - 1, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'rgba(6, 8, 16, 0.86)'
  ctx.fillRect(0, 0, W, W)

  // blocks first, roads drawn over them
  ctx.lineCap = 'butt'
  ctx.strokeStyle = '#1d2433'
  ctx.lineWidth = ROAD * s
  ctx.beginPath()
  for (const L of LINES) {
    ctx.moveTo(mx(L, -EDGE), my(L, -EDGE))
    ctx.lineTo(mx(L, EDGE), my(L, EDGE))
    ctx.moveTo(mx(-EDGE, L), my(-EDGE, L))
    ctx.lineTo(mx(EDGE, L), my(EDGE, L))
  }
  ctx.stroke()
  // the loop road
  ctx.strokeStyle = 'rgba(111, 211, 255, 0.22)'
  ctx.lineWidth = 3 * s
  ctx.beginPath()
  const l = 108
  ctx.moveTo(mx(-l, -l), my(-l, -l))
  ctx.lineTo(mx(l, -l), my(l, -l))
  ctx.lineTo(mx(l, l), my(l, l))
  ctx.lineTo(mx(-l, l), my(-l, l))
  ctx.closePath()
  ctx.stroke()

  if (route) {
    ctx.strokeStyle = 'rgba(182, 255, 92, 0.85)'
    ctx.lineWidth = Math.max(2 * u, 2.2 * s)
    ctx.setLineDash([6 * u, 5 * u])
    ctx.beginPath()
    const N = route.x.length
    let i = routeIdx
    for (let k = 0; k < 160; k++) {
      const x = route.x[i]
      const z = route.z[i]
      if (k === 0) ctx.moveTo(mx(x, z), my(x, z))
      else ctx.lineTo(mx(x, z), my(x, z))
      i = i + 1 >= N ? route.loopFrom : i + 1
    }
    ctx.stroke()
    ctx.setLineDash([])
  }

  ctx.fillStyle = 'rgba(200, 205, 215, 0.55)'
  for (const c of cars) {
    const x = mx(c.x, c.z)
    const y = my(c.x, c.z)
    if (x < -4 || y < -4 || x > W + 4 || y > W + 4) continue
    ctx.fillRect(x - 1.5 * u, y - 1.5 * u, 3 * u, 3 * u)
  }

  stops.forEach((st, i) => {
    const x = mx(st.point.x, st.point.z)
    const y = my(st.point.x, st.point.z)
    const seen = visited.has(st.id)
    const r = (st.id === next ? 7 : 5.5) * u
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = seen ? 'rgba(128, 137, 160, 0.8)' : st.color
    ctx.fill()
    if (st.id === next) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2 * u
      ctx.stroke()
    }
    ctx.fillStyle = '#05060b'
    ctx.font = `700 ${Math.round(r * 1.3)}px ui-monospace, Menlo, monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(seen ? '✓' : String(i + 1), x, y + 0.5 * u)
  })

  // north marker on the rim (north is -z)
  const nx = mx(b.x, b.z - 1000) - W / 2
  const ny = my(b.x, b.z - 1000) - W / 2
  const nl = Math.hypot(nx, ny) || 1
  const rr = W / 2 - 11 * u
  ctx.fillStyle = '#c3c9d8'
  ctx.font = `700 ${Math.round(11 * u)}px ui-monospace, Menlo, monospace`
  ctx.fillText('N', W / 2 + (nx / nl) * rr, W / 2 + (ny / nl) * rr)
  ctx.restore()

  // the bike
  ctx.save()
  ctx.translate(W / 2, W / 2)
  ctx.scale(u, u)
  ctx.fillStyle = '#7ee000'
  ctx.strokeStyle = '#05060b'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -9)
  ctx.lineTo(6.5, 7)
  ctx.lineTo(0, 3.5)
  ctx.lineTo(-6.5, 7)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(238, 241, 248, 0.25)'
  ctx.lineWidth = 1.5 * u
  ctx.beginPath()
  ctx.arc(W / 2, W / 2, W / 2 - 1, 0, Math.PI * 2)
  ctx.stroke()
}
