import type { Checkout, CreatedOrder } from '@/features/billing/types'

/**
 * The signed checkout form (TSD GĐ6 S2, BR-H24). SePay checks the HMAC over the fields in the order the server
 * returned them, so the hidden inputs are written in exactly that order, nothing added, nothing skipped.
 */

/** Hosts a dev build may post to over plain http (the fake PSP of billing-svc on :8098). */
const DEV_HOSTS = new Set(['localhost', '127.0.0.1'])

/** Only https gateways (and the local fake PSP in development) receive the form. */
export function isAllowedActionUrl(url: string, dev: boolean): boolean {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.username || u.password) return false
  if (u.protocol === 'https:') return true

  return dev && u.protocol === 'http:' && DEV_HOSTS.has(u.hostname)
}

/** The `[name, value]` pairs to post, in order; null when the form cannot be posted safely. */
export function checkoutEntries(checkout: Checkout, dev: boolean): [string, string][] | null {
  if (checkout.method !== 'POST' || !isAllowedActionUrl(checkout.actionUrl, dev)) return null
  if (checkout.fields.length === 0 || checkout.fields.some((f) => !f.name)) return null
  if (checkout.fields[checkout.fields.length - 1]?.name !== 'signature') return null

  return checkout.fields.map((f) => [f.name, f.value])
}

type FormDocument = {
  createElement: (tag: 'form' | 'input') => unknown
  body: { appendChild: (node: never) => unknown }
}

type FormLike = { method: string; action: string; acceptCharset: string; style: { display: string }; appendChild: (n: never) => unknown; submit: () => void }
type InputLike = { type: string; name: string; value: string }

/** Builds the hidden form in `doc` (fields in order) and submits it; false when the checkout was refused. */
export function submitCheckout(checkout: Checkout, opts: { dev: boolean; doc: FormDocument }): boolean {
  const entries = checkoutEntries(checkout, opts.dev)
  if (!entries) return false
  const form = opts.doc.createElement('form') as FormLike
  form.method = 'POST'
  form.action = checkout.actionUrl
  form.acceptCharset = 'UTF-8'
  form.style.display = 'none'
  for (const [name, value] of entries) {
    const input = opts.doc.createElement('input') as InputLike
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.appendChild(input as never)
  }
  opts.doc.body.appendChild(form as never)
  form.submit()

  return true
}

/** The signed form survives the hop to the redirect page in this tab only (`sessionStorage`, one per order). */
const KEY = (orderId: string) => `nxl.checkout.${orderId}`

type Stored = CreatedOrder & { resumed: boolean }

export function storeCheckout(created: CreatedOrder & { resumed: boolean }, storage: Pick<Storage, 'setItem'> | null = session()) {
  try {
    storage?.setItem(KEY(created.order.id), JSON.stringify(created))
  } catch {
    // Storage blocked: the redirect page rebuilds the form from the order.
  }
}

export function readCheckout(orderId: string, storage: Pick<Storage, 'getItem'> | null = session()): Stored | null {
  try {
    const raw = storage?.getItem(KEY(orderId))
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Stored>
    if (!v || typeof v !== 'object' || !v.order || !v.checkout || v.order.id !== orderId) return null

    return { order: v.order, checkout: v.checkout, resumed: v.resumed === true }
  } catch {
    return null
  }
}

function session(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}
