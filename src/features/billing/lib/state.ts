import type { FailureReason, MethodChoice, Order, OrderStatus, PaymentMethod, Sub, Tier, TierLevel } from '@/features/billing/types'

/** Days before the end when a subscription counts as "Sắp hết hạn" (renewal reminder, BR-H19). */
export const RENEW_REMINDER_DAYS = 3
const DAY_MS = 86_400_000

/** A subscription that still gives its benefits (`ACTIVE` or reminder off, end not reached). */
export function isLive(sub: Sub | null | undefined, now = Date.now()): boolean {
  return liveSub(sub, now) !== null
}

/** The subscription when it is live, else null. */
export function liveSub(sub: Sub | null | undefined, now = Date.now()): Sub | null {
  return sub && sub.status !== 'EXPIRED' && Date.parse(sub.currentPeriodEnd) > now ? sub : null
}

/** Button/Subscribe (BR-H12, Components GĐ6). */
export type SubscribeButtonState =
  | { kind: 'loading' }
  | { kind: 'subscribe' }
  | { kind: 'subscribed'; tier: TierLevel; until: string; remind: boolean }
  | { kind: 'expired' }
  | { kind: 'own' }

export function subscribeButtonState(i: { signedIn: boolean; own: boolean; subLoading: boolean; sub: Sub | null | undefined; now?: number }): SubscribeButtonState {
  if (i.own) return { kind: 'own' }
  if (!i.signedIn) return { kind: 'subscribe' }
  if (i.subLoading) return { kind: 'loading' }
  const now = i.now ?? Date.now()
  const live = liveSub(i.sub, now)
  if (live) return { kind: 'subscribed', tier: live.tier.level, until: live.currentPeriodEnd, remind: live.status === 'ACTIVE' && live.remindRenewal }
  if (i.sub) return { kind: 'expired' }

  return { kind: 'subscribe' }
}

/** Badge/Sub Status (Components GĐ6): active, expiring (≤ 3 days, reminder on), reminder off, expired. */
export type SubBadge = { kind: 'active' } | { kind: 'expiring'; days: number } | { kind: 'cancelled' } | { kind: 'expired' }

export function subBadge(sub: Sub, now = Date.now()): SubBadge {
  if (!isLive(sub, now)) return { kind: 'expired' }
  if (sub.status === 'CANCELLED_PENDING_END') return { kind: 'cancelled' }
  const left = Date.parse(sub.currentPeriodEnd) - now
  if (left <= RENEW_REMINDER_DAYS * DAY_MS) return { kind: 'expiring', days: Math.max(1, Math.ceil(left / DAY_MS)) }

  return { kind: 'active' }
}

/** When the renewal would end: 30 days after the current end, or after now when that is past (TSD §6.3). */
export function renewedEnd(currentEnd: string | null, periodDays: number, now = Date.now()): string {
  const from = currentEnd ? Math.max(Date.parse(currentEnd), now) : now

  return new Date(from + periodDays * DAY_MS).toISOString()
}

/** Card/Tier on the tier step (brief K2): what each tier card shows for this viewer. */
export type TierCardState = 'default' | 'current' | 'locked' | 'paused'

export function tierCardState(tier: Tier, sub: Sub | null | undefined, now = Date.now()): TierCardState {
  const live = liveSub(sub, now)
  if (live) {
    if (live.tier.level === tier.level) return tier.active ? 'current' : 'paused'

    return 'locked'
  }

  return tier.active ? 'default' : 'paused'
}

/** Tiers the tier step lists: active ones, plus the viewer's current tier even when it was paused. */
export function visibleTiers(tiers: readonly Tier[], sub: Sub | null | undefined, now = Date.now()): Tier[] {
  const current = liveSub(sub, now)?.tier.level ?? null

  return tiers.filter((t) => t.active || t.level === current)
}

/** The tier selected when the modal opens: the current one when subscribed, else the asked one, else the lowest. */
export function initialTier(tiers: readonly Tier[], sub: Sub | null | undefined, asked: TierLevel | null, now = Date.now()): TierLevel | null {
  const live = liveSub(sub, now)
  if (live) return live.tier.level
  const pick = (asked && tiers.find((t) => t.level === asked && t.active)) || tiers.find((t) => t.active)

  return pick?.level ?? null
}

/** `/checkout/result` (brief K5): 13 states, decided only by what the server says. A top-up's `success` is never a renewal. */
export type ResultView =
  | { kind: 'confirming' }
  | { kind: 'longWait' }
  | { kind: 'success'; renew: boolean }
  | { kind: 'failed'; reason: Exclude<FailureReason, 'AMOUNT_MISMATCH'> }
  | { kind: 'mismatch' }
  | { kind: 'review' }
  | { kind: 'voided' }
  | { kind: 'notFound' }
  | { kind: 'loadError' }

/** How long the page asks again before it says "Đang chờ xác nhận từ cổng thanh toán". */
export const RESULT_POLL_MS = 3_000
export const RESULT_WAIT_MS = 120_000

export function failureReasonOf(status: OrderStatus, reason: FailureReason | null): FailureReason {
  if (status === 'CANCELLED') return 'CANCELLED_BY_USER'
  if (status === 'EXPIRED') return 'EXPIRED'

  return reason ?? 'UNKNOWN'
}

export function resultView(i: { order: Order | null; sub: Sub | null; error: 'notFound' | 'failed' | null; elapsedMs: number }): ResultView {
  const { order } = i
  if (!order) {
    if (i.error === 'notFound') return { kind: 'notFound' }
    if (i.error === 'failed') return { kind: 'loadError' }

    return { kind: 'confirming' }
  }
  switch (order.status) {
    case 'PENDING':
      return i.elapsedMs >= RESULT_WAIT_MS ? { kind: 'longWait' } : { kind: 'confirming' }
    case 'PAID':
      // Paid but not applied (a late payment for another tier): the server flags it, or the sub is another tier.
      if (order.needsReview || (i.sub && order.tier && i.sub.tier.level !== order.tier.level)) return { kind: 'review' }

      return { kind: 'success', renew: order.kind === 'RENEW' }
    case 'VOIDED':
      return { kind: 'voided' }
    default: {
      const reason = failureReasonOf(order.status, order.failureReason)

      return reason === 'AMOUNT_MISMATCH' ? { kind: 'mismatch' } : { kind: 'failed', reason }
    }
  }
}

/** Locked channel emote: needs a higher tier than the viewer's (chat-svc `me.emoteTier`, BR-H16). */
export function isEmoteLocked(tierRequired: number | null, emoteTier: number): boolean {
  return tierRequired !== null && tierRequired > emoteTier
}

/** Order method in short form; null = chosen on SePay (not paid yet, or not one of the three). */
export function methodChoice(m: PaymentMethod | null): MethodChoice {
  return m ?? 'ON_SEPAY'
}
