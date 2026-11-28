import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { WalletIcon } from 'lucide-react'
import { CountUp } from '@/components/motion/count-up'
import { DURATION_SLOW_MS, EASE_OUT, prefersReducedMotion } from '@/components/motion/tween'
import { useWallet } from '@/features/billing/hooks/use-billing'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Top bar balance (signed in only): icon on phones, icon + amount from 768 px; opens `/wallet`. */
export function WalletBadge() {
  const { t } = useTranslation('billing')
  const wallet = useWallet()
  const amount = wallet.data?.amount ?? null
  const badge = useRef<HTMLAnchorElement>(null)
  const previous = useRef(amount)

  // One-shot bump when the balance changes (not on first load). WAAPI: a newer bump replaces a running one and nothing
  // is left behind when it ends, so rapid updates never wait on animationend.
  useEffect(() => {
    const was = previous.current
    previous.current = amount
    if (was === null || amount === null || was === amount || prefersReducedMotion()) return
    badge.current?.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { duration: DURATION_SLOW_MS, easing: EASE_OUT })
  }, [amount])

  const label = amount === null ? t('wallet.title') : t('wallet.badge', { amount: formatVnd(amount) })

  return (
    <Link
      ref={badge}
      to="/wallet"
      viewTransition
      aria-label={label}
      title={label}
      className="flex h-10 items-center gap-1.5 rounded-control px-2 text-label-md font-semibold text-foreground outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      data-testid="wallet-badge"
    >
      <WalletIcon className="size-5 text-primary" aria-hidden />
      {amount !== null && (
        <CountUp value={amount} format={formatVnd} className={cn('whitespace-nowrap max-md:hidden', amount < 0 && 'text-destructive-text')} data-testid="wallet-badge-amount" />
      )}
    </Link>
  )
}
