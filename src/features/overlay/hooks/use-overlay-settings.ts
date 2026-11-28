import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { overlayApi } from '@/features/overlay/api/overlay-api'
import { parseOverlaySettings } from '@/features/overlay/lib/parse'
import { DEFAULT_OVERLAY_SETTINGS, type OverlaySettings } from '@/features/overlay/types'
import { useRealtimeTopic } from '@/lib/realtime'

export const overlayKeys = { settings: (channelId: string | null) => ['overlay', 'settings', channelId] as const }

/** Overlay look of a channel; a Studio save arrives on `overlay:{channelId}` and replaces it live (no OBS refresh). */
export function useOverlaySettings(channelId: string | null): OverlaySettings {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: overlayKeys.settings(channelId),
    queryFn: () => overlayApi.get(channelId ?? ''),
    enabled: Boolean(channelId),
    retry: 2,
    staleTime: Infinity,
  })

  useRealtimeTopic(channelId ? `overlay:${channelId}` : null, {
    onEvent: (ev) => {
      if (ev.type === 'overlay_settings') qc.setQueryData(overlayKeys.settings(channelId), parseOverlaySettings(ev.data))
    },
    onResync: () => void qc.invalidateQueries({ queryKey: overlayKeys.settings(channelId) }),
  })

  // Safety net: the socket may have been down while OBS was hidden.
  useEffect(() => {
    if (!channelId) return
    const id = window.setInterval(() => void qc.invalidateQueries({ queryKey: overlayKeys.settings(channelId) }), 60_000)

    return () => window.clearInterval(id)
  }, [channelId, qc])

  return q.data ?? DEFAULT_OVERLAY_SETTINGS
}
