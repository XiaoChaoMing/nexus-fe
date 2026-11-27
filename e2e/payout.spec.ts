import { expect, test, type Page } from '@playwright/test'
import { signIn } from './gd5-helpers.ts'
import { adminPayout, channelTiers, openPayoutForm, settleOpenPayouts, subscribeOverApi, tokenOf, verifiedAccount } from './gd6-helpers.ts'
import { apiContext } from './helpers.ts'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * Payout settlement (working plan 2026-11-27 WP6, TSD §3): the creator requests 100.000 ₫ → "Chờ duyệt" and the form
 * is closed → admin approves → "Đang chi trả" → admin marks it failed → the reason, the in-app notification and
 * "Rút lại" → a second request → approve → mark paid → "Đã chi trả" with the transfer reference; the ledger shows the
 * hold and its reversal.
 */

const PASSWORD = process.env.E2E_SEED_PASSWORD ?? 'nexuslive123'
const REASON = 'Sai số tài khoản người nhận (E2E)'

async function sendRequest(page: Page) {
  await openPayoutForm(page)
  await page.getByTestId('payout-amount').fill('100000')
  await page.getByTestId('payout-bank').selectOption('VCB')
  await page.getByTestId('payout-account').fill('0123456789')
  await page.getByTestId('payout-name').pressSequentially('nguyen van an')
  await page.getByTestId('payout-submit').click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Gửi yêu cầu' }).click()
  await expect(page.getByTestId('payout-pending')).toContainText('Bạn có một yêu cầu đang chờ duyệt')
  await expect(page.getByTestId('payout-form')).toHaveCount(0)
  const row = page.getByTestId('payout-row').first()
  await expect(row).toHaveAttribute('data-status', 'REQUESTED')
  await expect(row).toContainText('Chờ duyệt')
}

async function rowAfterReload(page: Page, status: string) {
  const row = page.getByTestId('payout-row').first()
  await expect(async () => {
    await page.reload()
    await expect(row).toHaveAttribute('data-status', status, { timeout: 3_000 })
  }).toPass({ timeout: 20_000 })

  return row
}

test('Payout: request → approve → failed → Rút lại → approve → paid with reference', async ({ browser }) => {
  test.setTimeout(300_000)
  const creator = await CreatorV4.open()
  const api = await apiContext()
  const ctx = await signIn(browser, 'creator@nexuslive.dev', PASSWORD, { viewport: { width: 1440, height: 900 } })

  try {
    const channel = await creator.channel()
    await settleOpenPayouts(channel.id)
    const summary = await creator.api.get('/v1/studio/monetization/summary?range=7d', { headers: creator.headers })
    expect(summary.status(), 'summary').toBe(200)
    if (((await summary.json()) as { data: { available: { amount: number } } }).data.available.amount < 100_000) {
      // One Tier 2 subscription nets more than the 100.000 ₫ minimum.
      const viewer = await verifiedAccount('payv')
      const tier2 = (await channelTiers(api, channel.id)).find((t) => t.level === 2)!
      await subscribeOverApi(api, await tokenOf(api, viewer.username, viewer.password), tier2.id)
    }
    const latestPayoutId = async () => {
      const res = await creator.api.get('/v1/studio/monetization/payouts?limit=1', { headers: creator.headers })
      expect(res.status(), 'payouts').toBe(200)

      return ((await res.json()) as { data: { items: { id: string }[] } }).data.items[0].id
    }
    const page = await ctx.newPage()

    // 1. Request → Chờ duyệt → approve → Đang chi trả (still open: the form stays closed).
    await sendRequest(page)
    const first = await latestPayoutId()
    expect(await adminPayout(first, 'approve')).toBe(200)
    await expect(await rowAfterReload(page, 'PROCESSING')).toContainText('Đang chi trả')
    await expect(page.getByTestId('payout-pending')).toContainText('Yêu cầu rút tiền của bạn đang được chi trả')

    // 2. Failed → reason in the history, the notification, "Rút lại".
    expect(await adminPayout(first, 'mark-failed', { reason: REASON })).toBe(200)
    const failed = await rowAfterReload(page, 'FAILED')
    await expect(failed).toContainText('Chi trả thất bại')
    await expect(failed).toContainText(REASON)
    await expect(page.getByTestId('payout-retry')).toContainText(`Lý do: ${REASON}`)
    await expect(async () => {
      await page.reload()
      await page.getByTestId('notification-bell').click()
      await expect(page.getByTestId('notification-popover').locator('[data-type=SUBSCRIPTION]').first()).toContainText(REASON, { timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('payout-retry-button')).toHaveText('Rút lại')

    // 3. Rút lại → second request → approve → mark paid → Đã chi trả + reference.
    await sendRequest(page)
    const second = await latestPayoutId()
    expect(second).not.toBe(first)
    expect(await adminPayout(second, 'approve')).toBe(200)
    const reference = `FT${Date.now()}`
    expect(await adminPayout(second, 'mark-paid', { reference })).toBe(200)
    const paid = await rowAfterReload(page, 'PAID')
    await expect(paid).toContainText('Đã chi trả')
    await expect(paid).toContainText(`Mã tham chiếu: ${reference}`)
    await expect(page.getByTestId('payout-submit')).toBeVisible()
    expect(await adminPayout(second, 'mark-paid', { reference }), 'second click is refused').toBe(409)

    // 4. Ledger: the failed payout's hold and reversal.
    await page.getByTestId('monetization-tab-ledger').click()
    await expect(page.getByTestId('ledger-row').filter({ hasText: 'Hoàn tiền rút' }).first()).toContainText('+100.000 ₫')
    await expect(page.getByTestId('ledger-row').filter({ hasText: 'Giữ tiền rút' }).first()).toContainText('−100.000 ₫')
  } finally {
    await ctx.close()
    await api.dispose()
    await creator.dispose()
  }
})
