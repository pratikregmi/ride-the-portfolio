import { useLayoutEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useUI } from './ui'

gsap.registerPlugin(ScrollTrigger)

/** Fades [data-reveal] elements up once as they enter. Off for reduced motion. */
export function useReveal() {
  const reduced = useUI((s) => s.reducedMotion)
  const ready = useUI((s) => s.ready)

  useLayoutEffect(() => {
    if (reduced || !ready) return
    const ctx = gsap.context(() => {
      const items = gsap.utils.toArray<HTMLElement>('main [data-reveal]')
      // Only hide what is below the fold, so nothing visible flashes.
      const below = items.filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.9)
      gsap.set(below, { autoAlpha: 0, y: 48 })
      ScrollTrigger.batch(below, {
        start: 'top 88%',
        once: true,
        onEnter: (batch) => {
          // A jump down the page passes everything above: show that at once, so what
          // the visitor jumped to does not wait for its turn.
          const passed = batch.filter((el) => el.getBoundingClientRect().bottom < 0)
          const here = batch.filter((el) => !passed.includes(el))
          if (passed.length) gsap.set(passed, { autoAlpha: 1, y: 0, overwrite: true })
          gsap.to(here, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, overwrite: true })
        },
      })
    })
    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener('load', refresh)
    return () => {
      window.removeEventListener('load', refresh)
      ctx.revert()
    }
  }, [reduced, ready])
}
