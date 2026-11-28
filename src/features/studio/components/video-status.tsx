import { useTranslation } from 'react-i18next'
import { CircleAlertIcon, CircleCheckIcon, CloudUploadIcon, EyeOffIcon, RefreshCwIcon, type LucideIcon } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { reasonKey } from '@/features/studio/upload/lib/upload-file'
import type { StudioVod } from '@/features/studio/types'
import { cn } from '@/lib/utils'

type Tone = 'cyan' | 'success' | 'destructive' | 'warning' | 'muted'

const TONES: Record<Tone, string> = {
  cyan: 'bg-cyan/15 text-cyan-soft',
  success: 'bg-success/15 text-success',
  // Solid red with dark text: red on a light red tint is under 4.5:1 (design decision 5).
  destructive: 'bg-destructive text-background',
  warning: 'bg-warning/15 text-warning',
  muted: 'bg-secondary text-muted-foreground',
}

function Pill({ tone, icon: Icon, spin = false, children, testId }: { tone: Tone; icon: LucideIcon; spin?: boolean; children: React.ReactNode; testId?: string }) {
  return (
    <span className={cn('inline-flex w-fit items-center gap-1 rounded-control px-2 py-0.5 text-label-sm font-semibold whitespace-nowrap tabular-nums', TONES[tone])} data-testid={testId}>
      <Icon className={cn('size-3.5 shrink-0', spin && 'animate-spin [animation-duration:2.5s] motion-reduce:animate-none')} aria-hidden />
      {children}
    </span>
  )
}

/** Badge/Video Status "Đang tải lên 37%" for a local upload not yet known to the server. */
export function UploadingBadge({ percent }: { percent: number }) {
  const { t } = useTranslation('studio')

  return (
    <Pill tone="cyan" icon={CloudUploadIcon} testId="video-status">
      {t('content.status.uploading', { percent })}
    </Pill>
  )
}

/**
 * Badge/Video Status of a Studio row: Đang xử lý X% (+ thin bar) · Lỗi + reason (tooltip with the hint) · Sẵn sàng ·
 * Đã ẩn · Đã hết hạn.
 */
export function VideoStatus({ vod }: { vod: StudioVod }) {
  const { t } = useTranslation('studio')

  switch (vod.status) {
    case 'PROCESSING': {
      const percent = Math.round(vod.processing?.percent ?? 0)

      return (
        <span className="flex w-full max-w-40 flex-col gap-1.5" data-status="PROCESSING">
          <Pill tone="cyan" icon={RefreshCwIcon} spin testId="video-status">
            {t('content.status.processing', { percent })}
          </Pill>
          <Progress value={percent} size="sm" aria-label={t('content.status.processing', { percent })} />
        </span>
      )
    }
    case 'FAILED': {
      const key = reasonKey(vod.failureReason)
      const hint = key === 'failed' && !vod.retryable ? t('upload.reasonHint.sourceGone') : t(`upload.reasonHint.${key}`)

      return (
        <span className="flex flex-col gap-1" data-status="FAILED">
          <Pill tone="destructive" icon={CircleAlertIcon} testId="video-status">
            {t('content.status.failed')}
          </Pill>
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="w-fit text-label-sm font-normal text-destructive-text underline decoration-dotted underline-offset-2 outline-none focus-visible:outline-2 focus-visible:outline-ring" data-testid="video-failure-reason">
                {t(`upload.reason.${key}`)}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{hint}</TooltipContent>
          </Tooltip>
        </span>
      )
    }
    case 'EXPIRED':
      return (
        <Pill tone="muted" icon={CircleAlertIcon} testId="video-status">
          {t('content.status.expired')}
        </Pill>
      )
    case 'READY':
      return vod.visibility === 'HIDDEN' ? (
        <Pill tone="warning" icon={EyeOffIcon} testId="video-status">
          {t('content.status.hidden')}
        </Pill>
      ) : (
        <Pill tone="success" icon={CircleCheckIcon} testId="video-status">
          {t('content.status.ready')}
        </Pill>
      )
  }
}

/** Thumbnail/Processing: a 16:9 card-coloured box with an icon and a word, until the video has a picture (red border when it failed). */
export function ProcessingThumb({ state, label, className }: { state: 'processing' | 'uploading' | 'failed'; label?: string; className?: string }) {
  const { t } = useTranslation('studio')
  const Icon = state === 'failed' ? CircleAlertIcon : state === 'uploading' ? CloudUploadIcon : RefreshCwIcon

  return (
    <span className={cn('flex flex-col items-center justify-center gap-1 bg-card p-1 text-center', state === 'failed' && 'border border-destructive', className)} aria-hidden={label ? undefined : true}>
      <Icon className={cn('shrink-0', label ? 'size-8' : 'size-5', state === 'failed' ? 'text-destructive-text' : 'text-muted-foreground', state === 'processing' && 'animate-spin [animation-duration:2.5s] motion-reduce:animate-none')} aria-hidden />
      <span className={cn('line-clamp-2 font-medium text-muted-foreground', label ? 'text-body-sm' : 'text-caption leading-3')}>{label ?? t(`content.thumb.${state}`)}</span>
    </span>
  )
}
