import { describe, expect, it } from 'vitest'
import type { ChannelSummary, Stream, Vod } from '@/features/streams/types'
import { offlineSuggestions } from './suggested-channels'

const ch = (id: string): ChannelSummary => ({ id, handle: id, displayName: id, avatarUrl: null })
const live = (channel: string) => ({ id: `s-${channel}`, channel: ch(channel) }) as Stream
const vod = (channel: string | null) => ({ id: `v-${channel}`, channel: channel ? ch(channel) : null }) as Vod

describe('offlineSuggestions', () => {
  it('takes channels of recent VODs once each, after the live ones', () => {
    const out = offlineSuggestions([vod('a'), vod('b'), vod('a'), vod('live1'), vod('c')], [live('live1')], 8)
    expect(out.map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })

  it('stops at the room left and skips VODs without a channel', () => {
    expect(offlineSuggestions([vod(null), vod('a'), vod('b'), vod('c')], [], 2).map((c) => c.id)).toEqual(['a', 'b'])
    expect(offlineSuggestions(undefined, [], 5)).toEqual([])
    expect(offlineSuggestions([vod('a')], [], 0)).toEqual([])
  })
})
