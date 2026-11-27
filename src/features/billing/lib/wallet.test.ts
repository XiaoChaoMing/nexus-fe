import { describe, expect, it } from 'vitest'
import { giftError } from '@/features/billing/lib/errors'
import { parseGiftItems, parseLedgerPage, parseOrder, parseSentGift, parseSummary, parseWallet, parseWalletPage } from '@/features/billing/lib/parse'
import { ledgerLabel } from '@/features/billing/lib/payout'
import { resultView } from '@/features/billing/lib/state'
import { giftMessageLength, giftQuantity, topupAmountError } from '@/features/billing/lib/wallet'
import { ApiError } from '@/lib/api-error'

const channel = { id: 'c1', handle: 'kaelen', displayName: 'Kaelen', avatarUrl: null }

describe('top-up orders (TSD donate §4.5)', () => {
  const topup = { id: 'o', orderType: 'TOPUP', invoiceNumber: 'NXL1', channelId: null, channel: null, tier: null, kind: null, amount: { amount: 100_000 }, status: 'PAID' }

  it('never fills in a default tier or channel for a top-up', () => {
    expect(parseOrder(topup)).toMatchObject({ orderType: 'TOPUP', channelId: null, channel: null, tier: null, kind: null, amount: { amount: 100_000 } })
    // Orders from before the field are subscriptions, read as before.
    expect(parseOrder({ id: 'o', channelId: 'c1', channel, tier: { id: 't', level: 2 }, kind: 'RENEW' })).toMatchObject({
      orderType: 'SUBSCRIPTION',
      channelId: 'c1',
      tier: { level: 2, name: 'Tier 2' },
      kind: 'RENEW',
    })
  })

  it('shows a paid top-up as success, never as a renewal or a review', () => {
    const order = parseOrder(topup)
    expect(resultView({ order, sub: null, error: null, elapsedMs: 0 })).toEqual({ kind: 'success', renew: false })
  })

  it('checks the amount range', () => {
    expect(topupAmountError(null)).toBe('required')
    expect(topupAmountError(9_999)).toBe('min')
    expect(topupAmountError(10_000)).toBeNull()
    expect(topupAmountError(5_000_000)).toBeNull()
    expect(topupAmountError(5_000_001)).toBe('max')
  })
})

describe('wallet and gifts', () => {
  it('reads the balance and the entries', () => {
    expect(parseWallet({ balance: { amount: -20000, currency: 'VND' } })).toEqual({ amount: -20_000, currency: 'VND' })
    const page = parseWalletPage({
      items: [
        { id: '1', kind: 'GIFT_SPEND', direction: 'DEBIT', amount: { amount: 50000 }, invoiceNumber: null, gift: { item: { name: 'Hoa hồng', icon: 'rose' }, quantity: 5, channel } },
        { id: '2', kind: 'TOPUP', amount: { amount: 100000 }, invoiceNumber: 'NXL1', gift: null },
        { id: '3', kind: 'WAT', amount: { amount: 1 } },
      ],
      nextCursor: 'n',
    })
    expect(page.nextCursor).toBe('n')
    expect(page.items).toHaveLength(2)
    expect(page.items[0]).toMatchObject({ kind: 'GIFT_SPEND', direction: 'DEBIT', gift: { item: { name: 'Hoa hồng', icon: 'rose' }, quantity: 5, channel: { handle: 'kaelen' } } })
    expect(page.items[1]).toMatchObject({ kind: 'TOPUP', direction: 'CREDIT', invoiceNumber: 'NXL1', gift: null })
  })

  it('reads gift items and the send answer', () => {
    const items = parseGiftItems({ items: [{ id: 'a', name: 'Tim', price: { amount: 1000 }, icon: 'heart', sortOrder: 1 }, { id: 'b', name: '', price: { amount: 1 } }, { id: 'c', name: 'Free', price: { amount: 0 } }] })
    expect(items).toEqual([{ id: 'a', name: 'Tim', price: { amount: 1000, currency: 'VND' }, icon: 'heart', sortOrder: 1 }])
    const sent = parseSentGift({
      gift: { id: 'g', item: { id: 'a', name: 'Hoa hồng', icon: 'rose' }, quantity: 5, unitPrice: { amount: 10000 }, total: { amount: 50000 }, message: 'Chúc stream vui!', channel },
      balance: { amount: 50000 },
    })
    expect(sent).toMatchObject({ gift: { quantity: 5, total: { amount: 50_000 }, message: 'Chúc stream vui!' }, balance: { amount: 50_000 } })
    expect(parseSentGift({ balance: { amount: 1 } })).toBeNull()
  })

  it('keeps the quantity and message within the limits', () => {
    expect(giftQuantity('5')).toBe(5)
    expect(giftQuantity('')).toBe(1)
    expect(giftQuantity(0)).toBe(1)
    expect(giftQuantity(120)).toBe(99)
    expect(giftMessageLength('  🌹🌹 ')).toBe(2)
  })

  it('maps gift refusals', () => {
    const err = (code: string, details: Record<string, unknown> = {}, status = 409) => new ApiError(status, code, '', details)
    expect(giftError(err('INVALID_STATE', { reason: 'INSUFFICIENT_FUNDS', balance: '20000' }))).toEqual({ kind: 'insufficient', balance: 20_000 })
    expect(giftError(err('INVALID_STATE', { reason: 'GIFT_INACTIVE' }))).toEqual({ kind: 'inactive' })
    expect(giftError(err('CANNOT_GIFT_SELF', {}, 422))).toEqual({ kind: 'self' })
    expect(giftError(err('CHANNEL_SUSPENDED', {}, 403))).toEqual({ kind: 'suspended' })
    expect(giftError(err('VALIDATION_FAILED', { quantity: 'MAX' }, 400))).toEqual({ kind: 'field', field: 'quantity', code: 'MAX' })
    expect(giftError(err('NETWORK_ERROR', {}, 0))).toEqual({ kind: 'network' })
    expect(giftError(new Error('x'))).toEqual({ kind: 'other' })
  })
})

describe('Studio gift revenue', () => {
  it('keeps GIFT_REVENUE ledger entries and the gifts total', () => {
    const page = parseLedgerPage({ items: [{ id: '1', kind: 'GIFT_REVENUE', direction: 'CREDIT', amount: { amount: 50000 } }] })
    expect(page.items[0]).toMatchObject({ kind: 'GIFT_REVENUE', source: 'GIFT' })
    expect(ledgerLabel(page.items[0])).toBe('giftRevenue')
    expect(parseSummary({ gross: { amount: 109000 }, gifts: { amount: 50000 } }).gifts).toEqual({ amount: 50_000, currency: 'VND' })
  })
})
