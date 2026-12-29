/**
 * Baked shade for the bike and its rider: how much of the open sky each vertex
 * can see, so gaps between panels, the engine bay and the space under the tank
 * go dark as they do on a real machine. Worked out once at load on a coarse
 * voxel grid (about a tenth of a second), and free while riding.
 */
import * as THREE from 'three'

const CELL = 0.02
const MIN = new THREE.Vector3(-0.5, -0.02, -1.12)
const N = [50, 88, 114] as const // x, y, z cells: 1.0 by 1.76 by 2.28 m

export class Occluder {
  private readonly cells = new Uint8Array(N[0] * N[1] * N[2])

  /** Add a part; `at` places geometry that is modelled around its own origin. */
  add(g: THREE.BufferGeometry, at?: THREE.Matrix4) {
    const p = g.attributes.position as THREE.BufferAttribute
    const idx = g.index!
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < idx.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        v[k].fromBufferAttribute(p, idx.getX(i + k))
        if (at) v[k].applyMatrix4(at)
      }
      const n = Math.min(24, Math.ceil(Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])) / (CELL * 0.8)))
      for (let a = 0; a <= n; a++)
        for (let b = 0; b <= n - a; b++) {
          const s = a / n
          const t = b / n
          const r = 1 - s - t
          const c = this.index(v[0].x * r + v[1].x * s + v[2].x * t, v[0].y * r + v[1].y * s + v[2].y * t, v[0].z * r + v[1].z * s + v[2].z * t)
          if (c >= 0) this.cells[c] = 1
        }
    }
    return this
  }

  private index(x: number, y: number, z: number) {
    const i = Math.floor((x - MIN.x) / CELL)
    const j = Math.floor((y - MIN.y) / CELL)
    const k = Math.floor((z - MIN.z) / CELL)
    return i < 0 || j < 0 || k < 0 || i >= N[0] || j >= N[1] || k >= N[2] ? -1 : (i * N[1] + j) * N[2] + k
  }

  /** Write the shade into the part's vertex colours. `depth` is how dark the darkest corner gets. */
  shade(g: THREE.BufferGeometry, rays: number, depth = 0.8, at?: THREE.Matrix4) {
    const p = g.attributes.position as THREE.BufferAttribute
    const nrm = g.attributes.normal as THREE.BufferAttribute
    const col = g.attributes.color as THREE.BufferAttribute
    const o = new THREE.Vector3()
    const n = new THREE.Vector3()
    const turn = at && new THREE.Matrix3().setFromMatrix4(at)
    for (let i = 0; i < p.count; i++) {
      o.fromBufferAttribute(p, i)
      n.fromBufferAttribute(nrm, i)
      if (at && turn) {
        o.applyMatrix4(at)
        n.applyMatrix3(turn)
      }
      o.addScaledVector(n, CELL * 1.7)
      let open = 0
      let all = 0
      for (let q = 0; q < rays; q++) {
        const d = DIRS[q]
        let w = d.x * n.x + d.y * n.y + d.z * n.z
        const s = w < 0 ? -1 : 1
        w = Math.abs(w)
        if (w < 0.12) continue
        // Light comes mostly from above.
        const from = w * (0.75 + 0.25 * d.y * s)
        all += from
        let free = 1
        for (let k = 1; k <= 11; k++) {
          const t = CELL * s * (k * 0.9 + k * k * 0.07)
          const c = this.index(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)
          if (c >= 0 && this.cells[c]) {
            // Something near blocks more than something far away.
            free = (k / 12) ** 1.4 * 0.7
            break
          }
        }
        open += from * free
      }
      const v = Math.round(255 * (1 - depth * (1 - Math.min(1, (open / Math.max(all, 1e-4)) * 1.18))))
      col.setXYZW(i, v / 255, v / 255, v / 255, 1)
    }
    return this
  }
}

/** Evenly spread directions; each stands for itself or its opposite. */
const DIRS = Array.from({ length: 64 }, (_, i) => {
  // A golden-ratio order, so any first few are spread out as well.
  const y = ((i * 0.618034) % 1) * 2 - 1
  const a = i * 2.399963
  const r = Math.sqrt(1 - y * y)
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
})
