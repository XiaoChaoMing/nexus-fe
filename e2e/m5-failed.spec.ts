import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { registerAccount, signIn } from './gd5-helpers.ts'
import { myPayments, payThroughModal, tokenOf } from './gd6-helpers.ts'
import { apiContext } from './helpers.ts'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * M5 thất bại (working plan GĐ6 §11, S4): on the fake PSP "Hủy" → "Bạn đã hủy thanh toán." with "Thử lại", which
 * opens the modal on Phương thức; "Báo lỗi" → "Ngân hàng/thẻ từ chối giao dịch."; going back to the gateway reuses
 * the pending order (same invoice); an abandoned order expires → "Đơn đã hết hạn sau 30 phút." (only when the stack
 * runs with a short `BILLING_ORDER_TTL`, e.g. 1m). The history lists each outcome.
 */

async function invoiceOnPsp(page: Page): Promise<string> {
  await expect(page.getByTestId('fake-psp-pay')).toBeVisible()
  const text = (await page.locator('body').textContent()) ?? ''
  const invoice = text.match(/NXL[0-9A-Z]{10}/)?.[0]
  expect(invoice, 'invoice on the fake PSP page').toBeTruthy()

  return invoice!
}

test('M5 failed: cancel, declined, retry, pending reuse, expiry → right reason each time', async ({ browser }) => {
  test.setTimeout(420_000)
  const creator = await CreatorV4.open()
  const contexts: BrowserContext[] = []
  const api = await apiContext()

  try {
    const channel = await creator.channel()
    const viewer = await registerAccount('m5f')
    const ctx = await signIn(browser, viewer.username, viewer.password, { viewport: { width: 1440, height: 900 } })
    contexts.push(ctx)
    const page = await ctx.newPage()
    const result = page.getByTestId('checkout-result')

    // 1. Cancelled on the gateway.
    await page.goto(`/c/${channel.handle}`)
    await page.getByTestId('channel-header').getByTestId('subscribe-button').click()
    await payThroughModal(page, 'BANK_TRANSFER')
    const cancelled = await invoiceOnPsp(page)
    await page.getByTestId('fake-psp-cancel').click()
    await page.waitForURL(/\/checkout\/result\?orderId=.*&r=cancel/)
    await expect(result).toHaveAttribute('data-state', 'failed-CANCELLED_BY_USER', { timeout: 10_000 })
    await expect(result).toContainText('Chưa thanh toán được')
    await expect(result.getByTestId('result-reason')).toHaveText('Bạn đã hủy thanh toán.')
    await expect(result.getByTestId('result-invoice')).toContainText(cancelled)

    // 2. "Thử lại" → the modal on Phương thức with Tier 1 → declined on the gateway.
    await result.getByTestId('result-retry').click()
    const modal = page.getByTestId('subscribe-modal')
    await expect(modal.getByTestId('checkout-method')).toBeVisible()
    await payThroughModal(page, 'CARD', { fromStep: 'method' })
    const declined = await invoiceOnPsp(page)
    expect(declined).not.toBe(cancelled)
    await page.getByTestId('fake-psp-fail').click()
    await page.waitForURL(/\/checkout\/result\?orderId=.*&r=error/)
    await expect(result).toHaveAttribute('data-state', 'failed-DECLINED', { timeout: 10_000 })
    await expect(result.getByTestId('result-reason')).toHaveText('Ngân hàng/thẻ từ chối giao dịch.')
    await expect(result).toContainText('Thử phương thức khác hoặc liên hệ ngân hàng.')

    // 3. Leaving the gateway and paying again later continues the same pending order.
    await result.getByTestId('result-retry').click()
    await payThroughModal(page, 'BANK_TRANSFER', { fromStep: 'method' })
    const pending = await invoiceOnPsp(page)
    await page.goto(`/c/${channel.handle}`)
    await page.getByTestId('channel-header').getByTestId('subscribe-button').click()
    await payThroughModal(page, 'BANK_TRANSFER')
    expect(await invoiceOnPsp(page), 'same pending order').toBe(pending)
    await page.goto('/settings/payments')
    await expect(page.locator(`[data-testid=payment-row][data-invoice="${pending}"]`).getByTestId('order-status')).toHaveText('Đang chờ')

    // 4. Abandoned: the order expires (short TTL stacks only).
    const config = (await (await api.get('/v1/checkout/config')).json()) as { data: { orderTtlSec: number } }
    const token = await tokenOf(api, viewer.username, viewer.password)
    const order = (await myPayments(api, token)).find((o) => o.invoiceNumber === pending)!
    if (config.data.orderTtlSec <= 180) {
      await expect(async () => {
        const o = (await myPayments(api, token)).find((x) => x.id === order.id)
        expect(o?.status, 'abandoned order expired').toBe('EXPIRED')
      }).toPass({ timeout: (config.data.orderTtlSec + 150) * 1000, intervals: [5_000] })
      await page.goto(`/checkout/result?orderId=${order.id}`)
      await expect(result).toHaveAttribute('data-state', 'failed-EXPIRED', { timeout: 10_000 })
      await expect(result.getByTestId('result-reason')).toHaveText('Đơn đã hết hạn sau 30 phút.')
    } else {
      test.info().annotations.push({ type: 'skipped', description: `expiry not checked: BILLING_ORDER_TTL is ${config.data.orderTtlSec}s` })
    }

    // History: each outcome with its badge; a failed row opens with its reason.
    await page.goto('/settings/payments')
    await expect(page.locator(`[data-testid=payment-row][data-invoice="${cancelled}"]`).getByTestId('order-status')).toHaveText('Đã hủy')
    await expect(page.locator(`[data-testid=payment-row][data-invoice="${declined}"]`).getByTestId('order-status')).toHaveText('Thất bại')
    await page.locator(`[data-testid=payment-row][data-invoice="${declined}"]`).getByRole('button', { name: `Chi tiết giao dịch ${declined}` }).click()
    await expect(page.locator('table').getByTestId('payment-details')).toContainText('Ngân hàng/thẻ từ chối giao dịch.')
    if (config.data.orderTtlSec <= 180) await expect(page.locator(`[data-testid=payment-row][data-invoice="${pending}"]`).getByTestId('order-status')).toHaveText('Hết hạn')

    // The subscribe button stays "Subscribe" (nothing was paid).
    await page.goto(`/c/${channel.handle}`)
    await expect(page.getByTestId('channel-header').getByTestId('subscribe-button')).toHaveAttribute('data-state', 'subscribe')
  } finally {
    for (const c of contexts) await c.close()
    await api.dispose()
    await creator.dispose()
  }
})
