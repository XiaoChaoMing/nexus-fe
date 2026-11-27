import { Fragment, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Link } from 'react-router'
import { ChevronDownIcon, ReceiptTextIcon, TriangleAlertIcon, WalletIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { billingApi } from '@/features/billing/api/billing-api'
import { CopyInvoiceButton, OrderStatusBadge, TierBadge, Vnd } from '@/features/billing/components/parts'
import { methodChoice } from '@/features/billing/lib/state'
import { invalidateAccountBilling, usePayments, useUserId } from '@/features/billing/hooks/use-billing'
import { failureReasonOf } from '@/features/billing/lib/state'
import type { Order } from '@/features/billing/types'
import { ChannelAvatar } from '@/features/channels/components/channel-avatar'
import { EmptyPanel, ErrorPanel } from '@/features/discover/components/list-states'
import { errorCode } from '@/lib/api-error'
import { formatDate, formatDayTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const time = (iso: string) => formatDate(iso, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })

/** The expanded part of a row: when it was created / paid and why it failed (reasons of frame 30). */
function Details({ order, onCancel }: { order: Order; onCancel: (o: Order) => void }) {
  const { t } = useTranslation('billing')
  const failed = order.status === 'CANCELLED' || order.status === 'FAILED' || order.status === 'EXPIRED'
  const reason = failed ? failureReasonOf(order.status, order.failureReason) : null

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-body-sm text-muted-foreground" data-testid="payment-details">
      <span>{order.paidAt ? t('payments.createdPaid', { created: time(order.createdAt), paid: time(order.paidAt) }) : t('payments.created', { created: time(order.createdAt) })}</span>
      {reason && <span className="text-foreground">{t(`result.reasons.${reason}`)}</span>}
      {order.status === 'VOIDED' && <span className="text-foreground">{t(order.orderType === 'TOPUP' ? 'payments.voidedTopup' : 'payments.voided')}</span>}
      {order.status === 'PAID' && order.needsReview && <span className="text-foreground">{t('payments.review')}</span>}
      {order.status === 'PENDING' && (
        <>
          <span>{t('payments.pendingHint', { time: formatDayTime(order.expiresAt) })}</span>
          <Button variant="ghost" size="sm" onClick={() => onCancel(order)} data-testid="payment-cancel">
            {t('payments.cancel')}
          </Button>
        </>
      )}
    </div>
  )
}

function planLabel(t: ReturnType<typeof useTranslation<'billing'>>['t'], o: Order) {
  if (!o.tier) return t('payments.planTopup')

  return o.kind === 'RENEW' ? t('payments.planRenew', { tier: o.tier.level }) : t('payments.planNew', { tier: o.tier.level })
}

/** The channel of a subscription order, or "Ví của bạn" (a link to `/wallet`) for a top-up. */
function OrderTarget({ order, strong = false, link = true }: { order: Order; strong?: boolean; link?: boolean }) {
  const { t } = useTranslation('billing')
  const name = cn('truncate text-foreground', strong ? 'text-body-md font-semibold' : 'font-medium')
  if (!order.channel) {
    const body = (
      <>
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/12 text-primary" aria-hidden>
          <WalletIcon className="size-3.5" />
        </span>
        <span className={name}>{t('payments.wallet')}</span>
      </>
    )

    // The mobile card is a button already: no link inside it (its details carry one).
    return link ? (
      <Link to="/wallet" onClick={(e) => e.stopPropagation()} className="flex min-w-0 items-center gap-2 hover:underline" data-testid="payment-wallet-link">
        {body}
      </Link>
    ) : (
      <span className="flex min-w-0 items-center gap-2">{body}</span>
    )
  }

  return (
    <span className="flex min-w-0 items-center gap-2">
      <ChannelAvatar channel={order.channel} size="sm" className="size-6 shrink-0" />
      <span className={name}>{order.channel.displayName || order.channel.handle}</span>
    </span>
  )
}

/**
 * `/settings/payments` (32): every subscription order, newest first; a row opens in place with its times and
 * reason; a pending one can be cancelled (it is still confirmed if the money arrives).
 */
export function PaymentsSettingsPage() {
  const { t } = useTranslation(['billing', 'common'])
  const qc = useQueryClient()
  const userId = useUserId()
  const list = usePayments()
  const [open, setOpen] = useState<string | null>(null)
  const [asking, setAsking] = useState<Order | null>(null)
  const items = list.data?.pages.flatMap((p) => p.items) ?? []

  const cancel = useMutation({
    mutationFn: (o: Order) => billingApi.cancelOrder(o.id),
    onSuccess: () => toast.success(t('payments.cancelled')),
    onError: (err) => (errorCode(err) === 'INVALID_STATE' ? toast.info(t('payments.changed')) : toast.error(t('subs.failed'))),
    onSettled: () => {
      setAsking(null)
      if (userId) invalidateAccountBilling(qc, userId)
    },
  })

  const toggle = (id: string) => setOpen((o) => (o === id ? null : id))

  return (
    <div className="flex flex-col gap-5" data-testid="settings-payments">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-headline-md">{t('payments.title')}</h2>
        <p className="text-body-md text-muted-foreground">{t('payments.subtitle')}</p>
      </div>
      {list.isPending ? (
        <div className="flex flex-col gap-2" aria-busy>
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 rounded-lg" />
          ))}
        </div>
      ) : list.isError && items.length === 0 ? (
        <ErrorPanel icon={TriangleAlertIcon} title={t('payments.loadFailed')} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyPanel icon={ReceiptTextIcon} title={t('payments.empty')} testId="payments-empty" />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-panel border bg-surface md:block">
            <table className="w-full text-left text-body-sm">
              <caption className="sr-only">{t('payments.caption')}</caption>
              <thead className="text-label-sm text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('payments.cols.time')}</th>
                  <th scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('payments.cols.channel')}</th>
                  <th scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('payments.cols.plan')}</th>
                  <th scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('payments.cols.method')}</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">{t('payments.cols.amount')}</th>
                  <th scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('payments.cols.status')}</th>
                  <th scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('payments.cols.invoice')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((o) => (
                  <Fragment key={o.id}>
                    <tr className={cn('h-14 cursor-pointer border-b hover:bg-accent', open === o.id && 'bg-accent')} onClick={() => toggle(o.id)} data-testid="payment-row" data-invoice={o.invoiceNumber}>
                      <td className="px-2.5 whitespace-nowrap text-muted-foreground tabular-nums">
                        <button
                          type="button"
                          aria-expanded={open === o.id}
                          aria-label={t('payments.details', { invoice: o.invoiceNumber })}
                          onClick={(e) => {
                            e.stopPropagation()
                            toggle(o.id)
                          }}
                          className="inline-flex items-center gap-1 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <ChevronDownIcon className={cn('size-3.5 shrink-0 transition-transform', open === o.id && 'rotate-180')} aria-hidden />
                          {formatDayTime(o.createdAt)}
                        </button>
                      </td>
                      <td className="max-w-40 px-2.5">
                        <OrderTarget order={o} />
                      </td>
                      <td className="px-2.5 whitespace-nowrap text-foreground">
                        <span className="flex items-center gap-1.5">
                          {o.tier && <TierBadge tier={o.tier.level} />}
                          {planLabel(t, o)}
                        </span>
                      </td>
                      <td className="px-2.5 whitespace-nowrap text-muted-foreground">{t(`method.table.${methodChoice(o.paymentMethod)}`)}</td>
                      <td className="px-2.5 text-right font-semibold text-foreground">
                        <Vnd value={o.amount.amount} />
                      </td>
                      <td className="px-2.5">
                        <OrderStatusBadge status={o.status} />
                      </td>
                      <td className="px-2.5" onClick={(e) => e.stopPropagation()}>
                        <span className="flex items-center gap-1.5">
                          <span className="font-mono text-[12.5px] text-foreground">{o.invoiceNumber}</span>
                          <CopyInvoiceButton invoice={o.invoiceNumber} />
                        </span>
                      </td>
                    </tr>
                    {open === o.id && (
                      <tr className="border-b bg-background/40">
                        <td colSpan={7} className="px-4 py-3">
                          <Details order={o} onCancel={setAsking} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {items.map((o) => (
              <li key={o.id} className="rounded-lg border bg-surface" data-testid="payment-card" data-invoice={o.invoiceNumber}>
                <button type="button" className="flex w-full flex-col gap-2 p-3 text-left" aria-expanded={open === o.id} onClick={() => toggle(o.id)}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <OrderTarget order={o} strong link={false} />
                      <span className="pl-8 text-body-sm text-muted-foreground">{planLabel(t, o)}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Vnd value={o.amount.amount} className="text-body-md font-semibold text-foreground" />
                      <OrderStatusBadge status={o.status} />
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-3 text-body-sm text-muted-foreground">
                    <span className="tabular-nums">{formatDayTime(o.createdAt)}</span>
                    <span className="font-mono text-[12.5px]">{o.invoiceNumber}</span>
                  </span>
                </button>
                {open === o.id && (
                  <div className="flex flex-col gap-2 border-t px-3 py-3">
                    <Details order={o} onCancel={setAsking} />
                    {!o.channel && (
                      <Link to="/wallet" className="text-body-sm font-semibold text-primary hover:underline" data-testid="payment-wallet-link">
                        {t('payments.openWallet')}
                      </Link>
                    )}
                    <span className="flex items-center gap-2 text-body-sm text-muted-foreground">
                      {t(`method.table.${methodChoice(o.paymentMethod)}`)}
                      <CopyInvoiceButton invoice={o.invoiceNumber} />
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="flex justify-center">
            {list.hasNextPage ? (
              <Button variant="ghost" onClick={() => void list.fetchNextPage()} loading={list.isFetchingNextPage}>
                {t('payments.loadMore')}
              </Button>
            ) : (
              <span className="text-body-sm text-subtle-foreground">{t('payments.all')}</span>
            )}
          </div>
        </>
      )}
      <ConfirmDialog
        open={asking !== null}
        title={t('payments.cancelTitle')}
        confirmLabel={t('payments.cancelConfirm')}
        cancelLabel={t('payments.cancelKeep')}
        loading={cancel.isPending}
        onConfirm={() => asking && cancel.mutate(asking)}
        onClose={() => setAsking(null)}
      >
        {t('payments.cancelBody')}
      </ConfirmDialog>
    </div>
  )
}
