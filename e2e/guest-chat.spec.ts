import type { ChildProcess } from 'node:child_process'
import { expect, test, type BrowserContext } from '@playwright/test'
import { chatLine, goLive, openLineMenu, openRoom, registerAccount, sendChat, signIn } from './gd5-helpers.ts'
import { APP_URL, hasFfmpeg, SEED_CREATOR, SEED_PASSWORD } from './helpers.ts'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * Guest chat (working plan 2026-11-28-guest-chat §5): the seed creator goes live with guest chat off (a guest sees
 * "Đăng nhập để trò chuyện") → turns "Cho phép khách chat" on in Studio → the guest's input opens without a reload →
 * the first message asks for a nickname (the channel's handle is TAKEN, a free one works) → a signed-in viewer sees
 * the line with the Guest label → slow mode 10 s and link blocking apply to the guest → a viewer's menu has no
 * "Chặn" for a guest → the creator times the guest out (lines hidden, input locked) and lifts it from Studio →
 * Bị cấm → Followers-only sends the guest back to sign-in → guest chat off restores "Đăng nhập để trò chuyện".
 * Needs the whole stack with guest chat in chat-svc, and ffmpeg.
 */

const FAST = 3_000
const RESET = { slowSec: 0, followersMin: null, subsOnly: false, blockLinks: false, guestChat: false }

test.skip(!hasFfmpeg(), 'ffmpeg is needed to publish a stream')

test('guest chat: switch in Studio → nickname → Guest label → limits → timeout → modes → off', async ({ browser }) => {
  test.setTimeout(600_000)
  const creator = await CreatorV4.open()
  const contexts: BrowserContext[] = []
  let obs: ChildProcess | undefined
  let channelId = ''

  try {
    const channel = await creator.channel()
    channelId = channel.id
    await creator.api.put(`/v1/channels/${channelId}/chat-settings`, { headers: creator.headers, data: RESET })

    const live = await goLive(creator, 'Guest chat')
    obs = live.obs
    const streamId = live.stream.id

    // 1. A guest (no account) and a signed-in viewer in the room; guest chat is off.
    const guestCtx = await browser.newContext({ baseURL: APP_URL, locale: 'vi-VN' })
    const viewer = await registerAccount('gcv')
    const viewerCtx = await signIn(browser, viewer.username, viewer.password)
    const creatorCtx = await signIn(browser, SEED_CREATOR, SEED_PASSWORD)
    contexts.push(guestCtx, viewerCtx, creatorCtx)
    const [g, v, c] = await Promise.all([guestCtx.newPage(), viewerCtx.newPage(), creatorCtx.newPage()])
    await openRoom(g, streamId)
    await openRoom(v, streamId)
    await openRoom(c, streamId)
    await expect(g.getByTestId('chat-guest-input')).toHaveText('Đăng nhập để trò chuyện')

    // 2. Studio → Cộng đồng → Từ khóa chặn → "Cho phép khách chat": the guest's input opens on `mode_change`.
    const studio = await creatorCtx.newPage()
    await studio.goto('/studio/community?tab=terms')
    await studio.getByTestId('guest-chat').click()
    await expect(studio.getByTestId('guest-chat')).toHaveAttribute('aria-checked', 'true')
    await expect(g.getByTestId('chat-input')).toBeEnabled({ timeout: FAST })

    // 3. First message: the nickname dialog. The channel's handle is taken; a free nickname sends the draft.
    const hello = `xin chào từ khách ${Date.now().toString(36)}`
    await sendChat(g, hello)
    const dialog = g.getByTestId('guest-name-dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByTestId('guest-name-input').fill('ab')
    await dialog.getByTestId('guest-name-save').click()
    await expect(dialog).toContainText('Biệt danh cần 3–20 ký tự.')
    await dialog.getByTestId('guest-name-input').fill(channel.handle)
    await dialog.getByTestId('guest-name-save').click()
    await expect(g.getByTestId('guest-name-dialog')).toContainText('Tên này đã có người dùng hoặc được dành riêng.', { timeout: FAST })
    const nickname = `Mèo ${Date.now().toString(36).slice(-6)}`
    await g.getByTestId('guest-name-input').fill(nickname)
    await g.getByTestId('guest-name-save').click()
    await expect(g.getByTestId('guest-name-dialog')).toHaveCount(0)
    await expect(chatLine(g, hello)).toHaveAttribute('data-delivery', 'DELIVERED', { timeout: FAST })
    await expect(chatLine(g, hello)).toHaveCount(1)
    const line = chatLine(v, hello)
    await expect(line).toBeVisible({ timeout: FAST })
    await expect(line.getByTestId('chat-username')).toHaveText(nickname)
    await expect(line.getByTestId('chat-badge-guest')).toHaveText('Khách')
    await expect(g.getByTestId('chat-input')).toHaveAttribute('placeholder', `Gửi tin với tên ${nickname}`)

    // 4. One message per 10 s: the send button counts down; then a link is refused.
    await g.getByTestId('chat-input').fill('tin thứ hai')
    await expect(g.getByTestId('chat-send')).toHaveText(/^\d+$/)
    await expect(g.getByTestId('chat-send')).toBeEnabled({ timeout: 15_000 })
    await g.getByTestId('chat-input').fill(`xem abc.xyz ${Date.now().toString(36)}`)
    await g.getByTestId('chat-input').press('Enter')
    await expect(g.getByTestId('chat-notice')).toContainText('Kênh này không cho phép gửi liên kết.', { timeout: FAST })

    // 5. A viewer's menu on a guest line has no "Chặn"; the creator times the guest out for 1 minute.
    const viewerMenu = await openLineMenu(v, hello)
    await expect(viewerMenu.getByTestId('menu-report')).toBeVisible()
    await expect(viewerMenu.getByTestId('menu-block')).toHaveCount(0)
    await v.keyboard.press('Escape')
    const guestKey = await chatLine(c, hello).getAttribute('data-user-id')
    expect(guestKey).toBeTruthy()
    // Read the id before the timeout: a hidden line no longer carries its text.
    const helloId = await chatLine(v, hello).getAttribute('data-message-id')
    expect(helloId).toBeTruthy()
    const menu = await openLineMenu(c, hello)
    await menu.getByTestId('menu-timeout').hover()
    await c.getByTestId('timeout-60').click()
    await expect(v.locator(`[data-testid="chat-message"][data-message-id="${helloId}"]`).getByTestId('chat-deleted')).toBeVisible({ timeout: FAST })
    await expect(g.getByTestId('chat-input')).toBeDisabled({ timeout: FAST })
    await expect(g.getByTestId('chat-input')).toHaveAttribute('placeholder', /^Bạn bị tạm khóa chat đến \d{2}:\d{2} · còn 0:\d{2}$/)

    // Studio → Bị cấm: the guest's row has its nickname and the Guest label; lifting it reopens the input.
    await studio.goto('/studio/community?tab=banned')
    const row = studio.getByTestId('restriction-row').filter({ hasText: nickname })
    await expect(row.getByTestId('restriction-guest')).toHaveText('Khách')
    await studio.getByTestId(`lift-${guestKey}`).click()
    await expect(studio.getByText(`Đã gỡ timeout cho @${nickname}`)).toBeVisible()
    await expect(g.getByTestId('chat-input')).toBeEnabled({ timeout: FAST })

    // 6. Followers-only needs an account: the guest is offered to sign in.
    await creator.api.put(`/v1/channels/${channelId}/chat-settings`, { headers: creator.headers, data: { slowSec: 0, followersMin: 0, subsOnly: false, blockLinks: false } })
    await expect(g.getByTestId('chat-guest-input')).toHaveText('Đăng nhập để chat khi chế độ này bật', { timeout: FAST })
    await creator.api.put(`/v1/channels/${channelId}/chat-settings`, { headers: creator.headers, data: { slowSec: 0, followersMin: null, subsOnly: false, blockLinks: false } })
    await expect(g.getByTestId('chat-input')).toBeEnabled({ timeout: FAST })

    // 7. Guest chat off: back to "Đăng nhập để trò chuyện".
    await studio.goto('/studio/community?tab=terms')
    await studio.getByTestId('guest-chat').click()
    await expect(studio.getByTestId('guest-chat')).toHaveAttribute('aria-checked', 'false')
    await expect(g.getByTestId('chat-guest-input')).toHaveText('Đăng nhập để trò chuyện', { timeout: FAST })
  } finally {
    obs?.kill('SIGKILL')
    if (channelId) await creator.api.put(`/v1/channels/${channelId}/chat-settings`, { headers: creator.headers, data: RESET })
    await creator.endIfLive().catch(() => false)
    for (const ctx of contexts) await ctx.close()
    await creator.dispose()
  }
})
