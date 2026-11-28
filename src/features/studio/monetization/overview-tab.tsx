import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { CalculatorIcon, LinkIcon, TriangleAlertIcon, UsersIcon, WalletIcon } from 'lucide-react'
import { CountUp } from '@/components/motion/count-up'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { TierBadge } from '@/features/billing/components/parts'
import { feePercent } from '@/features/billing/lib/money'
import type { Summary, SummaryRange, TierLevel } from '@/features/billing/types'
import { profilePath } from '@/features/channels/lib/handle'
import { InlineError } from '@/features/discover/components/list-states'
import { useMonetizationSummary } from '@/features/studio/monetization/use-monetization'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Stat Tile with money (tabular digits); `accent` frames the money tiles in a light brand outline. */
export function MoneyTile({ label, value, note, loading, accent, testId, className, children }: { label: string; value: number; note?: string; loading?: boolean; accent?: boolean; testId?: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn('motion-reveal flex flex-col gap-1.5 rounded-panel border bg-surface p-4', accent && 'border-primary/40', className)} data-testid={testId ?? 'stat-tile'}>
      <span className="text-label-sm font-medium text-muted-foreground">{label}</span>
      {loading ? <Skeleton className="h-8 w-28" /> : <CountUp value={value} format={formatVnd} className={cn('font-heading text-[26px] leading-9 font-bold whitespace-nowrap', value < 0 ? 'text-destructive-text' : 'text-foreground')} />}
      {note && !loading && <span className="text-label-sm font-normal text-subtle-foreground">{note}</span>}
      {children}
    </div>
  )
}

function SubscriberBlock({ summary, handle }: { summary: Summary; handle: string | null }) {
  const { t } = useTranslation('studio')
  const s = summary.subscribers
  const copy = () => {
    if (!handle) return
    void navigator.clipboard
      ?.writeText(`${window.location.origin}${profilePath(handle)}`)
      .then(() => toast.success(t('monetization.overview.copied')))
      .catch(() => undefined)
  }

  if (s.total === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center" data-testid="subscribers-empty">
        <span className="grid size-14 place-items-center rounded-xl border bg-card text-muted-foreground">
          <UsersIcon className="size-7" aria-hidden />
        </span>
        <p className="font-heading text-headline-sm">{t('monetization.overview.emptyTitle')}</p>
        <p className="max-w-sm text-body-md text-muted-foreground">{t('monetization.overview.emptyBody')}</p>
        {handle && (
          <Button variant="secondary" onClick={copy}>
            <LinkIcon />
            {t('monetization.overview.copyLink')}
          </Button>
        )}
      </div>
    )
  }

  const rows: [TierLevel, number][] = [
    [1, s.tier1],
    [2, s.tier2],
    [3, s.tier3],
  ]

  return (
    <div className="flex flex-col gap-3" data-testid="subscribers">
      <p className="font-heading text-lg font-bold tabular-nums" data-testid="subscribers-total">
        {t('monetization.overview.subscriberCount', { count: s.total })}
      </p>
      <ul className="flex flex-col gap-3">
        {rows.map(([level, n]) => (
          <li key={level} className="grid grid-cols-[88px_40px_1fr] items-center gap-3 text-body-md">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <TierBadge tier={level} />
              Tier {level}
            </span>
            <span className="text-right font-semibold text-foreground tabular-nums" data-testid={`subscribers-tier${level}`}>
              {n}
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-accent" aria-hidden>
              <span className="block h-full rounded-full bg-primary" style={{ width: `${s.total ? (n / s.total) * 100 : 0}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Tab Tổng quan (33): available balance, four money tiles for the period, the fee formula, subscribers per tier. */
export function OverviewTab({ range, onWithdraw, handle }: { range: SummaryRange; onWithdraw: () => void; handle: string | null }) {
  const { t } = useTranslation(['studio', 'common'])
  const q = useMonetizationSummary(range)
  const s = q.data
  const loading = !s && !q.isError
  const percent = feePercent(s?.feeBps ?? 500)
  const days = range === '7d' ? 7 : 28
  const negative = s ? s.balance.amount < 0 || s.available.amount < 0 : false
  const pending = s ? s.pendingPayout.amount > 0 : false
  const canWithdraw = Boolean(s && !negative && s.available.amount >= s.payoutMin.amount)

  if (q.isError && !s) return <InlineError label={t('monetization.overview.failed')} onRetry={() => void q.refetch()} />

  return (
    <div className="flex flex-col gap-5" data-testid="monetization-overview">
      {negative && (
        <div className="flex items-start gap-3 rounded-lg bg-warning/15 px-4 py-3" role="status">
          <TriangleAlertIcon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <p className="text-body-md text-foreground">{t('monetization.overview.negative')}</p>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-xl border bg-surface p-6" data-testid="balance-card">
          <span className="flex items-center justify-between gap-3">
            <span className="text-body-md text-muted-foreground">{t('monetization.overview.available')}</span>
            <span className="grid size-10 place-items-center rounded-full bg-primary/12 text-primary" aria-hidden>
              <WalletIcon className="size-5" />
            </span>
          </span>
          {loading ? (
            <Skeleton className="h-10 w-40" />
          ) : (
            <CountUp value={s?.available.amount ?? 0} format={formatVnd} className={cn('font-heading text-[40px] leading-12 font-bold whitespace-nowrap', negative ? 'text-destructive-text' : 'text-foreground')} />
          )}
          {s && (
            <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              <span className="tabular-nums">{t('monetization.overview.balanceLine', { balance: formatVnd(s.balance.amount), pending: formatVnd(s.pendingPayout.amount) })}</span>
              {pending && <span className="rounded-sm bg-warning/15 px-1.5 py-0.5 text-label-sm font-semibold text-warning">{t('monetization.overview.pendingBadge')}</span>}
            </span>
          )}
          <span className="flex flex-wrap items-center gap-3 pt-3">
            <Button onClick={onWithdraw} disabled={!canWithdraw} data-testid="overview-withdraw">
              <WalletIcon />
              {t('monetization.overview.withdraw')}
            </Button>
            {s && <span className="text-label-sm font-normal text-muted-foreground">{t('monetization.overview.minHint', { amount: formatVnd(s.payoutMin.amount) })}</span>}
          </span>
        </section>
        <section className="flex flex-col gap-3.5 rounded-xl border bg-surface p-6" aria-labelledby="subs-title">
          <h2 id="subs-title" className="text-body-md text-muted-foreground">
            {t('monetization.overview.subscribers')}
          </h2>
          {s ? <SubscriberBlock summary={s} handle={handle} /> : <Skeleton className="h-28" />}
        </section>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <MoneyTile label={t('monetization.overview.net')} value={s?.net.amount ?? 0} note={t('monetization.range.last', { count: days })} loading={loading} testId="tile-net" />
        <MoneyTile label={t('monetization.overview.gross')} value={s?.gross.amount ?? 0} note={t('monetization.overview.grossNote', { count: days })} loading={loading} testId="tile-gross" />
        <MoneyTile label={t('monetization.overview.gifts')} value={s?.gifts.amount ?? 0} note={t('monetization.range.last', { count: days })} loading={loading} testId="tile-gifts" />
        <MoneyTile label={t('monetization.overview.fee', { percent })} value={s?.platformFee.amount ?? 0} note={t('monetization.range.last', { count: days })} loading={loading} testId="tile-fee" />
        <MoneyTile label={t('monetization.overview.today')} value={s?.todayNet.amount ?? 0} note={t('monetization.overview.todayNote', { percent })} loading={loading} testId="tile-today" />
      </div>
      {s && (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground tabular-nums" data-testid="fee-formula">
          <CalculatorIcon className="size-4 shrink-0" aria-hidden />
          {t('monetization.overview.formula', { gross: formatVnd(s.gross.amount), percent, fee: formatVnd(s.platformFee.amount), net: formatVnd(s.net.amount) })}
        </p>
      )}
    </div>
  )
}
