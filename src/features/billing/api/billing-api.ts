import { apiRequest, apiRequestWithStatus } from '@/lib/api-client'
import {
  parseConfig,
  parseCreatedOrder,
  parseGiftItems,
  parseLedgerPage,
  parseOrder,
  parseOrderPage,
  parseOrderView,
  parsePayout,
  parsePayoutPage,
  parseStudioTier,
  parseStudioTiers,
  parseSub,
  parseSubPage,
  parseSummary,
  parseTierContext,
  parseSentGift,
  parseTierList,
  parseWallet,
  parseWalletPage,
} from '@/features/billing/lib/parse'
import type { CreatedOrder, MethodChoice, OrderView, PayoutInput, SummaryRange, TierLevel } from '@/features/billing/types'
import { ApiError } from '@/lib/api-error'

const enc = encodeURIComponent

function required<T>(v: T | null, what: string): T {
  if (v === null) throw new ApiError(502, 'INTERNAL_ERROR', `unexpected ${what}`)

  return v
}

function query(params: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()

  return s ? `?${s}` : ''
}

/** billing-svc REST (TSD GĐ6 §5.2) through the edge; bodies come back as `{data}`. */
export const billingApi = {
  tiers: async (channelId: string) => parseTierList(await apiRequest<unknown>(`/v1/channels/${enc(channelId)}/subscription-tiers`)),
  config: async () => parseConfig(await apiRequest<unknown>('/v1/checkout/config')),
  tierContext: async (tierId: string) => parseTierContext(await apiRequest<unknown>(`/v1/checkout/tiers/${enc(tierId)}`)),

  /** `201` new order, `200` the pending order of the same tier (AF-H02): `resumed` tells them apart. */
  createOrder: async (tierId: string, method: MethodChoice, idempotencyKey: string): Promise<CreatedOrder & { resumed: boolean }> => {
    const body = method === 'ON_SEPAY' ? { tierId } : { tierId, paymentMethod: method }
    const { data, status } = await apiRequestWithStatus<unknown>('/v1/checkout/orders', { method: 'POST', body, auth: true, headers: { 'Idempotency-Key': idempotencyKey } })

    return { ...required(parseCreatedOrder(data), 'order'), resumed: status === 200 }
  },
  /** Wallet top-up (TSD donate §4.5): same answer and pending-order rules as `createOrder`. */
  createTopup: async (amount: number, method: MethodChoice, idempotencyKey: string): Promise<CreatedOrder & { resumed: boolean }> => {
    const body = method === 'ON_SEPAY' ? { amount } : { amount, paymentMethod: method }
    const { data, status } = await apiRequestWithStatus<unknown>('/v1/checkout/topups', { method: 'POST', body, auth: true, headers: { 'Idempotency-Key': idempotencyKey } })

    return { ...required(parseCreatedOrder(data), 'order'), resumed: status === 200 }
  },
  order: async (id: string): Promise<OrderView> => required(parseOrderView(await apiRequest<unknown>(`/v1/checkout/orders/${enc(id)}`, { auth: true })), 'order'),
  syncOrder: async (id: string, outcome: 'SUCCESS' | 'ERROR' | 'CANCEL'): Promise<OrderView> =>
    required(parseOrderView(await apiRequest<unknown>(`/v1/checkout/orders/${enc(id)}/sync`, { method: 'POST', body: { outcome }, auth: true })), 'order'),
  cancelOrder: async (id: string) => {
    const data = await apiRequest<unknown>(`/v1/checkout/orders/${enc(id)}/cancel`, { method: 'POST', auth: true })

    return parseOrder((data as { order?: unknown } | null)?.order ?? data)
  },

  /** With `channelId` and no status: at most one row — the live sub, else the latest expired one. */
  mySubForChannel: async (channelId: string) => parseSubPage(await apiRequest<unknown>(`/v1/me/subscriptions${query({ channelId })}`, { auth: true })).items[0] ?? null,
  mySubs: async (status: 'current' | 'expired', cursor: string | null) =>
    parseSubPage(await apiRequest<unknown>(`/v1/me/subscriptions${query({ status, cursor, limit: 20 })}`, { auth: true })),
  cancelSub: async (id: string, idempotencyKey: string) =>
    required(parseSub(await apiRequest<unknown>(`/v1/me/subscriptions/${enc(id)}/cancel`, { method: 'POST', auth: true, headers: { 'Idempotency-Key': idempotencyKey } })), 'subscription'),
  resumeSub: async (id: string) => required(parseSub(await apiRequest<unknown>(`/v1/me/subscriptions/${enc(id)}/resume`, { method: 'POST', auth: true })), 'subscription'),
  payments: async (cursor: string | null) => parseOrderPage(await apiRequest<unknown>(`/v1/me/payments${query({ cursor, limit: 20 })}`, { auth: true })),
  wallet: async () => parseWallet(await apiRequest<unknown>('/v1/me/wallet', { auth: true })),
  walletEntries: async (cursor: string | null) => parseWalletPage(await apiRequest<unknown>(`/v1/me/wallet/entries${query({ cursor, limit: 20 })}`, { auth: true })),
  giftItems: async () => parseGiftItems(await apiRequest<unknown>('/v1/gift-items')),
  sendGift: async (channelId: string, body: { itemId: string; quantity: number; message?: string }, idempotencyKey: string) =>
    required(parseSentGift(await apiRequest<unknown>(`/v1/channels/${enc(channelId)}/gifts`, { method: 'POST', body, auth: true, headers: { 'Idempotency-Key': idempotencyKey } })), 'gift'),

  studioTiers: async () => parseStudioTiers(await apiRequest<unknown>('/v1/studio/monetization/tiers', { auth: true })),
  updateTier: async (level: TierLevel, patch: { active?: boolean; description?: string }) =>
    required(parseStudioTier(await apiRequest<unknown>(`/v1/studio/monetization/tiers/${level}`, { method: 'PATCH', body: patch, auth: true })), 'tier'),
  summary: async (range: SummaryRange, tz: string) => parseSummary(await apiRequest<unknown>(`/v1/studio/monetization/summary${query({ range, tz })}`, { auth: true })),
  ledger: async (cursor: string | null) => parseLedgerPage(await apiRequest<unknown>(`/v1/studio/monetization/ledger${query({ cursor, limit: 20 })}`, { auth: true })),
  payouts: async (cursor: string | null) => parsePayoutPage(await apiRequest<unknown>(`/v1/studio/monetization/payouts${query({ cursor, limit: 20 })}`, { auth: true })),
  requestPayout: async (input: PayoutInput, idempotencyKey: string) =>
    required(parsePayout(await apiRequest<unknown>('/v1/studio/monetization/payouts', { method: 'POST', body: input, auth: true, headers: { 'Idempotency-Key': idempotencyKey } })), 'payout'),
}
