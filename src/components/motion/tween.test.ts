import { describe, expect, it } from 'vitest'
import { easeOutCubic, tweenValue } from './tween'

describe('easeOutCubic', () => {
  it('runs 0 → 1, decelerating and clamped', () => {
    expect(easeOutCubic(0)).toBe(0)
    expect(easeOutCubic(1)).toBe(1)
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875)
    expect(easeOutCubic(-1)).toBe(0)
    expect(easeOutCubic(2)).toBe(1)
  })
})

describe('tweenValue', () => {
  it('starts at from and lands exactly on to', () => {
    expect(tweenValue(100, 200, 0, 400)).toBe(100)
    expect(tweenValue(100, 200, 400, 400)).toBe(200)
    expect(tweenValue(100, 200, 9999, 400)).toBe(200)
  })

  it('moves past the midpoint by half time and counts down too', () => {
    expect(tweenValue(0, 1000, 200, 400)).toBe(875)
    expect(tweenValue(1000, 0, 200, 400)).toBe(125)
  })

  it('keeps whole numbers whole, fractions fractional', () => {
    expect(Number.isInteger(tweenValue(0, 7, 123, 400))).toBe(true)
    expect(tweenValue(0, 1.5, 200, 400)).toBeCloseTo(1.3125)
  })

  it('jumps to the target with no duration', () => {
    expect(tweenValue(3, 9, 0, 0)).toBe(9)
  })
})
