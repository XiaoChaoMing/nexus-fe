import { describe, expect, it } from 'vitest'
import { NOTIFICATION_TYPES } from '../types'
import { parseNotification, parseSettings } from './parse'
import { failureKey, sentenceOf } from './sentence'

const channel = { id: 'c1', handle: 'kaelen', displayName: 'Kaelen', avatarUrl: null }
const fallbacks = { channel: 'Một kênh', person: 'Một người dùng' }

function sub(payload: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return parseNotification({ id: 'n', type: 'SUBSCRIPTION', payload, createdAt: '2026-11-12T13:00:00Z', ...extra })!
}

describe('SUBSCRIPTION notifications (GĐ6)', () => {
  it('has nine settings rows, SUBSCRIPTION last', () => {
    expect(NOTIFICATION_TYPES).toHaveLength(9)
    expect(NOTIFICATION_TYPES[8]).toBe('SUBSCRIPTION')
    const s = parseSettings({ items: [{ type: 'SUBSCRIPTION', inApp: true, email: true }, { type: 'CREATOR_LIVE', inApp: true, email: true }], emailVerified: true })
    expect(s.items.map((i) => i.type)).toEqual(['CREATOR_LIVE', 'SUBSCRIPTION'])
  })

  it('builds the sentence of every kind', () => {
    const paid = sub({ kind: 'PAYMENT_SUCCEEDED', channel, tier: 1, subAction: 'NEW', amount: 59000, currentPeriodEnd: '2026-11-15T13:14:41Z' })
    expect(sentenceOf(paid, fallbacks)).toMatchObject({ key: 'item.subPaid', values: { tier: 1, channel: 'Kaelen' } })
    expect(sentenceOf(sub({ kind: 'PAYMENT_SUCCEEDED', channel, tier: 1, subAction: 'RENEW' }), fallbacks).key).toBe('item.subRenewed')
    expect(sentenceOf(sub({ kind: 'PAYMENT_CONFIRMED_LATE', channel, tier: 2 }), fallbacks).key).toBe('item.subLate')
    expect(sentenceOf(sub({ kind: 'PAYMENT_UNDER_REVIEW', channel, tier: 2, amount: 119000 }), fallbacks).key).toBe('item.subReview')
    expect(sentenceOf(sub({ kind: 'PAYMENT_FAILED', channel, tier: 1, status: 'CANCELLED', failureReason: 'CANCELLED_BY_USER' }), fallbacks)).toMatchObject({
      key: 'item.subFailed',
      values: { reason: 'CANCELLED_BY_USER' },
    })
    expect(sentenceOf(sub({ kind: 'PAYMENT_VOIDED', channel, tier: 1, amount: 59000, subscriptionStatus: 'EXPIRED' }), fallbacks).key).toBe('item.subVoidedEnded')
    expect(sentenceOf(sub({ kind: 'PAYMENT_VOIDED', channel, tier: 1, amount: 59000, subscriptionStatus: 'ACTIVE' }), fallbacks).key).toBe('item.subVoided')
    expect(sentenceOf(sub({ kind: 'SUB_EXPIRING', channel, tier: 1, currentPeriodEnd: '2026-11-15T12:59:00Z', price: 59000, renewable: true }), fallbacks)).toMatchObject({
      key: 'item.subExpiring',
      values: { count: 3 },
    })
    expect(sentenceOf(sub({ kind: 'SUB_EXPIRED', channel, tier: 1, reason: 'PERIOD_ENDED' }), fallbacks).key).toBe('item.subExpired')
    expect(sentenceOf(sub({ kind: 'NEW_SUBSCRIBER', channelId: 'c1', lastSubscriber: { id: 'u', username: 'an' }, tier: 1 }), fallbacks)).toEqual({ key: 'item.subNew', values: { name: 'an', tier: 1 } })
    expect(sentenceOf(sub({ kind: 'NEW_SUBSCRIBER', lastSubscriber: { id: 'u', username: 'an' }, tier: 1 }, { groupCount: 5 }), fallbacks)).toEqual({
      key: 'item.subNewGrouped',
      values: { name: 'an', count: 4 },
    })
  })

  it('drops unknown kinds and maps failure reasons', () => {
    expect(sub({ kind: 'WAT' }).payload).toEqual({ type: 'UNKNOWN' })
    expect(failureKey('EXPIRED', 'EXPIRED')).toBe('EXPIRED')
    expect(failureKey('CANCELLED', '')).toBe('CANCELLED_BY_USER')
    expect(failureKey('FAILED', 'DECLINED')).toBe('DECLINED')
    expect(failureKey('FAILED', 'nope')).toBe('UNKNOWN')
  })

  it('keeps the app paths of billing links', () => {
    expect(sub({ kind: 'SUB_EXPIRING', channel, tier: 1 }, { link: '/kaelen?subscribe=renew' }).link).toBe('/kaelen?subscribe=renew')
    expect(sub({ kind: 'PAYMENT_FAILED', channel, tier: 1 }, { link: '/settings/payments' }).link).toBe('/settings/payments')
  })
})
