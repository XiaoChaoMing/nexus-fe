/** Wallet and gift limits (TSD donate §4.9 defaults, A2/A4); the server checks them again. */

export const TOPUP_MIN = 10_000
export const TOPUP_MAX = 5_000_000
export const TOPUP_PRESETS = [50_000, 100_000, 200_000, 500_000] as const

export const GIFT_MAX_QUANTITY = 99
export const GIFT_MESSAGE_MAX = 200

export type TopupAmountError = 'required' | 'min' | 'max'

export function topupAmountError(amount: number | null): TopupAmountError | null {
  if (amount === null) return 'required'
  if (amount < TOPUP_MIN) return 'min'
  if (amount > TOPUP_MAX) return 'max'

  return null
}

/** Quantity field: whole numbers 1–99; anything else falls back to 1. */
export function giftQuantity(v: number | string): number {
  const n = typeof v === 'number' ? Math.trunc(v) : Number.parseInt(v, 10)
  if (!Number.isFinite(n) || n < 1) return 1

  return Math.min(GIFT_MAX_QUANTITY, n)
}

/** Message length as the server counts it (runes, after trimming). */
export function giftMessageLength(message: string): number {
  return [...message.trim()].length
}
