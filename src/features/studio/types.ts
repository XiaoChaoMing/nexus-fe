import type { CategoryIdRef, VodSource } from '@/features/streams/types'
import type { CategoryRef, ChannelProfileFull, SocialLink } from '@/features/channels/types'

/** Studio shapes of GĐ4 (TSD GĐ4 §5.1–5.3). */

export type StudioChannel = Omit<ChannelProfileFull, 'viewer'> & {
  handleChangedAt: string | null
  nextHandleChangeAt: string | null
}

export type ChannelPatch = {
  displayName?: string
  bio?: string | null
  socialLinks?: SocialLink[]
  matureDefault?: boolean
  handle?: string
}

export type StatsRange = '7d' | '28d'

export type ChannelStats = {
  range: StatsRange
  followerCount: number
  newFollowers: number
  upcoming: { scheduleId: string; occurrenceAt: string; title: string; reminderCount: number } | null
}

export type DashboardStream = {
  streamId: string
  title: string
  startedAt: string
  endedAt: string
  durationSec: number
  endReason: 'creator' | 'ingest_timeout' | 'admin_takedown' | null
  peakViewers: number | null
  vodId: string | null
  vodVisibility: 'PUBLIC' | 'HIDDEN' | null
}

export type Dashboard = {
  current: { streamId: string; title: string; status: string; startedAt: string; viewerCount: number | null } | null
  recentStreams: DashboardStream[]
  stats: { range: StatsRange; streamCount: number; liveSeconds: number; vodReadyPublic: number; vodReadyHidden: number }
}

export type VodVisibility = 'PUBLIC' | 'HIDDEN'

export type StudioVodStatus = 'READY' | 'EXPIRED' | 'PROCESSING' | 'FAILED'

/** `processing.stage` while media-svc works on an upload (TSD video upload §4.1 `upload.progress.v1`). */
export type ProcessingStage = 'PROBING' | 'TRANSCODING' | 'UPLOADING'

/** Why transcoding an upload failed (`failureReason`, not an HTTP code). */
export type VodFailureReason = 'UNSUPPORTED_FORMAT' | 'NO_VIDEO_STREAM' | 'DURATION_TOO_LONG' | 'FILE_CORRUPT' | 'TRANSCODE_FAILED' | 'STORAGE_ERROR'

export type StudioVod = {
  id: string
  /** Null for an uploaded video. */
  streamId: string | null
  source: VodSource
  title: string
  description: string | null
  durationSec: number
  /** Empty until READY. */
  thumbnailUrl: string
  /** Empty until READY. */
  manifestUrl: string
  status: StudioVodStatus
  visibility: VodVisibility
  isMature: boolean
  category: CategoryIdRef | null
  createdAt: string
  publishedAt: string | null
  /** Null for uploads (they never expire). */
  expiresAt: string | null
  /** Only while PROCESSING. */
  processing: { percent: number; stage: ProcessingStage } | null
  /** Only meaningful when FAILED. */
  failureReason: VodFailureReason | null
  retryable: boolean
}

export type StudioVodPatch = {
  title?: string
  visibility?: VodVisibility
  /** The next three: uploaded videos only (a replay answers 409 INVALID_STATE). */
  description?: string
  /** "" removes the category. */
  categoryId?: string
  isMature?: boolean
}

export type ScheduleStatus = 'ACTIVE' | 'CANCELLED'

export type Schedule = {
  id: string
  title: string
  category: CategoryRef | null
  startAt: string
  durationMin: number
  rrule: string | null
  timezone: string
  status: ScheduleStatus
  parentId: string | null
  nextOccurrences: { occurrenceAt: string; reminderCount: number; streamId: string | null }[]
  createdAt: string
  updatedAt: string
}

export type ScheduleInput = {
  title: string
  categoryId: string | null
  startAt: string
  durationMin: number
  rrule: string | null
  timezone: string
}
