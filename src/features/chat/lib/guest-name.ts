import { CHAT_LIMITS } from '@/features/chat/lib/constants'

/**
 * The nickname a guest chats under (TSD guest chat S1), kept in this browser next to `nxl.anonId`. Storage may be
 * blocked; the name then lives for this page only. chat-svc checks it again (taken, blocked words).
 */
export const GUEST_NAME_KEY = 'nxl.guestName'

/** `VALIDATION_FAILED details.guestName`. */
export const GUEST_NAME_ERRORS = ['REQUIRED', 'LENGTH', 'FORMAT', 'TAKEN', 'BLOCKED'] as const
export type GuestNameError = (typeof GUEST_NAME_ERRORS)[number]

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

let memoryName: string | null = null

function storage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** NFC with spaces collapsed, as the server stores it (so our optimistic line matches the echoed one). */
export function cleanGuestName(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ')
}

/** The rules that need no data: 3–20 characters; letters, digits, space, `_ - .`; at least one letter or digit. */
export function guestNameError(raw: string): GuestNameError | null {
  const name = cleanGuestName(raw)
  if (!name) return 'REQUIRED'
  const length = Array.from(name).length
  if (length < CHAT_LIMITS.guestNameMin || length > CHAT_LIMITS.guestNameMax) return 'LENGTH'
  // Same classes as Go's unicode.IsLetter / IsDigit on the server; reserved names are left to it (TAKEN).
  if (!/^[\p{L}\p{Nd} _.-]+$/u.test(name) || !/[\p{L}\p{Nd}]/u.test(name)) return 'FORMAT'

  return null
}

export function isGuestName(v: unknown): v is string {
  return typeof v === 'string' && guestNameError(v) === null
}

/** The saved nickname, or null before the first one. */
export function guestName(store: StorageLike | null = storage()): string | null {
  try {
    const v = store?.getItem(GUEST_NAME_KEY)
    if (isGuestName(v)) return cleanGuestName(v)
  } catch {
    // storage blocked: fall back to this page's copy
  }

  return memoryName
}

export function rememberGuestName(raw: string, store: StorageLike | null = storage()) {
  if (!isGuestName(raw)) return
  memoryName = cleanGuestName(raw)
  try {
    store?.setItem(GUEST_NAME_KEY, memoryName)
  } catch {
    // storage blocked or full: keep it in memory for this page
  }
}

/** Test hook: forget the in-memory copy. */
export function resetGuestNameMemory() {
  memoryName = null
}
