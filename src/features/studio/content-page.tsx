import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { EllipsisIcon, FilmIcon, RadioIcon, UploadIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Pill, Segmented } from '@/features/discover/components/filter-select'
import { EmptyPanel, ErrorPanel, LoadMore } from '@/features/discover/components/list-states'
import { Thumbnail } from '@/features/home/components/thumbnail'
import { vodDate } from '@/features/streams/types'
import { studioV4Api } from '@/features/studio/api'
import { NotCreatorYet } from '@/features/studio/components/not-creator'
import { ProcessingThumb, UploadingBadge, VideoStatus } from '@/features/studio/components/video-status'
import { VodEditSheet } from '@/features/studio/components/vod-edit-sheet'
import { studioKeys, useStudioVodCount, useStudioVods, type VodFilter, type VodSourceFilter } from '@/features/studio/hooks/use-studio-data'
import { StudioPageHeader } from '@/features/studio/studio-layout'
import type { StudioVod, StudioVodPatch, VodVisibility } from '@/features/studio/types'
import { formatBytes } from '@/features/studio/upload/lib/format-bytes'
import { useUploadLock } from '@/features/studio/upload/hooks/use-upload-lock'
import { inFlight, useUploadStore, type UploadItem } from '@/features/studio/upload/upload-store'
import { SourceBadge } from '@/features/vod/components/source-badge'
import { useNow } from '@/hooks/use-now'
import { errorCode, isApiError } from '@/lib/api-error'
import { daysUntil, formatDay, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

const TITLE_MAX = 140
const SOURCES: VodSourceFilter[] = ['all', 'LIVE', 'UPLOAD']
const GRID = 'md:grid md:grid-cols-[minmax(0,1fr)_84px_92px_76px_150px_104px_48px] md:items-center md:gap-4'

function useVodMutations() {
  const { t } = useTranslation('studio')
  const qc = useQueryClient()
  const settle = () => {
    void qc.invalidateQueries({ queryKey: studioKeys.vodsAll })
    void qc.invalidateQueries({ queryKey: ['vods'] })
    void qc.invalidateQueries({ queryKey: ['studio', 'dashboard'] })
  }
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: StudioVodPatch }) => studioV4Api.updateVod(id, patch),
    onSuccess: (_, { patch }) => {
      if (patch.title !== undefined) toast.success(t('content.renamed'))
      else toast.success(patch.visibility === 'HIDDEN' ? t('content.hiddenToast') : t('content.unhiddenToast'))
    },
    onError: () => toast.error(t('content.failed')),
    onSettled: settle,
  })
  const remove = useMutation({
    mutationFn: (vod: StudioVod) =>
      studioV4Api.deleteVod(vod.id).catch((err: unknown) => {
        // Already deleted (E-G2-03): the goal is reached.
        if (isApiError(err) && err.status === 404) return

        throw err
      }),
    onSuccess: (_, vod) => toast.success(vod.source === 'UPLOAD' ? t('content.deletedUpload') : t('content.deleted')),
    onError: () => toast.error(t('content.failed')),
    onSettled: settle,
  })
  const retry = useMutation({
    mutationFn: (id: string) => studioV4Api.retryVod(id),
    onSuccess: () => toast.info(t('content.retried')),
    onError: () => toast.error(t('content.failed')),
    onSettled: settle,
  })

  return { update, remove, retry }
}

function RenameField({ vod, onDone, onSave }: { vod: StudioVod; onDone: () => void; onSave: (title: string) => void }) {
  const { t } = useTranslation('studio')
  const [value, setValue] = useState(vod.title)
  const trimmed = value.trim()
  const invalid = trimmed.length < 1 || [...trimmed].length > TITLE_MAX
  const save = () => {
    if (invalid) return
    if (trimmed !== vod.title) onSave(trimmed)
    onDone()
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      save()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onDone()
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKey}
          maxLength={TITLE_MAX + 20}
          aria-label={t('content.renameLabel')}
          aria-invalid={invalid}
          className={cn('h-9 min-w-0 flex-1 rounded-lg border bg-background px-2.5 text-body-md outline-none focus:border-primary', invalid && 'border-destructive')}
          data-testid="vod-rename-input"
        />
        <span className="text-label-sm font-normal text-subtle-foreground tabular-nums">
          {[...value].length}/{TITLE_MAX}
        </span>
        <Button size="sm" onClick={save} disabled={invalid}>
          {t('content.renameSave')}
        </Button>
      </div>
      {invalid && <span className="text-label-sm font-normal text-destructive-text">{t('content.renameError')}</span>}
    </div>
  )
}

type RowActions = { onRename: () => void; onEdit: () => void; onDelete: () => void; onVisibility: (v: VodVisibility) => void; onRetry: () => void }

/** Menu ⋯ per row type: replays rename in place (GĐ4); uploads open "Sửa thông tin"; a failed upload may retry. */
function VodActions({ vod, actions }: { vod: StudioVod; actions: RowActions }) {
  const { t } = useTranslation('studio')
  const upload = vod.source === 'UPLOAD'
  const ready = vod.status === 'READY'
  const failed = vod.status === 'FAILED'
  const editable = upload && (ready || vod.status === 'PROCESSING')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={t('content.actions.label', { title: vod.title })} data-testid="vod-actions">
          <EllipsisIcon className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 bg-surface">
        {(ready || vod.status === 'EXPIRED') && (
          <DropdownMenuItem asChild disabled={!ready}>
            <Link to={`/vod/${vod.id}`}>{t('content.actions.view')}</Link>
          </DropdownMenuItem>
        )}
        {editable && <DropdownMenuItem onSelect={actions.onEdit}>{t('content.actions.edit')}</DropdownMenuItem>}
        {!upload && (
          <DropdownMenuItem disabled={!ready} onSelect={actions.onRename}>
            {t('content.actions.rename')}
          </DropdownMenuItem>
        )}
        {(ready || vod.status === 'EXPIRED') && (
          <DropdownMenuItem disabled={!ready} onSelect={() => actions.onVisibility(vod.visibility === 'HIDDEN' ? 'PUBLIC' : 'HIDDEN')}>
            {vod.visibility === 'HIDDEN' ? t('content.actions.unhide') : t('content.actions.hide')}
          </DropdownMenuItem>
        )}
        {failed && upload && (
          <DropdownMenuItem disabled={!vod.retryable} onSelect={actions.onRetry} title={vod.retryable ? undefined : t('upload.reasonHint.sourceGone')} data-testid="vod-retry">
            {t('content.actions.retry')}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={actions.onDelete} className="text-destructive-text focus:text-destructive-text">
          {t('content.actions.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function RowThumb({ vod }: { vod: StudioVod }) {
  if (vod.status === 'PROCESSING') return <ProcessingThumb state="processing" className="h-14 w-24 shrink-0 rounded-control" />
  if (vod.status === 'FAILED') return <ProcessingThumb state="failed" className="h-14 w-24 shrink-0 rounded-control" />

  return (
    <span className="relative shrink-0">
      <Thumbnail src={vod.thumbnailUrl} className={cn('h-14 w-24 overflow-hidden rounded-control', vod.status === 'EXPIRED' && 'opacity-50')} />
      <span className="absolute right-1 bottom-1 rounded-xs bg-overlay px-1 text-caption font-semibold text-white tabular-nums">{formatDuration(vod.durationSec)}</span>
    </span>
  )
}

function useExpiryText(vod: StudioVod, now: number): string {
  const { t } = useTranslation('studio')
  if (vod.status === 'EXPIRED') return t('content.expired')
  if (vod.source === 'UPLOAD') return vod.status === 'READY' ? t('content.noExpiry') : '—'
  if (!vod.expiresAt) return '—'

  return t('content.daysLeft', { count: daysUntil(vod.expiresAt, now) })
}

function VodRow({ vod, now, onEdit }: { vod: StudioVod; now: number; onEdit: () => void }) {
  const { t } = useTranslation('studio')
  const { update, remove, retry } = useVodMutations()
  const [renaming, setRenaming] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const upload = vod.source === 'UPLOAD'
  const expiry = useExpiryText(vod, now)
  const date = formatDay(vodDate(vod))
  const duration = vod.durationSec > 0 ? formatDuration(vod.durationSec) : '—'
  const actions: RowActions = {
    onRename: () => setRenaming(true),
    onEdit,
    onDelete: () => setConfirm(true),
    onVisibility: (v) => update.mutate({ id: vod.id, patch: { visibility: v } }),
    onRetry: () => retry.mutate(vod.id),
  }

  return (
    <li className={cn('flex flex-col gap-3 border-b py-3 last:border-0 md:py-2', GRID)} data-testid="studio-vod-row" data-vod={vod.id} data-status={vod.status} data-source={vod.source}>
      <div className="flex min-w-0 items-center gap-3">
        <RowThumb vod={vod} />
        {renaming ? (
          <RenameField vod={vod} onDone={() => setRenaming(false)} onSave={(title) => update.mutate({ id: vod.id, patch: { title } })} />
        ) : (
          <span className="line-clamp-2 min-w-0 text-body-md font-medium text-foreground" data-testid="studio-vod-title">
            {vod.title}
          </span>
        )}
        <span className="ml-auto md:hidden">
          <VodActions vod={vod} actions={actions} />
        </span>
      </div>
      <span className="max-md:hidden">
        <SourceBadge source={vod.source} />
      </span>
      <span className="text-body-sm text-muted-foreground tabular-nums max-md:hidden">{date}</span>
      <span className="text-body-sm text-muted-foreground tabular-nums max-md:hidden">{duration}</span>
      <span className="text-body-sm max-md:hidden">
        <VideoStatus vod={vod} />
      </span>
      <span className={cn('text-body-sm max-md:hidden', vod.status === 'EXPIRED' ? 'text-subtle-foreground' : 'text-muted-foreground')}>{expiry}</span>
      <div className="flex flex-col gap-2 md:hidden">
        <span className="flex flex-wrap items-center gap-2">
          <SourceBadge source={vod.source} />
          <VideoStatus vod={vod} />
        </span>
        <span className="text-label-sm font-normal text-muted-foreground tabular-nums">
          {date} · {duration} · {expiry}
        </span>
      </div>
      <span className="max-md:hidden">
        <VodActions vod={vod} actions={actions} />
      </span>
      <ConfirmDialog
        open={confirm}
        title={upload ? t('content.deleteUploadTitle') : t('content.deleteTitle')}
        confirmLabel={upload ? t('content.deleteUploadConfirm') : t('content.deleteConfirm')}
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate(vod, { onSettled: () => setConfirm(false) })}
        onClose={() => setConfirm(false)}
      >
        {upload ? t('content.deleteUploadBody', { title: vod.title }) : t('content.deleteBody', { title: vod.title })}
      </ConfirmDialog>
    </li>
  )
}

/** An upload of this tab that the server does not list yet: "Đang tải lên 37%", cancel only. */
function LocalUploadRow({ item }: { item: UploadItem }) {
  const { t } = useTranslation('studio')
  const cancel = useUploadStore((s) => s.cancel)
  const [confirm, setConfirm] = useState(false)
  const percent = item.progress?.percent ?? 0
  const date = formatDay(new Date(item.startedAt).toISOString())
  const status = (
    <span className="flex w-full max-w-40 flex-col gap-1.5">
      <UploadingBadge percent={percent} />
      <Progress value={percent} size="sm" tone={item.status === 'failed' ? 'error' : 'default'} aria-label={t('content.status.uploading', { percent })} />
    </span>
  )
  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={t('content.actions.label', { title: item.details.title })}>
          <EllipsisIcon className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 bg-surface">
        <DropdownMenuItem onSelect={() => setConfirm(true)} className="text-destructive-text focus:text-destructive-text">
          {t('content.actions.cancelUpload')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <li className={cn('flex flex-col gap-3 border-b py-3 last:border-0 md:py-2', GRID)} data-testid="studio-upload-row">
      <div className="flex min-w-0 items-center gap-3">
        <ProcessingThumb state="uploading" className="h-14 w-24 shrink-0 rounded-control" />
        <span className="line-clamp-2 min-w-0 text-body-md font-medium text-foreground">{item.details.title}</span>
        <span className="ml-auto md:hidden">{menu}</span>
      </div>
      <span className="max-md:hidden">
        <SourceBadge source="UPLOAD" />
      </span>
      <span className="text-body-sm text-muted-foreground tabular-nums max-md:hidden">{date}</span>
      <span className="text-body-sm text-muted-foreground max-md:hidden">—</span>
      <span className="max-md:hidden">{status}</span>
      <span className="text-body-sm text-muted-foreground max-md:hidden">—</span>
      <div className="flex flex-wrap items-center gap-2 md:hidden">
        <SourceBadge source="UPLOAD" />
        {status}
      </div>
      <span className="max-md:hidden">{menu}</span>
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
    </li>
  )
}

/** "Tải video lên" (header, empty state): locked with the reason in a tooltip (still focusable) when uploads are full. */
function UploadButton({ className }: { className?: string }) {
  const { t } = useTranslation('studio')
  const openDialog = useUploadStore((s) => s.openDialog)
  const lock = useUploadLock()
  const button = (
    <Button
      onClick={() => lock === null && openDialog()}
      aria-disabled={lock !== null || undefined}
      className={cn(lock !== null && 'cursor-not-allowed opacity-50', className)}
      data-testid="upload-open"
    >
      <UploadIcon />
      {t('upload.button')}
    </Button>
  )
  if (lock === null) return button

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent className="max-w-72">{lock === 'suspended' ? t('upload.errors.suspended') : t('upload.locked')}</TooltipContent>
    </Tooltip>
  )
}

/** Toasts when a listed video finishes processing ("… đã sẵn sàng" + "Xem") or fails; rows update in place. */
function useProcessingToasts(items: StudioVod[]) {
  const { t } = useTranslation('studio')
  const navigate = useNavigate()
  const seen = useRef(new Map<string, StudioVod['status']>())

  useEffect(() => {
    for (const v of items) {
      const before = seen.current.get(v.id)
      if (before === 'PROCESSING' && v.status === 'READY') {
        toast.success(t('content.readyToast', { title: v.title }), { duration: 6000, action: { label: t('content.readyView'), onClick: () => void navigate(`/vod/${v.id}`) } })
      } else if (before === 'PROCESSING' && v.status === 'FAILED') {
        toast.error(t('content.failedToast', { title: v.title }))
      }
      seen.current.set(v.id, v.status)
    }
  }, [items, t, navigate])
}

/** When a video leaves the processing list (polled every 3 s), the visible list is refetched so its row changes in place. */
function useRefetchOnProcessed(ids: string[] | undefined) {
  const qc = useQueryClient()
  const previous = useRef<string[]>([])

  useEffect(() => {
    const now = ids ?? []
    if (previous.current.some((id) => !now.includes(id))) void qc.invalidateQueries({ queryKey: studioKeys.vodsAll })
    previous.current = now
  }, [ids, qc])
}

/** /studio/content — 17 · Studio Nội dung: uploads and replays, filters, upload / processing / failed states, edit, hide, delete. */
export function StudioContentPage() {
  const { t } = useTranslation('studio')
  const [filter, setFilter] = useState<VodFilter>('all')
  const [source, setSource] = useState<VodSourceFilter>('all')
  const [editing, setEditing] = useState<StudioVod | null>(null)
  const list = useStudioVods(filter, source)
  const processing = useStudioVodCount('PROCESSING')
  const failed = useStudioVodCount('FAILED')
  const uploads = useUploadStore((s) => s.items)
  const now = useNow(60_000)
  useProcessingToasts(list.items)
  useRefetchOnProcessed(processing.data?.ids)

  const local = inFlight(uploads).filter((i) => i.status !== 'starting')
  const showLocal = (filter === 'all' || filter === 'processing') && source !== 'LIVE' ? local : []
  const processingCount = (processing.data?.count ?? 0) + local.length
  const failedCount = failed.data?.count ?? 0
  const filters: VodFilter[] = ['all', 'public', 'hidden', ...(processingCount > 0 || filter === 'processing' ? (['processing'] as const) : []), ...(failedCount > 0 || filter === 'failed' ? (['failed'] as const) : []), 'expired']
  const filterLabel = (f: VodFilter) =>
    f === 'processing' && processingCount > 0
      ? t('content.filters.processingCount', { count: processingCount })
      : f === 'failed' && failedCount > 0
        ? t('content.filters.failedCount', { count: failedCount })
        : t(`content.filters.${f}`)
  // Keep the row being edited in sync with polling (processing → ready).
  const editingNow = editing ? (list.items.find((v) => v.id === editing.id) ?? editing) : null

  if (errorCode(list.error) === 'NOT_CREATOR') {
    return (
      <div className="flex flex-col gap-5 p-4 md:p-6">
        <StudioPageHeader title={t('content.title')} />
        <NotCreatorYet />
      </div>
    )
  }

  const empty = list.items.length === 0 && showLocal.length === 0

  return (
    <div className="flex flex-col gap-5 p-4 md:p-6 md:pb-8" data-testid="studio-content">
      <div className="flex flex-col gap-2">
        <StudioPageHeader title={t('content.title')} actions={<UploadButton />} />
        <p className="text-body-md text-muted-foreground">{t('content.subtitle')}</p>
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label={t('content.filters.label')} className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {filters.map((f) => (
            <Pill key={f} selected={filter === f} onClick={() => setFilter(f)}>
              {filterLabel(f)}
            </Pill>
          ))}
        </div>
        <Segmented label={t('content.source.label')} value={source} onChange={setSource} options={SOURCES.map((s) => ({ value: s, label: t(`content.source.${s}`) }))} className="w-full md:w-fit" />
      </div>
      {list.isError && !list.data ? (
        <ErrorPanel icon={FilmIcon} title={t('content.loadFailed')} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <div className="flex flex-col gap-3" aria-busy>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : empty ? (
        filter === 'all' && source === 'all' ? (
          <EmptyPanel icon={FilmIcon} title={t('content.emptyTitle')} body={t('content.emptyBody')} testId="studio-content-empty">
            <UploadButton />
            <Button asChild variant="secondary">
              <Link to="/studio/stream">
                <RadioIcon />
                {t('content.goLive')}
              </Link>
            </Button>
          </EmptyPanel>
        ) : (
          <EmptyPanel icon={FilmIcon} title={t('content.filterEmpty')} body={t('content.filterEmptyBody')}>
            <Button
              variant="secondary"
              onClick={() => {
                setFilter('all')
                setSource('all')
              }}
            >
              {t('content.clearFilters')}
            </Button>
          </EmptyPanel>
        )
      ) : (
        <section className="rounded-panel border bg-surface px-4">
          <div className={cn('hidden border-b py-2.5 text-label-sm font-medium text-muted-foreground', GRID)} aria-hidden>
            <span>{t('content.col.video')}</span>
            <span>{t('content.col.type')}</span>
            <span>{t('content.col.date')}</span>
            <span>{t('content.col.duration')}</span>
            <span>{t('content.col.status')}</span>
            <span>{t('content.col.expiry')}</span>
            <span />
          </div>
          <ul>
            {showLocal.map((i) => (
              <LocalUploadRow key={i.key} item={i} />
            ))}
            {list.items.map((v) => (
              <VodRow key={v.id} vod={v} now={now} onEdit={() => setEditing(v)} />
            ))}
          </ul>
          <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} failed={list.isFetchNextPageError} onMore={() => void list.fetchNextPage()} />
        </section>
      )}
      <VodEditSheet vod={editingNow} onClose={() => setEditing(null)} />
    </div>
  )
}
