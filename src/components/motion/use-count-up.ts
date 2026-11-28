import { useEffect, useRef, useState } from 'react'
import { COUNT_UP_MS, prefersReducedMotion, tweenValue } from './tween'

/**
 * Number that eases from its previous value to `value` with rAF. The first render shows `value` as is (or counts up
 * from `from` when given); a change mid-flight retargets from the number on screen; reduced motion shows every value
 * instantly.
 */
export function useCountUp(value: number, from?: number): number {
  const [initial] = useState(() => (from === undefined || prefersReducedMotion() ? value : from))
  const [shown, setShown] = useState(initial)
  const shownRef = useRef(initial)

  useEffect(() => {
    const start = shownRef.current
    if (Object.is(start, value)) return
    let frame = 0
    const t0 = performance.now()
    const step = (t: number) => {
      // Reduced motion lands on the target in the first frame; so does a tab that was hidden past the duration.
      const v = prefersReducedMotion() ? value : tweenValue(start, value, t - t0, COUNT_UP_MS)
      shownRef.current = v
      setShown(v)
      if (!Object.is(v, value)) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)

    return () => cancelAnimationFrame(frame)
  }, [value])

  return shown
}
