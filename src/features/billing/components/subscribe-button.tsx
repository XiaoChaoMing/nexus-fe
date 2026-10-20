import { useTranslation } from 'react-i18next'
import { RefreshCwIcon, StarIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuthStore } from '@/features/auth/stores/auth-store'
import { TierBadge } from '@/features/billing/components/parts'
import { useMySub } from '@/features/billing/hooks/use-billing'
import { useOpenSubscribe } from '@/features/billing/hooks/use-open-subscribe'
import { subscribeButtonState } from '@/features/billing/lib/state'
import type { ChannelRef } from '@/features/billing/types'
import { useNow } from '@/hooks/use-now'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  channel: ChannelRef | null | undefined
  /** 40 px (default), 32 px in chat, 44 px on phones. */
  size?: 'default' | 'sm' | 'lg'
  /** The page knows the viewer owns the channel. */
  owner?: boolean
  className?: string
  testId?: string
}

const SIZE = {
  default: 'h-10 gap-2 px-3.5 text-label-md [&_svg]:size-4.5',
  sm: 'h-8 gap-1.5 px-3 text-[13px] [&_svg]:size-4',
  lg: 'h-11 gap-2 px-3.5 text-label-md [&_svg]:size-4.5',
} as const

/**
 * Button/Subscribe (Components GĐ6): Secondary, never bigger than Follow and placed after it. The state comes with
 * the page (skeleton while the viewer's subscription loads, no flash from "Subscribe" to "Sub T1").
 */
export function SubscribeButton({ channel, size = 'default', owner, className, testId = 'subscribe-button' }: Props) {
  const { t } = useTranslation('billing')
  const signedIn = useAuthStore((s) => s.status === 'authenticated')
  const own = useAuthStore((s) => Boolean(channel && s.me?.channelId === channel.id)) || owner === true
  const sub = useMySub(signedIn && !own ? channel?.id : null)
  const now = useNow(60_000)
  const openSubscribe = useOpenSubscribe()
  const state = subscribeButtonState({ signedIn, own, subLoading: sub.isPending && sub.fetchStatus !== 'idle', sub: sub.data, now })
  const name = channel?.displayName || channel?.handle || ''

  if (!channel) return null
  if (state.kind === 'loading') {
    return <Skeleton className={cn('w-30 rounded-lg', SIZE[size].split(' ')[0], className)} aria-label={t('button.loading')} data-testid="subscribe-button-loading" />
  }

  const base = cn(
    'inline-flex shrink-0 items-center justify-center rounded-lg border bg-secondary font-semibold text-foreground transition-colors outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50',
    SIZE[size],
    state.kind === 'subscribed' ? 'border-primary' : 'border-border',
    className,
  )
  const click = () => openSubscribe(channel, { signedIn })

  if (state.kind === 'subscribed') {
    const date = formatDay(state.until)

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={base}
            onClick={click}
            aria-label={t('button.ariaSubscribed', { tier: state.tier, channel: name, date })}
            data-testid={testId}
            data-state="subscribed"
            data-tier={state.tier}
          >
            <TierBadge tier={state.tier} />
            {t('button.subscribed', { tier: state.tier })}
          </button>
        </TooltipTrigger>
        <TooltipContent>{state.remind ? t('button.tooltipRemind', { date }) : t('button.tooltipOff', { date })}</TooltipContent>
      </Tooltip>
    )
  }

  const Icon = state.kind === 'expired' ? RefreshCwIcon : StarIcon
  const label = state.kind === 'expired' ? t('button.subscribeAgain') : state.kind === 'own' ? t('button.own') : t('button.subscribe')

  return (
    <button type="button" className={base} onClick={click} aria-label={state.kind === 'own' ? label : t('button.aria', { channel: name })} data-testid={testId} data-state={state.kind}>
      <Icon className="text-primary" aria-hidden />
      {label}
    </button>
  )
}
