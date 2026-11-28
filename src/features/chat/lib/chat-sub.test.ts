import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState, type ChatState } from './chat-state'
import { parseChatEvent, parseChatSnapshot, parseEmotes } from './parse'
import type { ChatMe } from '../types'

const me: ChatMe = {
  role: 'VIEWER',
  badges: [],
  color: null,
  canSend: false,
  reason: 'CHAT_SUBS_ONLY',
  retryAfterSec: null,
  until: null,
  requiredMin: null,
  canModerate: false,
  restriction: null,
  subTier: 0,
  emoteTier: 0,
}

describe('chat × Subscription (GĐ6)', () => {
  it('reads the Sub tiers of the snapshot', () => {
    const s = parseChatSnapshot({ room: { status: 'OPEN' }, me: { role: 'SUBSCRIBER', canSend: true, subTier: 2, emoteTier: '2', badges: ['SUB_T2'] } })
    expect(s.me).toMatchObject({ subTier: 2, emoteTier: 2, badges: ['SUB_T2'] })
    expect(parseChatSnapshot({ me: { role: 'VIEWER', subTier: 9 } }).me?.subTier).toBe(0)
  })

  it('reads channel emotes with their tier', () => {
    const items = parseEmotes({
      items: [
        { id: 'a', code: 'kaelenGG', imageUrl: '/emotes/channel/gg.webp', channelId: 'c1', tierRequired: 1, scope: 'CHANNEL' },
        { id: 'b', code: 'Kappa', imageUrl: '/emotes/kappa.webp', channelId: null, tierRequired: null },
      ],
    })
    expect(items.map((e) => [e.code, e.channelId, e.tierRequired, e.scope])).toEqual([
      ['kaelenGG', 'c1', 1, 'CHANNEL'],
      ['Kappa', null, null, 'GLOBAL'],
    ])
  })

  it('turns SUB_NEW / SUB_RENEW into Sub lines', () => {
    expect(parseChatEvent('system', { type: 'SUB_NEW', text: '@an vừa subscribe Tier 1', meta: { userId: 'u', username: 'an', tier: 1 } })).toEqual({
      type: 'system',
      text: '@an vừa subscribe Tier 1',
      sub: { kind: 'NEW', userId: 'u', username: 'an', tier: 1 },
    })
    expect(parseChatEvent('system', { type: 'SUB_RENEW', text: 'x', meta: { username: 'an', tier: '2' } })).toMatchObject({ sub: { kind: 'RENEW', tier: 2 } })
    // Without usable meta the server text is shown as before.
    expect(parseChatEvent('system', { type: 'SUB_NEW', text: 'x', meta: {} })).toEqual({ type: 'system', text: 'x' })
    const s = chatReducer({ ...initialChatState, phase: 'ready' }, { type: 'batch', events: [parseChatEvent('system', { type: 'SUB_NEW', text: 't', meta: { username: 'an', tier: 1 } })!], myId: null, myUsername: null })
    expect(s.items[0]).toMatchObject({ kind: 'notice', notice: { type: 'sub', sub: { username: 'an', tier: 1 } } })
  })

  it('turns GIFT into a gift line, the message null when hidden', () => {
    const meta = { userId: 'u', username: 'an', itemName: 'Hoa hồng', icon: 'rose', quantity: 5, total: 50000, message: 'Chúc stream vui!' }
    expect(parseChatEvent('system', { type: 'GIFT', text: '@an tặng 5 × Hoa hồng (50.000 ₫): Chúc stream vui!', meta })).toEqual({
      type: 'system',
      text: '@an tặng 5 × Hoa hồng (50.000 ₫): Chúc stream vui!',
      gift: { userId: 'u', username: 'an', itemName: 'Hoa hồng', icon: 'rose', quantity: 5, total: 50_000, message: 'Chúc stream vui!' },
    })
    expect(parseChatEvent('system', { type: 'GIFT', text: 'x', meta: { ...meta, message: null, quantity: '2' } })).toMatchObject({ gift: { quantity: 2, message: null } })
    // Without usable meta the server text is shown as before.
    expect(parseChatEvent('system', { type: 'GIFT', text: 'x', meta: { username: 'an' } })).toEqual({ type: 'system', text: 'x' })
    const s = chatReducer({ ...initialChatState, phase: 'ready' }, { type: 'batch', events: [parseChatEvent('system', { type: 'GIFT', text: 't', meta })!], myId: null, myUsername: null })
    expect(s.items[0]).toMatchObject({ kind: 'notice', notice: { type: 'gift', gift: { username: 'an', quantity: 5, total: 50_000 } } })
  })

  it('opens Subs-only and unlocks the tier after a payment for the room', () => {
    let s: ChatState = chatReducer(initialChatState, { type: 'snapshot', now: 0, snapshot: { room: { status: 'OPEN', mode: { slowSec: 0, followersMin: null, subsOnly: true, blockLinks: false, guestChat: false }, pinned: null }, me } })
    expect(s.lock).toEqual({ kind: 'subs' })
    s = chatReducer(s, { type: 'subscribed', tier: 1 })
    expect(s.lock).toBeNull()
    expect(s.me).toMatchObject({ subTier: 1, emoteTier: 1, badges: ['SUB_T1'], canSend: true })
    // A Mod keeps the higher emote tier it already had.
    const mod = chatReducer({ ...s, me: { ...s.me!, emoteTier: 3, badges: ['MODERATOR', 'SUB_T1'] } }, { type: 'subscribed', tier: 2 })
    expect(mod.me).toMatchObject({ subTier: 2, emoteTier: 3, badges: ['MODERATOR', 'SUB_T2'] })
    expect(chatReducer(s, { type: 'subscribed', tier: 7 })).toBe(s)
  })
})
