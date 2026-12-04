import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type ScrollRowProps = {
  children: React.ReactNode
  /** Accessible names of the arrow buttons. */
  prevLabel: string
  nextLabel: string
  className?: string
  testId?: string
}

/**
 * One horizontal row that scrolls with snap points; arrow buttons page through it on pointer devices and hide at the
 * ends. Children size themselves (e.g. `w-44 shrink-0`).
 */
export function ScrollRow({ children, prevLabel, nextLabel, className, testId }: ScrollRowProps) {
  const row = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const el = row.current
    if (!el) return
    // 1 px of slack: fractional scroll positions never reach scrollWidth exactly
    setEdges({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 })
  }, [])

  useEffect(() => {
    const el = row.current
    if (!el) return
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)

    return () => ro.disconnect()
  }, [measure, children])

  const page = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.9, behavior: 'smooth' })
  const arrow = 'absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full border bg-overlay text-foreground shadow-md backdrop-blur hover:bg-accent pointer-fine:grid'

  return (
    <div className={cn('relative', className)} data-testid={testId}>
      <div ref={row} onScroll={measure} className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] md:gap-4 [&::-webkit-scrollbar]:hidden [&>*]:snap-start">
        {children}
      </div>
      {!edges.start && (
        <button type="button" aria-label={prevLabel} onClick={() => page(-1)} className={cn(arrow, '-left-3')}>
          <ChevronLeftIcon className="size-5" />
        </button>
      )}
      {!edges.end && (
        <button type="button" aria-label={nextLabel} onClick={() => page(1)} className={cn(arrow, '-right-3')}>
          <ChevronRightIcon className="size-5" />
        </button>
      )}
    </div>
  )
}
