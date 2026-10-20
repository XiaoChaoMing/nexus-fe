import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { BellIcon, BellOffIcon, CompassIcon, EllipsisIcon, ExternalLinkIcon, RefreshCwIcon, StarIcon, TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { billingApi } from '@/features/billing/api/billing-api'
import { NoteInline, SubStatusBadge, TierBadge } from '@/features/billing/components/parts'
import { invalidateAccountBilling, useMySubs, useUserId } from '@/features/billing/hooks/use-billing'
import { useOpenSubscribe } from '@/features/billing/hooks/use-open-subscribe'
import { createKeyRing } from '@/features/billing/lib/idempotency'
import { isLive, subBadge } from '@/features/billing/lib/state'
import type { Sub } from '@/features/billing/types'
import { ChannelAvatar } from '@/features/channels/components/channel-avatar'
import { profilePath } from '@/features/channels/lib/handle'
import { EmptyPanel, ErrorPanel } from '@/features/discover/components/list-states'
import { useNow } from '@/hooks/use-now'
import { errorCode } from '@/lib/api-error'
import { formatDay, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

type Tab = 'current' | 'expired'

function SubCard({ sub, now, onTurnOff, onTurnOn, busy }: { sub: Sub; now: number; onTurnOff: (s: Sub) => void; onTurnOn: (s: Sub) => void; busy: boolean }) {
  const { t } = useTranslation('billing')
  const openSubscribe = useOpenSubscribe()
  const badge = subBadge(sub, now)
  const live = isLive(sub, now)
  const name = sub.channel.displayName || sub.channel.handle
  const renewHint = live && !sub.renewable ? (sub.tier.active ? t('subs.maxPrepaid') : t('subs.tierPaused')) : null

  return (
    <li className={cn('flex flex-col gap-4 rounded-panel border bg-surface p-4 md:flex-row md:items-center', !live && 'opacity-80')} data-testid="subscription-card" data-channel={sub.channel.handle}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <ChannelAvatar channel={sub.channel} size="lg" className="size-12 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <Link to={profilePath(sub.channel.handle)} className="truncate text-body-lg font-semibold text-foreground hover:underline">
              {name}
            </Link>
            <span className="truncate text-body-sm text-muted-foreground">@{sub.channel.handle}</span>
          </span>
          <span className="flex flex-wrap items-center gap-2 text-body-sm text-foreground">
            <TierBadge tier={sub.tier.level} />
            <span className="tabular-nums">{t('subs.plan', { tier: sub.tier.level, price: formatVnd(sub.tier.price.amount), days: 30 })}</span>
            <SubStatusBadge badge={badge} />
          </span>
          <span className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-muted-foreground">
            <span data-testid="subscription-end">{live ? t('subs.expires', { date: formatDay(sub.currentPeriodEnd) }) : t('subs.expired', { date: formatDay(sub.currentPeriodEnd) })}</span>
            {live && <span data-testid="subscription-remind">{t('subs.remind', { state: sub.status === 'ACTIVE' && sub.remindRenewal ? t('subs.remindOn') : t('subs.remindOff') })}</span>}
          </span>
          {renewHint && <span className="text-body-sm text-muted-foreground">{renewHint}</span>}
        </div>
      </div>
      <div className="flex items-center gap-2 max-md:w-full">
        {live ? (
          <Button
            variant={badge.kind === 'expiring' ? 'default' : 'secondary'}
            disabled={!sub.renewable}
            onClick={() => openSubscribe(sub.channel, { step: 'review', tier: sub.tier.level, signedIn: true })}
            className="max-md:h-11 max-md:flex-1"
          >
            <RefreshCwIcon />
            {t('subs.renew')}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => openSubscribe(sub.channel, { step: 'tier', signedIn: true })} className="max-md:h-11 max-md:flex-1">
            <StarIcon className="text-primary" />
            {t('subs.subscribeAgain')}
          </Button>
        )}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('subs.options', { channel: name })} disabled={busy} className="max-md:size-11" data-testid="subscription-menu">
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {live && sub.status === 'ACTIVE' && (
              <DropdownMenuItem onSelect={() => onTurnOff(sub)}>
                <BellOffIcon />
                {t('subs.turnOff')}
              </DropdownMenuItem>
            )}
            {live && sub.status === 'CANCELLED_PENDING_END' && (
              <DropdownMenuItem onSelect={() => onTurnOn(sub)}>
                <BellIcon />
                {t('subs.turnOn')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link to={profilePath(sub.channel.handle)}>
                <ExternalLinkIcon />
                {t('subs.viewChannel')}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  )
}

/**
 * `/settings/subscriptions` (31): live / expired subscriptions; "Tắt nhắc gia hạn" (a plain dialog — nothing is
 * lost: the perks stay until the end) and "Bật lại" without asking; "Gia hạn" opens the modal on Xem lại.
 */
export function SubscriptionsSettingsPage() {
  const { t } = useTranslation(['billing', 'common'])
  const qc = useQueryClient()
  const userId = useUserId()
  const [tab, setTab] = useState<Tab>('current')
  const list = useMySubs(tab)
  const now = useNow(60_000)
  const [asking, setAsking] = useState<Sub | null>(null)
  const keys = useRef(createKeyRing())

  const refresh = () => userId && invalidateAccountBilling(qc, userId)
  const onFail = (err: unknown) => {
    const code = errorCode(err)
    if (code === 'INVALID_STATE' || code === 'NOT_FOUND') toast.info(t('subs.changed'))
    else toast.error(t('subs.failed'))
    refresh()
  }

  const turnOff = useMutation({
    mutationFn: (s: Sub) => billingApi.cancelSub(s.id, keys.current.keyFor({ cancel: s.id })),
    onSuccess: (s) => {
      setAsking(null)
      toast.success(t('subs.offDone', { date: formatDay(s.currentPeriodEnd) }))
      refresh()
    },
    onError: (err) => {
      setAsking(null)
      onFail(err)
    },
  })
  const turnOn = useMutation({
    mutationFn: (s: Sub) => billingApi.resumeSub(s.id),
    onSuccess: () => {
      toast.success(t('subs.onDone'))
      keys.current.reset()
      refresh()
    },
    onError: onFail,
  })

  const items = list.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <div className="flex max-w-180 flex-col gap-5" data-testid="settings-subscriptions">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-headline-md">{t('subs.title')}</h2>
        <p className="text-body-md text-muted-foreground">{t('subs.subtitle')}</p>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList aria-label={t('subs.tabs.label')}>
          <TabsTrigger value="current">{t('subs.tabs.current')}</TabsTrigger>
          <TabsTrigger value="expired">{t('subs.tabs.expired')}</TabsTrigger>
        </TabsList>
      </Tabs>
      {list.isPending ? (
        <div className="flex flex-col gap-3" aria-busy>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-panel" />
          ))}
        </div>
      ) : list.isError && items.length === 0 ? (
        <ErrorPanel icon={TriangleAlertIcon} title={t('subs.loadFailed')} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        tab === 'current' ? (
          <EmptyPanel icon={StarIcon} title={t('subs.emptyTitle')} body={t('subs.emptyBody')} testId="subscriptions-empty">
            <Button asChild>
              <Link to="/browse">
                <CompassIcon />
                {t('subs.explore')}
              </Link>
            </Button>
          </EmptyPanel>
        ) : (
          <EmptyPanel icon={StarIcon} title={t('subs.emptyExpired')} testId="subscriptions-empty" />
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((s) => (
            <SubCard key={s.id} sub={s} now={now} onTurnOff={setAsking} onTurnOn={(x) => turnOn.mutate(x)} busy={turnOff.isPending || turnOn.isPending} />
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <Button variant="ghost" className="self-center" onClick={() => void list.fetchNextPage()} loading={list.isFetchingNextPage}>
          {t('payments.loadMore')}
        </Button>
      )}
      {tab === 'current' && items.length > 0 && <NoteInline>{t('subs.note')}</NoteInline>}
      <ConfirmDialog
        open={asking !== null}
        title={asking ? t('subs.offTitle', { tier: asking.tier.level, channel: asking.channel.displayName || asking.channel.handle }) : ''}
        confirmLabel={t('subs.offConfirm')}
        cancelLabel={t('subs.keep')}
        loading={turnOff.isPending}
        onConfirm={() => asking && turnOff.mutate(asking)}
        onClose={() => setAsking(null)}
      >
        {asking && <Trans t={t} i18nKey="subs.offBody" values={{ date: formatDay(asking.currentPeriodEnd) }} components={{ b: <strong className="font-semibold text-foreground" /> }} />}
      </ConfirmDialog>
    </div>
  )
}
