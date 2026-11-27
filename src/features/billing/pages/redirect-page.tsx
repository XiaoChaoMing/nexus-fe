import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { ExternalLinkIcon, RotateCwIcon, TriangleAlertIcon } from 'lucide-react'
import { Logo } from '@/app/shell/top-bar'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { billingApi } from '@/features/billing/api/billing-api'
import { SummaryRow, TierBadge, Vnd } from '@/features/billing/components/parts'
import { createKeyRing } from '@/features/billing/lib/idempotency'
import { readCheckout, storeCheckout, submitCheckout } from '@/features/billing/lib/checkout-form'
import type { CreatedOrder, Order } from '@/features/billing/types'
import { profilePath } from '@/features/channels/lib/handle'

/** After this long without leaving, the page offers a button (pop-up blockers, slow devices). */
const FALLBACK_MS = 3000

type State = { kind: 'loading' } | { kind: 'ready'; created: CreatedOrder & { resumed: boolean } } | { kind: 'failed'; back: string }

/** Where "Quay lại" goes: the wallet for a top-up, the channel for a subscription. */
function backPath(order: Order): string {
  if (order.orderType === 'TOPUP') return '/wallet'

  return order.channel ? profilePath(order.channel.handle) : '/'
}

/**
 * `/checkout/redirect?orderId=` (29 · Chuyển sang SePay): posts the signed form, fields in the server's order, as soon
 * as the page shows. The form comes from this tab's session storage; without it (reload, other tab) the pending
 * order is asked again, which re-signs the same invoice (AF-H02).
 */
export function CheckoutRedirectPage() {
  const { t } = useTranslation('billing')
  const [params] = useSearchParams()
  const orderId = params.get('orderId') ?? ''
  const [state, setState] = useState<State>(() => {
    const stored = orderId ? readCheckout(orderId) : null

    return stored ? { kind: 'ready', created: stored } : { kind: 'loading' }
  })
  const [fallback, setFallback] = useState(false)
  const sent = useRef(false)
  const rebuilding = useRef(false)

  const rebuild = () => {
    if (rebuilding.current) return
    rebuilding.current = true
    setState({ kind: 'loading' })
    billingApi
      .order(orderId)
      .then(async (view) => {
        const o = view.order
        if (o.status !== 'PENDING') throw new Error('not pending')
        const method = o.paymentMethod ?? 'ON_SEPAY'
        const paymentMethod = o.paymentMethod ?? undefined
        // Asking again with the same body returns the pending order re-signed (AF-H02; a top-up of the same amount too).
        const created =
          o.orderType === 'TOPUP'
            ? await billingApi.createTopup(o.amount.amount, method, createKeyRing().keyFor({ amount: o.amount.amount, paymentMethod }))
            : o.tier
              ? await billingApi.createOrder(o.tier.id, method, createKeyRing().keyFor({ tierId: o.tier.id, paymentMethod }))
              : null
        if (!created) throw new Error('no tier')
        storeCheckout(created)
        sent.current = false
        setState({ kind: 'ready', created })
      })
      .catch(() => setState({ kind: 'failed', back: '/' }))
      .finally(() => {
        rebuilding.current = false
      })
  }

  useEffect(() => {
    if (state.kind === 'loading' && orderId) rebuild()
    if (!orderId) setState({ kind: 'failed', back: '/' })
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = () => {
    if (state.kind !== 'ready') return
    sent.current = true
    const ok = submitCheckout(state.created.checkout, { dev: import.meta.env.DEV, doc: document })
    if (!ok) setState({ kind: 'failed', back: backPath(state.created.order) })
  }

  useEffect(() => {
    if (state.kind !== 'ready' || sent.current) return
    // After the first paint, so "Đang chuyển…" is seen and the summary is read out (once, StrictMode included).
    let delay = 0
    const raf = window.requestAnimationFrame(() => {
      delay = window.setTimeout(() => !sent.current && submit(), 50)
    })
    const timer = window.setTimeout(() => setFallback(true), FALLBACK_MS)

    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(delay)
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const order = state.kind === 'ready' ? state.created.order : null

  return (
    <main className="flex min-h-dvh flex-col items-center gap-12 bg-background px-4 py-8 md:gap-30 md:py-12" data-testid="checkout-redirect">
      <Logo />
      {state.kind === 'failed' ? (
        <section className="flex w-full max-w-120 flex-col items-center gap-4 rounded-xl border bg-surface p-8 text-center" role="alert">
          <span className="grid size-16 place-items-center rounded-full bg-warning/15">
            <TriangleAlertIcon className="size-8 text-warning" aria-hidden />
          </span>
          <h1 className="font-heading text-headline-sm">{t('redirect.failedTitle')}</h1>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={rebuild} disabled={!orderId}>
              <RotateCwIcon />
              {t('redirect.retry')}
            </Button>
            <Button asChild variant="secondary">
              <Link to={state.back}>{t('redirect.back')}</Link>
            </Button>
          </div>
        </section>
      ) : (
        <section className="flex w-full max-w-120 flex-col items-center gap-4 rounded-xl border bg-surface p-8 text-center" role="status" aria-live="polite">
          <Spinner className="size-9 text-primary" />
          <h1 className="font-heading text-headline-sm">{t('redirect.title')}</h1>
          <p className="text-body-md text-muted-foreground">{t('redirect.keepOpen')}</p>
          {state.kind === 'ready' && state.created.resumed && (
            <p className="w-full rounded-lg bg-cyan/15 px-3 py-2 text-left text-body-sm text-foreground">
              {state.created.order.tier ? t('redirect.resumed', { tier: state.created.order.tier.level }) : t('redirect.resumedTopup')}
            </p>
          )}
          {order && (
            <div className="flex w-full flex-col gap-2.5 rounded-panel bg-surface p-4 text-left outline-1 outline-border">
              <SummaryRow label={t('summary.plan')}>
                {order.channel && order.tier ? (
                  <>
                    {t('summary.planValue', { channel: order.channel.displayName || order.channel.handle, tier: order.tier.level })}
                    <TierBadge tier={order.tier.level} />
                  </>
                ) : (
                  t('summary.planTopup')
                )}
              </SummaryRow>
              <SummaryRow label={t('summary.amount')}>
                <Vnd value={order.amount.amount} />
              </SummaryRow>
              <SummaryRow label={t('summary.invoice')}>
                <span className="font-mono" data-testid="redirect-invoice">
                  {order.invoiceNumber}
                </span>
              </SummaryRow>
            </div>
          )}
          {fallback && state.kind === 'ready' && (
            <div className="flex flex-col items-center gap-2 pt-1">
              <Button onClick={submit}>
                <ExternalLinkIcon />
                {t('redirect.fallback')}
              </Button>
              <p className="text-body-sm text-muted-foreground">{t('redirect.fallbackHint')}</p>
            </div>
          )}
        </section>
      )}
    </main>
  )
}
