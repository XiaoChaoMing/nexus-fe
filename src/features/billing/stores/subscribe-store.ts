import { create } from 'zustand'
import type { ChannelRef, PaymentUpdate, TierLevel } from '@/features/billing/types'

export type CheckoutStep = 'tier' | 'review' | 'method' | 'confirm'

/** Why the modal opened: a step to start on and a tier to preselect ("Gia hạn" → Xem lại, "Thử lại" → Phương thức). */
export type SubscribeIntent = { channel: ChannelRef; step?: CheckoutStep; tier?: TierLevel | null }

/** The one Subscribe modal of the app (frame 28), opened from the buttons, chat, settings, results. */
type SubscribeState = {
  intent: SubscribeIntent | null
  /** Bumped on each open so a reopened modal starts over. */
  nonce: number
  open: (intent: SubscribeIntent) => void
  close: () => void
}

export const useSubscribeModal = create<SubscribeState>()((set) => ({
  intent: null,
  nonce: 0,
  open: (intent) => set((s) => ({ intent, nonce: s.nonce + 1 })),
  close: () => set({ intent: null }),
}))

/** The last `payment_updated` frame, for views that react in place (chat input, buttons). */
type PaymentEventState = { last: (PaymentUpdate & { at: number }) | null; push: (u: PaymentUpdate) => void }

export const usePaymentEvents = create<PaymentEventState>()((set) => ({
  last: null,
  push: (u) => set({ last: { ...u, at: Date.now() } }),
}))

/** Pending-action params for a guest who pressed Subscribe (strings only). */
export function subscribeParams(channel: ChannelRef, step?: CheckoutStep): Record<string, string> {
  const p: Record<string, string> = { channelId: channel.id, handle: channel.handle, displayName: channel.displayName }
  if (channel.avatarUrl) p.avatarUrl = channel.avatarUrl
  if (step) p.step = step

  return p
}

const STEPS: readonly CheckoutStep[] = ['tier', 'review', 'method', 'confirm']

export function parseStep(v: string | null | undefined): CheckoutStep | undefined {
  return STEPS.includes(v as CheckoutStep) ? (v as CheckoutStep) : undefined
}

/** After sign-in: the modal opens again on the same channel (`pendingAction = subscribe`). */
export function openSubscribeFromParams(params: Record<string, string>) {
  if (!params.channelId) return
  useSubscribeModal.getState().open({
    channel: { id: params.channelId, handle: params.handle ?? '', displayName: params.displayName ?? params.handle ?? '', avatarUrl: params.avatarUrl ?? null },
    step: parseStep(params.step),
  })
}
