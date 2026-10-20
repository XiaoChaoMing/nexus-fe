import type { ChildProcess } from 'node:child_process'
import { expect, test, type BrowserContext } from '@playwright/test'
import { chatLine, goLive, openRoom, sendChat, signIn } from './gd5-helpers.ts'
import { approvePendingPayouts, channelTiers, payThroughModal, seedChannelEmotes, setChatModes, subscribeOverApi, tokenOf, verifiedAccount } from './gd6-helpers.ts'
import { apiContext, APP_URL, hasFfmpeg } from './helpers.ts'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * M5 Thanh toán (working plan GĐ6 §11, WP12; provider `fake`): a viewer subscribes to Tier 1 through the modal →
 * fake PSP "Trả tiền" → the result page says "Thanh toán thành công" within 5 s → the chat shows "@viewer vừa
 * subscribe Tier 1", the next line carries Sub T1, the Tier 1 emote renders (Tier 3 stays text), Subs-only lets the
 * viewer in → settings show the subscription (reminder turned off) and the payment → the creator sees the revenue,
 * the 2 ledger entries and sends a payout request once a second subscription brings the balance over 100.000 ₫.
 */

test.skip(!hasFfmpeg(), 'ffmpeg is needed to publish a stream')

test('M5 Subscribe: modal → fake PSP → success → chat perks → settings → Studio income → payout', async ({ browser }) => {
  test.setTimeout(600_000)
  const creator = await CreatorV4.open()
  const contexts: BrowserContext[] = []
  let obs: ChildProcess | undefined
  const api = await apiContext()

  try {
    const channel = await creator.channel()
    await approvePendingPayouts(channel.id)
    const emotes = await seedChannelEmotes(channel.id)
    const tier1Emote = emotes.find((e) => e.tierRequired === 1)!.code
    const tier3Emote = emotes.find((e) => e.tierRequired === 3)!.code
    const creatorToken = await tokenOf(api, 'creator@nexuslive.dev', process.env.E2E_SEED_PASSWORD ?? 'nexuslive123')
    await setChatModes(api, creatorToken, channel.id, { subsOnly: false })

    const live = await goLive(creator, 'M5 Sub')
    obs = live.obs
    const viewer = await verifiedAccount('m5v')

    // An observer stays in the room the whole time: the Sub line arrives while the viewer is on the PSP page.
    const watcherCtx = await browser.newContext({ baseURL: APP_URL, locale: 'vi-VN', viewport: { width: 1440, height: 900 } })
    contexts.push(watcherCtx)
    const watcher = await watcherCtx.newPage()
    await openRoom(watcher, live.stream.id)

    const ctx = await signIn(browser, viewer.username, viewer.password, { viewport: { width: 1440, height: 900 } })
    contexts.push(ctx)
    const page = await ctx.newPage()
    await openRoom(page, live.stream.id)
    const info = page.getByRole('region', { name: 'Thông tin kênh' })
    const button = page.getByTestId('subscribe-button')
    await expect(button).toHaveAttribute('data-state', 'subscribe')

    // Before subscribing: channel emotes are listed but locked, with the Subscribe strip.
    await expect(page.getByTestId('chat-input')).toBeEnabled({ timeout: 30_000 })
    await page.getByRole('button', { name: 'Emote', exact: true }).click()
    const group = page.getByTestId('emote-channel-group')
    await expect(group.locator('[data-locked]')).toHaveCount(emotes.length)
    await expect(group.locator(`[data-emote="${tier1Emote}"]`)).toHaveAttribute('title', 'Dành cho Sub Tier 1')
    await expect(page.getByTestId('emote-subscribe-strip')).toContainText('Subscribe để dùng emote kênh')
    await page.keyboard.press('Escape')

    // Subs-only: the next message is refused (CHAT_SUBS_ONLY) and the input closes with a Subscribe button.
    await setChatModes(api, creatorToken, channel.id, { subsOnly: true })
    await expect(page.getByText('Chế độ chỉ Subscriber đã bật').last()).toBeVisible({ timeout: 15_000 })
    await sendChat(page, `m5 refused ${Date.now().toString(36)}`)
    await expect(page.getByTestId('chat-input')).toHaveAttribute('placeholder', 'Chỉ Subscriber được trò chuyện', { timeout: 15_000 })
    await expect(page.getByTestId('chat-subscribe')).toBeVisible()

    // The modal from the channel info: Tier 1 preselected, 59.000 ₫, then the fake PSP.
    await info.getByTestId('subscribe-button').click()
    const modal = page.getByTestId('subscribe-modal')
    await expect(modal.getByRole('heading', { name: `Subscribe ${channel.displayName}` })).toBeVisible()
    await expect(modal.getByTestId('tier-card')).toHaveCount(3)
    await expect(modal.locator('[data-testid=tier-card][data-level="1"]')).toHaveAttribute('aria-checked', 'true')
    await expect(modal.locator('[data-testid=tier-card][data-level="1"]')).toContainText('59.000 ₫')
    await payThroughModal(page, 'BANK_TRANSFER')
    await expect(page.getByText('Môi trường dev')).toBeVisible()
    await page.getByTestId('fake-psp-pay').click()

    // Back on /checkout/result: "Đang xác nhận" first is allowed, success within 5 s.
    await page.waitForURL(/\/checkout\/result\?orderId=.*&r=success/)
    const back = Date.now()
    const result = page.getByTestId('checkout-result')
    await expect(result).toHaveAttribute('data-state', 'success', { timeout: 5_000 })
    console.log(`success shown ${Date.now() - back} ms after the redirect`)
    await expect(result).toContainText('Thanh toán thành công')
    await expect(result).toContainText(`Bạn đã subscribe Tier 1 kênh ${channel.displayName}.`)
    await expect(result).toContainText('59.000 ₫')
    await expect(result).toContainText('Biên nhận đã gửi tới email của bạn.')
    await expect(result.getByTestId('result-invoice')).toHaveText(/NXL[0-9A-Z]{10}/)
    const invoice = ((await result.getByTestId('result-invoice').textContent()) ?? '').match(/NXL[0-9A-Z]{10}/)?.[0]
    expect(invoice, 'invoice on the result page').toBeTruthy()

    // The observer saw the Sub line, once.
    await expect(watcher.getByTestId('chat-sub-notice').filter({ hasText: `@${viewer.username} vừa subscribe Tier 1` })).toHaveCount(1, { timeout: 15_000 })

    // Back in the room: Sub T1, Subs-only open, the badge on the next line, Tier 1 emote as an image, Tier 3 as text.
    await openRoom(page, live.stream.id)
    await expect(page.getByTestId('subscribe-button').first()).toHaveAttribute('data-state', 'subscribed')
    await expect(info.getByTestId('subscribe-button')).toContainText('Sub T1')
    const text = `m5 sub ${Date.now().toString(36)}`
    await sendChat(page, `${text} ${tier1Emote} ${tier3Emote}`)
    const line = chatLine(page, text)
    await expect(line).toHaveAttribute('data-delivery', 'DELIVERED')
    await expect(line.getByRole('img', { name: 'Subscriber · Tier 1' })).toBeVisible()
    await expect(line.getByRole('img', { name: tier1Emote })).toBeVisible()
    await expect(line.getByRole('img', { name: tier3Emote })).toHaveCount(0)
    await expect(line.getByTestId('chat-body')).toContainText(tier3Emote)
    await expect(watcher.getByTestId('chat-message').filter({ hasText: text }).getByRole('img', { name: 'Subscriber · Tier 1' })).toBeVisible()
    // The picker: Tier 1 emotes open, higher ones locked, "Xem các tier".
    await page.getByRole('button', { name: 'Emote', exact: true }).click()
    await expect(page.getByTestId('emote-channel-group').locator(`[data-emote="${tier1Emote}"]`)).not.toHaveAttribute('data-locked', /.*/)
    await expect(page.getByTestId('emote-channel-group').locator(`[data-emote="${tier3Emote}"]`)).toHaveAttribute('data-locked', 'true')
    await expect(page.getByTestId('emote-subscribe-strip')).toContainText('Xem các tier')
    await page.keyboard.press('Escape')

    // Settings: the live subscription, reminder turned off with the plain dialog.
    await page.goto('/settings/subscriptions')
    const card = page.getByTestId('subscription-card').filter({ hasText: channel.displayName })
    await expect(card.getByTestId('sub-status')).toHaveText('Đang hoạt động')
    await expect(card.getByTestId('subscription-remind')).toHaveText('Nhắc gia hạn: Bật')
    await card.getByTestId('subscription-menu').click()
    await page.getByRole('menuitem', { name: 'Tắt nhắc gia hạn' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText(`Tắt nhắc gia hạn Tier 1 kênh ${channel.displayName}?`)
    await dialog.getByRole('button', { name: 'Tắt nhắc gia hạn' }).click()
    await expect(page.getByText(/Đã tắt nhắc gia hạn\. Bạn giữ quyền lợi tới/)).toBeVisible()
    await expect(card.getByTestId('sub-status')).toHaveText('Đã tắt gia hạn')
    await expect(card.getByTestId('subscription-remind')).toHaveText('Nhắc gia hạn: Tắt')

    // Payment history: one row, "Thành công".
    await page.goto('/settings/payments')
    const row = page.locator(`[data-testid=payment-row][data-invoice="${invoice}"]`)
    await expect(row).toHaveCount(1)
    await expect(row.getByTestId('order-status')).toHaveText('Thành công')
    await expect(row).toContainText('Tier 1 · Mua mới')
    await expect(row).toContainText('59.000 ₫')

    // The viewer's bell: the SUBSCRIPTION item.
    await page.getByTestId('notification-bell').click()
    await expect(page.getByTestId('notification-popover').locator('[data-type=SUBSCRIPTION]').first()).toContainText(`Thanh toán thành công: bạn đã subscribe Tier 1 kênh ${channel.displayName}`)
    await page.keyboard.press('Escape')

    // Creator: Studio → Thu nhập. A second subscription (Tier 2, over the API) lifts the balance over 100.000 ₫.
    const studioCtx = await signIn(browser, 'creator@nexuslive.dev', process.env.E2E_SEED_PASSWORD ?? 'nexuslive123', { viewport: { width: 1440, height: 900 } })
    contexts.push(studioCtx)
    const studio = await studioCtx.newPage()
    await studio.goto('/studio')
    await expect(studio.getByTestId('tile-revenue-today')).toContainText(/\d/)
    await studio.goto('/studio/monetization')
    await expect(studio.getByTestId('tile-today')).toContainText(/[1-9][\d.]* ₫/)
    const todayBefore = Number(((await studio.getByTestId('tile-today').textContent()) ?? '').match(/([\d.]+) ₫/)?.[1].replace(/\./g, '') ?? '0')
    expect(todayBefore, 'today net includes this payment').toBeGreaterThanOrEqual(56_050)
    await expect(studio.getByTestId('fee-formula')).toContainText('Phí nền tảng 5%')
    await studio.getByTestId('monetization-tab-ledger').click()
    await expect(studio.locator(`[data-testid=ledger-row]:has-text("${invoice}")`)).toHaveCount(2)
    await expect(studio.locator(`[data-testid=ledger-row]:has-text("${invoice}")`).filter({ hasText: 'Doanh thu Subscription' })).toContainText('+59.000 ₫')
    await expect(studio.locator(`[data-testid=ledger-row]:has-text("${invoice}")`).filter({ hasText: 'Phí nền tảng' })).toContainText('−2.950 ₫')

    const second = await verifiedAccount('m5v2')
    const token2 = await tokenOf(api, second.username, second.password)
    const tier2 = (await channelTiers(api, channel.id)).find((t) => t.level === 2)!
    await subscribeOverApi(api, token2, tier2.id)
    await expect(async () => {
      await studio.goto('/studio/monetization?tab=payouts')
      await expect(studio.getByTestId('payout-form')).toBeVisible({ timeout: 5_000 })
      await expect(studio.getByTestId('payout-submit')).toBeEnabled({ timeout: 2_000 })
    }).toPass({ timeout: 30_000 })
    await studio.getByTestId('payout-amount').fill('100000')
    await expect(studio.getByTestId('payout-amount')).toHaveValue('100.000')
    await studio.getByTestId('payout-bank').selectOption('VCB')
    await studio.getByTestId('payout-account').fill('0123456789')
    await studio.getByTestId('payout-name').pressSequentially('nguyễn văn an')
    await expect(studio.getByTestId('payout-name')).toHaveValue('NGUYEN VAN AN')
    await studio.getByTestId('payout-submit').click()
    const confirm = studio.getByRole('alertdialog')
    await expect(confirm).toContainText('Rút 100.000 ₫ về VCB ••••6789 (NGUYEN VAN AN)?')
    await confirm.getByRole('button', { name: 'Gửi yêu cầu' }).click()
    await expect(studio.getByText('Đã gửi yêu cầu rút tiền')).toBeVisible()
    await expect(studio.getByTestId('payout-pending')).toContainText('Bạn có một yêu cầu đang chờ duyệt')
    await expect(studio.locator('[data-testid=payout-row][data-status=REQUESTED]').first()).toContainText('Chờ duyệt')
  } finally {
    obs?.kill('SIGKILL')
    await creator.endIfLive().catch(() => false)
    for (const c of contexts) await c.close()
    await api.dispose()
    await creator.dispose()
  }
})
