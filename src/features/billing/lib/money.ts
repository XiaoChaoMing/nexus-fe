import type { Money } from '@/features/billing/types'

/**
 * Money is always đồng, written "59.000 ₫" in Vietnamese and "59,000 ₫" in English: grouped digits, the symbol after
 * a space, never "VND", "đ" or "k" (brief GĐ6). Negative amounts use the real minus sign "−".
 */

const MINUS = '−'

function digits(locale: string, value: number): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: true }).format(Math.abs(Math.trunc(value)))
}

export function formatVndIn(locale: string, value: number): string {
  const sign = value < 0 ? MINUS : ''

  return `${sign}${digits(locale, value)} ₫`
}

/** Ledger style: "+56.050 ₫" for money in, "−2.950 ₫" for money out (0 has no sign). */
export function formatSignedVndIn(locale: string, value: number): string {
  if (value === 0) return formatVndIn(locale, 0)

  return `${value > 0 ? '+' : MINUS}${digits(locale, value)} ₫`
}

export function moneyAmount(m: Money | null | undefined): number {
  return m?.amount ?? 0
}

/** The 5 % platform fee, rounded down (TSD §6.5): 59.000 → 2.950. */
export function platformFee(amount: number, feeBps = 500): number {
  return Math.floor((amount * feeBps) / 10_000)
}

/** "500" basis points → "5". */
export function feePercent(feeBps: number): string {
  return String(Math.round(feeBps) / 100)
}

/**
 * The payout amount field (brief S1): digits only, grouped with dots as the user types ("100000" → "100.000").
 * Returns the number (null when empty) and the text to show.
 */
export function parseAmountInput(text: string, locale = 'vi-VN'): { value: number | null; text: string } {
  const raw = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13)
  if (!raw) return { value: null, text: '' }
  const value = Number(raw)

  return { value, text: digits(locale, value) }
}
