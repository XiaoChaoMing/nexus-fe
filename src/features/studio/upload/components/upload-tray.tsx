import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDownIcon, ChevronUpIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Progress } from '@/components/ui/progress'
import { UploadFileRow } from '@/features/studio/upload/components/upload-file-row'
import { formatBytes } from '@/features/studio/upload/lib/format-bytes'
import { inFlight, trayTotals, useUploadStore, type UploadItem } from '@/features/studio/upload/upload-store'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'

function useTrayTitle(items: UploadItem[]): { text: string; tone: 'default' | 'warning' | 'error' } {
  const { t } = useTranslation('studio')
  const busy = inFlight(items)
  const sending = busy.filter((i) => i.status !== 'failed')
  const { percent } = trayTotals(items)

  if (busy.length === 0) return { text: t('upload.tray.done', { count: items.filter((i) => i.status === 'completed').length }), tone: 'default' }
  if (sending.some((i) => i.progress?.phase === 'offline' || i.progress?.phase === 'retrying')) return { text: t('upload.tray.offline'), tone: 'warning' }
  if (sending.length === 0) return { text: t('upload.tray.interrupted'), tone: 'error' }

  return { text: t('upload.tray.uploading', { count: busy.length, percent }), tone: 'default' }
}

/**
 * Upload/Tray: bottom-right of the Studio (360 px), a strip above the bottom nav on phones. Collapsed: title + one
 * bar over every upload; expanded: one Upload/File Row each (≤ 3). "×" only once everything is done. Lives in the
 * Studio layout; uploads keep going elsewhere and the tray shows again on return.
 */
export function UploadTray() {
  const { t } = useTranslation('studio')
  const items = useUploadStore((s) => s.items)
  const resume = useUploadStore((s) => s.resume)
  const cancel = useUploadStore((s) => s.cancel)
  const clearFinished = useUploadStore((s) => s.clearFinished)
  const [expanded, setExpanded] = useState(false)
  const [confirm, setConfirm] = useState<UploadItem | null>(null)
  const now = useNow(1000)
  const title = useTrayTitle(items)

  if (items.length === 0) return null
  const allDone = inFlight(items).length === 0
  const { percent } = trayTotals(items)
  const stalled = items.some((i) => i.status === 'failed')

  return (
    <section
      aria-label={t('upload.tray.label')}
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 z-40 flex max-h-[70dvh] flex-col overflow-hidden rounded-xl border bg-surface md:right-6 md:bottom-6 md:left-auto md:w-90"
      data-testid="upload-tray"
    >
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <p
          className={cn('min-w-0 flex-1 truncate text-label-md font-semibold tabular-nums', title.tone === 'warning' ? 'text-warning' : title.tone === 'error' ? 'text-destructive-text' : 'text-foreground')}
          aria-live="polite"
          data-testid="upload-tray-title"
        >
          {title.text}
        </p>
        <Button variant="ghost" size="icon-sm" className="max-md:size-11" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} aria-label={expanded ? t('upload.tray.collapse') : t('upload.tray.expand')} data-testid="upload-tray-toggle">
          {expanded ? <ChevronDownIcon className="size-4.5" /> : <ChevronUpIcon className="size-4.5" />}
        </Button>
        {allDone && (
          <Button variant="ghost" size="icon-sm" className="max-md:size-11" onClick={clearFinished} aria-label={t('upload.tray.close')} data-testid="upload-tray-close">
            <XIcon className="size-4.5" />
          </Button>
        )}
      </div>
      <div className="px-4 pb-3">
        <Progress value={allDone ? 100 : percent} tone={stalled && !expanded ? 'error' : 'default'} aria-label={title.text} />
      </div>
      {expanded && (
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto border-t px-3 py-3">
          {items.map((item) => (
            <UploadFileRow
              key={item.key}
              item={item}
              now={now}
              inTray
              onCancel={() => (item.status === 'expired' ? void cancel(item.key) : setConfirm(item))}
              onResume={() => resume(item.key)}
              onReselect={() => void cancel(item.key)}
            />
          ))}
        </div>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={t('upload.cancelConfirm.title')}
        confirmLabel={t('upload.cancelConfirm.confirm')}
        cancelLabel={t('upload.cancelConfirm.keep')}
        danger
        onConfirm={() => {
          if (confirm) void cancel(confirm.key)
          setConfirm(null)
        }}
        onClose={() => setConfirm(null)}
      >
        {t('upload.cancelConfirm.body', { size: formatBytes(confirm?.progress?.sentBytes ?? 0) })}
      </ConfirmDialog>
    </section>
  )
}
