import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { InfoIcon, TriangleAlertIcon } from 'lucide-react'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ProcessingThumb } from '@/features/studio/components/video-status'
import { UploadDetailsFields } from '@/features/studio/upload/components/upload-details-fields'
import { UploadDropzone } from '@/features/studio/upload/components/upload-dropzone'
import { UploadFileRow } from '@/features/studio/upload/components/upload-file-row'
import { formatBytes } from '@/features/studio/upload/lib/format-bytes'
import { useUploadLock } from '@/features/studio/upload/hooks/use-upload-lock'
import { checkVideoFiles, defaultDetails, detailsErrors, type UploadDetails } from '@/features/studio/upload/lib/upload-file'
import { useUploadStore, type UploadItem } from '@/features/studio/upload/upload-store'
import { useNow } from '@/hooks/use-now'

/** Step 1: drop zone, client checks, the lock when 3 videos are already in flight or the channel is suspended. */
function PickStep() {
  const { t } = useTranslation('studio')
  const start = useUploadStore((s) => s.start)
  const lock = useUploadLock()
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onFiles = async (files: File[]) => {
    const issue = checkVideoFiles(files)
    const first = files[0]
    if (issue) return setProblem(t(`upload.problems.${issue}`, { name: first?.name ?? '', size: formatBytes(first?.size ?? 0) }))
    if (!first) return
    setProblem(null)
    setBusy(true)
    const failed = await start(first, defaultDetails(first.name))
    setBusy(false)
    if (failed) setProblem(t(`upload.errors.${failed.error}`))
  }

  return (
    <div className="flex flex-col gap-4">
      {lock === 'limit' && (
        <Banner variant="info" icon={<InfoIcon />} className="rounded-lg" data-testid="upload-locked">
          {t('upload.locked')}
        </Banner>
      )}
      {lock === 'suspended' && (
        <Banner variant="warning" icon={<TriangleAlertIcon />} className="rounded-lg" data-testid="upload-locked">
          {t('upload.errors.suspended')}
        </Banner>
      )}
      <UploadDropzone onFiles={(f) => void onFiles(f)} problem={problem} locked={lock !== null} busy={busy} />
    </div>
  )
}

/** Steps 2–3: the file row with progress, the details form and its preview; "Đã tải xong ✓" + "Xong" at the end. */
function DetailsStep({ item, values, onChange, onSave, onDone }: { item: UploadItem; values: UploadDetails; onChange: (v: UploadDetails) => void; onSave: () => void; onDone: () => void }) {
  const { t } = useTranslation('studio')
  const now = useNow(1000)
  const resume = useUploadStore((s) => s.resume)
  const cancel = useUploadStore((s) => s.cancel)
  const [confirm, setConfirm] = useState(false)
  const errors = detailsErrors(values)
  const valid = Object.keys(errors).length === 0
  const completed = item.status === 'completed'

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-2 max-md:px-4">
        <UploadFileRow
          item={item}
          now={now}
          onCancel={() => (item.status === 'expired' ? void cancel(item.key) : setConfirm(true))}
          onResume={() => resume(item.key)}
          onReselect={() => void cancel(item.key)}
        />
        {completed && (
          <Banner variant="info" icon={<InfoIcon />} className="rounded-lg">
            {t('upload.processingBanner')}
          </Banner>
        )}
        <div className="grid gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <UploadDetailsFields values={values} onChange={onChange} errors={errors} />
          <div className="flex flex-col gap-2 max-md:order-first">
            <ProcessingThumb state={completed ? 'processing' : 'uploading'} label={t('upload.preview.pending')} className="aspect-video w-full rounded-lg" />
            <p className="text-label-sm font-normal break-all text-muted-foreground">{t('upload.preview.fileName', { name: item.fileName })}</p>
            <p className="text-label-sm font-normal text-muted-foreground tabular-nums">{t('upload.preview.fileSize', { size: formatBytes(item.sizeBytes) })}</p>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-6 py-4 max-md:bg-surface max-md:px-4 max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <p className="min-w-0 flex-1 text-body-sm text-muted-foreground">{completed && item.saved ? t('upload.savedHint') : t('upload.footerHint')}</p>
        {completed ? (
          <Button onClick={onDone} disabled={!valid} className="max-md:h-12 max-md:w-full" data-testid="upload-done">
            {t('upload.done')}
          </Button>
        ) : (
          <Button onClick={onSave} disabled={!valid || item.status === 'expired'} className="max-md:h-12 max-md:w-full" data-testid="upload-save">
            {t('upload.save')}
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        title={t('upload.cancelConfirm.title')}
        confirmLabel={t('upload.cancelConfirm.confirm')}
        cancelLabel={t('upload.cancelConfirm.keep')}
        danger
        onConfirm={() => {
          setConfirm(false)
          void cancel(item.key)
        }}
        onClose={() => setConfirm(false)}
      >
        {t('upload.cancelConfirm.body', { size: formatBytes(item.progress?.sentBytes ?? 0) })}
      </ConfirmDialog>
    </>
  )
}

/**
 * 35 · Tải video lên: one modal, three steps without a "Next" button — choosing a file starts the upload and shows
 * the form at once. Closing it never stops the upload (it carries on in Upload/Tray); a valid form is saved on close.
 * 720 px on desktop, full screen on phones.
 */
export function UploadDialog() {
  const { t } = useTranslation('studio')
  const open = useUploadStore((s) => s.dialogOpen)
  const item = useUploadStore((s) => s.items.find((i) => i.key === s.dialogKey) ?? null)
  const closeDialog = useUploadStore((s) => s.closeDialog)
  const saveDetails = useUploadStore((s) => s.saveDetails)
  const [form, setForm] = useState<{ key: string; values: UploadDetails } | null>(null)

  // A new upload in the dialog starts from its own details (title from the file name).
  if (item && form?.key !== item.key) setForm({ key: item.key, values: item.details })
  const values = item && form?.key === item.key ? form.values : null

  const saveIfValid = () => {
    if (!item || !values || item.status === 'expired') return false
    if (Object.keys(detailsErrors(values)).length > 0) return false
    saveDetails(item.key, { ...values, title: values.title.trim() })

    return true
  }
  const close = () => {
    saveIfValid()
    closeDialog()
  }
  const done = () => {
    if (item && values && saveIfValid()) toast.info(t('upload.doneToast', { title: values.title.trim() }))
    closeDialog()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        data-testid="upload-dialog"
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden bg-surface p-0 sm:max-w-180 max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0 max-md:data-[state=open]:slide-in-from-bottom max-md:data-[state=closed]:slide-out-to-bottom max-md:data-[state=open]:zoom-in-100 max-md:data-[state=closed]:zoom-out-100"
      >
        <div className="shrink-0 px-6 pt-6 pb-4 max-md:px-4">
          <DialogTitle className="pr-10 font-heading text-headline-md leading-7 font-semibold">{t('upload.dialogTitle')}</DialogTitle>
          <DialogDescription className="sr-only">{t('upload.dialogDescription')}</DialogDescription>
        </div>
        {/* While the session opens the drop zone stays (spinner), so a refusal can be shown there. */}
        {item && values && item.status !== 'starting' ? (
          <DetailsStep item={item} values={values} onChange={(v) => setForm({ key: item.key, values: v })} onSave={close} onDone={done} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 max-md:px-4">
            <PickStep />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
