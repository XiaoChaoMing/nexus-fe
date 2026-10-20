import type {
  ChannelRef,
  Checkout,
  CheckoutConfig,
  CreatedOrder,
  FailureReason,
  LedgerEntry,
  Money,
  Order,
  OrderStatus,
  OrderView,
  Page,
  PaymentMethod,
  PaymentUpdate,
  Payout,
  StudioTier,
  Sub,
  SubStatus,
  Summary,
  Tier,
  TierContext,
  TierLevel,
  TierRef,
} from '@/features/billing/types'

/** billing-svc and chat-svc payloads are untrusted: unknown values fall back, broken items are dropped. */

type Rec = Record<string, unknown>

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null
}

/** Whole numbers, from JSON numbers or decimal strings (error `details` carry strings). */
export function int(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v)
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) return Number(v.trim())

  return null
}

function oneOf<T extends string>(v: unknown, values: readonly T[]): T | null {
  return typeof v === 'string' && (values as readonly string[]).includes(v) ? (v as T) : null
}

function date(v: unknown): string {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : ''
}

function dateOrNull(v: unknown): string | null {
  return date(v) || null
}

function imageUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.length === 0 || v.length > 2048) return null
  if (v.startsWith('/') && !v.startsWith('//')) return v

  return /^https?:\/\//i.test(v) ? v : null
}

export function parseMoney(v: unknown): Money {
  const r = isRec(v) ? v : {}

  return { amount: int(r.amount) ?? 0, currency: str(r.currency) || 'VND' }
}

export function parseLevel(v: unknown): TierLevel | null {
  const n = int(v)

  return n === 1 || n === 2 || n === 3 ? n : null
}

export function parseChannelRef(v: unknown): ChannelRef {
  const r = isRec(v) ? v : {}
  const handle = str(r.handle)

  return { id: str(r.id), handle, displayName: str(r.displayName) || handle, avatarUrl: imageUrl(r.avatarUrl) }
}

export function parseTierRef(v: unknown): TierRef {
  const r = isRec(v) ? v : {}
  const level = parseLevel(r.level) ?? 1

  return { id: str(r.id), level, name: str(r.name) || `Tier ${level}`, price: parseMoney(r.price), active: r.active !== false }
}

export function parseTier(v: unknown): Tier | null {
  if (!isRec(v) || !str(v.id) || parseLevel(v.level) === null) return null

  return { ...parseTierRef(v), channelId: str(v.channelId), description: str(v.description), periodDays: int(v.periodDays) ?? 30 }
}

function parseTiers(v: unknown): Tier[] {
  return (Array.isArray(v) ? v : [])
    .map(parseTier)
    .filter((t): t is Tier => t !== null)
    .sort((a, b) => a.level - b.level)
}

export function parseTierList(v: unknown): Tier[] {
  return parseTiers(isRec(v) ? v.items : null)
}

export function parseStudioTiers(v: unknown): StudioTier[] {
  const items = isRec(v) && Array.isArray(v.items) ? v.items : []

  return items.map(parseStudioTier).filter((t): t is StudioTier => t !== null).sort((a, b) => a.level - b.level)
}

export function parseStudioTier(v: unknown): StudioTier | null {
  const tier = parseTier(v)
  if (!tier || !isRec(v)) return null

  return { ...tier, activeSubscribers: int(v.activeSubscribers) ?? 0, updatedAt: date(v.updatedAt) }
}

export function parseTierContext(v: unknown): TierContext {
  const r = isRec(v) ? v : {}
  const c = isRec(r.channel) ? r.channel : {}

  return { tierId: str(r.tierId), channel: { ...parseChannelRef(c), ownerId: str(c.ownerId), status: str(c.status) || 'ACTIVE' }, tiers: parseTiers(r.tiers) }
}

const METHODS: readonly PaymentMethod[] = ['CARD', 'BANK_TRANSFER', 'NAPAS_BANK_TRANSFER']
const ORDER_STATUSES: readonly OrderStatus[] = ['PENDING', 'PAID', 'CANCELLED', 'FAILED', 'EXPIRED', 'VOIDED']
const REASONS: readonly FailureReason[] = ['CANCELLED_BY_USER', 'DECLINED', 'EXPIRED', 'AMOUNT_MISMATCH', 'PROVIDER_ERROR', 'UNKNOWN']
const SUB_STATUSES: readonly SubStatus[] = ['ACTIVE', 'CANCELLED_PENDING_END', 'EXPIRED']

export function parseMethod(v: unknown): PaymentMethod | null {
  return oneOf(v, METHODS)
}

export function parseOrder(v: unknown): Order | null {
  if (!isRec(v) || !str(v.id)) return null
  const createdAt = date(v.createdAt)

  return {
    id: str(v.id),
    invoiceNumber: str(v.invoiceNumber),
    channelId: str(v.channelId),
    channel: parseChannelRef(v.channel),
    tier: parseTierRef(v.tier),
    kind: v.kind === 'RENEW' ? 'RENEW' : 'NEW',
    amount: parseMoney(v.amount),
    paymentMethod: parseMethod(v.paymentMethod),
    status: oneOf(v.status, ORDER_STATUSES) ?? 'PENDING',
    failureReason: oneOf(v.failureReason, REASONS),
    needsReview: v.needsReview === true,
    periodDays: int(v.periodDays) ?? 30,
    expiresAt: date(v.expiresAt),
    createdAt,
    paidAt: dateOrNull(v.paidAt),
    updatedAt: date(v.updatedAt) || createdAt,
  }
}

export function parseSub(v: unknown): Sub | null {
  if (!isRec(v) || !str(v.id)) return null
  const expiredReason = v.expiredReason === 'PERIOD_ENDED' || v.expiredReason === 'VOIDED' ? v.expiredReason : null

  return {
    id: str(v.id),
    channel: parseChannelRef(v.channel),
    tier: parseTierRef(v.tier),
    status: oneOf(v.status, SUB_STATUSES) ?? 'EXPIRED',
    currentPeriodStart: date(v.currentPeriodStart),
    currentPeriodEnd: date(v.currentPeriodEnd),
    remindRenewal: v.remindRenewal === true,
    cancelledAt: dateOrNull(v.cancelledAt),
    expiredReason,
    renewable: v.renewable === true,
    createdAt: date(v.createdAt),
  }
}

function page<T>(v: unknown, item: (x: unknown) => T | null): Page<T> {
  const r = isRec(v) ? v : {}
  const items = (Array.isArray(r.items) ? r.items : []).map(item).filter((x): x is T => x !== null)

  return { items, nextCursor: strOrNull(r.nextCursor) }
}

export const parseSubPage = (v: unknown) => page(v, parseSub)
export const parseOrderPage = (v: unknown) => page(v, parseOrder)

export function parseOrderView(v: unknown): OrderView | null {
  const r = isRec(v) ? v : {}
  const order = parseOrder(r.order)

  return order ? { order, subscription: parseSub(r.subscription) } : null
}

export function parseCheckout(v: unknown): Checkout | null {
  if (!isRec(v) || !Array.isArray(v.fields)) return null
  const fields = v.fields.filter(isRec).map((f) => ({ name: str(f.name), value: str(f.value) }))
  if (fields.length === 0 || fields.some((f) => !f.name)) return null

  return { actionUrl: str(v.actionUrl), method: 'POST', fields }
}

export function parseCreatedOrder(v: unknown): CreatedOrder | null {
  const r = isRec(v) ? v : {}
  const order = parseOrder(r.order)
  const checkout = parseCheckout(r.checkout)

  return order && checkout ? { order, checkout } : null
}

export function parseConfig(v: unknown): CheckoutConfig {
  const r = isRec(v) ? v : {}
  const methods = (Array.isArray(r.paymentMethods) ? r.paymentMethods : []).map(parseMethod).filter((m): m is PaymentMethod => m !== null)

  return {
    provider: r.provider === 'FAKE' ? 'FAKE' : 'SEPAY',
    paymentMethods: [...new Set(methods)],
    periodDays: int(r.periodDays) ?? 30,
    renewReminderDays: int(r.renewReminderDays) ?? 3,
    maxPrepaidDays: int(r.maxPrepaidDays) ?? 365,
    orderTtlSec: int(r.orderTtlSec) ?? 1800,
    maxPending: int(r.maxPending) ?? 5,
  }
}

function parseLedgerEntry(v: unknown): LedgerEntry | null {
  if (!isRec(v) || !str(v.id)) return null
  const kind = oneOf(v.kind, ['SUB_REVENUE', 'PLATFORM_FEE', 'PAYOUT'] as const)
  if (!kind) return null

  return {
    id: str(v.id),
    createdAt: date(v.createdAt),
    kind,
    direction: v.direction === 'DEBIT' ? 'DEBIT' : 'CREDIT',
    amount: parseMoney(v.amount),
    source: oneOf(v.source, ['CHARGE', 'VOID', 'PAYOUT'] as const) ?? (kind === 'PAYOUT' ? 'PAYOUT' : 'CHARGE'),
    invoiceNumber: strOrNull(v.invoiceNumber),
    payoutId: strOrNull(v.payoutId),
    payoutCode: strOrNull(v.payoutCode),
  }
}

export const parseLedgerPage = (v: unknown) => page(v, parseLedgerEntry)

export function parsePayout(v: unknown): Payout | null {
  if (!isRec(v) || !str(v.id)) return null
  const bank = isRec(v.bank) ? v.bank : {}

  return {
    id: str(v.id),
    code: str(v.code),
    amount: parseMoney(v.amount),
    bank: { code: str(bank.code), name: str(bank.name) || str(bank.code), last4: str(bank.last4), accountName: strOrNull(bank.accountName) },
    status: oneOf(v.status, ['REQUESTED', 'APPROVED', 'REJECTED'] as const) ?? 'REQUESTED',
    rejectReason: strOrNull(v.rejectReason),
    createdAt: date(v.createdAt),
    reviewedAt: dateOrNull(v.reviewedAt),
  }
}

export const parsePayoutPage = (v: unknown) => page(v, parsePayout)

export function parseSummary(v: unknown): Summary {
  const r = isRec(v) ? v : {}
  const s = isRec(r.subscribers) ? r.subscribers : {}
  const n = (x: unknown) => Math.max(0, int(x) ?? 0)
  const subscribers = { tier1: n(s.tier1), tier2: n(s.tier2), tier3: n(s.tier3), total: 0 }
  subscribers.total = int(s.total) ?? subscribers.tier1 + subscribers.tier2 + subscribers.tier3

  return {
    range: r.range === '28d' ? '28d' : '7d',
    tz: str(r.tz),
    from: date(r.from),
    to: date(r.to),
    subscribers,
    gross: parseMoney(r.gross),
    platformFee: parseMoney(r.platformFee),
    net: parseMoney(r.net),
    todayNet: parseMoney(r.todayNet),
    balance: parseMoney(r.balance),
    available: parseMoney(r.available),
    pendingPayout: parseMoney(r.pendingPayout),
    feeBps: int(r.feeBps) ?? 500,
    payoutMin: r.payoutMin ? parseMoney(r.payoutMin) : { amount: 100_000, currency: 'VND' },
  }
}

/** `payment_updated` frame data; null when it has no order id or status. */
export function parsePaymentUpdate(v: unknown): PaymentUpdate | null {
  if (!isRec(v)) return null
  const orderId = str(v.orderId)
  const status = oneOf(v.status, ORDER_STATUSES)
  if (!orderId || !status) return null
  const s = isRec(v.subscription) ? v.subscription : null
  const level = s ? parseLevel(s.tier) : null

  return {
    orderId,
    invoiceNumber: str(v.invoiceNumber),
    status,
    failureReason: oneOf(v.failureReason, REASONS),
    needsReview: v.needsReview === true,
    subscription:
      s && level && str(s.channelId)
        ? { id: str(s.id), channelId: str(s.channelId), tier: level, status: oneOf(s.status, SUB_STATUSES) ?? 'ACTIVE', currentPeriodEnd: date(s.currentPeriodEnd) }
        : null,
  }
}
