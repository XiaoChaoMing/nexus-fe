import { z } from 'zod'
import type { VodFailureReason } from '@/features/studio/types'
import { NETWORK_ERROR } from '@/lib/api-error'
import type { UploadVisibility } from '@/lib/upload-client'

/** UP-Q4: 2 GiB, MP4 / MOV / MKV / WebM (the server checks again, then ffprobe has the last word). */
export const UPLOAD_MAX_BYTES = 2 * 1024 ** 3
export const UPLOAD_EXTENSIONS = ['.mp4', '.mov', '.mkv', '.webm'] as const
/** For the file picker; the extension is what counts (browsers often leave `type` empty for .mkv). */
export const UPLOAD_ACCEPT = [...UPLOAD_EXTENSIONS, 'video/mp4', 'video/quicktime', 'video/x-matroska', 'video/webm'].join(',')
/** Uploads in flight or processing per channel (server: STREAM_UPLOAD_MAX_ACTIVE). */
export const UPLOAD_MAX_ACTIVE = 3
export const UPLOAD_TITLE_MAX = 140
export const UPLOAD_DESCRIPTION_MAX = 5000

const CONTENT_TYPES: Record<(typeof UPLOAD_EXTENSIONS)[number], string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')

  return dot < 0 ? '' : name.slice(dot).toLowerCase()
}

function isUploadExtension(ext: string): ext is (typeof UPLOAD_EXTENSIONS)[number] {
  return (UPLOAD_EXTENSIONS as readonly string[]).includes(ext)
}

export type FileProblem = 'format' | 'size' | 'empty' | 'many'

/** Checks run before a single byte is sent (design 35 · Lỗi chọn file). */
export function checkVideoFiles(files: readonly { name: string; size: number }[]): FileProblem | null {
  if (files.length > 1) return 'many'
  const file = files[0]
  if (!file) return 'empty'
  if (!isUploadExtension(extensionOf(file.name))) return 'format'
  if (file.size > UPLOAD_MAX_BYTES) return 'size'
  if (file.size === 0) return 'empty'

  return null
}

/** Content type sent to the server: from the extension, so an empty or odd browser `type` does not matter. */
export function contentTypeOf(name: string): string {
  const ext = extensionOf(name)

  return isUploadExtension(ext) ? CONTENT_TYPES[ext] : 'application/octet-stream'
}

/** "hoc-go_buoi-1.mp4" → "hoc go buoi 1": no extension, `-` / `_` become spaces, at most 140 characters. */
export function titleFromFileName(name: string): string {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const title = base.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()

  return [...title].slice(0, UPLOAD_TITLE_MAX).join('') || name.slice(0, UPLOAD_TITLE_MAX)
}

/** "hoc-go-buoi-1.mp4" → "hoc-go-bu…oi-1.mp4" (cut in the middle so the extension stays). */
export function middleEllipsis(name: string, max = 20): string {
  const chars = [...name]
  if (chars.length <= max) return name
  const tail = Math.ceil((max - 1) / 2)

  return `${chars.slice(0, max - 1 - tail).join('')}…${chars.slice(chars.length - tail).join('')}`
}

const UNITS = ['B', 'KB', 'MB', 'GB'] as const

/** "412 MB", "1,2 GB", "6,4 MB" in binary units (the 2 GiB limit reads "2 GB"); one decimal below 100. */
export function formatBytesIn(locale: string, bytes: number): string {
  let value = Math.max(0, bytes)
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit++
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1

  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${UNITS[unit]}`
}

/** Seconds left at the current speed, or null when it cannot be told. */
export function secondsLeft(sentBytes: number, totalBytes: number, bytesPerSec: number | null): number | null {
  if (!bytesPerSec || bytesPerSec <= 0) return null

  return Math.max(0, Math.ceil((totalBytes - sentBytes) / bytesPerSec))
}

/** "còn khoảng 41 giây / 3 phút / 2 giờ": the unit and count for the i18n key. */
export function remainingParts(seconds: number): { unit: 'sec' | 'min' | 'hour'; count: number } {
  if (seconds < 60) return { unit: 'sec', count: Math.max(1, seconds) }
  if (seconds < 3600) return { unit: 'min', count: Math.ceil(seconds / 60) }

  return { unit: 'hour', count: Math.round(seconds / 3600) }
}

/** Studio failure line per `failureReason` (studio:upload.reason.*). */
export type ReasonKey = 'format' | 'noVideo' | 'tooLong' | 'corrupt' | 'failed'

export function reasonKey(reason: VodFailureReason | null): ReasonKey {
  switch (reason) {
    case 'UNSUPPORTED_FORMAT':
      return 'format'
    case 'NO_VIDEO_STREAM':
      return 'noVideo'
    case 'DURATION_TOO_LONG':
      return 'tooLong'
    case 'FILE_CORRUPT':
      return 'corrupt'
    default:
      return 'failed'
  }
}

/** What went wrong when opening or sending an upload (studio:upload.errors.*). */
export type UploadErrorKey = 'format' | 'size' | 'limitActive' | 'limitDaily' | 'suspended' | 'notCreator' | 'storage' | 'expired' | 'network' | 'signedOut' | 'generic'

export function uploadErrorKey(code: string, details: Record<string, unknown> = {}): UploadErrorKey {
  switch (code) {
    case 'UNSUPPORTED_FORMAT':
      return 'format'
    case 'FILE_TOO_LARGE':
    case 'PAYLOAD_TOO_LARGE':
      return 'size'
    case 'UPLOAD_LIMIT_REACHED':
      return details.limit === 'DAILY' ? 'limitDaily' : 'limitActive'
    case 'CHANNEL_SUSPENDED':
      return 'suspended'
    case 'NOT_CREATOR':
      return 'notCreator'
    case 'STORAGE_UNAVAILABLE':
      return 'storage'
    case 'UPLOAD_EXPIRED':
      return 'expired'
    case NETWORK_ERROR:
    case 'RATE_LIMITED':
    case 'INTERNAL_ERROR':
      return 'network'
    case 'UNAUTHORIZED':
    case 'SESSION_EXPIRED':
      return 'signedOut'
    default:
      return 'generic'
  }
}

/** Details form of the upload dialog and the edit sheet (mirrors `POST /v1/studio/uploads` / `PATCH /v1/studio/vods`). */
export const uploadDetailsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'studio:upload.form.titleError')
    .refine((v) => [...v].length <= UPLOAD_TITLE_MAX, 'studio:upload.form.titleError'),
  description: z.string().refine((v) => [...v].length <= UPLOAD_DESCRIPTION_MAX, 'studio:upload.form.descriptionError'),
  categoryId: z.string().nullable(),
  isMature: z.boolean(),
  visibility: z.enum(['PUBLIC', 'HIDDEN']),
})

export type UploadDetails = {
  title: string
  description: string
  categoryId: string | null
  isMature: boolean
  visibility: UploadVisibility
}

export type DetailsErrors = Partial<Record<'title' | 'description', true>>

/** Which fields fail `uploadDetailsSchema` (the messages are fixed per field). */
export function detailsErrors(values: UploadDetails): DetailsErrors {
  const parsed = uploadDetailsSchema.safeParse(values)
  if (parsed.success) return {}
  const out: DetailsErrors = {}
  for (const issue of parsed.error.issues) {
    if (issue.path[0] === 'title') out.title = true
    if (issue.path[0] === 'description') out.description = true
  }

  return out
}

export function defaultDetails(fileName: string): UploadDetails {
  return { title: titleFromFileName(fileName), description: '', categoryId: null, isMature: false, visibility: 'PUBLIC' }
}

/** Only the fields that changed, in the PATCH shape (an empty `categoryId` removes the category). */
export function detailsPatch(before: UploadDetails, after: UploadDetails) {
  const patch: { title?: string; description?: string; categoryId?: string; isMature?: boolean; visibility?: UploadVisibility } = {}
  if (after.title.trim() !== before.title.trim()) patch.title = after.title.trim()
  if (after.description !== before.description) patch.description = after.description
  if (after.categoryId !== before.categoryId) patch.categoryId = after.categoryId ?? ''
  if (after.isMature !== before.isMature) patch.isMature = after.isMature
  if (after.visibility !== before.visibility) patch.visibility = after.visibility

  return patch
}
