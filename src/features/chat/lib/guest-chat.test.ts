import { describe, expect, it } from 'vitest'
import { visibleBadges } from './appearance'
import { chatReducer, initialChatState, LOCAL_GUEST_ID, type ChatAction, type ChatState, type IncomingEvent } from './chat-state'
import { checkDraft } from './compose'
import { CHAT_LIMITS } from './constants'
import { composerView, errorEffect, type ComposerInput } from './errors'
import { cleanGuestName, guestName, guestNameError, isGuestName, rememberGuestName, resetGuestNameMemory } from './guest-name'
import { parseBadge, parseChatEvent, parseMode } from './parse'
import type { ChatMessage, ChatMode } from '../types'

const MODE: ChatMode = { slowSec: 0, followersMin: null, subsOnly: false, blockLinks: false, guestChat: true }

function run(state: ChatState, ...actions: ChatAction[]): ChatState {
  return actions.reduce(chatReducer, state)
}

/** A guest's batch: no account id or username. */
function batch(...events: IncomingEvent[]): ChatAction {
  return { type: 'batch', events, myId: null, myUsername: null }
}

function guestLine(over: Partial<ChatMessage> = {}, user: Partial<ChatMessage['user']> = {}): ChatMessage {
  return {
    id: 'srv1',
    streamId: 's1',
    user: { id: 'gkey-1', username: '', displayName: 'Mèo Con', color: null, badges: ['GUEST'], ...user },
    body: 'xin chào',
    fragments: [{ type: 'text', text: 'xin chào' }],
    type: 'NORMAL',
    createdAt: '2026-11-28T10:00:00Z',
    deleted: false,
    pinned: false,
    clientMsgId: null,
    ...over,
  }
}

const optimistic = guestLine({ id: 'local:c1', clientMsgId: 'c1' }, { id: LOCAL_GUEST_ID })
const ready = run(initialChatState, { type: 'history', messages: [] }, { type: 'snapshot', now: 0, snapshot: { room: { status: 'OPEN', mode: { ...MODE, guestChat: false }, pinned: null }, me: null } })

describe('guest chat payloads', () => {
  it('mode.guestChat defaults to false; GUEST is a known badge', () => {
    expect(parseMode({ slowSec: 0 }).guestChat).toBe(false)
    expect(parseMode({ guestChat: true }).guestChat).toBe(true)
    expect(parseMode({ guestChat: 'true' }).guestChat).toBe(false)
    expect(parseBadge('guest')).toBe('GUEST')
    expect(parseChatEvent('mode_change', { ...MODE })).toEqual({ type: 'mode_change', mode: MODE })
  })

  it("a guest's message keeps its nickname and badge", () => {
    const ev = parseChatEvent('message', { id: 'm', user: { id: 'k', username: '', displayName: 'Mèo Con', badges: ['GUEST'] }, body: 'hi', type: 'NORMAL' })
    expect(ev).toMatchObject({ message: { user: { id: 'k', username: '', displayName: 'Mèo Con', badges: ['GUEST'] } } })
  })

  it('the Guest badge is always shown, first', () => {
    expect(visibleBadges(['VERIFIED', 'SUB_T1', 'VIP', 'GUEST'])).toEqual(['GUEST', 'VIP', 'SUB_T1'])
  })

  it('a guest message is at most 200 characters', () => {
    expect(checkDraft('a'.repeat(200), CHAT_LIMITS.guestMaxChars).ok).toBe(true)
    expect(checkDraft('a'.repeat(201), CHAT_LIMITS.guestMaxChars)).toEqual({ ok: false, reason: 'tooLong' })
    expect(checkDraft('a'.repeat(201)).ok).toBe(true)
  })
})

describe('guest nickname', () => {
  it.each([
    ['', 'REQUIRED'],
    ['   ', 'REQUIRED'],
    ['ab', 'LENGTH'],
    ['a'.repeat(21), 'LENGTH'],
    ['mèo@con', 'FORMAT'],
    ['http://x.y', 'FORMAT'],
    ['___', 'FORMAT'],
    ['Mèo Con', null],
    ['  Mèo   Con_1.2-3 ', null],
    ['Nguyễn Văn An', null],
  ])('%j → %s', (raw, error) => {
    expect(guestNameError(raw)).toBe(error)
    expect(isGuestName(raw)).toBe(error === null)
  })

  it('is cleaned like the server does (NFC, spaces collapsed)', () => {
    expect(cleanGuestName('  Mèo   Con ')).toBe('Mèo Con')
    // 20 characters once collapsed, although longer as typed.
    expect(guestNameError(`${'a'.repeat(10)}     ${'b'.repeat(9)}`)).toBeNull()
  })

  it('is remembered in storage, or in memory when storage is blocked', () => {
    resetGuestNameMemory()
    const data = new Map<string, string>()
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
    expect(guestName(store)).toBeNull()
    rememberGuestName('  Mèo  Con ', store)
    expect(data.get('nxl.guestName')).toBe('Mèo Con')
    expect(guestName(store)).toBe('Mèo Con')
    rememberGuestName('x', store)
    expect(guestName(store)).toBe('Mèo Con')
    const blocked = {
      getItem: (): string | null => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    rememberGuestName('Cáo Lửa', blocked)
    expect(guestName(blocked)).toBe('Cáo Lửa')
    resetGuestNameMemory()
  })
})

describe('guest errors', () => {
  it.each(['REQUIRED', 'LENGTH', 'FORMAT', 'TAKEN', 'BLOCKED'])('VALIDATION_FAILED guestName %s asks for another nickname', (reason) => {
    expect(errorEffect('VALIDATION_FAILED', { guestName: reason })).toEqual({ guestName: reason })
  })

  it('an unknown nickname reason reads as FORMAT; without guestName it is the body', () => {
    expect(errorEffect('VALIDATION_FAILED', { guestName: 'WEIRD' })).toEqual({ guestName: 'FORMAT' })
    expect(errorEffect('VALIDATION_FAILED', { body: 'LENGTH' })).toEqual({ notice: { kind: 'invalid' } })
  })

  it('slow mode, IP rate limit and links for guests', () => {
    expect(errorEffect('CHAT_SLOW_MODE', { retryAfterSec: '10' }, 0)).toEqual({ cooldownUntil: 10_000, notice: { kind: 'slow', untilMs: 10_000 } })
    expect(errorEffect('RATE_LIMITED', { retryAfterSec: 30 }, 0)).toEqual({ cooldownUntil: 30_000, notice: { kind: 'rateLimited', untilMs: 30_000 } })
    expect(errorEffect('CHAT_CONTENT_BLOCKED', { reason: 'LINK' })).toEqual({ notice: { kind: 'contentBlocked', reason: 'LINK' }, blocked: 'LINK' })
  })
})

describe('composerView for a guest', () => {
  const base: ComposerInput = { signedIn: false, connection: 'open', roomStatus: 'OPEN', streamEnded: false, lock: null, cooldownUntil: null, now: 0, mode: MODE }

  it('guest chat off (or no mode yet): the sign-in button', () => {
    expect(composerView({ ...base, mode: { ...MODE, guestChat: false } })).toEqual({ kind: 'guest' })
    expect(composerView({ ...base, mode: null })).toEqual({ kind: 'guest' })
    expect(composerView({ ...base, mode: undefined })).toEqual({ kind: 'guest' })
  })

  it('guest chat on: the input, with the slow-mode countdown', () => {
    expect(composerView(base)).toEqual({ kind: 'ready', cooldownSec: 0 })
    expect(composerView({ ...base, cooldownUntil: 9_200 })).toEqual({ kind: 'ready', cooldownSec: 10 })
    expect(composerView({ ...base, connection: 'reconnecting' })).toEqual({ kind: 'offline', reason: 'reconnecting' })
  })

  it('Followers-only / Subs-only: sign in to chat in this mode', () => {
    expect(composerView({ ...base, mode: { ...MODE, followersMin: 0 } })).toEqual({ kind: 'guest', byMode: true })
    expect(composerView({ ...base, mode: { ...MODE, subsOnly: true } })).toEqual({ kind: 'guest', byMode: true })
    expect(composerView({ ...base, lock: { kind: 'followers', requiredMin: 10 } })).toEqual({ kind: 'guest', byMode: true })
    expect(composerView({ ...base, lock: { kind: 'subs' } })).toEqual({ kind: 'guest', byMode: true })
  })

  it('timeout and ban lock the input like an account', () => {
    expect(composerView({ ...base, lock: { kind: 'banned' } })).toEqual({ kind: 'locked', lock: { kind: 'banned' } })
    const timeout = { kind: 'timeout', until: '1970-01-01T00:01:00Z' } as const
    expect(composerView({ ...base, lock: timeout })).toEqual({ kind: 'locked', lock: timeout })
    expect(composerView({ ...base, lock: timeout, now: 60_000 }).kind).toBe('ready')
  })

  it('read-only still wins', () => {
    expect(composerView({ ...base, streamEnded: true })).toEqual({ kind: 'locked', lock: { kind: 'readOnly' } })
  })
})

describe('chatReducer for a guest', () => {
  it('a mode change of guestChat only updates the mode, without a line', () => {
    const s = run(ready, batch({ type: 'mode_change', mode: MODE }))
    expect(s.room?.mode.guestChat).toBe(true)
    expect(s.items).toHaveLength(0)
    expect(run(s, batch({ type: 'mode_change', mode: MODE }))).toBe(s)
  })

  it('a mode change of guestChat and slow mode gets one line', () => {
    const s = run(ready, batch({ type: 'mode_change', mode: { ...MODE, slowSec: 10 } }))
    expect(s.room?.mode).toMatchObject({ guestChat: true, slowSec: 10 })
    expect(s.items).toHaveLength(1)
  })

  it("the guest's message arriving before its ack replaces the pending line", () => {
    let s = run(ready, { type: 'send', message: optimistic, clientMsgId: 'c1', slowSec: 10, now: 0 })
    s = run(s, batch({ type: 'message', message: guestLine() }), batch({ type: 'ack', clientMsgId: 'c1', messageId: 'srv1' }))
    expect(s.items).toHaveLength(1)
    expect(s.items[0]).toMatchObject({ delivery: 'DELIVERED', clientMsgId: 'c1', message: { id: 'srv1', user: { id: 'gkey-1' } } })
  })

  it('ack first, then the broadcast copy: one line with the server author', () => {
    let s = run(ready, { type: 'send', message: optimistic, clientMsgId: 'c1', slowSec: 10, now: 0 })
    s = run(s, batch({ type: 'ack', clientMsgId: 'c1', messageId: 'srv1' }), batch({ type: 'message', message: guestLine() }))
    expect(s.items).toHaveLength(1)
    expect(s.items[0]).toMatchObject({ message: { user: { id: 'gkey-1' } } })
  })

  it('another guest or an account with the same text is another line', () => {
    let s = run(ready, { type: 'send', message: optimistic, clientMsgId: 'c1', slowSec: 10, now: 0 })
    s = run(s, batch({ type: 'message', message: guestLine({ id: 'srv2' }, { id: 'gkey-2', displayName: 'Cáo Lửa' }) }))
    s = run(s, batch({ type: 'message', message: guestLine({ id: 'srv3' }, { id: 'u1', username: 'meocon', badges: [] }) }))
    expect(s.items).toHaveLength(3)
    expect(s.items[0]).toMatchObject({ delivery: 'PENDING' })
  })

  it("a timeout of the guest's key hides its lines and locks its input; lifting it unlocks", () => {
    let s = run(ready, { type: 'send', message: optimistic, clientMsgId: 'c1', slowSec: 10, now: 0 })
    s = run(s, batch({ type: 'ack', clientMsgId: 'c1', messageId: 'srv1' }, { type: 'message', message: guestLine() }))
    s = run(s, batch({ type: 'user_cleared', userId: 'gkey-2', reason: 'timeout', until: null }))
    expect(s.lock).toBeNull()
    s = run(s, batch({ type: 'user_cleared', userId: 'gkey-1', reason: 'timeout', until: '2026-11-28T10:10:00Z' }))
    expect(s.lock).toEqual({ kind: 'timeout', until: '2026-11-28T10:10:00Z' })
    expect(s.items[0]).toMatchObject({ message: { deleted: true } })
    s = run(s, batch({ type: 'user_restored', userId: 'gkey-1' }))
    expect(s.lock).toBeNull()
  })

  it('a guest told its key by ready is locked by its timeout before sending anything', () => {
    const known: ChatAction = { type: 'batch', events: [{ type: 'user_cleared', userId: 'gkey-1', reason: 'timeout', until: '2026-11-28T10:10:00Z' }], myId: 'gkey-1', myUsername: null }
    expect(run(ready, known).lock).toEqual({ kind: 'timeout', until: '2026-11-28T10:10:00Z' })
  })

  it('a guest that sent nothing yet is not locked by another guest', () => {
    const s = run(ready, batch({ type: 'message', message: guestLine() }), batch({ type: 'user_cleared', userId: 'gkey-1', reason: 'ban', until: null }))
    expect(s.lock).toBeNull()
  })
})
