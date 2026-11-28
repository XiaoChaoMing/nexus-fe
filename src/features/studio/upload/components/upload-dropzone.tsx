import { useId, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { UploadIcon } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { UPLOAD_ACCEPT } from '@/features/studio/upload/lib/upload-file'
import { MEDIA, useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

type Props = {
  onFiles: (files: File[]) => void
  /** Why the chosen file was refused (under the box, red border). */
  problem?: string | null
  /** The box is locked (40 % opacity) — the reason is shown by the caller. */
  locked?: boolean
  /** The session is being opened. */
  busy?: boolean
}

/**
 * Upload/Video (grown from the channel ImageField): a 16:9-ish drop zone — dashed hairline, cyan while a file is dragged
 * over, red with a sentence after a refused file, faded when locked. Phones get a large "Chọn file" button only.
 */
export function UploadDropzone({ onFiles, problem = null, locked = false, busy = false }: Props) {
  const { t } = useTranslation('studio')
  const inputId = useId()
  const desktop = useMediaQuery(MEDIA.md)
  const [dragging, setDragging] = useState(false)
  const disabled = locked || busy

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (disabled) return
    onFiles([...e.dataTransfer.files])
  }

  return (
    <div className="flex flex-col gap-2" data-testid="upload-dropzone">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        aria-disabled={disabled || undefined}
        className={cn(
          'flex h-50 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-background p-6 text-center transition-colors md:h-80',
          dragging && 'border-solid border-cyan bg-cyan/8',
          problem && !dragging && 'border-destructive',
          locked && 'opacity-40',
        )}
      >
        {busy ? <Spinner className="size-12 text-cyan" /> : <UploadIcon className={cn('size-12', dragging ? 'text-cyan' : 'text-muted-foreground')} aria-hidden />}
        {busy ? (
          <p className="text-body-md text-muted-foreground">{t('upload.drop.starting')}</p>
        ) : (
          desktop && (
            <>
              <p className="text-body-lg font-semibold text-foreground">{dragging ? t('upload.drop.dragging') : t('upload.drop.title')}</p>
              <span className="text-body-sm text-subtle-foreground">{t('upload.drop.or')}</span>
            </>
          )
        )}
        <label
          htmlFor={inputId}
          className={cn(
            'inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg border bg-secondary px-5 text-label-md font-semibold text-secondary-foreground hover:border-border-strong focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring md:h-10 md:px-4',
            disabled && 'pointer-events-none',
            busy && 'invisible',
          )}
        >
          {t('upload.drop.choose')}
          <input
            id={inputId}
            type="file"
            accept={UPLOAD_ACCEPT}
            disabled={disabled}
            className="sr-only"
            data-testid="upload-file-input"
            onChange={(e) => {
              onFiles([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {problem && (
        <p role="alert" className="text-body-sm text-destructive-text" data-testid="upload-problem">
          {problem}
        </p>
      )}
      <p className="text-body-sm text-muted-foreground">{t('upload.drop.limits')}</p>
      <p className="text-label-sm font-normal text-subtle-foreground">{t('upload.drop.note')}</p>
    </div>
  )
}
