import { useState } from 'react'
import { cn } from '@/lib/utils'

/** Stream/VOD picture; falls back to the elevated surface when the image is missing or broken. */
export function Thumbnail({ src, className, eager = false }: { src: string | null | undefined; className?: string; eager?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null)
  // Never reset: live thumbnails swap their src every refresh and must not blink back to empty.
  const [loaded, setLoaded] = useState(false)
  const show = src && broken !== src

  return (
    <span className={cn('block bg-card', className)} aria-hidden>
      {show && (
        <img
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(src)}
          className={cn('size-full object-cover transition-opacity duration-(--duration-base) ease-out', !loaded && 'opacity-0')}
        />
      )}
    </span>
  )
}
