import type { CSSProperties } from 'react'

/** Mirrors of tokens.css for the Web Animations API, which cannot read CSS variables. */
export const DURATION_SLOW_MS = 320
export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** Count-up length: long enough to read as motion, short enough never to hold a number back. */
export const COUNT_UP_MS = 400

/** Decelerating curve (ease-out cubic) for values settling on their target. */
export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t))

  return 1 - (1 - c) ** 3
}

/**
 * Value `elapsed` ms into a tween from `from` to `to`. Whole-number targets stay whole (money, counts) and the
 * last frame is always exactly `to`.
 */
export function tweenValue(from: number, to: number, elapsed: number, duration = COUNT_UP_MS): number {
  if (duration <= 0 || elapsed >= duration) return to
  const value = from + (to - from) * easeOutCubic(elapsed / duration)

  return Number.isInteger(from) && Number.isInteger(to) ? Math.round(value) : value
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Explicit stagger slot for `motion-reveal` items that are not siblings in one list (capped at 8 in CSS). */
export function staggerStyle(i: number): CSSProperties {
  return { '--i': i } as CSSProperties
}
