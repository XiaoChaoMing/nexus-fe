import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { HeroSlide } from '@/features/home/components/home-hero'
import { slideKey, type FeaturedSlide } from '@/features/home/lib/featured'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

const AUTO_ADVANCE_MS = 8000
/** A horizontal swipe shorter than this is a tap. */
const SWIPE_PX = 40

/** Position of card `i` relative to the one on show, wrapping around: 0 centre, ±1 neighbours, the rest behind. */
function offsetOf(i: number, active: number, n: number): number {
  const half = Math.floor(n / 2)

  return ((i - active + n + half) % n) - half
}

/** Desktop placement through CSS variables (the classes apply them from 768 px only). */
function placement(off: number): React.CSSProperties {
  const side = Math.sign(off)
  const far = Math.abs(off) >= 2

  return {
    '--x': `${side * (far ? 30 : 22)}%`,
    '--s': off === 0 ? 1 : far ? 0.7 : 0.8,
    '--o': off === 0 ? 1 : far ? 0 : 0.45,
    '--z': off === 0 ? 30 : far ? 10 : 20,
  } as React.CSSProperties
}

/**
 * Stream nổi bật (01 · Trang chủ): the card on show in the middle, its neighbours smaller and dimmed behind it from
 * 768 px; one card at a time with swipe on phones. Arrows, dots and ←/→ move it; it advances every 8 s unless the
 * pointer or focus is inside, the tab is hidden or the user prefers reduced motion.
 */
export function FeaturedCarousel({ slides, now }: { slides: FeaturedSlide[]; now: number }) {
  const { t } = useTranslation('home')
  const n = slides.length
  const [active, setActive] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const touchX = useRef<number | null>(null)
  const current = n > 0 ? active % n : 0
  const go = useCallback((i: number) => setActive(((i % n) + n) % n), [n])

  useEffect(() => {
    if (n < 2 || hovered || focused || reduced) return
    const id = window.setInterval(() => {
      if (!document.hidden) setActive((i) => (i + 1) % n)
    }, AUTO_ADVANCE_MS)

    return () => window.clearInterval(id)
  }, [n, hovered, focused, reduced])

  if (n === 0) return null
  if (n === 1) return <HeroSlide slide={slides[0]} now={now} testId="home-hero" />

  const arrow = 'absolute top-1/2 z-40 hidden size-11 -translate-y-1/2 place-items-center rounded-full border bg-overlay text-foreground shadow-md backdrop-blur hover:bg-accent md:grid'

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('carousel.label')}
      className="flex flex-col gap-3"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(current - 1)
        else if (e.key === 'ArrowRight') go(current + 1)
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const start = touchX.current
        const end = e.changedTouches[0]?.clientX
        touchX.current = null
        if (start === null || end === undefined || Math.abs(end - start) < SWIPE_PX) return
        go(current + (end < start ? 1 : -1))
      }}
    >
      <div className="relative md:h-100 xl:h-120">
        {slides.map((slide, i) => {
          const off = offsetOf(i, current, n)
          const onShow = off === 0

          return (
            <div
              key={slideKey(slide)}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${n}`}
              aria-hidden={!onShow}
              inert={!onShow}
              style={placement(off)}
              className={cn(
                onShow ? 'block' : 'hidden md:block',
                'md:absolute md:inset-y-0 md:left-[11%] md:w-[78%] md:translate-x-(--x) md:scale-(--s) md:opacity-(--o) md:z-(--z)',
                'md:transition-[translate,scale,opacity] md:duration-500 md:ease-out motion-reduce:transition-none',
              )}
            >
              <HeroSlide slide={slide} now={now} testId={onShow ? 'home-hero' : undefined} className="md:h-full xl:h-full" />
            </div>
          )
        })}
        <button type="button" aria-label={t('carousel.prev')} onClick={() => go(current - 1)} className={cn(arrow, 'left-1')}>
          <ChevronLeftIcon className="size-5" />
        </button>
        <button type="button" aria-label={t('carousel.next')} onClick={() => go(current + 1)} className={cn(arrow, 'right-1')}>
          <ChevronRightIcon className="size-5" />
        </button>
      </div>
      <div className="flex justify-center gap-2">
        {slides.map((slide, i) => (
          <button
            key={slideKey(slide)}
            type="button"
            aria-label={t('carousel.goTo', { n: i + 1 })}
            aria-current={i === current}
            onClick={() => go(i)}
            className={cn('h-1.5 rounded-full transition-[width,background-color] duration-300', i === current ? 'w-6 bg-primary' : 'w-1.5 bg-border-strong hover:bg-muted-foreground')}
          />
        ))}
      </div>
    </section>
  )
}
