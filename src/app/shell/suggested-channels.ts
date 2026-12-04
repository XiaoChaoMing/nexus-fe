import type { ChannelSummary, Stream, Vod } from '@/features/streams/types'

/** NXL-C BR30/BR31: at most this many channels in a sidebar list. */
export const SIDEBAR_CHANNELS_MAX = 10

/** One entry per live channel (a channel streams once at a time); a stream from before GĐ1 has no channel and stands alone. */
export function suggestedChannels(streams: Stream[] | undefined, max = SIDEBAR_CHANNELS_MAX): Stream[] {
  const seen = new Set<string>()
  const out: Stream[] = []
  for (const s of streams ?? []) {
    const key = s.channel?.id ?? s.id
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
    if (out.length >= max) break
  }

  return out
}

/**
 * Offline top-up of "Kênh đề xuất" (BR31 v1.3): channels of the newest public VODs, once each, leaving out the live
 * ones, so the list reaches `room` entries when few channels are on air.
 */
export function offlineSuggestions(vods: Vod[] | undefined, live: Stream[], room: number): ChannelSummary[] {
  const seen = new Set(live.map((s) => s.channel?.id ?? s.id))
  const out: ChannelSummary[] = []
  for (const v of vods ?? []) {
    if (out.length >= room) break
    if (!v.channel || seen.has(v.channel.id)) continue
    seen.add(v.channel.id)
    out.push(v.channel)
  }

  return out
}
