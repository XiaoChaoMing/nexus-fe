import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { channelName } from '@/features/channels/lib/channel-display'
import { useChannelProfile } from '@/features/streams/hooks/use-streams'
import type { ChannelSummary } from '@/features/streams/types'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/ui-store'

/** "Về {kênh}" with the channel bio from channel-svc; followers wait for GĐ4. */
function About({ channel }: { channel: ChannelSummary | null | undefined }) {
  const { t } = useTranslation('watch')
  const { data: profile, isPending } = useChannelProfile(channel?.handle)
  const name = channelName(channel)
  const bio = profile?.bio?.trim()

  return (
    <div className="flex flex-col gap-2 p-4 md:gap-3 md:p-5">
      {name && <h2 className="font-heading text-headline-sm text-foreground">{t('about.heading', { name })}</h2>}
      <p className={cn('text-body-md whitespace-pre-line text-muted-foreground', isPending && channel && 'animate-skeleton')}>
        {bio || (isPending && channel ? ' ' : t('about.noBio'))}
      </p>
    </div>
  )
}

type Props = {
  channel: ChannelSummary | null | undefined
  /** Below 1280 px the chat column becomes a tab next to "Giới thiệu": its content. */
  chat?: ReactNode
  /** Mobile: tabs span the width and the panel is not framed. */
  flat?: boolean
  /** The broadcast is on air: the Chat tab opens first (03 · Chat hoạt động/768, /375). */
  chatFirst?: boolean
}

/**
 * Tabs under the stream (Giới thiệu; Chat on tablet/mobile). Schedule, Clips and Badges stay hidden until built.
 * A request to focus the chat (guest signed in to chat, AF10) opens the Chat tab.
 */
export function AboutTabs({ channel, chat, flat = false, chatFirst = false }: Props) {
  const { t } = useTranslation('watch')
  const withChat = chat !== undefined
  const [tab, setTab] = useState(chatFirst && withChat ? 'chat' : 'about')
  const setChatTabOpen = useUiStore((s) => s.setChatTabOpen)
  useEffect(() => {
    setChatTabOpen(withChat && tab === 'chat')
  }, [withChat, tab, setChatTabOpen])
  useEffect(() => () => setChatTabOpen(false), [setChatTabOpen])
  const focusRequest = useUiStore((s) => s.chatFocusRequest)
  const initialRequest = useRef(focusRequest)
  const select = (next: string) => {
    setTab(next)
    // Tablet: bring the whole chat box into view. Phone: the page is one screen tall already (AppShell), a no-op.
    if (next === 'chat') requestAnimationFrame(() => document.getElementById('chat')?.scrollIntoView({ block: 'end', behavior: 'smooth' }))
  }
  useEffect(() => {
    if (withChat && focusRequest !== initialRequest.current) select('chat')
  }, [focusRequest, withChat])
  const chatOpen = withChat && tab === 'chat'

  return (
    <Tabs
      value={withChat ? tab : 'about'}
      onValueChange={select}
      className={cn('gap-0', !flat && 'rounded-panel border bg-surface', chatOpen && 'max-md:min-h-0 max-md:flex-1')}
    >
      <TabsList className={cn('h-12 px-4! md:px-5!', flat && 'gap-0')}>
        <TabsTrigger value="about" className={flat ? 'flex-1!' : undefined}>
          {t('tabs.about')}
        </TabsTrigger>
        {withChat && (
          <TabsTrigger value="chat" className={flat ? 'flex-1!' : undefined}>
            {t('tabs.chat')}
          </TabsTrigger>
        )}
      </TabsList>
      <TabsContent value="about">
        <About channel={channel} />
      </TabsContent>
      {withChat && (
        // Phone: whatever is left under the player and the tabs, the message list scrolls inside and the input
        // stays on the bottom edge (above the home indicator). Tablet: a fixed 560px box.
        <TabsContent value="chat" className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)] md:h-140 md:flex-none md:pb-0">
          {chat}
        </TabsContent>
      )}
    </Tabs>
  )
}
