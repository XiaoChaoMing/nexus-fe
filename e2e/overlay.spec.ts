import { expect, test } from '@playwright/test'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * OBS overlay (working plan 2026-11-28-stream-overlay): the alert page of a channel opens without an account, a test
 * alert from the creator shows on it (demo sender "viewer_demo"), and a theme saved in Studio restyles the open chat
 * overlay page without a reload. Needs the stack with the overlay in chat-svc.
 */

const DEFAULTS = {
  chat: {
    preset: 'GLASS', background: 'TRANSPARENT', bgColor: '#000000', bgOpacity: 40, textColor: '#FFFFFF', fontFamily: 'INTER',
    fontSize: 18, showBadges: true, usernameColor: 'PALETTE', maxMessages: 12, fadeAfterSec: 0,
  },
  alert: { accentColor: '#8B5CF6', durationSec: 8, position: 'TOP', animation: 'SLIDE', minTotal: 0, showMessage: true },
}

test('overlay: public alert page shows the test alert; a saved theme restyles the chat page live', async ({ browser }) => {
  test.setTimeout(120_000)
  const creator = await CreatorV4.open()

  try {
    const channel = await creator.channel()
    const settingsUrl = `/v1/channels/${channel.id}/overlay-settings`
    expect((await creator.api.put(settingsUrl, { headers: creator.headers, data: DEFAULTS })).status()).toBe(200)

    // No account: a fresh context, as in an OBS Browser Source.
    const obs = await browser.newContext()
    const alerts = await obs.newPage()
    await alerts.goto(`/overlay/alerts/${channel.handle}`)
    await expect(alerts.getByTestId('overlay-alerts')).toBeAttached()

    // The page subscribes to overlay:{channelId} after it loads: retry the test alert until one shows (1 per second).
    await expect(async () => {
      const res = await creator.api.post(`/v1/channels/${channel.id}/overlay-test`, { headers: creator.headers, data: {} })
      expect([204, 200, 429]).toContain(res.status())
      await expect(alerts.getByTestId('overlay-alerts')).toContainText('viewer_demo', { timeout: 1_500 })
    }).toPass({ timeout: 20_000 })

    // A theme saved while the chat overlay page is open reaches it over the socket (no reload): rows restyle from it.
    const chat = await obs.newPage()
    const pushed: string[] = []
    chat.on('websocket', (ws) => ws.on('framereceived', (f) => pushed.push(String(f.payload))))
    await chat.goto(`/overlay/chat/${channel.handle}`)
    await expect(chat.getByTestId('overlay-chat')).toBeAttached()
    await expect(async () => {
      const res = await creator.api.put(settingsUrl, { headers: creator.headers, data: { ...DEFAULTS, chat: { ...DEFAULTS.chat, fontSize: 28 } } })
      expect(res.status()).toBe(200)
      expect(pushed.some((p) => p.includes('overlay_settings') && p.includes('"fontSize":28'))).toBe(true)
    }).toPass({ timeout: 20_000 })

    await obs.close()
  } finally {
    await creator.api.put(`/v1/channels/${(await creator.channel()).id}/overlay-settings`, { headers: creator.headers, data: DEFAULTS })
    await creator.api.dispose()
  }
})
