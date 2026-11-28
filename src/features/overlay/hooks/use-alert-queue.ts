import { useCallback, useEffect, useRef, useState } from 'react'
import type { OverlayGift } from '@/features/overlay/types'

const MAX_QUEUE = 20
const GAP_MS = 600

/**
 * Shows queued alerts one at a time, each for `durationSec`, with a short gap between them so two gifts never
 * overlap on stream. A burst beyond `MAX_QUEUE` drops the oldest waiting ones.
 */
export function useAlertQueue(durationSec: number) {
  const queue = useRef<OverlayGift[]>([])
  const busy = useRef(false)
  const duration = useRef(durationSec)
  const [current, setCurrent] = useState<OverlayGift | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    duration.current = durationSec
  }, [durationSec])

  const next = useCallback(function showNext() {
    const gift = queue.current.shift()
    if (!gift) {
      busy.current = false
      setCurrent(null)

      return
    }
    busy.current = true
    setCurrent(gift)
    timer.current = window.setTimeout(() => {
      setCurrent(null)
      timer.current = window.setTimeout(showNext, GAP_MS)
    }, duration.current * 1000)
  }, [])

  const push = useCallback(
    (gift: OverlayGift) => {
      queue.current.push(gift)
      if (queue.current.length > MAX_QUEUE) queue.current.splice(0, queue.current.length - MAX_QUEUE)
      if (!busy.current) next()
    },
    [next],
  )

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { current, push }
}
