import { expect, test, type BrowserContext } from '@playwright/test'
import { signIn } from './gd5-helpers.ts'
import { billingCli, tokenOf, topupOverApi, verifiedAccount, walletBalance } from './gd6-helpers.ts'
import { apiContext } from './helpers.ts'
import { CreatorV4 } from './m4-helpers.ts'

/**
 * Donate (working plan 2026-11-27 WP6, TSD donate S1/S3; provider `fake`): a viewer tops up 100.000 ₫ over the API →
 * the top bar and `/wallet` show it → "Tặng quà" on the creator's channel → 5 × the 10.000 ₫ item with a message →
 * the balance drops to 50.000 ₫ and the wallet lists the gift → the creator's ledger has GIFT_REVENUE +50.000 ₫.
 * The chat gift line needs a live room and is covered by unit tests (`chat-sub.test.ts`).
 */

const PASSWORD = process.env.E2E_SEED_PASSWORD ?? 'nexuslive123'
const MESSAGE = 'Chúc stream vui! (E2E)'

type GiftItem = { id: string; name: string; price: { amount: number } }

test('Gift: top-up → balance → 5 × item to a creator → balance drops → creator ledger', async ({ browser }) => {
  test.setTimeout(240_000)
  const creator = await CreatorV4.open()
  const api = await apiContext()
  const contexts: BrowserContext[] = []

  try {
    const channel = await creator.channel()
    // The demo catalog (Hoa hồng 10.000 ₫ …) when the catalog is empty; "exists" when an earlier run seeded it.
    const seed = billingCli('gift', 'seed-demo')
    expect(seed.code === 0 || /exist|not empty/i.test(seed.out), `billing gift seed-demo: ${seed.out}`).toBe(true)
    const items = ((await (await api.get('/v1/gift-items')).json()) as { data: { items: GiftItem[] } }).data.items
    const item = items.find((i) => i.price.amount === 10_000)
    expect(item, 'a 10.000 ₫ gift item').toBeTruthy()

    const viewer = await verifiedAccount('giftv')
    const token = await tokenOf(api, viewer.username, viewer.password)
    await topupOverApi(api, token, 100_000)
    await expect.poll(() => walletBalance(api, token), { timeout: 20_000 }).toBe(100_000)

    const ctx = await signIn(browser, viewer.username, viewer.password, { viewport: { width: 1440, height: 900 } })
    contexts.push(ctx)
    const page = await ctx.newPage()

    // 1. The balance in the top bar and on /wallet, with the top-up entry.
    await page.goto('/wallet')
    await expect(page.getByTestId('wallet-balance')).toHaveText('100.000 ₫')
    await expect(page.getByTestId('wallet-badge-amount')).toHaveText('100.000 ₫')
    await expect(page.locator('[data-testid=wallet-entry][data-kind=TOPUP]')).toHaveCount(1)

    // 2. Tặng quà from the channel header: 5 × the item with a message.
    await page.goto(`/c/${channel.handle}`)
    await page.getByTestId('gift-button').click()
    const dialog = page.getByTestId('gift-dialog')
    await expect(dialog).toBeVisible()
    await dialog.locator(`[data-testid=gift-item][data-name="${item!.name}"]`).click()
    await dialog.getByTestId('gift-quantity').fill('5')
    await dialog.getByTestId('gift-message').fill(MESSAGE)
    await expect(dialog.getByTestId('gift-total')).toHaveText('50.000 ₫')
    await dialog.getByTestId('gift-send').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText(`Đã tặng 5 × ${item!.name}`)).toBeVisible()

    // 3. The balance drops at once (from the 201) and the wallet lists the gift.
    await expect(page.getByTestId('wallet-badge-amount')).toHaveText('50.000 ₫')
    expect(await walletBalance(api, token)).toBe(50_000)
    await page.goto('/wallet')
    await expect(page.getByTestId('wallet-balance')).toHaveText('50.000 ₫')
    await expect(page.locator('[data-testid=wallet-entry][data-kind=GIFT_SPEND]').first()).toContainText(`5 × ${item!.name}`)

    // 4. Too little left for 99 more: "Nạp tiền" instead of sending.
    await page.goto(`/c/${channel.handle}`)
    await page.getByTestId('gift-button').click()
    await dialog.locator(`[data-testid=gift-item][data-name="${item!.name}"]`).click()
    await dialog.getByTestId('gift-quantity').fill('99')
    await expect(dialog.getByTestId('gift-insufficient')).toBeVisible()
    await expect(dialog.getByTestId('gift-send')).toBeDisabled()
    await expect(dialog.getByTestId('gift-topup')).toHaveAttribute('href', '/wallet?topup=1')
    await page.keyboard.press('Escape')

    // 5. The creator's ledger: GIFT_REVENUE +50.000 ₫ (and its 5 % fee).
    const studioCtx = await signIn(browser, 'creator@nexuslive.dev', PASSWORD, { viewport: { width: 1440, height: 900 } })
    contexts.push(studioCtx)
    const studio = await studioCtx.newPage()
    await expect(async () => {
      await studio.goto('/studio/monetization?tab=ledger')
      await expect(studio.locator('[data-testid=ledger-row][data-kind=GIFT_REVENUE]').first()).toContainText('+50.000 ₫', { timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
  } finally {
    for (const c of contexts) await c.close()
    await api.dispose()
    await creator.api.dispose()
  }
})

test('Gift: a guest who signs in from "Tặng quà" gets the gift dialog back on the same channel', async ({ page }) => {
  const creator = await CreatorV4.open()

  try {
    const channel = await creator.channel()
    const viewer = await verifiedAccount('giftg')

    await page.goto(`/c/${channel.handle}`)
    await page.getByTestId('gift-button').click()
    const modal = page.getByRole('dialog')
    await modal.getByLabel('Email hoặc tên người dùng').fill(viewer.username)
    await modal.getByLabel('Mật khẩu').fill(viewer.password)
    await modal.getByRole('button', { name: 'Đăng nhập', exact: true }).click()

    await expect(page.getByTestId('gift-dialog')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/c/${channel.handle}$`))
    // One dialog, even if the channel shows a second GiftButton (chat input).
    await expect(page.getByTestId('gift-dialog')).toHaveCount(1)
  } finally {
    await creator.api.dispose()
  }
})
