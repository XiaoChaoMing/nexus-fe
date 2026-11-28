import { describe, expect, it } from 'vitest'
import { useGiftRequest } from '@/features/billing/stores/gift-store'

describe('useGiftRequest', () => {
  it('hands a request to one button only, and only for its channel', () => {
    const { request, take } = useGiftRequest.getState()
    request('c1')

    expect(take('c2')).toBe(false)
    expect(take('c1')).toBe(true)
    expect(take('c1')).toBe(false)
  })
})
