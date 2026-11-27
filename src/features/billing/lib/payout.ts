import type { LedgerEntry, Payout, PayoutStatus, Summary } from '@/features/billing/types'

/** The 12 banks of G6-Q10, in the server's order ("Mã · Tên" in the select, no logos). */
export const BANKS = [
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'VTB', name: 'VietinBank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'MB', name: 'MB Bank' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'STB', name: 'Sacombank' },
  { code: 'VIB', name: 'VIB' },
  { code: 'SHB', name: 'SHB' },
  { code: 'HDB', name: 'HDBank' },
] as const

export const PAYOUT_MAX = 1_000_000_000

/**
 * "IN HOA, không dấu": trims, joins spaces, upper-cases and drops Vietnamese marks (đ → D) so the name matches what
 * the server accepts (A–Z and spaces, 2–100 characters).
 */
export function normalizeAccountName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z ]/g, '')
    .replace(/\s+/g, ' ')
    .trimStart()
}

export type PayoutFieldErrors = Partial<Record<'amount' | 'bankCode' | 'accountNumber' | 'accountName', 'min' | 'max' | 'over' | 'required' | 'format' | 'length'>>

export function validatePayout(input: { amount: number | null; bankCode: string; accountNumber: string; accountName: string }, limits: { min: number; available: number }): PayoutFieldErrors {
  const errors: PayoutFieldErrors = {}
  if (input.amount === null || input.amount < limits.min) errors.amount = 'min'
  else if (input.amount > PAYOUT_MAX) errors.amount = 'max'
  else if (input.amount > limits.available) errors.amount = 'over'
  if (!BANKS.some((b) => b.code === input.bankCode)) errors.bankCode = 'required'
  if (!/^[0-9]{6,20}$/.test(input.accountNumber)) errors.accountNumber = 'format'
  const name = input.accountName.trim()
  if (name.length < 2 || name.length > 100) errors.accountName = 'length'
  else if (!/^[A-Z ]+$/.test(name)) errors.accountName = 'format'

  return errors
}

/** What the Rút tiền form can do now (brief S1 states). */
export type PayoutFormState = 'open' | 'pending' | 'negative' | 'insufficient' | 'suspended'

export function payoutFormState(i: { summary: Summary; hasPending: boolean; suspended: boolean }): PayoutFormState {
  if (i.suspended) return 'suspended'
  if (i.hasPending) return 'pending'
  if (i.summary.balance.amount < 0 || i.summary.available.amount < 0) return 'negative'
  if (i.summary.available.amount < i.summary.payoutMin.amount) return 'insufficient'

  return 'open'
}

/** A channel has at most one open payout (BR-H39); its money is held until it is PAID, REJECTED or FAILED. */
export function isOpenPayout(status: PayoutStatus): boolean {
  return status === 'REQUESTED' || status === 'APPROVED' || status === 'PROCESSING'
}

/** The newest payout (history is newest first) when it ended REJECTED / FAILED: the form offers "Rút lại". */
export function retryablePayout(history: Payout[]): Payout | null {
  const last = history[0]

  return last && (last.status === 'FAILED' || last.status === 'REJECTED') ? last : null
}

/** Sổ cái label (brief S1): kind × source; the signed amount follows the direction. */
export type LedgerLabel = 'revenue' | 'giftRevenue' | 'fee' | 'payoutHold' | 'payoutReversal' | 'revenueReversed' | 'feeRefunded'

export function ledgerLabel(e: LedgerEntry): LedgerLabel {
  if (e.kind === 'PAYOUT_HOLD') return 'payoutHold'
  if (e.kind === 'PAYOUT_REVERSAL') return 'payoutReversal'
  if (e.kind === 'GIFT_REVENUE') return 'giftRevenue'
  if (e.kind === 'SUB_REVENUE') return e.direction === 'DEBIT' ? 'revenueReversed' : 'revenue'

  return e.direction === 'CREDIT' ? 'feeRefunded' : 'fee'
}

export function signedAmount(e: LedgerEntry): number {
  return e.direction === 'CREDIT' ? e.amount.amount : -e.amount.amount
}
