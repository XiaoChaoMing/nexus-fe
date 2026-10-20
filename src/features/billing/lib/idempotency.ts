import { randomUuid } from '@/features/streams/lib/anon-id'

/**
 * `Idempotency-Key` per request body (TSD §6.6): pressing "Thanh toán" again after a network error re-sends the same
 * key, so the server answers with the order it already made instead of a second one. Another tier or method is
 * another body, hence another key (the same key with another body would be `IDEMPOTENCY_KEY_REUSED`).
 */
export function createKeyRing(newKey: () => string = randomUuid) {
  const keys = new Map<string, string>()

  return {
    keyFor(body: Record<string, unknown>): string {
      const id = canonical(body)
      let key = keys.get(id)
      if (!key) {
        key = newKey()
        keys.set(id, key)
      }

      return key
    },
    /** After a success the next attempt is a new request. */
    reset() {
      keys.clear()
    },
  }
}

/** Sorted keys, `undefined` dropped: `{b:1,a:2}` and `{a:2,b:1}` are the same body. */
export function canonical(body: Record<string, unknown>): string {
  return JSON.stringify(
    Object.keys(body)
      .filter((k) => body[k] !== undefined)
      .sort()
      .map((k) => [k, body[k]]),
  )
}
