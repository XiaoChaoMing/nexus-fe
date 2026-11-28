import { useTranslation } from 'react-i18next'
import { ClapperboardIcon, RotateCwIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { formatBytes } from '@/features/studio/upload/lib/format-bytes'
import { middleEllipsis, remainingParts, secondsLeft } from '@/features/studio/upload/lib/upload-file'
import type { UploadItem } from '@/features/studio/upload/upload-store'
import { cn } from '@/lib/utils'

/** The time left is hidden for the first 5 s: the speed is still settling (brief: "Phần thời gian còn lại ẩn trong 5 giây đầu"). */
const ETA_AFTER_MS = 5000

function useStatusLine(item: UploadItem, now: number, inTray: boolean): { text: string; tone: 'muted' | 'warning' | 'error' | 'success' } {
  const { t } = useTranslation('studio')
  const p = item.progress
  const total = formatBytes(item.sizeBytes)

  switch (item.status) {
    case 'starting':
      return { text: t('upload.row.starting'), tone: 'muted' }
    case 'failed':
      return { text: t(`upload.errors.${item.error ?? 'generic'}`), tone: 'error' }
    case 'expired':
      return { text: t('upload.errors.expired'), tone: 'error' }
    case 'completed':
      return { text: inTray ? t('upload.row.doneProcessing') : t('upload.row.done'), tone: 'success' }
    case 'uploading':
      break
  }
  if (p?.phase === 'retrying' && p.retry) return { text: t('upload.row.retrying', { attempt: p.retry.attempt, max: p.retry.max }), tone: 'warning' }
  if (p?.phase === 'offline') return { text: t('upload.row.offline'), tone: 'warning' }
  const head = t('upload.row.progress', { percent: p?.percent ?? 0, sent: formatBytes(p?.sentBytes ?? 0), total })
  if (p?.phase === 'completing') return { text: `${head} · ${t('upload.row.completing')}`, tone: 'muted' }
  const parts = [head]
  if (p?.bytesPerSec) parts.push(t('upload.row.speed', { speed: formatBytes(p.bytesPerSec) }))
  const left = p && now - item.startedAt >= ETA_AFTER_MS ? secondsLeft(p.sentBytes, p.totalBytes, p.bytesPerSec) : null
  if (left !== null) {
    const { unit, count } = remainingParts(left)
    parts.push(unit === 'sec' ? t('upload.row.leftSec', { count }) : unit === 'min' ? t('upload.row.leftMin', { count }) : t('upload.row.leftHour', { count }))
  }

  return { text: parts.join(' · '), tone: 'muted' }
}

type Props = {
  item: UploadItem
  now: number
  /** Tray rows say "Đã tải xong ✓ — Đang xử lý" and are a little denser. */
  inTray?: boolean
  onCancel: () => void
  onResume: () => void
  onReselect?: () => void
}

/** Upload/File Row: icon, file name (cut in the middle), size, Progress/Bar, status line, cancel / resume. */
export function UploadFileRow({ item, now, inTray = false, onCancel, onResume, onReselect }: Props) {
  const { t } = useTranslation('studio')
  const line = useStatusLine(item, now, inTray)
  const p = item.progress
  const percent = item.status === 'completed' ? 100 : (p?.percent ?? 0)
  const bad = item.status === 'failed' || item.status === 'expired'

  return (
    <div className={cn('flex flex-col gap-2 rounded-lg border bg-card', inTray ? 'p-3' : 'p-4')} data-testid="upload-file-row" data-status={item.status} data-phase={p?.phase ?? ''}>
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-cyan/15 text-cyan" aria-hidden>
          <ClapperboardIcon className="size-4.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-label-md font-semibold text-foreground" title={item.fileName}>
            {middleEllipsis(item.fileName, inTray ? 24 : 40)}
          </span>
          <span className="text-label-sm font-normal text-subtle-foreground tabular-nums">{formatBytes(item.sizeBytes)}</span>
        </span>
        {item.status === 'failed' && (
          <Button variant="secondary" size="sm" onClick={onResume} data-testid="upload-resume">
            <RotateCwIcon />
            {t('upload.row.resume')}
          </Button>
        )}
        {item.status === 'expired' && onReselect && (
          <Button variant="secondary" size="sm" onClick={onReselect}>
            {t('upload.row.reselect')}
          </Button>
        )}
        {item.status !== 'completed' && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-md:size-11"
            onClick={onCancel}
            aria-label={item.status === 'expired' ? t('upload.row.remove', { name: item.fileName }) : t('upload.row.cancel', { name: item.fileName })}
            title={item.status === 'expired' ? undefined : t('upload.cancelConfirm.confirm')}
            data-testid="upload-cancel"
          >
            <XIcon className="size-4.5" />
          </Button>
        )}
      </div>
      <Progress
        value={percent}
        tone={bad ? 'error' : 'default'}
        indeterminate={item.status === 'starting' || p?.phase === 'completing'}
        aria-label={item.fileName}
      />
      <p
        className={cn(
          'text-label-sm font-normal tabular-nums',
          line.tone === 'warning' && 'text-warning',
          line.tone === 'error' && 'text-destructive-text',
          line.tone === 'success' && 'text-success',
          line.tone === 'muted' && 'text-muted-foreground',
        )}
        aria-live={line.tone === 'muted' ? 'off' : 'polite'}
        data-testid="upload-status-line"
      >
        {line.text}
      </p>
    </div>
  )
}
