import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Trans, useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { CircleAlertIcon, ClockIcon, CopyIcon, HeadsetIcon, InfoIcon, SearchXIcon, TriangleAlertIcon } from 'lucide-react'
import { CountUp } from '@/components/motion/count-up'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/features/auth/stores/auth-store'
import { Spinner } from '@/components/ui/spinner'
import { billingApi } from '@/features/billing/api/billing-api'
import { CopyInvoiceButton, SummaryRow, TierBadge } from '@/features/billing/components/parts'
import { methodChoice } from '@/features/billing/lib/state'
import { useCopyInvoice } from '@/features/billing/hooks/use-copy-invoice'
import { billingKeys, invalidateAccountBilling, useUserId } from '@/features/billing/hooks/use-billing'
import { useOpenSubscribe } from '@/features/billing/hooks/use-open-subscribe'
import { RESULT_POLL_MS, RESULT_WAIT_MS, resultView, type ResultView } from '@/features/billing/lib/state'
import type { Order, OrderView, Sub, TierLevel } from '@/features/billing/types'
import { profilePath } from '@/features/channels/lib/handle'
import { useEmotes } from '@/features/chat/hooks/use-emotes'
import { useNow } from '@/hooks/use-now'
import { errorCode } from '@/lib/api-error'
import { formatDay, formatDuration, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

const OUTCOMES = { success: 'SUCCESS', error: 'ERROR', cancel: 'CANCEL' } as const

type Tone = 'pending' | 'success' | 'wait' | 'danger' | 'warning'

const RING: Record<Tone, string> = {
  pending: 'bg-primary/12 text-primary',
  success: 'bg-success/15 text-success',
  wait: 'bg-cyan/15 text-cyan',
  danger: 'bg-destructive/15 text-destructive-text',
  warning: 'bg-warning/15 text-warning',
}

/** Success mark: lucide's circle-check whose tick draws itself once (motion-draw). */
function DrawnCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" pathLength={1} className="motion-draw" />
    </svg>
  )
}

/** Result/Panel: 96 px ring with a 56 px icon, title, text, content, actions (role="status", polite). */
function Panel({ tone, icon, title, children, actions, testState }: { tone: Tone; icon: ReactNode; title: string; children?: ReactNode; actions?: ReactNode | ReactNode[]; testState: string }) {
  return (
    <section
      className="motion-presence flex w-full max-w-140 flex-col items-center gap-4 rounded-xl border bg-surface px-5 pt-8 pb-7 text-center md:px-8"
      role="status"
      aria-live="polite"
      data-testid="checkout-result"
      data-state={testState}
    >
      <span className={cn('grid size-24 place-items-center rounded-full [&>svg]:size-14', RING[tone])} aria-hidden>
        {icon}
      </span>
      <h1 className="font-heading text-[20px] leading-7 font-semibold text-foreground">{title}</h1>
      {children}
      {actions && (
        <div className="flex w-full flex-wrap justify-center gap-3 pt-1 max-md:flex-col">
          {Array.isArray(actions) ? actions.map((a, i) => <Fragment key={i}>{a}</Fragment>) : actions}
        </div>
      )}
    </section>
  )
}

function InvoiceLine({ invoice }: { invoice: string }) {
  const { t } = useTranslation('billing')

  return (
    <p className="flex items-center justify-center gap-2 text-body-sm text-muted-foreground" data-testid="result-invoice">
      <Trans t={t} i18nKey="result.invoiceLine" values={{ invoice }} components={{ code: <span className="font-mono text-foreground" /> }} />
      <CopyInvoiceButton invoice={invoice} />
    </p>
  )
}

function Unlocked({ channelId, tier }: { channelId: string; tier: TierLevel }) {
  const { t } = useTranslation('billing')
  const { emotes } = useEmotes(channelId)
  const mine = emotes.filter((e) => e.channelId === channelId && e.tierRequired !== null && e.tierRequired <= tier).slice(0, 6)

  return (
    <div className="flex w-full flex-col gap-2.5 rounded-lg bg-primary/6 p-3.5 text-left outline-1 outline-primary/12">
      <span className="text-body-md font-semibold text-foreground">{t('result.unlockedTitle')}</span>
      <span className="flex flex-wrap items-center gap-2.5">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
          <TierBadge tier={tier} />
          {t('button.subscribed', { tier })}
        </span>
        {mine.length > 0 && <span className="h-5 w-px bg-border" aria-hidden />}
        {mine.map((e) => (
          <img key={e.id} src={e.imageUrl} alt={e.code} title={e.code} className="size-7 rounded-sm" />
        ))}
      </span>
    </div>
  )
}

function Summary({ order, sub }: { order: Order; sub: Sub | null }) {
  const { t } = useTranslation('billing')
  const until = sub?.currentPeriodEnd ?? null

  return (
    <div className="flex w-full flex-col gap-2.5 rounded-panel bg-surface p-4 text-left outline-1 outline-border">
      <SummaryRow label={t('summary.plan')}>
        {order.channel && order.tier ? (
          <>
            <TierBadge tier={order.tier.level} />
            {t('summary.planValue', { channel: order.channel.displayName || order.channel.handle, tier: order.tier.level })}
          </>
        ) : (
          t('summary.planTopup')
        )}
      </SummaryRow>
      {until && <SummaryRow label={t('summary.validity')}>{t('summary.until', { date: formatDay(until) })}</SummaryRow>}
      <SummaryRow label={t('summary.method')}>{t(`method.short.${methodChoice(order.paymentMethod)}`)}</SummaryRow>
      <SummaryRow label={t('summary.invoice')}>
        <span className="font-mono" data-testid="result-invoice">
          {order.invoiceNumber}
        </span>
        <CopyInvoiceButton invoice={order.invoiceNumber} />
      </SummaryRow>
      <span className="h-px bg-border" aria-hidden />
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-md font-semibold text-foreground">{t('summary.paid')}</span>
        {/* The panel is a live region: screen readers get the final amount, not the frames of the count-up. */}
        <span className="sr-only">{formatVnd(order.amount.amount)}</span>
        <CountUp value={order.amount.amount} from={0} format={formatVnd} aria-hidden className="text-[20px] font-semibold whitespace-nowrap text-foreground" />
      </div>
    </div>
  )
}

function ResultBody({ view, data, elapsedMs }: { view: ResultView; data: OrderView | undefined; elapsedMs: number }) {
  const { t } = useTranslation(['billing', 'common'])
  const openSubscribe = useOpenSubscribe()
  const copy = useCopyInvoice()
  // The receipt only goes to a verified address (NE-Q4).
  const verified = useAuthStore((s) => s.user?.emailVerified === true)
  const order = data?.order ?? null
  const sub = data?.subscription ?? null
  const channel = order?.channel
  const topup = order?.orderType === 'TOPUP'
  // "Về kênh" for a subscription, "Về ví" for a top-up.
  const toChannel = (primary: boolean) =>
    topup ? (
      <Button asChild variant={primary ? 'default' : 'secondary'}>
        <Link to="/wallet">{t('result.toWallet')}</Link>
      </Button>
    ) : channel ? (
      <Button asChild variant={primary ? 'default' : 'secondary'}>
        <Link to={profilePath(channel.handle)}>{t('result.toChannel')}</Link>
      </Button>
    ) : null
  const history = (
    <Button asChild variant="secondary">
      <Link to="/settings/payments">{t('result.history')}</Link>
    </Button>
  )
  const retry = topup ? (
    <Button asChild data-testid="result-retry">
      <Link to="/wallet?topup=1">{t('result.retry')}</Link>
    </Button>
  ) : order?.channel ? (
    <Button onClick={() => order.channel && openSubscribe(order.channel, { step: 'method', tier: order.tier?.level, signedIn: true })} data-testid="result-retry">
      {t('result.retry')}
    </Button>
  ) : null

  switch (view.kind) {
    case 'confirming':
      return (
        <Panel tone="pending" icon={<Spinner className="size-14" />} title={t('result.confirmingTitle')} testState="confirming">
          <p className="text-body-md text-muted-foreground">{t('result.confirmingBody')}</p>
          <span className="font-heading text-headline-sm text-foreground tabular-nums" aria-label={t('result.elapsed', { time: formatDuration(elapsedMs / 1000) })}>
            {formatDuration(elapsedMs / 1000)}
          </span>
          {order && <InvoiceLine invoice={order.invoiceNumber} />}
        </Panel>
      )
    case 'longWait':
      return (
        <Panel tone="wait" icon={<ClockIcon />} title={t('result.longWaitTitle')} testState="longWait" actions={[toChannel(true), history]}>
          <p className="text-body-md text-muted-foreground">{t('result.longWaitBody')}</p>
          {order && <InvoiceLine invoice={order.invoiceNumber} />}
        </Panel>
      )
    case 'success':
      if (!order) return null
      if (topup) {
        return (
          <Panel tone="success" icon={<DrawnCheck />} title={t('result.topupTitle')} testState="success" actions={toChannel(true)}>
            <p className="text-body-md text-muted-foreground">
              <Trans t={t} i18nKey="result.topupBody" values={{ amount: formatVnd(order.amount.amount) }} components={{ b: <strong className="font-semibold text-foreground" /> }} />
            </p>
            <Summary order={order} sub={null} />
            {verified && <p className="text-body-sm text-muted-foreground">{t('result.receipt')}</p>}
          </Panel>
        )
      }

      return (
        <Panel
          tone="success"
          icon={<DrawnCheck />}
          title={view.renew ? t('result.renewTitle') : t('result.successTitle')}
          testState="success"
          actions={[
            toChannel(true),
            <Button key="manage" asChild variant="secondary">
              <Link to="/settings/subscriptions">{t('result.manage')}</Link>
            </Button>,
          ]}
        >
          <p className="text-body-md text-muted-foreground">
            {view.renew ? (
              <Trans
                t={t}
                i18nKey="result.renewBody"
                values={{ tier: order.tier?.level, channel: order.channel?.displayName, date: sub ? formatDay(sub.currentPeriodEnd) : '' }}
                components={{ b: <strong className="font-semibold text-foreground" /> }}
              />
            ) : (
              <Trans t={t} i18nKey="result.successBody" values={{ tier: order.tier?.level, channel: order.channel?.displayName }} components={{ b: <strong className="font-semibold text-foreground" /> }} />
            )}
          </p>
          <Summary order={order} sub={sub} />
          {!view.renew && order.channelId && order.tier && <Unlocked channelId={order.channelId} tier={order.tier.level} />}
          {verified && <p className="text-body-sm text-muted-foreground">{t('result.receipt')}</p>}
        </Panel>
      )
    case 'failed': {
      const hint = view.reason === 'DECLINED' || view.reason === 'PROVIDER_ERROR' || view.reason === 'UNKNOWN' ? t(`result.reasonHints.${view.reason}`) : null
      const danger = view.reason === 'DECLINED' || view.reason === 'PROVIDER_ERROR' || view.reason === 'UNKNOWN'

      return (
        <Panel
          tone={danger ? 'danger' : 'warning'}
          icon={danger ? <CircleAlertIcon /> : <InfoIcon />}
          title={t('result.failedTitle')}
          testState={`failed-${view.reason}`}
          actions={[retry, view.reason === 'UNKNOWN' ? history : toChannel(false)]}
        >
          <p className="text-body-md text-foreground" data-testid="result-reason">
            {t(`result.reasons.${view.reason}`)}
          </p>
          {hint && <p className="text-body-sm text-muted-foreground">{hint}</p>}
          {order && <InvoiceLine invoice={order.invoiceNumber} />}
        </Panel>
      )
    }
    case 'mismatch':
      return (
        <Panel
          tone="danger"
          icon={<CircleAlertIcon />}
          title={t('result.failedTitle')}
          testState="mismatch"
          actions={[
            order ? (
              <Button key="copy" onClick={() => copy(order.invoiceNumber)}>
                <CopyIcon />
                {t('summary.copy')}
              </Button>
            ) : null,
            toChannel(false),
          ]}
        >
          <p className="text-body-md text-foreground" data-testid="result-reason">
            {t('result.reasons.AMOUNT_MISMATCH')}
          </p>
          {order && (
            <span className="flex flex-col items-center gap-1 rounded-lg bg-background px-6 py-3">
              <span className="text-caption font-semibold tracking-wide text-subtle-foreground uppercase">{t('result.invoiceBig')}</span>
              <span className="font-mono text-headline-sm text-foreground">{order.invoiceNumber}</span>
            </span>
          )}
        </Panel>
      )
    case 'review':
      return (
        <Panel
          tone="warning"
          icon={<HeadsetIcon />}
          title={t('result.reviewTitle')}
          testState="review"
          actions={[
            order ? (
              <Button key="copy" onClick={() => copy(order.invoiceNumber)}>
                <CopyIcon />
                {t('summary.copy')}
              </Button>
            ) : null,
            toChannel(false),
          ]}
        >
          <p className="text-body-md text-muted-foreground">{t('result.reviewBody', { amount: formatVnd(order?.amount.amount ?? 0) })}</p>
          {order && <InvoiceLine invoice={order.invoiceNumber} />}
        </Panel>
      )
    case 'voided':
      return (
        <Panel tone="warning" icon={<TriangleAlertIcon />} title={t('result.voidedTitle')} testState="voided" actions={[toChannel(true), history]}>
          <p className="text-body-md text-muted-foreground">{t('result.voidedBody')}</p>
          {order && <InvoiceLine invoice={order.invoiceNumber} />}
        </Panel>
      )
    case 'notFound':
      return (
        <Panel
          tone="warning"
          icon={<SearchXIcon />}
          title={t('result.notFoundTitle')}
          testState="notFound"
          actions={
            <Button asChild>
              <Link to="/">{t('result.home')}</Link>
            </Button>
          }
        >
          <p className="text-body-md text-muted-foreground">{t('result.notFoundBody')}</p>
        </Panel>
      )
    case 'loadError':
      return <Panel tone="warning" icon={<TriangleAlertIcon />} title={t('result.loadErrorTitle')} testState="loadError" />
  }
}

/**
 * `/checkout/result?orderId=&r=` (30): always starts on "Đang xác nhận" — the `r` of the redirect is only passed to
 * `sync` as the outcome the browser saw; the state changes in place when billing says so (`payment_updated` over
 * `user:{id}`, or asking again every 3 s for 2 minutes).
 */
export function CheckoutResultPage() {
  const { t } = useTranslation('billing')
  const [params] = useSearchParams()
  const orderId = params.get('orderId') ?? ''
  const r = params.get('r')
  const outcome = r && r in OUTCOMES ? OUTCOMES[r as keyof typeof OUTCOMES] : null
  const userId = useUserId() ?? 'guest'
  const qc = useQueryClient()
  const startedAt = useRef(Date.now())
  const synced = useRef(false)
  const now = useNow(1000)
  const elapsedMs = Math.max(0, now - startedAt.current)
  const key = billingKeys.order(userId, orderId)

  const query = useQuery({
    queryKey: key,
    queryFn: () => billingApi.order(orderId),
    enabled: Boolean(orderId),
    retry: (count, err) => count < 2 && errorCode(err) !== 'NOT_FOUND',
    refetchInterval: (q) => (q.state.data?.order.status === 'PENDING' || !q.state.data) && Date.now() - startedAt.current < RESULT_WAIT_MS ? RESULT_POLL_MS : false,
  })

  // `sync` once: billing asks the gateway, so the page settles without waiting for the IPN (TSD S4).
  useEffect(() => {
    if (!orderId || !outcome || synced.current) return
    synced.current = true
    billingApi
      .syncOrder(orderId, outcome)
      .then((view) => {
        qc.setQueryData(key, view)
        if (view.order.status !== 'PENDING' && userId !== 'guest') invalidateAccountBilling(qc, userId)
      })
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, outcome])

  const status = query.data?.order.status
  useEffect(() => {
    if (status && status !== 'PENDING' && userId !== 'guest') invalidateAccountBilling(qc, userId)
  }, [status, qc, userId])

  const error = !orderId ? 'notFound' : query.data ? null : errorCode(query.error) === 'NOT_FOUND' ? 'notFound' : query.isError ? 'failed' : null
  const view = resultView({ order: query.data?.order ?? null, sub: query.data?.subscription ?? null, error, elapsedMs })

  return (
    <div className="flex w-full flex-col items-center gap-4 px-4 py-8 md:py-16">
      {/* Keyed by outcome: "Đang xác nhận" → result crossfades instead of swapping in place. */}
      <ResultBody key={view.kind} view={view} data={query.data} elapsedMs={elapsedMs} />
      {view.kind === 'loadError' && (
        <Button variant="secondary" onClick={() => void query.refetch()}>
          {t('result.retry')}
        </Button>
      )}
    </div>
  )
}
