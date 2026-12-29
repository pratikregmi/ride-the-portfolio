/** Device and preference checks, evaluated once at startup. */

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    if (!gl) return false
    // Release the probe context straight away.
    ;(gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

const mq = (q: string) => typeof window !== 'undefined' && window.matchMedia(q).matches

export const capabilities = {
  webgl: detectWebGL(),
  coarsePointer: mq('(pointer: coarse)'),
  smallScreen: mq('(max-width: 760px)'),
  /** Rough low-power guess: few cores or little memory. */
  lowPower:
    (navigator.hardwareConcurrency ?? 8) <= 4 ||
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4,
}

export function prefersReducedMotion(): boolean {
  return mq('(prefers-reduced-motion: reduce)')
}
