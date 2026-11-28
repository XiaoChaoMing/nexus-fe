import { useTranslation } from 'react-i18next'
import { BookOpenIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { NoteInline } from '@/features/billing/components/parts'
import { ledgerLabel, signedAmount } from '@/features/billing/lib/payout'
import type { LedgerEntry } from '@/features/billing/types'
import { EmptyPanel, InlineError } from '@/features/discover/components/list-states'
import { useLedger } from '@/features/studio/monetization/use-monetization'
import { formatDayTime, formatSignedVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

function Amount({ e }: { e: LedgerEntry }) {
  const v = signedAmount(e)

  return <span className={cn('font-semibold whitespace-nowrap tabular-nums', v >= 0 ? 'text-success' : 'text-destructive-text')}>{formatSignedVnd(v)}</span>
}

function useLedgerRef(e: LedgerEntry) {
  const { t } = useTranslation('studio')
  if (e.source === 'PAYOUT') return e.payoutCode ? t('monetization.ledger.payoutRef', { code: e.payoutCode }) : '—'

  return e.invoiceNumber ?? '—'
}

function Row({ e }: { e: LedgerEntry }) {
  const { t } = useTranslation('studio')
  const ref = useLedgerRef(e)

  return (
    <tr className="h-13 border-b last:border-0" data-testid="ledger-row" data-kind={e.kind} data-direction={e.direction}>
      <td className="px-3 whitespace-nowrap text-muted-foreground tabular-nums">{formatDayTime(e.createdAt)}</td>
      <td className="px-3 text-foreground">{t(`monetization.ledger.kinds.${ledgerLabel(e)}`)}</td>
      <td className="px-3 text-right">
        <Amount e={e} />
      </td>
      <td className="px-3 font-mono text-[12.5px] text-muted-foreground">{ref}</td>
    </tr>
  )
}

function Card({ e }: { e: LedgerEntry }) {
  const { t } = useTranslation('studio')
  const ref = useLedgerRef(e)

  return (
    <li className="flex items-start justify-between gap-3 rounded-lg border bg-surface p-3" data-testid="ledger-card" data-kind={e.kind}>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body-md font-medium text-foreground">{t(`monetization.ledger.kinds.${ledgerLabel(e)}`)}</span>
        <span className="truncate font-mono text-[12px] text-muted-foreground">{ref}</span>
        <span className="text-body-sm text-subtle-foreground tabular-nums">{formatDayTime(e.createdAt)}</span>
      </span>
      <Amount e={e} />
    </li>
  )
}

/** Tab Sổ cái (33): the append-only ledger, newest first, signed and coloured amounts. */
export function LedgerTab() {
  const { t } = useTranslation('studio')
  const q = useLedger()
  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  if (q.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy>
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-12 rounded-lg" />
        ))}
      </div>
    )
  }
  if (q.isError && items.length === 0) return <InlineError label={t('monetization.ledger.loadFailed')} onRetry={() => void q.refetch()} />
  if (items.length === 0) return <EmptyPanel icon={BookOpenIcon} title={t('monetization.ledger.empty')} testId="ledger-empty" />

  return (
    <div className="flex flex-col gap-4" data-testid="monetization-ledger">
      <div className="hidden overflow-x-auto rounded-panel border bg-surface md:block">
        <table className="w-full text-left text-body-sm">
          <caption className="sr-only">{t('monetization.ledger.caption')}</caption>
          <thead className="text-label-sm text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.ledger.cols.time')}</th>
              <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.ledger.cols.kind')}</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">{t('monetization.ledger.cols.amount')}</th>
              <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.ledger.cols.ref')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <Row key={e.id} e={e} />
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-2 md:hidden">
        {items.map((e) => (
          <Card key={e.id} e={e} />
        ))}
      </ul>
      <div className="flex justify-center">
        {q.hasNextPage ? (
          <Button variant="ghost" onClick={() => void q.fetchNextPage()} loading={q.isFetchingNextPage}>
            {t('monetization.loadMore')}
          </Button>
        ) : (
          <span className="text-body-sm text-subtle-foreground">{t('monetization.allShown')}</span>
        )}
      </div>
      <NoteInline>{t('monetization.ledger.note')}</NoteInline>
    </div>
  )
}
