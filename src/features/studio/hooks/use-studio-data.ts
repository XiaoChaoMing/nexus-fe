import { useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { studioV4Api, type StudioVodQuery } from '@/features/studio/api'
import type { VodSource } from '@/features/streams/types'
import type { StatsRange, StudioVod } from '@/features/studio/types'
import { isApiError } from '@/lib/api-error'

export const studioKeys = {
  channel: ['studio', 'channel'] as const,
  dashboard: (range: StatsRange) => ['studio', 'dashboard', range] as const,
  stats: (range: StatsRange) => ['studio', 'channel-stats', range] as const,
  vods: (filter: VodFilter, source: VodSourceFilter) => ['studio', 'vods', filter, source] as const,
  vodCount: (status: 'PROCESSING' | 'FAILED') => ['studio', 'vods', 'count', status] as const,
  vodsAll: ['studio', 'vods'] as const,
  schedules: ['studio', 'schedules'] as const,
}

/** NOT_CREATOR and 4xx do not get better by retrying. */
const retry = (count: number, err: unknown) => !(isApiError(err) && err.status >= 400 && err.status < 500) && count < 1

export function useStudioChannel() {
  return useQuery({ queryKey: studioKeys.channel, queryFn: studioV4Api.channel, retry, staleTime: 60_000 })
}

export function useDashboard(range: StatsRange) {
  return useQuery({ queryKey: studioKeys.dashboard(range), queryFn: () => studioV4Api.dashboard(range), retry })
}

export function useChannelStats(range: StatsRange) {
  return useQuery({ queryKey: studioKeys.stats(range), queryFn: () => studioV4Api.stats(range), retry })
}

export type VodFilter = 'all' | 'public' | 'hidden' | 'processing' | 'failed' | 'expired'
export type VodSourceFilter = 'all' | VodSource

const FILTER_PARAMS: Record<VodFilter, StudioVodQuery> = {
  all: {},
  public: { visibility: 'PUBLIC', status: 'READY' },
  hidden: { visibility: 'HIDDEN', status: 'READY' },
  processing: { status: 'PROCESSING' },
  failed: { status: 'FAILED' },
  expired: { status: 'EXPIRED' },
}

/** UP-Q11: Studio asks again every 3 s while a listed video is processing (no WebSocket). */
export const PROCESSING_POLL_MS = 3000

const hasProcessing = (pages: { items: StudioVod[] }[] | undefined) => (pages ?? []).some((p) => p.items.some((v) => v.status === 'PROCESSING'))

export function useStudioVods(filter: VodFilter, source: VodSourceFilter = 'all') {
  const query = useInfiniteQuery({
    queryKey: studioKeys.vods(filter, source),
    queryFn: ({ pageParam }) => studioV4Api.vods({ ...FILTER_PARAMS[filter], ...(source === 'all' ? {} : { source }) }, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last?.nextCursor ?? null,
    refetchInterval: (q) => (hasProcessing(q.state.data?.pages) ? PROCESSING_POLL_MS : false),
    retry,
  })
  const items = useMemo(() => (query.data?.pages ?? []).flatMap((p) => p.items), [query.data])

  return { ...query, items }
}

/** How many videos are processing / failed (first page, "24+" beyond): the chips and the 3-at-a-time limit. */
export function useStudioVodCount(status: 'PROCESSING' | 'FAILED') {
  return useQuery({
    queryKey: studioKeys.vodCount(status),
    queryFn: () => studioV4Api.vods({ status }, null, 24),
    select: (d) => ({ count: d?.items.length ?? 0, more: Boolean(d?.nextCursor), ids: (d?.items ?? []).map((v) => v.id) }),
    refetchInterval: (q) => (status === 'PROCESSING' && (q.state.data?.items.length ?? 0) > 0 ? PROCESSING_POLL_MS : false),
    retry,
  })
}

/** Active schedules (with their next five broadcasts) and cancelled ones, for "Lịch của bạn". */
export function useSchedules() {
  const active = useQuery({ queryKey: [...studioKeys.schedules, 'ACTIVE'], queryFn: () => studioV4Api.schedules('ACTIVE'), select: (d) => d?.items ?? [], retry })
  const cancelled = useQuery({ queryKey: [...studioKeys.schedules, 'CANCELLED'], queryFn: () => studioV4Api.schedules('CANCELLED'), select: (d) => d?.items ?? [], retry })

  return { active, cancelled }
}
