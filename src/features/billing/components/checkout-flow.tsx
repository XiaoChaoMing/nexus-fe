import { useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CheckIcon, CreditCardIcon, ExternalLinkIcon, InfoIcon, LandmarkIcon, QrCodeIcon, StarIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { NoteInline, SummaryRow, TierBadge, Vnd } from '@/features/billing/components/parts'
import { tierCardState, type TierCardState } from '@/features/billing/lib/state'
import { STEPS, type CheckoutFlow } from '@/features/billing/hooks/use-checkout-flow'
import type { ChannelRef, MethodChoice, Tier } from '@/features/billing/types'
import { ChannelAvatar } from '@/features/channels/components/channel-avatar'
import type { Emote } from '@/features/chat/types'
import { formatDate, formatDay, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

const METHOD_ICON: Record<MethodChoice, LucideIcon> = {
  BANK_TRANSFER: QrCodeIcon,
  NAPAS_BANK_TRANSFER: QrCodeIcon,
  CARD: CreditCardIcon,
  ON_SEPAY: ExternalLinkIcon,
}

/** Stepper/Checkout: four numbered steps on desktop, "Bước 2/4 · Xem lại" + a 4-part bar on phones. */
export function Stepper({ flow, compact = false }: { flow: CheckoutFlow; compact?: boolean }) {
  const { t } = useTranslation('billing')
  if (compact) {
    return (
      <div className="flex flex-col gap-2" data-testid="checkout-stepper">
        <p className="text-label-sm font-semibold text-muted-foreground">{t('steps.mobile', { n: flow.index + 1, name: t(`steps.${flow.step}`) })}</p>
        <div className="grid grid-cols-4 gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className={cn('h-1 rounded-full', i <= flow.index ? 'bg-primary' : 'bg-border')} />
          ))}
        </div>
      </div>
    )
  }

  return (
    <ol className="flex items-center gap-2.5" aria-label={t('steps.label')} data-testid="checkout-stepper">
      {STEPS.map((s, i) => {
        const done = i < flow.index
        const current = i === flow.index

        return (
          <li key={s} className="flex min-w-0 flex-1 items-center gap-2.5 last:flex-none" aria-current={current ? 'step' : undefined}>
            <span className="flex shrink-0 items-center gap-2">
              <span
                className={cn(
                  'grid size-6 place-items-center rounded-full text-[12px] font-bold',
                  done && 'bg-primary text-primary-foreground',
                  current && 'text-foreground outline-2 outline-primary',
                  !done && !current && 'text-subtle-foreground outline-1 outline-subtle-foreground',
                )}
              >
                {done ? <CheckIcon className="size-3.5" strokeWidth={3} aria-label={t('steps.done')} /> : i + 1}
              </span>
              <span className={cn('text-[13px] whitespace-nowrap', current ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground')}>{t(`steps.${s}`)}</span>
            </span>
            {i < STEPS.length - 1 && <span className="h-px min-w-3 flex-1 bg-border" aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}

function EmoteRow({ emotes, max = 6 }: { emotes: Emote[]; max?: number }) {
  const extra = emotes.length - max

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {emotes.slice(0, max).map((e) => (
        <img key={e.id} src={e.imageUrl} alt={e.code} title={e.code} className="size-7 rounded-sm" loading="lazy" />
      ))}
      {extra > 0 && <span className="text-label-sm font-semibold text-muted-foreground">+{extra}</span>}
    </span>
  )
}

/** Emotes a tier unlocks: every channel emote whose tier is at most this one. */
function unlockedBy(emotes: readonly Emote[], channelId: string, level: number): Emote[] {
  return emotes.filter((e) => e.channelId === channelId && e.tierRequired !== null && e.tierRequired <= level)
}

type CardProps = { tier: Tier; state: TierCardState; selected: boolean; selectable: boolean; until: string | null; emotes: Emote[]; stacked: boolean; onSelect: () => void }

/** Card/Tier: radio card (name + badge, price / 30 ngày, perks ≤ 4 lines, unlocked emotes). */
function TierCard({ tier, state, selected, selectable, until, emotes, stacked, onSelect }: CardProps) {
  const { t } = useTranslation('billing')
  const [expanded, setExpanded] = useState(false)
  const dim = state === 'locked' || state === 'paused'
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="text-body-lg font-semibold text-foreground">{tier.name}</span>
          <TierBadge tier={tier.level} />
        </span>
        {selectable && (
          <span className={cn('grid size-4.5 place-items-center rounded-full outline-2', selected ? 'outline-primary' : 'outline-muted-foreground')} aria-hidden>
            {selected && <span className="size-2 rounded-full bg-primary" />}
          </span>
        )}
      </span>
      {state === 'current' && until && <span className="w-fit rounded-sm bg-success/15 px-1.5 py-0.5 text-label-sm font-semibold whitespace-nowrap text-success">{t('tier.current', { date: formatDate(until, { day: '2-digit', month: '2-digit' }) })}</span>}
      {state === 'paused' && <span className="w-fit rounded-sm bg-muted-foreground/15 px-1.5 py-0.5 text-label-sm font-semibold text-muted-foreground">{t('tier.paused')}</span>}
      <span className={cn('flex items-baseline gap-1', dim && 'opacity-50')}>
        <Vnd value={tier.price.amount} className="text-[20px] leading-7 font-semibold text-foreground" />
        <span className="text-[13px] text-muted-foreground">{t('tier.perPeriod', { days: tier.periodDays })}</span>
      </span>
      {tier.description && (
        <span className="flex flex-col items-start gap-1">
          <span className={cn('text-[13px] leading-4.75 text-muted-foreground', !expanded && (stacked ? 'line-clamp-3' : 'line-clamp-4'))}>{tier.description}</span>
          {stacked && tier.description.length > 110 && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation()
                setExpanded((x) => !x)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  setExpanded((x) => !x)
                }
              }}
              className="text-label-sm font-semibold text-primary"
            >
              {expanded ? t('tier.less') : t('tier.more')}
            </span>
          )}
        </span>
      )}
      {emotes.length > 0 && (
        <span className="flex flex-col gap-2 pt-3">
          <span className="text-caption font-semibold tracking-wide text-subtle-foreground uppercase">{t('tier.unlocked')}</span>
          <EmoteRow emotes={emotes} />
        </span>
      )}
    </>
  )
  const frame = cn(
    'flex min-w-0 flex-1 flex-col gap-3 rounded-xl bg-surface p-4 text-left outline-1 outline-border',
    selected && selectable && 'outline-2 outline-primary',
    selectable && 'hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
    state === 'locked' && 'opacity-50',
  )

  if (!selectable) {
    return (
      <div className={frame} title={state === 'locked' ? t('tier.lockedHint') : undefined} data-testid="tier-card" data-level={tier.level} data-state={state}>
        {body}
      </div>
    )
  }

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={t('tier.radio', { tier: tier.name, price: formatVnd(tier.price.amount) })}
      onClick={onSelect}
      className={cn(frame, 'outline-none')}
      data-testid="tier-card"
      data-level={tier.level}
      data-state={state}
    >
      {body}
    </button>
  )
}

function TierSkeletons({ stacked }: { stacked: boolean }) {
  return (
    <div className={cn('flex gap-3', stacked && 'flex-col')} aria-busy>
      {[1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-56 flex-1 rounded-xl" />
      ))}
    </div>
  )
}

export function Callout({ tone, children, action }: { tone: 'info' | 'warning'; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'info' ? InfoIcon : TriangleAlertIcon

  return (
    <div className={cn('flex flex-wrap items-start gap-3 rounded-lg px-4 py-3', tone === 'info' ? 'bg-cyan/15' : 'bg-warning/15')} role="status" data-testid="checkout-callout">
      <Icon className={cn('mt-0.5 size-5 shrink-0', tone === 'info' ? 'text-cyan' : 'text-warning')} aria-hidden />
      <div className="min-w-0 flex-1 text-body-md text-foreground">{children}</div>
      {action}
    </div>
  )
}

function TierStep({ flow, stacked }: { flow: CheckoutFlow; stacked: boolean }) {
  const { t } = useTranslation(['billing', 'common'])
  const name = flow.channel.displayName || flow.channel.handle

  if (flow.suspended) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center" data-testid="checkout-suspended">
        <TriangleAlertIcon className="size-8 text-warning" aria-hidden />
        <p className="font-heading text-headline-sm">{t('tier.suspendedTitle')}</p>
        <p className="text-body-md text-muted-foreground">{t('tier.suspendedBody')}</p>
      </div>
    )
  }
  if (flow.failed) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center" role="alert">
        <p className="text-body-md text-muted-foreground">{t('tier.loadFailed')}</p>
        <Button variant="secondary" onClick={flow.retryLoad}>
          {t('common:actions.retry')}
        </Button>
      </div>
    )
  }

  const pausedCurrent = flow.live && !flow.live.tier.active

  return (
    <div className="flex flex-col gap-4">
      {flow.own ? (
        <Callout
          tone="info"
          action={
            <Link to="/studio/monetization?tab=tiers" className="text-label-md font-semibold text-cyan hover:underline">
              {t('tier.editInStudio')}
            </Link>
          }
        >
          {t('tier.ownBanner')}
        </Callout>
      ) : pausedCurrent && flow.live ? (
        <Callout tone="warning">{t('tier.pausedBanner', { channel: name, tier: flow.live.tier.level, date: formatDay(flow.live.currentPeriodEnd) })}</Callout>
      ) : (
        <p className="text-body-md text-muted-foreground">{t('modal.intro', { channel: name })}</p>
      )}
      {flow.loading ? (
        <TierSkeletons stacked={stacked} />
      ) : flow.tiers.length === 0 ? (
        <p className="py-6 text-center text-body-md text-muted-foreground">{t('tier.none')}</p>
      ) : (
        <div role={flow.own ? undefined : 'radiogroup'} aria-label={t('steps.tier')} className={cn('flex gap-3', stacked && 'flex-col', !stacked && flow.tiers.length === 1 && 'justify-center [&>*]:max-w-80')}>
          {flow.tiers.map((tier) => {
            const state = tierCardState(tier, flow.sub, flow.now)

            return (
              <TierCard
                key={tier.id}
                tier={tier}
                state={state}
                selected={flow.tier?.level === tier.level}
                selectable={!flow.own && !flow.live && state === 'default'}
                until={flow.live?.currentPeriodEnd ?? null}
                emotes={unlockedBy(flow.emotes, flow.channel.id, tier.level)}
                stacked={stacked}
                onSelect={() => flow.pick(tier.level)}
              />
            )
          })}
        </div>
      )}
      {flow.live && !flow.own && flow.tiers.length > 1 && <NoteInline>{t('tier.changeLater')}</NoteInline>}
      {flow.live && flow.live.tier.active && !flow.live.renewable && <NoteInline warning>{t('subs.maxPrepaid')}</NoteInline>}
    </div>
  )
}

function ChannelLine({ channel }: { channel: ChannelRef }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ChannelAvatar channel={channel} size="lg" className="size-10 shrink-0" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-body-md font-semibold text-foreground">{channel.displayName || channel.handle}</span>
        <span className="truncate text-body-sm text-muted-foreground">@{channel.handle}</span>
      </span>
    </div>
  )
}

function ReviewStep({ flow }: { flow: CheckoutFlow }) {
  const { t } = useTranslation('billing')
  const tier = flow.tier
  if (!tier) return null

  return (
    <div className="flex flex-col gap-4" data-testid="checkout-review">
      <div className="flex flex-col gap-3 rounded-panel bg-surface p-4 outline-1 outline-border">
        <ChannelLine channel={flow.channel} />
        <span className="h-px bg-border" aria-hidden />
        <SummaryRow label={t('review.tier')}>
          {tier.name}
          <TierBadge tier={tier.level} />
        </SummaryRow>
        <SummaryRow label={t('review.price')}>
          <Vnd value={tier.price.amount} />
        </SummaryRow>
        <SummaryRow label={t('review.period')}>{t('review.periodValue', { days: tier.periodDays })}</SummaryRow>
        <SummaryRow label={t('review.until')}>
          {flow.renew && flow.live ? (
            <span className="flex flex-col items-end">
              <span>
                {formatDay(flow.live.currentPeriodEnd)} → <b className="font-semibold">{formatDay(flow.until)}</b>
              </span>
              <span className="text-label-sm font-normal text-muted-foreground">{t('review.renewFrom')}</span>
            </span>
          ) : (
            formatDay(flow.until)
          )}
        </SummaryRow>
        <span className="h-px bg-border" aria-hidden />
        <div className="flex items-center justify-between gap-3">
          <span className="text-body-md font-semibold text-foreground">{t('confirm.total')}</span>
          <Vnd value={tier.price.amount} className="text-[20px] font-semibold text-foreground" />
        </div>
      </div>
      <NoteInline>{t('review.noAutoRenew')}</NoteInline>
      <NoteInline>{t('review.noRefund')}</NoteInline>
    </div>
  )
}

/** Step "Phương thức"; the top-up flow passes its own methods and choice. */
export function MethodStep({ flow }: { flow: Pick<CheckoutFlow, 'methods' | 'method' | 'setMethod'> }) {
  const { t } = useTranslation('billing')

  return (
    <div className="flex flex-col gap-4" data-testid="checkout-method">
      <p className="text-body-lg font-semibold text-foreground">{t('method.question')}</p>
      <div role="radiogroup" aria-label={t('method.question')} className="flex flex-col gap-2">
        {flow.methods.map((m) => {
          const Icon = METHOD_ICON[m] ?? LandmarkIcon
          const selected = flow.method === m

          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => flow.setMethod(m)}
              className={cn(
                'flex min-h-16 items-center gap-3 rounded-lg bg-surface px-3 py-2.5 text-left outline-1 outline-border hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
                selected && 'outline-2 outline-primary',
              )}
              data-testid={`method-${m}`}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-foreground" aria-hidden>
                <Icon className="size-6" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-md font-semibold text-foreground">{t(`method.names.${m}`)}</span>
                <span className="text-body-sm text-muted-foreground">{t(`method.hints.${m}`)}</span>
              </span>
              <span className={cn('grid size-4.5 shrink-0 place-items-center rounded-full outline-2', selected ? 'outline-primary' : 'outline-muted-foreground')} aria-hidden>
                {selected && <span className="size-2 rounded-full bg-primary" />}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-body-sm text-muted-foreground">{t('method.note')}</p>
    </div>
  )
}

function ErrorCallout({ flow }: { flow: CheckoutFlow }) {
  const { t } = useTranslation('billing')
  const e = flow.error
  if (!e) return null
  const tier = flow.tier
  switch (e.kind) {
    case 'network':
      return <Callout tone="warning">{t('confirm.errors.network')}</Callout>
    case 'tierChange':
      return (
        <Callout
          tone="warning"
          action={
            <Button variant="secondary" size="sm" onClick={flow.chooseAgain}>
              {t('confirm.errors.chooseAgain')}
            </Button>
          }
        >
          {t('confirm.errors.tierChange', { tier: e.currentTier ?? flow.live?.tier.level ?? 1, date: e.currentPeriodEnd ? formatDay(e.currentPeriodEnd) : '' })}
        </Callout>
      )
    case 'maxPrepaid':
      return <Callout tone="warning">{t('confirm.errors.maxPrepaid', { date: e.currentPeriodEnd ? formatDay(e.currentPeriodEnd) : '' })}</Callout>
    case 'tierInactive':
      return (
        <Callout
          tone="warning"
          action={
            <Button variant="secondary" size="sm" onClick={flow.chooseAgain}>
              {t('confirm.errors.chooseAgain')}
            </Button>
          }
        >
          {t('confirm.errors.tierInactive')}
        </Callout>
      )
    case 'tooManyPending':
      return (
        <Callout
          tone="warning"
          action={
            <Link to="/settings/payments" className="text-label-md font-semibold text-warning hover:underline">
              {t('confirm.errors.openPayments')}
            </Link>
          }
        >
          {t('confirm.errors.tooManyPending', { count: e.limit })}
        </Callout>
      )
    case 'suspended':
      return <Callout tone="warning">{t('confirm.errors.suspended')}</Callout>
    case 'self':
      return <Callout tone="warning">{t('confirm.errors.self')}</Callout>
    default:
      return <Callout tone="warning">{tier ? t('confirm.errors.other') : t('confirm.errors.other')}</Callout>
  }
}

type ConfirmBoxProps = {
  callout: ReactNode
  /** Summary rows above the total. */
  rows: ReactNode
  total: number
  agreed: boolean
  setAgreed: (v: boolean) => void
  busy: boolean
}

/** Step "Xác nhận": error callout, summary + total, the no-refund agreement (subscription and top-up). */
export function ConfirmBox({ callout, rows, total, agreed, setAgreed, busy }: ConfirmBoxProps) {
  const { t } = useTranslation('billing')

  return (
    <div className="flex flex-col gap-4" data-testid="checkout-confirm">
      {callout}
      <div className="flex flex-col gap-2.5 rounded-panel bg-surface p-4 outline-1 outline-border">
        {rows}
        <span className="h-px bg-border" aria-hidden />
        <div className="flex items-center justify-between gap-3">
          <span className="text-body-md font-semibold text-foreground">{t('confirm.total')}</span>
          <Vnd value={total} className="text-[20px] font-semibold text-foreground" />
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-body-md text-foreground">
        <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} disabled={busy} className="mt-0.5" data-testid="checkout-agree" />
        <span>
          <Trans t={t} i18nKey="confirm.agree" components={{ terms: <strong className="font-semibold" />, b: <strong className="font-semibold" /> }} />
        </span>
      </label>
    </div>
  )
}

function ConfirmStep({ flow }: { flow: CheckoutFlow }) {
  const { t } = useTranslation('billing')
  const tier = flow.tier
  if (!tier) return null
  const name = flow.channel.displayName || flow.channel.handle

  return (
    <ConfirmBox
      callout={<ErrorCallout flow={flow} />}
      rows={
        <>
          <SummaryRow label={t('summary.plan')}>
            {t('confirm.summaryTier', { channel: name, tier: tier.level })}
            <TierBadge tier={tier.level} />
          </SummaryRow>
          <SummaryRow label={t('summary.validity')}>{t('confirm.summaryPeriod', { days: tier.periodDays, date: formatDay(flow.until) })}</SummaryRow>
          <SummaryRow label={t('summary.method')}>{flow.method ? t(`method.short.${flow.method}`) : '—'}</SummaryRow>
        </>
      }
      total={tier.price.amount}
      agreed={flow.agreed}
      setAgreed={flow.setAgreed}
      busy={flow.busy}
    />
  )
}

/** The body of the current step. */
export function StepBody({ flow, stacked = false }: { flow: CheckoutFlow; stacked?: boolean }) {
  switch (flow.step) {
    case 'tier':
      return <TierStep flow={flow} stacked={stacked} />
    case 'review':
      return <ReviewStep flow={flow} />
    case 'method':
      return <MethodStep flow={flow} />
    case 'confirm':
      return <ConfirmStep flow={flow} />
  }
}

/** Primary button of the step (Tiếp tục · Gia hạn thêm 30 ngày · Thanh toán 59.000 ₫). */
export function PrimaryAction({ flow, className }: { flow: CheckoutFlow; className?: string }) {
  const { t } = useTranslation('billing')
  const p = flow.primary
  if (!p) return null
  const label = p.label === 'pay' && flow.tier ? t('modal.pay', { amount: formatVnd(flow.tier.price.amount) }) : p.label === 'renew' ? t('modal.renew') : t('modal.continue')

  return (
    <span className={cn('flex flex-col items-end gap-1.5', className)}>
      <Button onClick={p.run} disabled={p.disabled} loading={p.label === 'pay' && flow.busy} className="max-md:h-12 max-md:w-full" data-testid="checkout-primary">
        {p.label === 'renew' && <StarIcon />}
        {label}
      </Button>
      {flow.step === 'confirm' && <span className="text-label-sm font-normal text-muted-foreground max-md:self-center">{t('modal.payHint')}</span>}
    </span>
  )
}

/** "Hủy đơn cũ và tiếp tục" (ORDER_PENDING for another tier), as a dialog over the modal. */
export function PendingOtherDialog({ flow }: { flow: CheckoutFlow }) {
  const { t } = useTranslation('billing')

  return (
    <ConfirmDialog
      open={flow.pendingOther !== null}
      title={t('confirm.errors.pendingOtherTitle', { tier: flow.pendingOther?.tier ?? '' })}
      confirmLabel={t('confirm.errors.pendingOtherConfirm')}
      cancelLabel={t('confirm.errors.pendingOtherLater')}
      loading={flow.cancelOtherPending}
      onConfirm={flow.cancelOther}
      onClose={flow.dismissPendingOther}
    >
      {t('confirm.errors.pendingOtherBody', { next: flow.tier?.level ?? '' })}
    </ConfirmDialog>
  )
}
