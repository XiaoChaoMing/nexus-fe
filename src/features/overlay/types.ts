/** Stream overlay (OBS Browser Source): look of the chat and the donate alerts, stored per channel in chat-svc. */

export const OVERLAY_PRESETS = ['GLASS', 'DARK', 'NEON', 'MINIMAL'] as const
export const OVERLAY_BACKGROUNDS = ['TRANSPARENT', 'SOLID'] as const
export const OVERLAY_FONTS = ['INTER', 'SYSTEM', 'MONO', 'ROUNDED'] as const
export const OVERLAY_USERNAME_COLORS = ['PALETTE', 'UNIFORM'] as const
export const OVERLAY_POSITIONS = ['TOP', 'CENTER', 'BOTTOM'] as const
export const OVERLAY_ANIMATIONS = ['SLIDE', 'POP', 'FADE'] as const

export type OverlayPreset = (typeof OVERLAY_PRESETS)[number]
export type OverlayBackground = (typeof OVERLAY_BACKGROUNDS)[number]
export type OverlayFont = (typeof OVERLAY_FONTS)[number]
export type OverlayUsernameColor = (typeof OVERLAY_USERNAME_COLORS)[number]
export type OverlayPosition = (typeof OVERLAY_POSITIONS)[number]
export type OverlayAnimation = (typeof OVERLAY_ANIMATIONS)[number]

/** Same bounds as chat-svc (`entity/overlay.go`). */
export const OVERLAY_LIMITS = {
  fontSize: { min: 12, max: 32 },
  maxMessages: { min: 5, max: 30 },
  /** 0 = messages never fade. */
  fadeAfterSec: { min: 0, max: 120 },
  bgOpacity: { min: 0, max: 100 },
  durationSec: { min: 3, max: 15 },
  minTotal: { min: 0, max: 100_000_000 },
} as const

export type OverlayChatSettings = {
  preset: OverlayPreset
  background: OverlayBackground
  bgColor: string
  bgOpacity: number
  textColor: string
  fontFamily: OverlayFont
  fontSize: number
  showBadges: boolean
  usernameColor: OverlayUsernameColor
  maxMessages: number
  fadeAfterSec: number
}

export type OverlayAlertSettings = {
  accentColor: string
  durationSec: number
  position: OverlayPosition
  animation: OverlayAnimation
  minTotal: number
  showMessage: boolean
}

export type OverlaySettings = {
  chat: OverlayChatSettings
  alert: OverlayAlertSettings
}

export const DEFAULT_OVERLAY_SETTINGS: OverlaySettings = {
  chat: {
    preset: 'GLASS',
    background: 'TRANSPARENT',
    bgColor: '#000000',
    bgOpacity: 40,
    textColor: '#FFFFFF',
    fontFamily: 'INTER',
    fontSize: 18,
    showBadges: true,
    usernameColor: 'PALETTE',
    maxMessages: 12,
    fadeAfterSec: 0,
  },
  alert: { accentColor: '#8B5CF6', durationSec: 8, position: 'TOP', animation: 'SLIDE', minTotal: 0, showMessage: true },
}

/** One donate alert to show (a real gift from the chat topic, or a test from the Studio). */
export type OverlayGift = {
  id: string
  username: string
  itemName: string
  icon: string
  quantity: number
  total: number
  message: string | null
  test: boolean
}
