import {
  DEFAULT_OVERLAY_SETTINGS,
  OVERLAY_ANIMATIONS,
  OVERLAY_BACKGROUNDS,
  OVERLAY_FONTS,
  OVERLAY_LIMITS,
  OVERLAY_POSITIONS,
  OVERLAY_PRESETS,
  OVERLAY_USERNAME_COLORS,
  type OverlayAlertSettings,
  type OverlayChatSettings,
  type OverlayGift,
  type OverlaySettings,
} from '@/features/overlay/types'

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

function hex(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v) ? v : fallback
}

function int(v: unknown, bounds: { min: number; max: number }, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback

  return Math.min(bounds.max, Math.max(bounds.min, Math.trunc(v)))
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback
}

function parseChat(v: unknown): OverlayChatSettings {
  const d = DEFAULT_OVERLAY_SETTINGS.chat
  const r = isRec(v) ? v : {}

  return {
    preset: oneOf(r.preset, OVERLAY_PRESETS, d.preset),
    background: oneOf(r.background, OVERLAY_BACKGROUNDS, d.background),
    bgColor: hex(r.bgColor, d.bgColor),
    bgOpacity: int(r.bgOpacity, OVERLAY_LIMITS.bgOpacity, d.bgOpacity),
    textColor: hex(r.textColor, d.textColor),
    fontFamily: oneOf(r.fontFamily, OVERLAY_FONTS, d.fontFamily),
    fontSize: int(r.fontSize, OVERLAY_LIMITS.fontSize, d.fontSize),
    showBadges: bool(r.showBadges, d.showBadges),
    usernameColor: oneOf(r.usernameColor, OVERLAY_USERNAME_COLORS, d.usernameColor),
    maxMessages: int(r.maxMessages, OVERLAY_LIMITS.maxMessages, d.maxMessages),
    fadeAfterSec: int(r.fadeAfterSec, OVERLAY_LIMITS.fadeAfterSec, d.fadeAfterSec),
  }
}

function parseAlert(v: unknown): OverlayAlertSettings {
  const d = DEFAULT_OVERLAY_SETTINGS.alert
  const r = isRec(v) ? v : {}

  return {
    accentColor: hex(r.accentColor, d.accentColor),
    durationSec: int(r.durationSec, OVERLAY_LIMITS.durationSec, d.durationSec),
    position: oneOf(r.position, OVERLAY_POSITIONS, d.position),
    animation: oneOf(r.animation, OVERLAY_ANIMATIONS, d.animation),
    minTotal: int(r.minTotal, OVERLAY_LIMITS.minTotal, d.minTotal),
    showMessage: bool(r.showMessage, d.showMessage),
  }
}

/** `GET/PUT overlay-settings` and the `overlay_settings` event: anything invalid falls back to the default. */
export function parseOverlaySettings(v: unknown): OverlaySettings {
  const r = isRec(v) ? v : {}

  return { chat: parseChat(r.chat), alert: parseAlert(r.alert) }
}

function text(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

/** `GiftMeta` of a gift system event or an `overlay_test_gift` event; null without an item or a quantity ≥ 1. */
export function parseOverlayGift(v: unknown, id: string, test: boolean): OverlayGift | null {
  if (!isRec(v)) return null
  const quantity = typeof v.quantity === 'number' ? Math.trunc(v.quantity) : 0
  const itemName = text(v.itemName)
  if (!itemName || quantity < 1) return null
  const total = typeof v.total === 'number' && v.total > 0 ? Math.trunc(v.total) : 0
  const message = typeof v.message === 'string' && v.message.trim() ? v.message : null

  return { id, username: text(v.username) || '—', itemName, icon: text(v.icon), quantity, total, message, test }
}
