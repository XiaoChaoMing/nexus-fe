import { spawnSync } from 'node:child_process'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { apiContext, apiLogin, APP_URL, linkFromMail, SEED_ADMIN } from './helpers.ts'
import { registerAccount, type Account } from './gd5-helpers.ts'

/**
 * GĐ6 E2E helpers (working plan GĐ6 WP12): the billing / chat CLIs of the backend (dev only), a verified viewer,
 * the fake PSP of billing-svc (`BILLING_PAYMENT_PROVIDER=fake`, page on :8098) driven over HTTP, and the API reads
 * used to check what the UI shows.
 *
 * The CLIs default to the compose stack; a local stack sets `E2E_CHAT_CLI` / `E2E_BILLING_CLI` to a command prefix.
 * `E2E_BILLING_SQL` (a command that runs one SQL statement on `nxl_billing` and prints rows) lets `replayIpn` resend
 * the stored IPN of the charge itself; without it the IPN is rebuilt from the provider (`dev-ipn synth`).
 */

const BE = process.env.E2E_BE_DIR ?? '../nexuslive-be'
const CHAT_CLI = process.env.E2E_CHAT_CLI ?? `docker compose -f ${BE}/docker-compose.yml exec -T chat chat`
const BILLING_CLI = process.env.E2E_BILLING_CLI ?? `docker compose -f ${BE}/docker-compose.yml exec -T billing billing`

function run(prefix: string, args: string[]): { code: number; out: string } {
  const [cmd, ...rest] = prefix.split(/\s+/).filter(Boolean)
  const r = spawnSync(cmd, [...rest, ...args], { encoding: 'utf8', timeout: 60_000 })

  return { code: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

export function chatCli(...args: string[]) {
  return run(CHAT_CLI, args)
}

export function billingCli(...args: string[]) {
  return run(BILLING_CLI, args)
}

type Emote = { code: string; channelId: string | null; tierRequired: number | null }

/** The five demo channel emotes (`chat emote seed-demo`), waited for through the API (chat caches them 1 minute). */
export async function seedChannelEmotes(channelId: string): Promise<Emote[]> {
  const api = await apiContext()
  try {
    const list = async () => ((await (await api.get(`/v1/chat/emotes?channelId=${channelId}`)).json()) as { data: { items: Emote[] } }).data.items.filter((e) => e.channelId === channelId)
    if ((await list()).length < 5) {
      const r = chatCli('emote', 'seed-demo', '--channel', channelId)
      expect(r.code === 0 || /exist/i.test(r.out), `chat emote seed-demo: ${r.out}`).toBe(true)
    }
    // Each chat-svc instance caches a channel's list for a minute: wait until every answer has them.
    let emotes: Emote[] = []
    await expect(async () => {
      for (let i = 0; i < 6; i++) {
        emotes = await list()
        expect(emotes.length, 'channel emotes served by every instance').toBeGreaterThanOrEqual(5)
      }
    }).toPass({ timeout: 100_000, intervals: [3_000] })

    return emotes
  } finally {
    await api.dispose()
  }
}

/** A fresh account with a verified e-mail (receipts and chat need one). */
export async function verifiedAccount(prefix: string): Promise<Account> {
  const account = await registerAccount(prefix)
  const link = await linkFromMail(account.email, '/verify-email')
  const api = await apiContext()
  try {
    const res = await api.post('/v1/auth/verify-email', { data: { token: new URL(link, APP_URL).searchParams.get('token') } })
    expect(res.status(), 'verify e-mail').toBe(200)
  } finally {
    await api.dispose()
  }

  return account
}

export async function tokenOf(api: APIRequestContext, login: string, password: string): Promise<string> {
  const res = await api.post('/v1/auth/login', { data: { login, password } })
  expect(res.status(), `login ${login}`).toBe(200)

  return ((await res.json()) as { data: { accessToken: string } }).data.accessToken
}

type Tier = { id: string; level: number; price: { amount: number } }
type Order = { id: string; invoiceNumber: string; status: string; failureReason: string | null }
type Checkout = { actionUrl: string; fields: { name: string; value: string }[] }

export async function channelTiers(api: APIRequestContext, channelId: string): Promise<Tier[]> {
  const res = await api.get(`/v1/channels/${channelId}/subscription-tiers`)
  expect(res.status(), 'tiers').toBe(200)

  return ((await res.json()) as { data: { items: Tier[] } }).data.items
}

/** Form POST to the fake PSP, then "Trả tiền", as a browser would. */
async function payOnFakePsp(api: APIRequestContext, order: Order, checkout: Checkout) {
  const form = new URLSearchParams(checkout.fields.map((f) => [f.name, f.value]))
  const page = await api.post(checkout.actionUrl, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: form.toString() })
  expect(page.status(), 'fake PSP page').toBe(200)
  const pay = await api.post(new URL(`/dev/fake-psp/${order.invoiceNumber}/pay`, checkout.actionUrl).toString(), { maxRedirects: 0 })
  expect(pay.status(), 'fake PSP pay').toBe(303)
}

/** Creates an order over the API and pays it on the fake PSP (form POST, then "Trả tiền"), as a browser would. */
export async function subscribeOverApi(api: APIRequestContext, token: string, tierId: string): Promise<Order> {
  const res = await api.post('/v1/checkout/orders', {
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': crypto.randomUUID() },
    data: { tierId, paymentMethod: 'BANK_TRANSFER' },
  })
  expect([200, 201], `create order: ${await res.text()}`).toContain(res.status())
  const { order, checkout } = ((await res.json()) as { data: { order: Order; checkout: Checkout } }).data
  await payOnFakePsp(api, order, checkout)

  return order
}

/** Wallet top-up (TSD donate S1) over the API, paid on the fake PSP like `subscribeOverApi`. */
export async function topupOverApi(api: APIRequestContext, token: string, amount: number): Promise<Order> {
  const res = await api.post('/v1/checkout/topups', {
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': crypto.randomUUID() },
    data: { amount, paymentMethod: 'BANK_TRANSFER' },
  })
  expect([200, 201], `create top-up: ${await res.text()}`).toContain(res.status())
  const { order, checkout } = ((await res.json()) as { data: { order: Order; checkout: Checkout } }).data
  await payOnFakePsp(api, order, checkout)

  return order
}

/** `GET /v1/me/wallet` balance in đồng. */
export async function walletBalance(api: APIRequestContext, token: string): Promise<number> {
  const res = await api.get('/v1/me/wallet', { headers: { Authorization: `Bearer ${token}` } })
  expect(res.status(), 'wallet').toBe(200)

  return ((await res.json()) as { data: { balance: { amount: number } } }).data.balance.amount
}

export async function orderOf(api: APIRequestContext, token: string, orderId: string): Promise<Order> {
  const res = await api.get(`/v1/checkout/orders/${orderId}`, { headers: { Authorization: `Bearer ${token}` } })
  expect(res.status()).toBe(200)

  return ((await res.json()) as { data: { order: Order } }).data.order
}

export async function myPayments(api: APIRequestContext, token: string): Promise<Order[]> {
  const res = await api.get('/v1/me/payments?limit=50', { headers: { Authorization: `Bearer ${token}` } })
  expect(res.status()).toBe(200)

  return ((await res.json()) as { data: { items: Order[] } }).data.items
}

export async function setChatModes(api: APIRequestContext, token: string, channelId: string, mode: { subsOnly: boolean }) {
  const res = await api.put(`/v1/channels/${channelId}/chat-settings`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { slowSec: 0, followersMin: null, subsOnly: mode.subsOnly, blockLinks: false },
  })
  expect(res.status(), `chat settings: ${await res.text()}`).toBe(200)
}

/** Sends the paid IPN of an invoice `times` times (`dev-ipn replay` of the stored charge, else `synth`). */
export function replayIpn(invoice: string, times = 2): string {
  const sql = process.env.E2E_BILLING_SQL
  if (sql) {
    const q = run(sql, [`select t.id from transactions t join checkout_orders o on o.id = t.order_id where o.invoice_number = '${invoice.replace(/[^A-Z0-9]/g, '')}' and t.type = 'CHARGE'`])
    const txn = q.out.trim().split(/\s+/)[0]
    expect(txn, `charge of ${invoice}: ${q.out}`).toMatch(/^[0-9a-f-]{36}$/)
    const r = billingCli('dev-ipn', 'replay', '--transaction', txn, '--times', String(times))
    expect(r.code, r.out).toBe(0)

    return r.out
  }
  const r = billingCli('dev-ipn', 'synth', '--invoice', invoice, '--type', 'ORDER_PAID', '--times', String(times))
  expect(r.code, r.out).toBe(0)

  return r.out
}

/** Steps 1–4 of the Subscribe modal with the defaults (Tier 1 preselected) and the given method; ends on the PSP page. */
export async function payThroughModal(page: Page, method: 'BANK_TRANSFER' | 'CARD' | 'ON_SEPAY' = 'BANK_TRANSFER', opts: { fromStep?: 'tier' | 'method' } = {}) {
  const modal = page.getByTestId('subscribe-modal')
  await expect(modal).toBeVisible()
  if ((opts.fromStep ?? 'tier') === 'tier') {
    await expect(modal.getByTestId('tier-card').first()).toBeVisible()
    await modal.getByTestId('checkout-primary').click()
    await expect(modal.getByTestId('checkout-review')).toBeVisible()
    await modal.getByTestId('checkout-primary').click()
  }
  await modal.getByTestId(`method-${method}`).click()
  await modal.getByTestId('checkout-primary').click()
  await modal.getByTestId('checkout-agree').click()
  await modal.getByTestId('checkout-primary').click()
  await page.waitForURL(/\/dev\/fake-psp/, { timeout: 20_000 })
}

let adminToken: Promise<string> | undefined

/** Runs fn with the seed admin's token, logging in once per run: the edge allows ~5 logins a minute (nxl_auth). */
async function asAdmin<T>(fn: (api: APIRequestContext, headers: { Authorization: string }) => Promise<T>): Promise<T> {
  const api = await apiContext()
  try {
    adminToken ??= apiLogin(api, SEED_ADMIN)

    return await fn(api, { Authorization: `Bearer ${await adminToken}` })
  } finally {
    await api.dispose()
  }
}

/** Admin step on a payout (TSD payout-settlement §4.6); returns the HTTP status. */
export async function adminPayout(id: string, action: 'approve' | 'mark-paid' | 'mark-failed', data?: { reference?: string; reason?: string }): Promise<number> {
  return asAdmin(async (api, headers) => (await api.post(`/v1/admin/payouts/${id}/${action}`, { headers, data })).status())
}

/** An open payout left by an earlier run would close the form: the seed admin pays it out first (nexuslive-admin's job). */
export async function settleOpenPayouts(channelId: string) {
  await asAdmin(async (api, headers) => {
    for (const status of ['REQUESTED', 'APPROVED', 'PROCESSING'] as const) {
      const res = await api.get(`/v1/admin/payouts?status=${status}&limit=50`, { headers })
      expect(res.status(), 'admin payouts').toBe(200)
      const items = ((await res.json()) as { data: { items: { id: string; channel: { id: string } }[] } }).data.items
      for (const p of items.filter((x) => x.channel.id === channelId)) {
        if (status !== 'PROCESSING') expect([200, 409]).toContain((await api.post(`/v1/admin/payouts/${p.id}/approve`, { headers })).status())
        const paid = await api.post(`/v1/admin/payouts/${p.id}/mark-paid`, { headers, data: { reference: 'E2E-CLEANUP' } })
        expect([200, 409]).toContain(paid.status())
      }
    }
  })
}

/** Studio → Rút tiền with the form ready; a failed / rejected last payout keeps it behind "Rút lại". */
export async function openPayoutForm(page: Page) {
  await expect(async () => {
    await page.goto('/studio/monetization?tab=payouts')
    const retry = page.getByTestId('payout-retry-button')
    await expect(page.getByTestId('payout-submit').or(retry)).toBeVisible({ timeout: 5_000 })
    if (await retry.isVisible()) await retry.click()
    await expect(page.getByTestId('payout-submit')).toBeEnabled({ timeout: 2_000 })
  }).toPass({ timeout: 30_000 })
}
