import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { chatApi } from '@/features/chat/api/chat-api'
import { parseChatEvent } from '@/features/chat/lib/parse'
import { OverlayChatView, type OverlayChatLine } from '@/features/overlay/components/overlay-chat-view'
import { useOverlayChannel } from '@/features/overlay/hooks/use-overlay-channel'
import { useOverlaySettings } from '@/features/overlay/hooks/use-overlay-settings'
import { useTransparentPage } from '@/features/overlay/hooks/use-transparent-page'
import { useRealtimeTopic } from '@/lib/realtime'

const KEEP = 60
const HISTORY = 15

/**
 * `/overlay/chat/:handle` — the chat of the channel's current stream over a transparent page, for an OBS Browser Source.
 * Read-only: no input, no account. Waits (blank) while the channel is offline and starts by itself when it goes live.
 */
export function OverlayChatPage() {
  useTransparentPage()
  const { handle } = useParams()
  const { channelId, streamId } = useOverlayChannel(handle)
  const settings = useOverlaySettings(channelId)
  const [state, setState] = useState<{ streamId: string | null; lines: OverlayChatLine[] }>({ streamId: null, lines: [] })
  const lines = state.streamId === streamId ? state.lines : []

  const update = (fn: (l: OverlayChatLine[]) => OverlayChatLine[]) =>
    setState((s) => ({ streamId, lines: fn(s.streamId === streamId ? s.lines : []).slice(-KEEP) }))

  // Recent history so the overlay is not empty when OBS (re)loads in the middle of a stream.
  useEffect(() => {
    if (!streamId) return
    let alive = true
    chatApi
      .history(streamId, HISTORY)
      .then((messages) => {
        if (!alive) return
        const at = Date.now()
        setState((s) => {
          const seen = new Set((s.streamId === streamId ? s.lines : []).map((l) => l.message.id))
          const old = messages.filter((m) => !m.deleted && m.type === 'NORMAL' && !seen.has(m.id)).map((message) => ({ message, at }))

          return { streamId, lines: [...old, ...(s.streamId === streamId ? s.lines : [])].slice(-KEEP) }
        })
      })
      .catch(() => undefined)

    return () => {
      alive = false
    }
  }, [streamId])

  useRealtimeTopic(streamId ? `chat:${streamId}` : null, {
    onEvent: (ev) => {
      const e = parseChatEvent(ev.type, ev.data)
      if (!e) return
      if (e.type === 'message') {
        if (e.message.deleted || e.message.type !== 'NORMAL') return
        const message = e.message
        update((l) => (l.some((x) => x.message.id === message.id) ? l : [...l, { message, at: Date.now() }]))
      } else if (e.type === 'delete') {
        update((l) => l.filter((x) => x.message.id !== e.messageId))
      } else if (e.type === 'user_cleared') {
        update((l) => l.filter((x) => x.message.user.id !== e.userId))
      }
    },
    onResync: () => update(() => []),
  })

  return (
    <div style={{ position: 'fixed', inset: 0 }} data-testid="overlay-chat">
      <OverlayChatView lines={lines} settings={settings.chat} />
    </div>
  )
}
