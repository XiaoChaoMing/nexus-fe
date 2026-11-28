import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { PlusIcon, ReceiptTextIcon, TriangleAlertIcon, WalletIcon } from 'lucide-react'
import { CountUp } from '@/components/motion/count-up'
import { staggerStyle } from '@/components/motion/tween'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { GiftItemIcon } from '@/features/billing/components/gift-icon'
import { NoteInline } from '@/features/billing/components/parts'
import { TopupDialog } from '@/features/billing/components/topup-dialog'
import { useWallet, useWalletEntries } from '@/features/billing/hooks/use-billing'
import type { WalletEntry } from '@/features/billing/types'
import { profilePath } from '@/features/channels/lib/handle'
import { EmptyPanel, ErrorPanel } from '@/features/discover/components/list-states'
import { formatDayTime, formatSignedVnd, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

/** `index` is the row's place in its page, so each loaded page staggers in from its first row. */
function EntryRow({ e, index }: { e: WalletEntry; index: number }) {
  const { t } = useTranslation('billing')
  const signed = e.direction === 'CREDIT' ? e.amount.amount : -e.amount.amount
  const gift = e.gift

  return (
    <li className="motion-reveal flex items-center gap-3 border-b px-4 py-3 last:border-0" style={staggerStyle(index)} data-testid="wallet-entry" data-kind={e.kind}>
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', gift ? 'bg-primary/12 text-primary' : 'bg-cyan/15 text-cyan-soft')} aria-hidden>
        {gift ? <GiftItemIcon icon={gift.item.icon} /> : <WalletIcon className="size-5" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body-md font-medium text-foreground">
          {gift ? (
            <>
              {t('wallet.giftLine', { quantity: gift.quantity, item: gift.item.name })}{' '}
              <Link to={profilePath(gift.channel.handle)} className="font-semibold hover:underline">
                {gift.channel.displayName || gift.channel.handle}
              </Link>
            </>
          ) : (
            t(`wallet.kinds.${e.kind}`)
          )}
        </span>
        <span className="truncate text-body-sm text-muted-foreground tabular-nums">
          {formatDayTime(e.createdAt)}
          {e.invoiceNumber && <span className="font-mono"> · {e.invoiceNumber}</span>}
        </span>
      </span>
      <span className={cn('shrink-0 font-semibold whitespace-nowrap tabular-nums', signed >= 0 ? 'text-success' : 'text-destructive-text')}>{formatSignedVnd(signed)}</span>
    </li>
  )
}

/** `/wallet` (TSD donate §7.1): balance, top-up, and the append-only entries, newest first. `?topup=1` opens the top-up. */
export function WalletPage() {
  const { t } = useTranslation('billing')
  const [params, setParams] = useSearchParams()
  const [topup, setTopup] = useState(params.get('topup') === '1')
  const wallet = useWallet()
  const list = useWalletEntries()
  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  const balance = wallet.data?.amount ?? 0
  const closeTopup = () => {
    setTopup(false)
    if (params.has('topup')) setParams({}, { replace: true })
  }

  return (
    <div className="mx-auto flex w-full max-w-200 flex-col gap-5 px-4 py-6 md:py-8" data-testid="wallet-page">
      <h1 className="font-heading text-headline-md">{t('wallet.title')}</h1>
      <section className="flex flex-col gap-3 rounded-xl border bg-surface p-6">
        <span className="flex items-center justify-between gap-3">
          <span className="text-body-md text-muted-foreground">{t('wallet.balance')}</span>
          <span className="grid size-10 place-items-center rounded-full bg-primary/12 text-primary" aria-hidden>
            <WalletIcon className="size-5" />
          </span>
        </span>
        {wallet.isPending ? (
          <Skeleton className="h-12 w-48" />
        ) : (
          <span data-testid="wallet-balance">
            <CountUp value={balance} format={formatVnd} className={cn('font-heading text-[40px] leading-12 font-bold whitespace-nowrap', balance < 0 ? 'text-destructive-text' : 'text-foreground')} />
          </span>
        )}
        {balance < 0 && <NoteInline warning>{t('wallet.negative')}</NoteInline>}
        <span className="flex flex-wrap items-center gap-3 pt-2">
          <Button onClick={() => setTopup(true)} data-testid="wallet-topup">
            <PlusIcon />
            {t('wallet.topup')}
          </Button>
          <span className="text-label-sm font-normal text-muted-foreground">{t('wallet.hint')}</span>
        </span>
      </section>
      <h2 className="font-heading text-headline-sm">{t('wallet.history')}</h2>
      {list.isPending ? (
        <div className="flex flex-col gap-2" aria-busy>
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 rounded-lg" />
          ))}
        </div>
      ) : list.isError && items.length === 0 ? (
        <ErrorPanel icon={TriangleAlertIcon} title={t('wallet.loadFailed')} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyPanel icon={ReceiptTextIcon} title={t('wallet.empty')} testId="wallet-empty" />
      ) : (
        <>
          <ul className="rounded-panel border bg-surface">
            {list.data?.pages.flatMap((p) => p.items.map((e, i) => <EntryRow key={e.id} e={e} index={i} />))}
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
      <TopupDialog open={topup} onClose={closeTopup} />
    </div>
  )
}
