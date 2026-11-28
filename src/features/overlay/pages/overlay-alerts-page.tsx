import { useRef } from 'react'
import { useParams } from 'react-router'
import { parseChatEvent } from '@/features/chat/lib/parse'
import { OverlayAlertView } from '@/features/overlay/components/overlay-alert-view'
import { useAlertQueue } from '@/features/overlay/hooks/use-alert-queue'
import { useOverlayChannel } from '@/features/overlay/hooks/use-overlay-channel'
import { useOverlaySettings } from '@/features/overlay/hooks/use-overlay-settings'
import { useTransparentPage } from '@/features/overlay/hooks/use-transparent-page'
import { parseOverlayGift } from '@/features/overlay/lib/parse'
import { useRealtimeTopic } from '@/lib/realtime'

/**
 * `/overlay/alerts/:handle` — donate alerts over a transparent page, for an OBS Browser Source. Real gifts come from the
 * stream's chat topic (`GIFT` system lines), "Gửi thử" from the Studio on `overlay:{channelId}`; both go through one
 * queue so alerts never overlap, and gifts below the channel's minimum total are skipped.
 */
export function OverlayAlertsPage() {
  useTransparentPage()
  const { handle } = useParams()
  const { channelId, streamId } = useOverlayChannel(handle)
  const { alert } = useOverlaySettings(channelId)
  const { current, push } = useAlertQueue(alert.durationSec)
  const counter = useRef(0)

  const accept = (gift: ReturnType<typeof parseOverlayGift>) => {
    if (!gift) return
    if (!gift.test && gift.total < alert.minTotal) return
    push(gift)
  }
  const idOf = (seq: number | null) => `${Date.now()}-${seq ?? counter.current++}`

  useRealtimeTopic(streamId ? `chat:${streamId}` : null, {
    onEvent: (ev) => {
      if (ev.type !== 'system') return
      const e = parseChatEvent(ev.type, ev.data)
      if (e?.type !== 'system' || !e.gift) return
      accept(parseOverlayGift({ ...e.gift }, idOf(ev.seq), false))
    },
  })

  useRealtimeTopic(channelId ? `overlay:${channelId}` : null, {
    onEvent: (ev) => {
      if (ev.type === 'overlay_test_gift') accept(parseOverlayGift(ev.data, idOf(ev.seq), true))
    },
  })

  return (
    <div style={{ position: 'fixed', inset: 0 }} data-testid="overlay-alerts">
      <OverlayAlertView gift={current} settings={alert} />
    </div>
  )
}
