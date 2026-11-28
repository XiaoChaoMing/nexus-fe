import { useEffect } from 'react'

/** OBS shows the page over the video: no page background, no scrollbars. Restored on unmount. */
export function useTransparentPage() {
  useEffect(() => {
    const els = [document.documentElement, document.body]
    const saved = els.map((el) => [el.style.getPropertyValue('background'), el.style.getPropertyValue('overflow')] as const)
    for (const el of els) {
      el.style.setProperty('background', 'transparent', 'important')
      el.style.setProperty('overflow', 'hidden')
    }

    return () => {
      els.forEach((el, i) => {
        el.style.setProperty('background', saved[i]?.[0] ?? '')
        el.style.setProperty('overflow', saved[i]?.[1] ?? '')
      })
    }
  }, [])
}
