import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Thumbnail } from '@/features/home/components/thumbnail'
import { studioV4Api } from '@/features/studio/api'
import { ProcessingThumb, VideoStatus } from '@/features/studio/components/video-status'
import { studioKeys } from '@/features/studio/hooks/use-studio-data'
import type { StudioVod } from '@/features/studio/types'
import { UploadDetailsFields } from '@/features/studio/upload/components/upload-details-fields'
import { detailsErrors, detailsPatch, type UploadDetails } from '@/features/studio/upload/lib/upload-file'
import { MEDIA, useMediaQuery } from '@/hooks/use-media-query'
import { formatDay, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

function detailsOf(vod: StudioVod): UploadDetails {
  return { title: vod.title, description: vod.description ?? '', categoryId: vod.category?.id ?? null, isMature: vod.isMature, visibility: vod.visibility }
}

function EditForm({ vod, onClose }: { vod: StudioVod; onClose: () => void }) {
  const { t } = useTranslation('studio')
  const qc = useQueryClient()
  const [values, setValues] = useState(() => detailsOf(vod))
  const before = detailsOf(vod)
  const patch = detailsPatch(before, values)
  const errors = detailsErrors(values)
  const dirty = Object.keys(patch).length > 0
  const save = useMutation({
    mutationFn: () => studioV4Api.updateVod(vod.id, patch),
    onSuccess: () => {
      toast.success(t('content.edit.saved'))
      onClose()
    },
    onError: () => toast.error(t('content.edit.failed')),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: studioKeys.vodsAll })
      void qc.invalidateQueries({ queryKey: ['vods'] })
    },
  })

  return (
    <>
      <SheetHeader className="border-b p-5">
        <SheetTitle className="font-heading text-headline-sm">{t('content.edit.title')}</SheetTitle>
        <SheetDescription className="sr-only">{t('content.edit.description')}</SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-5 p-5">
        <div className="flex items-start gap-3">
          {vod.status === 'READY' ? (
            <Thumbnail src={vod.thumbnailUrl} className="aspect-video w-32 shrink-0 overflow-hidden rounded-control" />
          ) : (
            <ProcessingThumb state="processing" className="aspect-video w-32 shrink-0 rounded-control" />
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <VideoStatus vod={vod} />
            <span className="text-label-sm font-normal text-muted-foreground tabular-nums">
              {vod.durationSec > 0 && `${formatDuration(vod.durationSec)} · `}
              {t('content.edit.published', { date: formatDay(vod.publishedAt ?? vod.createdAt) })}
            </span>
          </div>
        </div>
        <UploadDetailsFields values={values} onChange={setValues} errors={errors} />
        <p className="text-body-sm text-subtle-foreground">{vod.status === 'READY' ? t('content.edit.qualities') : t('content.edit.qualitiesProcessing')}</p>
      </div>
      <div className="sticky bottom-0 flex justify-end gap-3 border-t bg-surface px-5 py-4 max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
          {t('content.edit.cancel')}
        </Button>
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!dirty || Object.keys(errors).length > 0} data-testid="vod-edit-save">
          {t('content.edit.save')}
        </Button>
      </div>
    </>
  )
}

/** 37 · Sửa thông tin video (uploads only): right drawer 480 px, full screen on phones. Replays keep renaming in place. */
export function VodEditSheet({ vod, onClose }: { vod: StudioVod | null; onClose: () => void }) {
  const desktop = useMediaQuery(MEDIA.md)

  return (
    <Sheet open={vod !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={desktop ? 'right' : 'bottom'} className={cn('flex flex-col gap-0 overflow-y-auto bg-surface p-0', desktop ? 'w-full sm:max-w-120' : 'h-[100dvh] rounded-none')} data-testid="vod-edit-sheet">
        {vod && <EditForm key={vod.id} vod={vod} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}
