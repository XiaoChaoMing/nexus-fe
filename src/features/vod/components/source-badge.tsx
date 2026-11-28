import { useTranslation } from 'react-i18next'
import { ClapperboardIcon, RotateCcwIcon } from 'lucide-react'
import type { VodSource } from '@/features/streams/types'
import { cn } from '@/lib/utils'

/**
 * Badge/Source: "Xem lại" (replay of a broadcast, secondary) or "Video" (an upload, cyan). `onImage` uses solid fills so
 * the label stays readable on a thumbnail.
 */
export function SourceBadge({ source, onImage = false, className }: { source: VodSource | undefined; onImage?: boolean; className?: string }) {
  const { t } = useTranslation('vod')
  const upload = source === 'UPLOAD'
  const Icon = upload ? ClapperboardIcon : RotateCcwIcon

  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-control px-1.5 py-0.5 text-caption leading-4 font-bold tracking-wide uppercase',
        upload ? (onImage ? 'bg-cyan text-cyan-foreground' : 'bg-cyan/15 text-cyan-soft') : onImage ? 'bg-overlay text-white' : 'bg-secondary text-foreground',
        className,
      )}
      data-testid="source-badge"
      data-source={upload ? 'UPLOAD' : 'LIVE'}
    >
      <Icon className="size-3" aria-hidden />
      {upload ? t('videoBadge') : t('replayBadge')}
    </span>
  )
}
