/**
 * Where a surface closes to a point its corner can end up facing nowhere. Lighting such a corner
 * gives a broken pixel, which the wet road's blurred reflection spreads into a white block, so it
 * takes the direction of a neighbour.
 */
export function faceSomewhere(nrm: Float32Array, idx: ArrayLike<number>) {
  const ok = (v: number) => Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]) > 0.5
  for (let i = 0; i < idx.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const v = idx[i + j]
      if (ok(v)) continue
      const from = [idx[i], idx[i + 1], idx[i + 2]].find(ok)
      if (from !== undefined) nrm.copyWithin(v * 3, from * 3, from * 3 + 3)
    }
  for (let v = 0; v < nrm.length / 3; v++) if (!ok(v)) nrm.set([0, 1, 0], v * 3)
}
