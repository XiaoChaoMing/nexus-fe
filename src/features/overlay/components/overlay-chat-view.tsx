import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatBadgeIcon } from '@/features/chat/components/chat-badge'
import type { ChatMessage, Fragment } from '@/features/chat/types'
import { chatRowStyle, GUEST_BADGE_STYLE, nameColor } from '@/features/overlay/lib/theme'
import type { OverlayChatSettings } from '@/features/overlay/types'

/** A message with the time it reached the overlay (for fading). */
export type OverlayChatLine = { message: ChatMessage; at: number }

const FADE_MS = 600

function GuestBadge() {
  const { t } = useTranslation('chat')

  return (
    <span style={GUEST_BADGE_STYLE} data-testid="overlay-badge-guest">
      {t('badge.GUEST')}
    </span>
  )
}

function Body({ fragments, body }: { fragments: Fragment[]; body: string }) {
  if (fragments.length === 0) return <>{body}</>

  return (
    <>
      {fragments.map((f, i) =>
        f.type === 'emote' ? (
          <img key={i} src={f.emote.imageUrl} alt={f.text} style={{ display: 'inline-block', height: '1.5em', verticalAlign: 'middle', margin: '0 1px' }} />
        ) : f.type === 'mention' ? (
          <strong key={i}>{f.text}</strong>
        ) : (
          <span key={i}>{f.text}</span>
        ),
      )}
    </>
  )
}

/**
 * The chat as OBS shows it: newest at the bottom, at most `maxMessages` rows, optional fade-out. Presentational: the
 * overlay page feeds it real messages and the Studio preview feeds it samples.
 */
export function OverlayChatView({ lines, settings, now: fixedNow }: { lines: OverlayChatLine[]; settings: OverlayChatSettings; now?: number }) {
  const fading = settings.fadeAfterSec > 0
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => {
    if (!fading || fixedNow !== undefined) return
    const id = window.setInterval(() => setTick(Date.now()), 500)

    return () => window.clearInterval(id)
  }, [fading, fixedNow])
  const now = fixedNow ?? tick

  const visible = lines
    .filter((l) => !fading || now - l.at < settings.fadeAfterSec * 1000 + FADE_MS)
    .slice(-settings.maxMessages)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 6, width: '100%', height: '100%', boxSizing: 'border-box', padding: 8, overflow: 'hidden' }}>
      {visible.map(({ message: m, at }) => {
        const faded = fading && now - at >= settings.fadeAfterSec * 1000

        return (
          <div key={m.id} style={{ ...chatRowStyle(settings), opacity: faded ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}>
            {settings.showBadges && m.user.badges.length > 0 && (
              <span style={{ display: 'inline-flex', gap: 3, marginRight: 6, verticalAlign: 'middle' }}>
                {m.user.badges.map((b) => (b === 'GUEST' ? <GuestBadge key={b} /> : <ChatBadgeIcon key={b} badge={b} />))}
              </span>
            )}
            <strong style={{ color: nameColor(settings, m.user.color, m.user.id), marginRight: 6 }}>{m.user.displayName || m.user.username}</strong>
            <Body fragments={m.fragments} body={m.body} />
          </div>
        )
      })}
    </div>
  )
}
