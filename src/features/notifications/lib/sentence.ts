import { minutesUntil } from '@/features/notifications/lib/center'
import type { AppNotification, ChannelRef, PersonRef } from '@/features/notifications/types'
import { daysUntil, formatDate, formatDay, formatVnd } from '@/lib/format'

type ItemKey =
  | 'item.creatorLive'
  | 'item.streamStarting'
  | 'item.scheduleCancelled'
  | 'item.scheduleMoved'
  | 'item.scheduleSeries'
  | 'item.scheduleCreated'
  | 'item.mention'
  | 'item.mentionGrouped'
  | 'item.follower'
  | 'item.followerGrouped'
  | 'item.creatorApproved'
  | 'item.creatorRejected'
  | 'item.creatorRejectedNoReason'
  | 'item.reportResolved'
  | 'item.reportDismissed'
  | 'item.channelSuspended'
  | 'item.channelRestored'
  | 'item.streamTakedown'
  | 'item.streamTakedownNoTitle'
  | 'item.unknown'
  | 'item.subPaid'
  | 'item.subRenewed'
  | 'item.subLate'
  | 'item.subReview'
  | 'item.subFailed'
  | 'item.subVoided'
  | 'item.subVoidedEnded'
  | 'item.subExpiring'
  | 'item.subExpired'
  | 'item.subNew'
  | 'item.subNewGrouped'
  | 'item.payoutPaid'
  | 'item.payoutFailed'
  | 'item.payoutRejected'
  | 'item.giftReceived'
  | 'item.giftReceivedGrouped'
  | 'item.topupSucceeded'
  | 'item.topupFailed'
  | 'item.topupVoided'

export type Sentence = { key: ItemKey; values: Record<string, string | number> }

const hm = (iso: string) => formatDate(iso, { hour: '2-digit', minute: '2-digit' })
/** "21:00, Thứ 7 18/10" */
const movedWhen = (iso: string) => `${hm(iso)}, ${formatDate(iso, { weekday: 'short', day: '2-digit', month: '2-digit' })}`
/** "Thứ 6, 17/10 · 20:00" */
const createdWhen = (iso: string) => `${formatDate(iso, { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${hm(iso)}`

/** NXL-E §7.4: the sentence of each type, built from its payload (bold names, plain titles). */
export function sentenceOf(n: AppNotification, fallbacks: { channel: string; person: string }): Sentence {
  const ch = (c: ChannelRef | null) => c?.displayName || c?.handle || fallbacks.channel
  const who = (p: PersonRef | null) => p?.displayName || p?.username || fallbacks.person
  const p = n.payload
  switch (p.type) {
    case 'CREATOR_LIVE':
      return { key: 'item.creatorLive', values: { channel: ch(p.channel), title: p.title } }
    case 'STREAM_STARTING':
      return { key: 'item.streamStarting', values: { channel: ch(p.channel), title: p.title, count: minutesUntil(p.occurrenceAt, n.createdAt) } }
    case 'SCHEDULE':
      switch (p.reason) {
        case 'CANCELLED':
          return { key: 'item.scheduleCancelled', values: { channel: ch(p.channel), title: p.title, time: p.occurrenceAt ? hm(p.occurrenceAt) : '' } }
        case 'MOVED':
          return { key: 'item.scheduleMoved', values: { channel: ch(p.channel), title: p.title, when: p.newOccurrenceAt ? movedWhen(p.newOccurrenceAt) : '' } }
        case 'CREATED':
          return { key: 'item.scheduleCreated', values: { channel: ch(p.channel), title: p.title, when: p.occurrenceAt ? createdWhen(p.occurrenceAt) : '' } }
        default:
          return { key: 'item.scheduleSeries', values: { title: p.title } }
      }
    case 'MENTION': {
      const values = { sender: who(p.lastSender), channel: ch(p.channel), excerpt: p.excerpt }

      return n.groupCount > 1 ? { key: 'item.mentionGrouped', values: { ...values, count: n.groupCount } } : { key: 'item.mention', values }
    }
    case 'NEW_FOLLOWER':
      return n.groupCount > 1
        ? { key: 'item.followerGrouped', values: { name: who(p.lastFollower), count: n.groupCount - 1 } }
        : { key: 'item.follower', values: { name: who(p.lastFollower) } }
    case 'CREATOR_APPLICATION':
      if (p.result === 'APPROVED') return { key: 'item.creatorApproved', values: {} }

      return p.reason ? { key: 'item.creatorRejected', values: { reason: p.reason } } : { key: 'item.creatorRejectedNoReason', values: {} }
    case 'REPORT_RESULT':
      return { key: p.result === 'DISMISSED' ? 'item.reportDismissed' : 'item.reportResolved', values: {} }
    case 'SYSTEM':
      if (p.kind === 'CHANNEL_SUSPENDED') return { key: 'item.channelSuspended', values: { reason: p.reason } }
      if (p.kind === 'CHANNEL_RESTORED') return { key: 'item.channelRestored', values: {} }

      return p.title ? { key: 'item.streamTakedown', values: { title: p.title } } : { key: 'item.streamTakedownNoTitle', values: {} }
    case 'SUBSCRIPTION':
      return subscriptionSentence(n, p, ch, fallbacks.person)
    default:
      return { key: 'item.unknown', values: {} }
  }
}

/** The failure reasons of the result page, as the tail of "Thanh toán chưa hoàn tất … — …" (brief N1). */
const FAILURE_KEYS = ['CANCELLED_BY_USER', 'DECLINED', 'EXPIRED', 'AMOUNT_MISMATCH', 'PROVIDER_ERROR', 'UNKNOWN'] as const
export type FailureKey = (typeof FAILURE_KEYS)[number]

export function failureKey(status: string, reason: string): FailureKey {
  if (status === 'CANCELLED') return 'CANCELLED_BY_USER'
  if (status === 'EXPIRED') return 'EXPIRED'

  return (FAILURE_KEYS as readonly string[]).includes(reason) ? (reason as FailureKey) : 'UNKNOWN'
}

type SubPayload = Extract<AppNotification['payload'], { type: 'SUBSCRIPTION' }>

function subscriptionSentence(n: AppNotification, p: SubPayload, ch: (c: ChannelRef | null) => string, someone: string): Sentence {
  const until = (iso: string | null) => (iso ? formatDay(iso) : '')
  switch (p.kind) {
    case 'PAYMENT_SUCCEEDED':
      return { key: p.subAction === 'RENEW' ? 'item.subRenewed' : 'item.subPaid', values: { tier: p.tier, channel: ch(p.channel), date: until(p.currentPeriodEnd) } }
    case 'PAYMENT_CONFIRMED_LATE':
      return { key: 'item.subLate', values: { tier: p.tier, channel: ch(p.channel), date: until(p.currentPeriodEnd) } }
    case 'PAYMENT_UNDER_REVIEW':
      return { key: 'item.subReview', values: { tier: p.tier, channel: ch(p.channel), amount: formatVnd(p.amount) } }
    case 'PAYMENT_FAILED':
      return { key: 'item.subFailed', values: { tier: p.tier, channel: ch(p.channel), reason: failureKey(p.status, p.failureReason) } }
    case 'PAYMENT_VOIDED':
      return { key: p.subscriptionStatus === 'EXPIRED' ? 'item.subVoidedEnded' : 'item.subVoided', values: { tier: p.tier, channel: ch(p.channel), amount: formatVnd(p.amount) } }
    case 'SUB_EXPIRING':
      return {
        key: 'item.subExpiring',
        values: { tier: p.tier, channel: ch(p.channel), count: p.currentPeriodEnd ? Math.max(1, daysUntil(p.currentPeriodEnd, Date.parse(n.createdAt))) : 3, date: p.currentPeriodEnd ? formatDate(p.currentPeriodEnd, { day: '2-digit', month: '2-digit' }) : '' },
      }
    case 'SUB_EXPIRED':
      return { key: 'item.subExpired', values: { tier: p.tier, channel: ch(p.channel) } }
    case 'NEW_SUBSCRIBER': {
      const name = p.lastSubscriber?.username || p.lastSubscriber?.displayName || someone

      return n.groupCount > 1 ? { key: 'item.subNewGrouped', values: { name, count: n.groupCount - 1 } } : { key: 'item.subNew', values: { name, tier: p.tier } }
    }
    case 'PAYOUT_PAID':
      return { key: 'item.payoutPaid', values: { code: p.code, amount: formatVnd(p.amount), reference: p.reference ?? '—' } }
    case 'PAYOUT_FAILED':
      return { key: 'item.payoutFailed', values: { code: p.code, amount: formatVnd(p.amount), reason: p.reason ?? '—' } }
    case 'PAYOUT_REJECTED':
      return { key: 'item.payoutRejected', values: { code: p.code, amount: formatVnd(p.amount), reason: p.reason ?? '—' } }
    case 'GIFT_RECEIVED': {
      const name = p.lastSender?.username || p.lastSender?.displayName || someone

      return n.groupCount > 1
        ? { key: 'item.giftReceivedGrouped', values: { name, count: n.groupCount - 1 } }
        : { key: 'item.giftReceived', values: { name, quantity: p.quantity, item: p.itemName, amount: formatVnd(p.total) } }
    }
    case 'TOPUP_SUCCEEDED':
      return { key: 'item.topupSucceeded', values: { amount: formatVnd(p.amount), invoice: p.invoiceNumber } }
    case 'TOPUP_FAILED':
      return { key: 'item.topupFailed', values: { invoice: p.invoiceNumber } }
    case 'TOPUP_VOIDED':
      return { key: 'item.topupVoided', values: { amount: formatVnd(p.amount), invoice: p.invoiceNumber } }
  }
}
