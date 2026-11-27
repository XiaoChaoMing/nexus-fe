import { describe, expect, it } from 'vitest'
import { checkoutEntries, isAllowedActionUrl, readCheckout, storeCheckout, submitCheckout } from '@/features/billing/lib/checkout-form'
import { createOrderError, payoutError } from '@/features/billing/lib/errors'
import { canonical, createKeyRing } from '@/features/billing/lib/idempotency'
import { feePercent, formatSignedVndIn, formatVndIn, parseAmountInput, platformFee } from '@/features/billing/lib/money'
import { parseCheckout, parseLedgerPage, parseOrder, parsePaymentUpdate, parsePayout, parseSummary, parseTierList } from '@/features/billing/lib/parse'
import { isOpenPayout, ledgerLabel, normalizeAccountName, payoutFormState, retryablePayout, signedAmount, validatePayout } from '@/features/billing/lib/payout'
import {
  initialTier,
  isEmoteLocked,
  renewedEnd,
  RESULT_WAIT_MS,
  resultView,
  subBadge,
  subscribeButtonState,
  tierCardState,
  visibleTiers,
} from '@/features/billing/lib/state'
import type { Checkout, LedgerEntry, Order, Sub, Tier } from '@/features/billing/types'
import { ApiError } from '@/lib/api-error'

const NOW = Date.parse('2026-10-16T13:00:00Z')
const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString()

function tier(level: 1 | 2 | 3, active = true): Tier {
  return { id: `t${level}`, level, name: `Tier ${level}`, price: { amount: [0, 59_000, 119_000, 299_000][level], currency: 'VND' }, active, channelId: 'c', description: '', periodDays: 30 }
}

function sub(over: Partial<Sub> = {}): Sub {
  return {
    id: 's',
    channel: { id: 'c', handle: 'kaelen', displayName: 'Kaelen', avatarUrl: null },
    tier: { id: 't1', level: 1, name: 'Tier 1', price: { amount: 59_000, currency: 'VND' }, active: true },
    status: 'ACTIVE',
    currentPeriodStart: iso(NOW - 10 * DAY),
    currentPeriodEnd: iso(NOW + 20 * DAY),
    remindRenewal: true,
    cancelledAt: null,
    expiredReason: null,
    renewable: true,
    createdAt: iso(NOW - 10 * DAY),
    ...over,
  }
}

function order(over: Partial<Order> = {}): Order {
  return {
    id: 'o',
    invoiceNumber: 'NXL7Q2K9M4X1C',
    orderType: 'SUBSCRIPTION',
    channelId: 'c',
    channel: { id: 'c', handle: 'kaelen', displayName: 'Kaelen', avatarUrl: null },
    tier: { id: 't1', level: 1, name: 'Tier 1', price: { amount: 59_000, currency: 'VND' }, active: true },
    kind: 'NEW',
    amount: { amount: 59_000, currency: 'VND' },
    paymentMethod: 'BANK_TRANSFER',
    status: 'PENDING',
    failureReason: null,
    needsReview: false,
    periodDays: 30,
    expiresAt: iso(NOW + 30 * 60_000),
    createdAt: iso(NOW),
    paidAt: null,
    updatedAt: iso(NOW),
    ...over,
  }
}

describe('money', () => {
  it('formats đồng with the symbol after a space, per locale', () => {
    expect(formatVndIn('vi-VN', 59_000)).toBe('59.000 ₫')
    expect(formatVndIn('en-US', 59_000)).toBe('59,000 ₫')
    expect(formatVndIn('vi-VN', 0)).toBe('0 ₫')
    expect(formatVndIn('vi-VN', -20_000)).toBe('−20.000 ₫')
    expect(formatVndIn('vi-VN', 1_000_000_000)).toBe('1.000.000.000 ₫')
  })

  it('signs ledger amounts', () => {
    expect(formatSignedVndIn('vi-VN', 56_050)).toBe('+56.050 ₫')
    expect(formatSignedVndIn('vi-VN', -2_950)).toBe('−2.950 ₫')
    expect(formatSignedVndIn('vi-VN', 0)).toBe('0 ₫')
  })

  it('rounds the 5 % fee down', () => {
    expect(platformFee(59_000)).toBe(2_950)
    expect(platformFee(119_000)).toBe(5_950)
    expect(platformFee(299_000)).toBe(14_950)
    expect(platformFee(19)).toBe(0)
    expect(platformFee(20)).toBe(1)
    expect(feePercent(500)).toBe('5')
  })

  it('groups the payout amount as it is typed', () => {
    expect(parseAmountInput('100000')).toEqual({ value: 100_000, text: '100.000' })
    expect(parseAmountInput('1.000.0a0')).toEqual({ value: 100_000, text: '100.000' })
    expect(parseAmountInput('007')).toEqual({ value: 7, text: '7' })
    expect(parseAmountInput('')).toEqual({ value: null, text: '' })
    expect(parseAmountInput('100000', 'en-US').text).toBe('100,000')
  })
})

describe('checkout form', () => {
  const fields = [
    { name: 'order_amount', value: '59000' },
    { name: 'merchant', value: 'M' },
    { name: 'currency', value: 'VND' },
    { name: 'operation', value: 'PURCHASE' },
    { name: 'order_description', value: 'NexusLive Sub Tier 1 @kaelen 30 ngay' },
    { name: 'order_invoice_number', value: 'NXL7Q2K9M4X1C' },
    { name: 'customer_id', value: 'u' },
    { name: 'payment_method', value: 'BANK_TRANSFER' },
    { name: 'success_url', value: 'http://localhost:5173/checkout/result?orderId=o&r=success' },
    { name: 'error_url', value: 'http://localhost:5173/checkout/result?orderId=o&r=error' },
    { name: 'cancel_url', value: 'http://localhost:5173/checkout/result?orderId=o&r=cancel' },
    { name: 'signature', value: 'abc=' },
  ]
  const sepay: Checkout = { actionUrl: 'https://pay-sandbox.sepay.vn/v1/checkout/init', method: 'POST', fields }

  it('keeps the server order of the fields, signature last', () => {
    expect(checkoutEntries(sepay, false)?.map(([n]) => n)).toEqual(fields.map((f) => f.name))
    // Same fields shuffled by the server would be posted shuffled too: the client never re-orders.
    const reversed = { ...sepay, fields: [...fields.slice(0, -1)].reverse().concat(fields.slice(-1)) }
    expect(checkoutEntries(reversed, false)?.map(([n]) => n)).toEqual(reversed.fields.map((f) => f.name))
  })

  it('refuses unsafe targets and forms without a trailing signature', () => {
    expect(isAllowedActionUrl('http://localhost:8098/dev/fake-psp', true)).toBe(true)
    expect(isAllowedActionUrl('http://localhost:8098/dev/fake-psp', false)).toBe(false)
    expect(isAllowedActionUrl('http://evil.example/x', true)).toBe(false)
    expect(isAllowedActionUrl('javascript:alert(1)', true)).toBe(false)
    expect(isAllowedActionUrl('https://user:pw@pay.example/x', true)).toBe(false)
    expect(checkoutEntries({ ...sepay, fields: fields.slice(0, -1) }, false)).toBeNull()
    expect(parseCheckout({ actionUrl: 'x', fields: [{ name: '', value: '1' }] })).toBeNull()
  })

  it('builds hidden inputs in order and submits once', () => {
    const created: { tag: string; node: Record<string, unknown> }[] = []
    let submitted = 0
    const doc = {
      createElement: (tag: 'form' | 'input') => {
        const children: unknown[] = []
        const node: Record<string, unknown> = { style: {}, children, appendChild: (c: unknown) => children.push(c), submit: () => submitted++ }
        created.push({ tag, node })

        return node
      },
      body: { appendChild: () => undefined },
    }
    expect(submitCheckout(sepay, { dev: false, doc })).toBe(true)
    const form = created.find((c) => c.tag === 'form')!.node
    expect(form.method).toBe('POST')
    expect(form.action).toBe(sepay.actionUrl)
    expect((form.children as { name: string; type: string }[]).map((i) => i.name)).toEqual(fields.map((f) => f.name))
    expect((form.children as { type: string }[]).every((i) => i.type === 'hidden')).toBe(true)
    expect(submitted).toBe(1)
    expect(submitCheckout({ ...sepay, actionUrl: 'http://evil/x' }, { dev: false, doc })).toBe(false)
  })

  it('stores the signed form per order in session storage', () => {
    const map = new Map<string, string>()
    const storage = { setItem: (k: string, v: string) => map.set(k, v), getItem: (k: string) => map.get(k) ?? null }
    storeCheckout({ order: order(), checkout: sepay, resumed: true }, storage)
    expect(readCheckout('o', storage)?.checkout.fields).toHaveLength(12)
    expect(readCheckout('o', storage)?.resumed).toBe(true)
    expect(readCheckout('other', storage)).toBeNull()
  })
})

describe('idempotency keys', () => {
  it('reuses the key for the same body and changes it for another', () => {
    let n = 0
    const ring = createKeyRing(() => `k${++n}`)
    expect(ring.keyFor({ tierId: 't1', paymentMethod: 'CARD' })).toBe('k1')
    expect(ring.keyFor({ paymentMethod: 'CARD', tierId: 't1' })).toBe('k1')
    expect(ring.keyFor({ tierId: 't2', paymentMethod: 'CARD' })).toBe('k2')
    expect(ring.keyFor({ tierId: 't1', paymentMethod: undefined })).toBe('k3')
    ring.reset()
    expect(ring.keyFor({ tierId: 't1', paymentMethod: 'CARD' })).toBe('k4')
    expect(canonical({ b: 1, a: 2 })).toBe(canonical({ a: 2, b: 1 }))
  })
})

describe('subscribe button', () => {
  it('maps BR-H12 states', () => {
    expect(subscribeButtonState({ signedIn: false, own: false, subLoading: false, sub: null })).toEqual({ kind: 'subscribe' })
    expect(subscribeButtonState({ signedIn: true, own: true, subLoading: true, sub: null })).toEqual({ kind: 'own' })
    expect(subscribeButtonState({ signedIn: true, own: false, subLoading: true, sub: null })).toEqual({ kind: 'loading' })
    expect(subscribeButtonState({ signedIn: true, own: false, subLoading: false, sub: sub(), now: NOW })).toMatchObject({ kind: 'subscribed', tier: 1, remind: true })
    expect(subscribeButtonState({ signedIn: true, own: false, subLoading: false, sub: sub({ status: 'CANCELLED_PENDING_END', remindRenewal: false }), now: NOW })).toMatchObject({
      kind: 'subscribed',
      remind: false,
    })
    expect(subscribeButtonState({ signedIn: true, own: false, subLoading: false, sub: sub({ status: 'EXPIRED' }), now: NOW })).toEqual({ kind: 'expired' })
    // The end passed before the expiry job ran: already "Subscribe lại" (BR-H13).
    expect(subscribeButtonState({ signedIn: true, own: false, subLoading: false, sub: sub({ currentPeriodEnd: iso(NOW - 1000) }), now: NOW })).toEqual({ kind: 'expired' })
  })

  it('maps the status badge', () => {
    expect(subBadge(sub(), NOW)).toEqual({ kind: 'active' })
    expect(subBadge(sub({ currentPeriodEnd: iso(NOW + 2 * DAY - 1000) }), NOW)).toEqual({ kind: 'expiring', days: 2 })
    expect(subBadge(sub({ status: 'CANCELLED_PENDING_END', currentPeriodEnd: iso(NOW + DAY) }), NOW)).toEqual({ kind: 'cancelled' })
    expect(subBadge(sub({ status: 'EXPIRED' }), NOW)).toEqual({ kind: 'expired' })
  })
})

describe('tier step', () => {
  const tiers = [tier(1), tier(2), tier(3, false)]

  it('locks other tiers while subscribed and keeps a paused current tier', () => {
    const current = sub({ tier: { ...sub().tier, id: 't3', level: 3, active: false } })
    expect(tiers.map((t) => tierCardState(t, null, NOW))).toEqual(['default', 'default', 'paused'])
    expect(tiers.map((t) => tierCardState(t, sub(), NOW))).toEqual(['current', 'locked', 'locked'])
    expect(visibleTiers(tiers, null, NOW).map((t) => t.level)).toEqual([1, 2])
    expect(visibleTiers(tiers, current, NOW).map((t) => t.level)).toEqual([1, 2, 3])
    expect(tierCardState(tiers[2], current, NOW)).toBe('paused')
  })

  it('preselects the current tier, else the asked one, else the lowest active', () => {
    expect(initialTier(tiers, sub({ tier: { ...sub().tier, level: 2 } }), 1, NOW)).toBe(2)
    expect(initialTier(tiers, null, 2, NOW)).toBe(2)
    expect(initialTier(tiers, null, 3, NOW)).toBe(1)
    expect(initialTier([], null, null, NOW)).toBeNull()
  })

  it('renews from the current end (or now when it is past)', () => {
    expect(renewedEnd('2027-02-20T10:00:00Z', 30, Date.parse('2027-02-10T00:00:00Z'))).toBe('2027-03-22T10:00:00.000Z')
    expect(renewedEnd(iso(NOW - DAY), 30, NOW)).toBe(iso(NOW + 30 * DAY))
    expect(renewedEnd(null, 30, NOW)).toBe(iso(NOW + 30 * DAY))
  })
})

describe('result page', () => {
  const view = (o: Partial<Order> | null, opts: { sub?: Sub | null; error?: 'notFound' | 'failed' | null; elapsedMs?: number } = {}) =>
    resultView({ order: o ? order(o) : null, sub: opts.sub ?? null, error: opts.error ?? null, elapsedMs: opts.elapsedMs ?? 0 })

  it('waits for the server whatever the redirect said', () => {
    expect(view(null)).toEqual({ kind: 'confirming' })
    expect(view({ status: 'PENDING' })).toEqual({ kind: 'confirming' })
    expect(view({ status: 'PENDING' }, { elapsedMs: RESULT_WAIT_MS })).toEqual({ kind: 'longWait' })
  })

  it('maps every outcome', () => {
    expect(view({ status: 'PAID' }, { sub: sub() })).toEqual({ kind: 'success', renew: false })
    expect(view({ status: 'PAID', kind: 'RENEW' }, { sub: sub() })).toEqual({ kind: 'success', renew: true })
    expect(view({ status: 'PAID', needsReview: true })).toEqual({ kind: 'review' })
    expect(view({ status: 'PAID' }, { sub: sub({ tier: { ...sub().tier, level: 2 } }) })).toEqual({ kind: 'review' })
    expect(view({ status: 'CANCELLED', failureReason: 'CANCELLED_BY_USER' })).toEqual({ kind: 'failed', reason: 'CANCELLED_BY_USER' })
    expect(view({ status: 'FAILED', failureReason: 'DECLINED' })).toEqual({ kind: 'failed', reason: 'DECLINED' })
    expect(view({ status: 'FAILED', failureReason: 'PROVIDER_ERROR' })).toEqual({ kind: 'failed', reason: 'PROVIDER_ERROR' })
    expect(view({ status: 'FAILED', failureReason: null })).toEqual({ kind: 'failed', reason: 'UNKNOWN' })
    expect(view({ status: 'EXPIRED', failureReason: 'EXPIRED' })).toEqual({ kind: 'failed', reason: 'EXPIRED' })
    expect(view({ status: 'FAILED', failureReason: 'AMOUNT_MISMATCH' })).toEqual({ kind: 'mismatch' })
    expect(view({ status: 'VOIDED' })).toEqual({ kind: 'voided' })
    expect(view(null, { error: 'notFound' })).toEqual({ kind: 'notFound' })
    expect(view(null, { error: 'failed' })).toEqual({ kind: 'loadError' })
  })
})

describe('emote lock', () => {
  it('locks channel emotes above the viewer tier only', () => {
    expect(isEmoteLocked(null, 0)).toBe(false)
    expect(isEmoteLocked(1, 0)).toBe(true)
    expect(isEmoteLocked(1, 1)).toBe(false)
    expect(isEmoteLocked(2, 1)).toBe(true)
    expect(isEmoteLocked(3, 3)).toBe(false)
  })
})

describe('errors', () => {
  const err = (code: string, details: Record<string, unknown> = {}, status = 409) => new ApiError(status, code, '', details)

  it('maps order refusals with string details', () => {
    expect(createOrderError(err('INVALID_STATE', { reason: 'ORDER_PENDING', orderId: 'x', tierLevel: '2' }))).toEqual({ kind: 'pendingOther', orderId: 'x', tierLevel: 2 })
    expect(createOrderError(err('INVALID_STATE', { reason: 'TIER_CHANGE', currentTier: '1', currentPeriodEnd: '2026-11-15T13:14:41Z' }))).toEqual({
      kind: 'tierChange',
      currentTier: 1,
      currentPeriodEnd: '2026-11-15T13:14:41Z',
    })
    expect(createOrderError(err('INVALID_STATE', { reason: 'MAX_PREPAID', currentPeriodEnd: 'x' }))).toEqual({ kind: 'maxPrepaid', currentPeriodEnd: 'x' })
    expect(createOrderError(err('INVALID_STATE', { reason: 'TIER_INACTIVE' }))).toEqual({ kind: 'tierInactive' })
    expect(createOrderError(err('CONFLICT', { limit: '5' }))).toEqual({ kind: 'tooManyPending', limit: 5 })
    expect(createOrderError(err('CONFLICT'))).toEqual({ kind: 'other' })
    expect(createOrderError(err('CANNOT_SUBSCRIBE_SELF', {}, 422))).toEqual({ kind: 'self' })
    expect(createOrderError(err('CHANNEL_SUSPENDED', {}, 403))).toEqual({ kind: 'suspended' })
    expect(createOrderError(err('NETWORK_ERROR', {}, 0))).toEqual({ kind: 'network' })
    expect(createOrderError(new Error('x'))).toEqual({ kind: 'other' })
  })

  it('maps payout refusals', () => {
    expect(payoutError(err('INVALID_STATE', { reason: 'INSUFFICIENT_BALANCE', available: '56050' }))).toEqual({ kind: 'insufficient', available: 56_050 })
    expect(payoutError(err('INVALID_STATE', { reason: 'PAYOUT_PENDING' }))).toEqual({ kind: 'pending' })
    expect(payoutError(err('VALIDATION_FAILED', { amount: 'MIN' }, 400))).toEqual({ kind: 'field', field: 'amount', code: 'MIN' })
  })
})

describe('payout form', () => {
  it('normalizes the account holder name', () => {
    expect(normalizeAccountName('  nguyễn   văn an')).toBe('NGUYEN VAN AN')
    expect(normalizeAccountName('Đặng Thị Ánh')).toBe('DANG THI ANH')
    expect(normalizeAccountName('an123!')).toBe('AN')
  })

  it('validates like the server', () => {
    const ok = { amount: 100_000, bankCode: 'VCB', accountNumber: '0123456789', accountName: 'NGUYEN VAN AN' }
    expect(validatePayout(ok, { min: 100_000, available: 156_050 })).toEqual({})
    expect(validatePayout({ ...ok, amount: 50_000 }, { min: 100_000, available: 156_050 })).toEqual({ amount: 'min' })
    expect(validatePayout({ ...ok, amount: 200_000 }, { min: 100_000, available: 156_050 })).toEqual({ amount: 'over' })
    expect(validatePayout({ amount: null, bankCode: '', accountNumber: '12345', accountName: 'A' }, { min: 100_000, available: 0 })).toEqual({
      amount: 'min',
      bankCode: 'required',
      accountNumber: 'format',
      accountName: 'length',
    })
  })

  it('decides what the form can do', () => {
    const s = parseSummary({ balance: { amount: 56_050 }, available: { amount: 56_050 }, payoutMin: { amount: 100_000 } })
    expect(payoutFormState({ summary: s, hasPending: false, suspended: false })).toBe('insufficient')
    expect(payoutFormState({ summary: { ...s, available: { amount: 156_050, currency: 'VND' } }, hasPending: false, suspended: false })).toBe('open')
    expect(payoutFormState({ summary: s, hasPending: true, suspended: false })).toBe('pending')
    expect(payoutFormState({ summary: { ...s, balance: { amount: -20_000, currency: 'VND' } }, hasPending: false, suspended: false })).toBe('negative')
    expect(payoutFormState({ summary: s, hasPending: false, suspended: true })).toBe('suspended')
  })

  it('labels ledger entries and signs them by direction', () => {
    const e = (kind: LedgerEntry['kind'], direction: LedgerEntry['direction']): LedgerEntry => ({
      id: '1',
      createdAt: '',
      kind,
      direction,
      amount: { amount: 2_950, currency: 'VND' },
      source: 'CHARGE',
      invoiceNumber: null,
      payoutId: null,
      payoutCode: null,
    })
    expect(ledgerLabel(e('SUB_REVENUE', 'CREDIT'))).toBe('revenue')
    expect(ledgerLabel(e('SUB_REVENUE', 'DEBIT'))).toBe('revenueReversed')
    expect(ledgerLabel(e('PLATFORM_FEE', 'DEBIT'))).toBe('fee')
    expect(ledgerLabel(e('PLATFORM_FEE', 'CREDIT'))).toBe('feeRefunded')
    expect(ledgerLabel(e('PAYOUT_HOLD', 'DEBIT'))).toBe('payoutHold')
    expect(ledgerLabel(e('PAYOUT_REVERSAL', 'CREDIT'))).toBe('payoutReversal')
    expect(signedAmount(e('PLATFORM_FEE', 'DEBIT'))).toBe(-2_950)
    expect(signedAmount(e('PAYOUT_REVERSAL', 'CREDIT'))).toBe(2_950)
  })

  it('parses hold / reversal entries and drops the retired PAYOUT kind', () => {
    const page = parseLedgerPage({
      items: [
        { id: '1', kind: 'PAYOUT_HOLD', direction: 'DEBIT', amount: { amount: 100_000 }, payoutCode: 'PO-0012' },
        { id: '2', kind: 'PAYOUT_REVERSAL', direction: 'CREDIT', amount: { amount: 100_000 }, source: 'PAYOUT' },
        { id: '3', kind: 'PAYOUT', direction: 'DEBIT', amount: { amount: 1 } },
      ],
    })
    expect(page.items.map((e) => [e.kind, e.source])).toEqual([
      ['PAYOUT_HOLD', 'PAYOUT'],
      ['PAYOUT_REVERSAL', 'PAYOUT'],
    ])
  })

  it('parses the payout lifecycle and finds the open / retryable one', () => {
    const paid = parsePayout({ id: 'p1', status: 'PAID', provider: 'MANUAL', providerRef: 'FT123', paidAt: '2026-11-27T10:00:00Z', settledAt: '2026-11-27T10:00:00Z' })!
    expect(paid).toMatchObject({ status: 'PAID', provider: 'MANUAL', providerRef: 'FT123', failureReason: null, paidAt: '2026-11-27T10:00:00Z' })
    const failed = parsePayout({ id: 'p2', status: 'FAILED', failureReason: 'Sai số tài khoản người nhận' })!
    expect(failed).toMatchObject({ status: 'FAILED', failureReason: 'Sai số tài khoản người nhận', providerRef: null, settledAt: null })
    expect(parsePayout({ id: 'p3', status: 'WAT' })!.status).toBe('REQUESTED')

    expect((['REQUESTED', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED', 'FAILED'] as const).filter(isOpenPayout)).toEqual(['REQUESTED', 'APPROVED', 'PROCESSING'])
    expect(retryablePayout([failed, paid])).toBe(failed)
    expect(retryablePayout([{ ...failed, status: 'REJECTED' }])?.id).toBe('p2')
    expect(retryablePayout([paid, failed])).toBeNull()
    expect(retryablePayout([])).toBeNull()
  })
})

describe('parse', () => {
  it('reads orders, tiers and realtime updates defensively', () => {
    expect(parseOrder({ id: 'o', status: 'WAT', paymentMethod: null, amount: { amount: 59000, currency: 'VND' } })).toMatchObject({ status: 'PENDING', paymentMethod: null, amount: { amount: 59_000 } })
    expect(parseTierList({ items: [{ id: 'b', level: 3 }, { id: 'a', level: 1 }, { id: 'x', level: 9 }] }).map((t) => t.level)).toEqual([1, 3])
    expect(parsePaymentUpdate({ orderId: 'o', status: 'PAID', subscription: { id: 's', channelId: 'c', tier: 1, status: 'ACTIVE', currentPeriodEnd: '2026-11-15T00:00:00Z' } })).toMatchObject({
      status: 'PAID',
      subscription: { tier: 1, channelId: 'c' },
    })
    expect(parsePaymentUpdate({ status: 'PAID' })).toBeNull()
    expect(parseSummary({ subscribers: { tier1: 1, tier2: '2' } }).subscribers).toEqual({ tier1: 1, tier2: 2, tier3: 0, total: 3 })
  })
})
