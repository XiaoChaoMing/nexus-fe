import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { WalletIcon } from 'lucide-react'
import { useWallet } from '@/features/billing/hooks/use-billing'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Top bar balance (signed in only): icon on phones, icon + amount from 768 px; opens `/wallet`. */
export function WalletBadge() {
  const { t } = useTranslation('billing')
  const wallet = useWallet()
  const amount = wallet.data?.amount ?? null
  const label = amount === null ? t('wallet.title') : t('wallet.badge', { amount: formatVnd(amount) })

  return (
    <Link
      to="/wallet"
      aria-label={label}
      title={label}
      className="flex h-10 items-center gap-1.5 rounded-control px-2 text-label-md font-semibold text-foreground outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      data-testid="wallet-badge"
    >
      <WalletIcon className="size-5 text-primary" aria-hidden />
      {amount !== null && (
        <span className={cn('whitespace-nowrap tabular-nums max-md:hidden', amount < 0 && 'text-destructive')} data-testid="wallet-badge-amount">
          {formatVnd(amount)}
        </span>
      )}
    </Link>
  )
}
