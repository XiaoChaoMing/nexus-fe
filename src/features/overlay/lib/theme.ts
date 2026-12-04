import type { CSSProperties } from 'react'
import type { OverlayAlertSettings, OverlayChatSettings, OverlayFont } from '@/features/overlay/types'

const FONT_STACK: Record<OverlayFont, string> = {
  INTER: "'Inter', 'Inter Variable', system-ui, sans-serif",
  SYSTEM: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  MONO: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
  ROUNDED: "'Nunito', 'Quicksand', ui-rounded, 'Varela Round', system-ui, sans-serif",
}

/**
 * The Guest label on the overlay: the app's muted outline label disappears over video, so it carries its own light
 * backing with dark text, and scales with the overlay font instead of a fixed 10.5 px.
 */
export const GUEST_BADGE_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  fontSize: '0.72em',
  lineHeight: 1,
  fontWeight: 700,
  padding: '0.18em 0.45em',
  borderRadius: 4,
  background: 'rgba(255, 255, 255, 0.92)',
  color: '#18181B',
  textShadow: 'none',
  verticalAlign: 'middle',
}

/** Username colours when the chatter has none and the channel picked PALETTE. */
export const NAME_PALETTE = ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#38D9A9', '#4DABF7', '#9775FA', '#F783AC'] as const

export function paletteColor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0

  return NAME_PALETTE[h % NAME_PALETTE.length] ?? NAME_PALETTE[0]
}

/** `#RRGGBB` + opacity 0–100 → `rgba(...)`. */
export function rgba(color: string, opacityPct: number): string {
  const n = parseInt(color.slice(1), 16)

  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.min(100, Math.max(0, opacityPct)) / 100})`
}

/**
 * `#RRGGBB` blended with another (`weight` 0–1 of the first) → `#RRGGBB`. Done here rather than with CSS color-mix(),
 * which the Chromium inside older OBS builds does not know.
 */
export function mixHex(color: string, other: string, weight: number): string {
  const a = parseInt(color.slice(1), 16)
  const b = parseInt(other.slice(1), 16)
  const w = Math.min(1, Math.max(0, weight))
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * w + ((b >> shift) & 255) * (1 - w))

  return `#${[16, 8, 0].map((s) => channel(s).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

const READABLE_SHADOW ='0 1px 2px rgba(0,0,0,.9), 0 0 6px rgba(0,0,0,.6)'

/** Look of one chat row: preset + background + font. With a transparent background a shadow keeps text readable on video. */
export function chatRowStyle(c: OverlayChatSettings): CSSProperties {
  const solid = c.background === 'SOLID'
  const base: CSSProperties = {
    fontFamily: FONT_STACK[c.fontFamily],
    fontSize: c.fontSize,
    lineHeight: 1.35,
    color: c.textColor,
    padding: '4px 10px',
    borderRadius: 8,
    width: 'fit-content',
    maxWidth: '100%',
    overflowWrap: 'anywhere',
    background: solid ? rgba(c.bgColor, c.bgOpacity) : 'transparent',
    textShadow: solid ? 'none' : READABLE_SHADOW,
  }

  switch (c.preset) {
    case 'GLASS':
      return solid ? { ...base, backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,.18)', borderRadius: 12 } : base
    case 'DARK':
      return { ...base, borderRadius: 4, borderLeft: `3px solid ${c.textColor}`, ...(solid ? {} : { background: 'rgba(0,0,0,.55)', textShadow: 'none' }) }
    case 'NEON':
      return { ...base, border: '1px solid #22D3EE', boxShadow: '0 0 10px rgba(34,211,238,.55)', textShadow: '0 0 6px rgba(34,211,238,.8)', ...(solid ? {} : { background: 'rgba(0,0,0,.25)' }) }
    case 'MINIMAL':
      return { ...base, padding: '2px 4px', borderRadius: 0 }
  }
}

/** Colour of the chatter's name. */
export function nameColor(c: OverlayChatSettings, userColor: string | null, userId: string): string {
  if (c.usernameColor === 'UNIFORM') return c.textColor

  return userColor ?? paletteColor(userId)
}

/** Placement of the alert card in the stage (the page is the full OBS source). */
export function alertStageStyle(a: OverlayAlertSettings): CSSProperties {
  const justify = a.position === 'TOP' ? 'flex-start' : a.position === 'CENTER' ? 'center' : 'flex-end'

  return { display: 'flex', alignItems: justify, justifyContent: 'center', padding: 32, width: '100%', height: '100%', boxSizing: 'border-box' }
}
