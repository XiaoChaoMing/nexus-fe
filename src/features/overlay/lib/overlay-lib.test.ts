import { describe, expect, it } from 'vitest'
import { chatRowStyle, GUEST_BADGE_STYLE, mixHex, nameColor, paletteColor, rgba } from '@/features/overlay/lib/theme'
import { isOverlayPath } from '@/features/overlay/lib/overlay-session'
import { parseOverlayGift, parseOverlaySettings } from '@/features/overlay/lib/parse'
import { DEFAULT_OVERLAY_SETTINGS } from '@/features/overlay/types'

describe('parseOverlaySettings', () => {
  it('falls back to the defaults for anything invalid', () => {
    expect(parseOverlaySettings(null)).toEqual(DEFAULT_OVERLAY_SETTINGS)
    expect(parseOverlaySettings({ chat: { preset: 'X', bgColor: 'red', fontSize: 'big' }, alert: 'no' })).toEqual(DEFAULT_OVERLAY_SETTINGS)
  })

  it('keeps valid values and clamps numbers into the server bounds', () => {
    const s = parseOverlaySettings({
      chat: { preset: 'NEON', background: 'SOLID', bgColor: '#112233', bgOpacity: 500, fontSize: 2, maxMessages: 99, fadeAfterSec: -4, showBadges: false },
      alert: { accentColor: '#AABBCC', durationSec: 99, position: 'BOTTOM', animation: 'POP', minTotal: 5000, showMessage: false },
    })
    expect(s.chat).toMatchObject({ preset: 'NEON', background: 'SOLID', bgColor: '#112233', bgOpacity: 100, fontSize: 12, maxMessages: 30, fadeAfterSec: 0, showBadges: false })
    expect(s.alert).toMatchObject({ accentColor: '#AABBCC', durationSec: 15, position: 'BOTTOM', animation: 'POP', minTotal: 5000, showMessage: false })
  })
})

describe('parseOverlayGift', () => {
  it('reads a GiftMeta', () => {
    expect(parseOverlayGift({ username: 'an', itemName: 'Hoa hồng', icon: 'rose', quantity: 2, total: 20000, message: 'hi' }, 'g1', true)).toEqual({
      id: 'g1',
      username: 'an',
      itemName: 'Hoa hồng',
      icon: 'rose',
      quantity: 2,
      total: 20000,
      message: 'hi',
      test: true,
    })
  })

  it('drops a gift without an item or a quantity, and blanks an empty message', () => {
    expect(parseOverlayGift({ itemName: '', quantity: 1 }, 'g', false)).toBeNull()
    expect(parseOverlayGift({ itemName: 'x', quantity: 0 }, 'g', false)).toBeNull()
    expect(parseOverlayGift('nope', 'g', false)).toBeNull()
    expect(parseOverlayGift({ itemName: 'x', quantity: 1, message: '  ' }, 'g', false)?.message).toBeNull()
  })
})

describe('theme', () => {
  it('the Guest label has its own light backing and scales with the overlay font', () => {
    expect(GUEST_BADGE_STYLE).toMatchObject({ background: 'rgba(255, 255, 255, 0.92)', color: '#18181B', textShadow: 'none' })
    expect(String(GUEST_BADGE_STYLE.fontSize)).toMatch(/em$/)
  })

  it('rgba converts a hex colour and clamps the opacity', () => {
    expect(rgba('#FF8000', 50)).toBe('rgba(255, 128, 0, 0.5)')
    expect(rgba('#000000', 400)).toBe('rgba(0, 0, 0, 1)')
  })

  it('mixHex blends two colours by the weight of the first and clamps it', () => {
    expect(mixHex('#FFFFFF', '#000000', 0.5)).toBe('#808080')
    expect(mixHex('#8B5CF6', '#FFFFFF', 1)).toBe('#8B5CF6')
    expect(mixHex('#8B5CF6', '#FFFFFF', 0)).toBe('#FFFFFF')
    expect(mixHex('#ff0000', '#0000ff', 2)).toBe('#FF0000')
  })

  it('a transparent background has no fill but keeps a readable shadow; SOLID fills', () => {
    const c = DEFAULT_OVERLAY_SETTINGS.chat
    expect(chatRowStyle({ ...c, preset: 'MINIMAL', background: 'TRANSPARENT' })).toMatchObject({ background: 'transparent' })
    expect(chatRowStyle({ ...c, preset: 'MINIMAL', background: 'TRANSPARENT' }).textShadow).toContain('rgba')
    expect(chatRowStyle({ ...c, preset: 'MINIMAL', background: 'SOLID', bgColor: '#000000', bgOpacity: 40 }).background).toBe('rgba(0, 0, 0, 0.4)')
  })

  it('username colour: own colour, else a stable palette pick; UNIFORM uses the text colour', () => {
    const c = DEFAULT_OVERLAY_SETTINGS.chat
    expect(nameColor(c, '#123456', 'u1')).toBe('#123456')
    expect(nameColor(c, null, 'u1')).toBe(paletteColor('u1'))
    expect(paletteColor('u1')).toBe(paletteColor('u1'))
    expect(nameColor({ ...c, usernameColor: 'UNIFORM', textColor: '#ABCDEF' }, '#123456', 'u1')).toBe('#ABCDEF')
  })
})

describe('isOverlayPath', () => {
  it('matches only the overlay pages', () => {
    expect(isOverlayPath('/overlay/chat/an')).toBe(true)
    expect(isOverlayPath('/overlay/alerts/an')).toBe(true)
    expect(isOverlayPath('/studio/overlay')).toBe(false)
    expect(isOverlayPath('/overlays')).toBe(false)
  })
})
