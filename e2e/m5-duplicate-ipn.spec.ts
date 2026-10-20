import type { ChildProcess } from 'node:child_process'
import { expect, test, type BrowserContext } from '@playwright/test'
import { goLive, openRoom, signIn } from './gd5-helpers.ts'
import { myPayments, payThroughModal, replayIpn, tokenOf, verifiedAccount } from './gd6-helpers.ts'
import { apiContext, APP_URL, hasFfmpeg } from './helpers.ts'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * M5 IPN trùng (working plan GĐ6 §11, AC-H05): the IPN of a paid order is sent again twice (`billing dev-ipn
 * replay`, both answered `200 {"success":true}`) → still one payment row, one Sub line in the chat, two ledger
 * entries for the invoice in Studio. Needs the GĐ6 stack (provider `fake`), the billing CLI and ffmpeg.
 */

test.skip(!hasFfmpeg(), 'ffmpeg is needed to publish a stream')

test('M5 duplicate IPN: replayed twice → one payment, one Sub line, two ledger entries', async ({ browser }) => {
  test.setTimeout(420_000)
  const creator = await CreatorV4.open()
  const contexts: BrowserContext[] = []
  let obs: ChildProcess | undefined
  const api = await apiContext()

  try {
    const channel = await creator.channel()
    const live = await goLive(creator, 'M5 IPN')
    obs = live.obs
    const viewer = await verifiedAccount('m5d')

    const watcherCtx = await browser.newContext({ baseURL: APP_URL, locale: 'vi-VN', viewport: { width: 1440, height: 900 } })
    contexts.push(watcherCtx)
    const watcher = await watcherCtx.newPage()
    await openRoom(watcher, live.stream.id)

    const ctx = await signIn(browser, viewer.username, viewer.password, { viewport: { width: 1440, height: 900 } })
    contexts.push(ctx)
    const page = await ctx.newPage()
    await page.goto(`/c/${channel.handle}`)
    await page.getByTestId('channel-header').getByTestId('subscribe-button').click()
    await payThroughModal(page, 'CARD')
    await page.getByTestId('fake-psp-pay').click()
    const result = page.getByTestId('checkout-result')
    await expect(result).toHaveAttribute('data-state', 'success', { timeout: 10_000 })
    const invoice = ((await result.getByTestId('result-invoice').textContent()) ?? '').trim()
    expect(invoice).toMatch(/^NXL[0-9A-Z]{10}$/)
    const subLine = watcher.getByTestId('chat-sub-notice').filter({ hasText: `@${viewer.username} vừa subscribe Tier 1` })
    await expect(subLine).toHaveCount(1, { timeout: 15_000 })

    // The same IPN twice more: both accepted, nothing applied again.
    const out = replayIpn(invoice, 2)
    console.log(out.trim())
    expect(out.match(/HTTP 200 \{"success":true\}/g) ?? []).toHaveLength(2)

    const token = await tokenOf(api, viewer.username, viewer.password)
    const payments = (await myPayments(api, token)).filter((o) => o.invoiceNumber === invoice)
    expect(payments).toHaveLength(1)
    expect(payments[0].status).toBe('PAID')

    // The UI agrees: one row, still "Thành công"; no second Sub line after the replays settled.
    await page.goto('/settings/payments')
    await expect(page.getByTestId('payment-row')).toHaveCount(1)
    await expect(page.getByTestId('payment-row').getByTestId('order-status')).toHaveText('Thành công')
    await page.waitForTimeout(5_000)
    await expect(subLine).toHaveCount(1)
    await page.goto('/settings/subscriptions')
    await expect(page.getByTestId('subscription-card')).toHaveCount(1)

    const studioCtx = await signIn(browser, 'creator@nexuslive.dev', process.env.E2E_SEED_PASSWORD ?? 'nexuslive123', { viewport: { width: 1440, height: 900 } })
    contexts.push(studioCtx)
    const studio = await studioCtx.newPage()
    await studio.goto('/studio/monetization?tab=ledger')
    await expect(studio.locator(`[data-testid=ledger-row]:has-text("${invoice}")`)).toHaveCount(2)
  } finally {
    obs?.kill('SIGKILL')
    await creator.endIfLive().catch(() => false)
    for (const c of contexts) await c.close()
    await api.dispose()
    await creator.dispose()
  }
})
