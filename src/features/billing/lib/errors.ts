import { NETWORK_ERROR, isApiError } from '@/lib/api-error'
import { int, parseLevel } from '@/features/billing/lib/parse'
import type { TierLevel } from '@/features/billing/types'

/** What step 4 shows when `POST /v1/checkout/orders` is refused (brief K2, TSD §7). */
export type CreateOrderError =
  | { kind: 'network' }
  | { kind: 'pendingOther'; orderId: string | null; tierLevel: TierLevel | null }
  | { kind: 'tierChange'; currentTier: TierLevel | null; currentPeriodEnd: string | null }
  | { kind: 'maxPrepaid'; currentPeriodEnd: string | null }
  | { kind: 'tierInactive' }
  | { kind: 'tooManyPending'; limit: number }
  | { kind: 'suspended' }
  | { kind: 'self' }
  | { kind: 'other' }

function detail(err: { details: Record<string, unknown> }, key: string): string | null {
  const v = err.details[key]

  return typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null
}

export function createOrderError(err: unknown): CreateOrderError {
  if (!isApiError(err)) return { kind: 'other' }
  switch (err.code) {
    case NETWORK_ERROR:
      return { kind: 'network' }
    case 'CHANNEL_SUSPENDED':
      return { kind: 'suspended' }
    case 'CANNOT_SUBSCRIBE_SELF':
      return { kind: 'self' }
    case 'CONFLICT':
      // 409 CONFLICT is either "5 pending orders" (details.limit) or the same key still running.
      return detail(err, 'limit') ? { kind: 'tooManyPending', limit: int(detail(err, 'limit')) ?? 5 } : { kind: 'other' }
    case 'INVALID_STATE':
      switch (detail(err, 'reason')) {
        case 'ORDER_PENDING':
          return { kind: 'pendingOther', orderId: detail(err, 'orderId'), tierLevel: parseLevel(detail(err, 'tierLevel')) }
        case 'TIER_CHANGE':
          return { kind: 'tierChange', currentTier: parseLevel(detail(err, 'currentTier')), currentPeriodEnd: detail(err, 'currentPeriodEnd') }
        case 'MAX_PREPAID':
          return { kind: 'maxPrepaid', currentPeriodEnd: detail(err, 'currentPeriodEnd') }
        case 'TIER_INACTIVE':
          return { kind: 'tierInactive' }
        default:
          return { kind: 'other' }
      }
    default:
      return { kind: 'other' }
  }
}

/** Gift refusals the gift dialog explains in place (TSD donate §6). */
export type GiftError =
  | { kind: 'insufficient'; balance: number | null }
  | { kind: 'inactive' }
  | { kind: 'self' }
  | { kind: 'suspended' }
  | { kind: 'field'; field: 'quantity' | 'message' | 'itemId'; code: string }
  | { kind: 'network' }
  | { kind: 'other' }

const GIFT_FIELDS = ['quantity', 'message', 'itemId'] as const

export function giftError(err: unknown): GiftError {
  if (!isApiError(err)) return { kind: 'other' }
  switch (err.code) {
    case NETWORK_ERROR:
      return { kind: 'network' }
    case 'CANNOT_GIFT_SELF':
      return { kind: 'self' }
    case 'CHANNEL_SUSPENDED':
      return { kind: 'suspended' }
    case 'INVALID_STATE': {
      const reason = detail(err, 'reason')
      if (reason === 'INSUFFICIENT_FUNDS') return { kind: 'insufficient', balance: int(detail(err, 'balance')) }
      if (reason === 'GIFT_INACTIVE') return { kind: 'inactive' }

      return { kind: 'other' }
    }
    case 'VALIDATION_FAILED':
      for (const field of GIFT_FIELDS) {
        const code = detail(err, field)
        if (code) return { kind: 'field', field, code }
      }

      return { kind: 'other' }
    default:
      return { kind: 'other' }
  }
}

/** Payout refusals the form explains in place (brief S1). */
export type PayoutError =
  | { kind: 'field'; field: 'amount' | 'bankCode' | 'accountNumber' | 'accountName'; code: string }
  | { kind: 'insufficient'; available: number | null }
  | { kind: 'pending' }
  | { kind: 'suspended' }
  | { kind: 'other' }

const PAYOUT_FIELDS = ['amount', 'bankCode', 'accountNumber', 'accountName'] as const

export function payoutError(err: unknown): PayoutError {
  if (!isApiError(err)) return { kind: 'other' }
  if (err.code === 'CHANNEL_SUSPENDED') return { kind: 'suspended' }
  if (err.code === 'INVALID_STATE') {
    const reason = detail(err, 'reason')
    if (reason === 'INSUFFICIENT_BALANCE') return { kind: 'insufficient', available: int(detail(err, 'available')) }
    if (reason === 'PAYOUT_PENDING') return { kind: 'pending' }
  }
  if (err.code === 'VALIDATION_FAILED') {
    for (const field of PAYOUT_FIELDS) {
      const code = detail(err, field)
      if (code) return { kind: 'field', field, code }
    }
  }

  return { kind: 'other' }
}
