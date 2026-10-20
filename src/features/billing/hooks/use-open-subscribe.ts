import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { useGatedAction } from '@/features/auth/hooks/use-gated-action'
import { subscribeParams, useSubscribeModal, type CheckoutStep } from '@/features/billing/stores/subscribe-store'
import type { ChannelRef, TierLevel } from '@/features/billing/types'
import { MEDIA, useMediaQuery } from '@/hooks/use-media-query'

/** `/checkout?channel={handle}` (28b): the page form of the modal for phones and direct links. */
export function checkoutPath(channel: ChannelRef, opts: { step?: CheckoutStep; tier?: TierLevel | null } = {}): string {
  const q = new URLSearchParams({ channel: channel.handle })
  if (opts.step) q.set('step', opts.step)
  if (opts.tier) q.set('tier', String(opts.tier))

  return `/checkout?${q.toString()}`
}

/**
 * Every Subscribe entry (buttons, chat, settings, results): guests sign in first and come back to the modal
 * (`pendingAction = subscribe`); below 768 px the full-page checkout opens instead of the modal (brief K3).
 */
export function useOpenSubscribe() {
  const gated = useGatedAction()
  const open = useSubscribeModal((s) => s.open)
  const desktop = useMediaQuery(MEDIA.md)
  const navigate = useNavigate()

  return useCallback(
    (channel: ChannelRef, opts: { step?: CheckoutStep; tier?: TierLevel | null; signedIn: boolean }) => {
      if (!opts.signedIn) {
        gated({ type: 'subscribe', params: subscribeParams(channel, opts.step), context: 'subscribe' })

        return
      }
      if (!desktop) {
        navigate(checkoutPath(channel, opts))

        return
      }
      open({ channel, step: opts.step, tier: opts.tier ?? null })
    },
    [desktop, gated, navigate, open],
  )
}
