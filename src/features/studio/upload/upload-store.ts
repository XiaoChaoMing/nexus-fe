import { create } from 'zustand'
import { toast } from 'sonner'
import i18n from '@/i18n'
import { studioV4Api } from '@/features/studio/api'
import { studioKeys } from '@/features/studio/hooks/use-studio-data'
import { contentTypeOf, detailsPatch, uploadErrorKey, type UploadDetails, type UploadErrorKey } from '@/features/studio/upload/lib/upload-file'
import { ApiError, NETWORK_ERROR } from '@/lib/api-error'
import { queryClient } from '@/lib/query-client'
import { ChunkedUpload, createUploadSession, UPLOAD_ABORTED, type UploadProgress } from '@/lib/upload-client'

/**
 * Uploads of this tab (Upload/Tray, the upload dialog): module state, so it survives route changes. Closing the
 * dialog never stops an upload; only "Hủy tải lên" does. A reload or closed tab loses it (out of scope: UP §1).
 */

/** `failed` can resume ("Tiếp tục tải"); `expired` needs the file again; `completed` is processing on the server. */
export type UploadItemStatus = 'starting' | 'uploading' | 'failed' | 'expired' | 'completed'

export type UploadItem = {
  key: string
  fileName: string
  sizeBytes: number
  status: UploadItemStatus
  progress: UploadProgress | null
  startedAt: number
  error: UploadErrorKey | null
  vodId: string | null
  /** The latest details from the form; `saved` once the creator pressed "Lưu" (or closed the dialog with a valid form). */
  details: UploadDetails
  saved: boolean
  /** Details the server has (the session was opened with them, then PATCHed). */
  sent: UploadDetails
}

type UploadState = {
  items: UploadItem[]
  dialogOpen: boolean
  /** Upload shown in the dialog; null = the drop zone. */
  dialogKey: string | null
  openDialog: () => void
  closeDialog: () => void
  /** Opens the session and starts sending; resolves with the error that kept it from starting, if any. */
  start: (file: File, details: UploadDetails) => Promise<{ error: UploadErrorKey; retryAfterSec: number | null } | null>
  resume: (key: string) => void
  cancel: (key: string) => Promise<void>
  saveDetails: (key: string, details: UploadDetails) => void
  /** Tray "×" once everything is done. */
  clearFinished: () => void
}

const tasks = new Map<string, ChunkedUpload>()
let seq = 0

const errorInfo = (err: unknown) => (err instanceof ApiError ? { code: err.code, details: err.details, retryAfterSec: err.retryAfterSec } : { code: NETWORK_ERROR, details: {}, retryAfterSec: null })

export const useUploadStore = create<UploadState>()((set, get) => {
  const patchItem = (key: string, patch: Partial<UploadItem>) => set((s) => ({ items: s.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }))
  const item = (key: string) => get().items.find((i) => i.key === key)

  /** Sends saved details the server does not have yet (needs the VOD id, so only after `complete`). */
  const pushDetails = (key: string) => {
    const it = item(key)
    if (!it?.vodId || !it.saved) return
    const patch = detailsPatch(it.sent, it.details)
    if (Object.keys(patch).length === 0) return
    const sending = it.details
    studioV4Api
      .updateVod(it.vodId, patch)
      .then(() => {
        patchItem(key, { sent: sending })
        void queryClient.invalidateQueries({ queryKey: studioKeys.vodsAll })
      })
      .catch(() => toast.error(i18n.t('studio:upload.saveFailed')))
  }

  const run = (key: string) => {
    const task = tasks.get(key)
    if (!task) return
    patchItem(key, { status: 'uploading', error: null })
    task.run().then(
      ({ vodId }) => {
        tasks.delete(key)
        patchItem(key, { status: 'completed', vodId })
        pushDetails(key)
        void queryClient.invalidateQueries({ queryKey: studioKeys.vodsAll })
      },
      (err: unknown) => {
        const { code, details } = errorInfo(err)
        if (code === UPLOAD_ABORTED) return
        if (code === 'UPLOAD_EXPIRED') tasks.delete(key)
        patchItem(key, { status: code === 'UPLOAD_EXPIRED' ? 'expired' : 'failed', error: uploadErrorKey(code, details) })
      },
    )
  }

  return {
    items: [],
    dialogOpen: false,
    dialogKey: null,
    openDialog: () => set({ dialogOpen: true, dialogKey: null }),
    closeDialog: () => set({ dialogOpen: false, dialogKey: null }),

    start: async (file, details) => {
      const key = `upload-${++seq}`
      const base: UploadItem = {
        key,
        fileName: file.name,
        sizeBytes: file.size,
        status: 'starting',
        progress: null,
        startedAt: Date.now(),
        error: null,
        vodId: null,
        details,
        saved: false,
        sent: details,
      }
      set((s) => ({ items: [...s.items, base], dialogKey: s.dialogOpen ? key : s.dialogKey }))
      try {
        const session = await createUploadSession({ fileName: file.name, sizeBytes: file.size, contentType: contentTypeOf(file.name), ...details, title: details.title.trim() })
        tasks.set(key, new ChunkedUpload(file, session, (progress) => patchItem(key, { progress })))
        patchItem(key, { startedAt: Date.now() })
        run(key)

        return null
      } catch (err) {
        const { code, details: d, retryAfterSec } = errorInfo(err)
        set((s) => ({ items: s.items.filter((i) => i.key !== key), dialogKey: s.dialogKey === key ? null : s.dialogKey }))

        return { error: uploadErrorKey(code, d), retryAfterSec }
      }
    },

    resume: (key) => {
      if (item(key)?.status === 'failed') run(key)
    },

    cancel: async (key) => {
      const task = tasks.get(key)
      tasks.delete(key)
      set((s) => ({ items: s.items.filter((i) => i.key !== key), dialogKey: s.dialogKey === key ? null : s.dialogKey }))
      await task?.abort()
    },

    saveDetails: (key, details) => {
      patchItem(key, { details, saved: true })
      pushDetails(key)
    },

    clearFinished: () => set((s) => ({ items: s.items.filter((i) => i.status !== 'completed' && i.status !== 'expired') })),
  }
})

/** Uploads still sending bytes (or waiting to resume): leaving the page would lose them. */
export function inFlight(items: readonly UploadItem[]): UploadItem[] {
  return items.filter((i) => i.status === 'starting' || i.status === 'uploading' || i.status === 'failed')
}

/** Tray totals: bytes over every upload not yet finished (finished ones count as full). */
export function trayTotals(items: readonly UploadItem[]): { sent: number; total: number; percent: number } {
  let sent = 0
  let total = 0
  for (const i of items) {
    total += i.sizeBytes
    sent += i.status === 'completed' ? i.sizeBytes : (i.progress?.sentBytes ?? 0)
  }

  return { sent, total, percent: total > 0 ? Math.floor((sent / total) * 100) : 0 }
}

// The browser's own "Leave site?" dialog while bytes are still on their way (the text cannot be customised).
if (typeof window !== 'undefined') {
  const warn = (e: BeforeUnloadEvent) => {
    e.preventDefault()
    // Older browsers need returnValue set.
    e.returnValue = ''
  }
  let guarded = false
  useUploadStore.subscribe((s) => {
    const busy = inFlight(s.items).length > 0
    if (busy === guarded) return
    guarded = busy
    if (busy) window.addEventListener('beforeunload', warn)
    else window.removeEventListener('beforeunload', warn)
  })
}
