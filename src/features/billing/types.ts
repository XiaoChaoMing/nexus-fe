/**
 * billing-svc shapes (TSD GĐ6 §5.1–§5.3, API catalog §6E). Parsed from untrusted JSON in `lib/parse.ts`. Money is
 * a whole number of đồng (`int64` on the server, always VND).
 */

export type Money = { amount: number; currency: string }

export type ChannelRef = { id: string; handle: string; displayName: string; avatarUrl: string | null }

export type TierLevel = 1 | 2 | 3

export type TierRef = { id: string; level: TierLevel; name: string; price: Money; active: boolean }

export type Tier = TierRef & { channelId: string; description: string; periodDays: number }

export type StudioTier = Tier & { activeSubscribers: number; updatedAt: string }

/** `CARD | BANK_TRANSFER | NAPAS_BANK_TRANSFER`; null = chosen on the SePay page (filled in once paid). */
export type PaymentMethod = 'CARD' | 'BANK_TRANSFER' | 'NAPAS_BANK_TRANSFER'

/** What the method step offers: a configured method or "Chọn trên trang SePay". */
export type MethodChoice = PaymentMethod | 'ON_SEPAY'

export type OrderStatus = 'PENDING' | 'PAID' | 'CANCELLED' | 'FAILED' | 'EXPIRED' | 'VOIDED'

export type FailureReason = 'CANCELLED_BY_USER' | 'DECLINED' | 'EXPIRED' | 'AMOUNT_MISMATCH' | 'PROVIDER_ERROR' | 'UNKNOWN'

export type Order = {
  id: string
  invoiceNumber: string
  channelId: string
  channel: ChannelRef
  tier: TierRef
  kind: 'NEW' | 'RENEW'
  amount: Money
  paymentMethod: PaymentMethod | null
  status: OrderStatus
  failureReason: FailureReason | null
  needsReview: boolean
  periodDays: number
  expiresAt: string
  createdAt: string
  paidAt: string | null
  updatedAt: string
}

/** Signed checkout form: POSTed with the fields in exactly this order (BR-H24), `signature` last. */
export type Checkout = { actionUrl: string; method: 'POST'; fields: { name: string; value: string }[] }

export type SubStatus = 'ACTIVE' | 'CANCELLED_PENDING_END' | 'EXPIRED'

export type Sub = {
  id: string
  channel: ChannelRef
  tier: TierRef
  status: SubStatus
  currentPeriodStart: string
  currentPeriodEnd: string
  /** Renewal reminder on (= `auto_renew`); "Hủy" turns it off, the benefits stay until the end. */
  remindRenewal: boolean
  cancelledAt: string | null
  expiredReason: 'PERIOD_ENDED' | 'VOIDED' | null
  /** Live ∧ tier active ∧ end + 30 days ≤ now + 365 days. */
  renewable: boolean
  createdAt: string
}

export type OrderView = { order: Order; subscription: Sub | null }

export type CreatedOrder = { order: Order; checkout: Checkout }

export type CheckoutConfig = {
  provider: 'SEPAY' | 'FAKE'
  paymentMethods: PaymentMethod[]
  periodDays: number
  renewReminderDays: number
  maxPrepaidDays: number
  orderTtlSec: number
  maxPending: number
}

/** `GET /v1/checkout/tiers/{tierId}`: the tier's channel (with its owner and status) and every tier of it. */
export type TierContext = { tierId: string; channel: ChannelRef & { ownerId: string; status: string }; tiers: Tier[] }

export type Page<T> = { items: T[]; nextCursor: string | null }

export type LedgerKind = 'SUB_REVENUE' | 'PLATFORM_FEE' | 'PAYOUT'

export type LedgerEntry = {
  id: string
  createdAt: string
  kind: LedgerKind
  direction: 'CREDIT' | 'DEBIT'
  amount: Money
  source: 'CHARGE' | 'VOID' | 'PAYOUT'
  invoiceNumber: string | null
  payoutId: string | null
  payoutCode: string | null
}

export type PayoutStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED'

export type Payout = {
  id: string
  code: string
  amount: Money
  bank: { code: string; name: string; last4: string; accountName: string | null }
  status: PayoutStatus
  rejectReason: string | null
  createdAt: string
  reviewedAt: string | null
}

export type SummaryRange = '7d' | '28d'

export type Summary = {
  range: SummaryRange
  tz: string
  from: string
  to: string
  subscribers: { tier1: number; tier2: number; tier3: number; total: number }
  gross: Money
  platformFee: Money
  net: Money
  todayNet: Money
  balance: Money
  available: Money
  pendingPayout: Money
  feeBps: number
  payoutMin: Money
}

export type PayoutInput = { amount: number; bankCode: string; accountNumber: string; accountName: string }

/** `payment_updated` on `user:{userId}` (TSD GĐ6 §5.6). */
export type PaymentUpdate = {
  orderId: string
  invoiceNumber: string
  status: OrderStatus
  failureReason: FailureReason | null
  needsReview: boolean
  subscription: { id: string; channelId: string; tier: TierLevel; status: SubStatus; currentPeriodEnd: string } | null
}
