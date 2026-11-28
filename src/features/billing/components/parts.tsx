import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CopyIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ChatBadgeIcon } from '@/features/chat/components/chat-badge'
import type { SubBadge } from '@/features/billing/lib/state'
import type { OrderStatus, PayoutStatus, TierLevel } from '@/features/billing/types'
import { useCopyInvoice } from '@/features/billing/hooks/use-copy-invoice'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Chat/Badge/Subscriber T1–T3 (the GĐ3 chat badge, reused everywhere a tier is named). */
export function TierBadge({ tier }: { tier: TierLevel }) {
  return <ChatBadgeIcon badge={`SUB_T${tier}`} />
}

/** Money with even digits; never wraps between the number and "₫". */
export function Vnd({ value, className }: { value: number; className?: string }) {
  return <span className={cn('whitespace-nowrap tabular-nums', className)}>{formatVnd(value)}</span>
}

/** Note/Inline: info icon + small text (warning variant in amber). */
export function NoteInline({ children, warning = false, className }: { children: ReactNode; warning?: boolean; className?: string }) {
  const Icon = warning ? TriangleAlertIcon : InfoIcon

  return (
    <p className={cn('flex items-start gap-2 text-body-sm text-muted-foreground', className)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', warning ? 'text-warning' : 'text-muted-foreground')} aria-hidden />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  )
}

export function CopyInvoiceButton({ invoice, className }: { invoice: string; className?: string }) {
  const { t } = useTranslation('billing')
  const copy = useCopyInvoice()

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => copy(invoice)}
          aria-label={t('summary.copy')}
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-control bg-secondary text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring max-md:size-9',
            className,
          )}
        >
          <CopyIcon className="size-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent>{t('summary.copy')}</TooltipContent>
    </Tooltip>
  )
}

/** Badge/Order Status: coloured text on a 15 % tint, label-sm, radius 4. */
const ORDER_TONE: Record<OrderStatus, string> = {
  PAID: 'bg-success/15 text-success',
  PENDING: 'bg-cyan/15 text-cyan',
  CANCELLED: 'bg-muted-foreground/15 text-muted-foreground',
  FAILED: 'bg-destructive/15 text-destructive-text',
  EXPIRED: 'bg-muted-foreground/15 text-muted-foreground',
  VOIDED: 'bg-warning/15 text-warning',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useTranslation('billing')

  return (
    <span className={cn('inline-flex w-fit items-center rounded-sm px-1.5 py-0.5 text-label-sm font-semibold whitespace-nowrap', ORDER_TONE[status])} data-testid="order-status" data-status={status}>
      {t(`status.${status}`)}
    </span>
  )
}

const SUB_TONE: Record<SubBadge['kind'], string> = {
  active: 'bg-success/15 text-success',
  expiring: 'bg-warning/15 text-warning',
  cancelled: 'bg-muted-foreground/15 text-muted-foreground',
  expired: 'bg-subtle-foreground/15 text-subtle-foreground',
}

export function SubStatusBadge({ badge }: { badge: SubBadge }) {
  const { t } = useTranslation('billing')

  return (
    <span className={cn('inline-flex w-fit items-center rounded-sm px-1.5 py-0.5 text-label-sm font-semibold whitespace-nowrap', SUB_TONE[badge.kind])} data-testid="sub-status">
      {badge.kind === 'expiring' ? t('subStatus.expiring', { count: badge.days }) : t(`subStatus.${badge.kind}`)}
    </span>
  )
}

export function PayoutStatusBadge({ status, label }: { status: PayoutStatus; label: string }) {
  const tone =
    status === 'PAID'
      ? 'bg-success/15 text-success'
      : status === 'REJECTED' || status === 'FAILED'
        ? 'bg-destructive/15 text-destructive-text'
        : status === 'REQUESTED'
          ? 'bg-warning/15 text-warning'
          : 'bg-cyan/15 text-cyan-soft'

  return <span className={cn('inline-flex w-fit items-center rounded-sm px-1.5 py-0.5 text-label-sm font-semibold whitespace-nowrap', tone)}>{label}</span>
}

/** Summary/Order rows: label left in muted, value right. */
export function SummaryRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 text-[13px]', className)}>
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1.5 text-right font-medium text-foreground">{children}</span>
    </div>
  )
}
