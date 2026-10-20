import { useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { useAuthStore } from '@/features/auth/stores/auth-store'
import { billingApi } from '@/features/billing/api/billing-api'
import { billingKeys, invalidateAccountBilling, useChannelTiers, useCheckoutConfig, useMySub, useUserId } from '@/features/billing/hooks/use-billing'
import { storeCheckout } from '@/features/billing/lib/checkout-form'
import { createOrderError, type CreateOrderError } from '@/features/billing/lib/errors'
import { createKeyRing } from '@/features/billing/lib/idempotency'
import { initialTier, liveSub, renewedEnd, visibleTiers } from '@/features/billing/lib/state'
import type { CheckoutStep } from '@/features/billing/stores/subscribe-store'
import type { ChannelRef, MethodChoice, Sub, TierLevel } from '@/features/billing/types'
import { useEmotes } from '@/features/chat/hooks/use-emotes'
import { useNow } from '@/hooks/use-now'
import { errorCode } from '@/lib/api-error'

export const STEPS: readonly CheckoutStep[] = ['tier', 'review', 'method', 'confirm']

type FlowOptions = {
  channel: ChannelRef
  /** From `/v1/checkout/tiers/{id}` when known (direct `/checkout` links). */
  ownerId?: string | null
  startStep?: CheckoutStep
  askedTier?: TierLevel | null
  /** Before leaving for the redirect page (the modal closes). */
  onLeave: () => void
}

/**
 * The four steps of frame 28 / 28b (Chọn gói → Xem lại → Phương thức → Xác nhận), shared by the modal and the
 * `/checkout` page. An order is created only by "Thanh toán", with one `Idempotency-Key` per body so a retry after a
 * network error gets the same order back.
 */
export function useCheckoutFlow({ channel, ownerId, startStep, askedTier, onLeave }: FlowOptions) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const userId = useUserId()
  const myChannelId = useAuthStore((s) => s.me?.channelId ?? null)
  const own = myChannelId === channel.id || (Boolean(ownerId) && ownerId === userId)
  const tiersQ = useChannelTiers(channel.id)
  const subQ = useMySub(own ? null : channel.id)
  const configQ = useCheckoutConfig(!own)
  const { emotes } = useEmotes(channel.id)
  const now = useNow(60_000)

  const sub: Sub | null = subQ.data ?? null
  const live = liveSub(sub, now)
  const tiers = useMemo(() => tiersQ.data ?? [], [tiersQ.data])
  const shown = useMemo(() => visibleTiers(tiers, sub, now), [tiers, sub, now])
  const suspended = errorCode(tiersQ.error) === 'CHANNEL_SUSPENDED'
  const loading = tiersQ.isPending || (subQ.isPending && subQ.fetchStatus !== 'idle')
  const failed = !suspended && tiersQ.isError

  const [picked, setPicked] = useState<TierLevel | null>(askedTier ?? null)
  const [stepState, setStep] = useState<CheckoutStep>(own ? 'tier' : (startStep ?? 'tier'))
  const [method, setMethod] = useState<MethodChoice | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<CreateOrderError | null>(null)
  const [pendingOther, setPendingOther] = useState<{ orderId: string; tier: TierLevel | null } | null>(null)
  const keys = useRef(createKeyRing())

  const level = live ? live.tier.level : (picked && shown.some((t) => t.level === picked && t.active) ? picked : initialTier(shown, sub, askedTier ?? null, now))
  const tier = shown.find((t) => t.level === level) ?? null
  const renew = Boolean(live && tier && live.tier.level === tier.level)
  // A step after the first needs a chosen tier; without one the flow starts over.
  const step: CheckoutStep = own || !tier || loading || failed || suspended ? 'tier' : stepState
  const blockedRenew = live ? !tier?.active || !live.renewable : false

  const methods: MethodChoice[] = useMemo(() => [...(configQ.data?.paymentMethods ?? []), 'ON_SEPAY'], [configQ.data])
  const until = renewedEnd(renew && live ? live.currentPeriodEnd : null, tier?.periodDays ?? 30, now)

  const create = useMutation({
    mutationFn: async () => {
      if (!tier || !method) throw new Error('incomplete')
      const body = { tierId: tier.id, paymentMethod: method === 'ON_SEPAY' ? undefined : method }

      return billingApi.createOrder(tier.id, method, keys.current.keyFor(body))
    },
    onMutate: () => setError(null),
    onSuccess: (created) => {
      keys.current.reset()
      storeCheckout(created)
      if (userId) invalidateAccountBilling(qc, userId)
      onLeave()
      navigate(`/checkout/redirect?orderId=${encodeURIComponent(created.order.id)}`)
    },
    onError: (err) => {
      const e = createOrderError(err)
      if (e.kind === 'pendingOther' && e.orderId) {
        setPendingOther({ orderId: e.orderId, tier: e.tierLevel })

        return
      }
      setError(e)
    },
  })

  const cancelOther = useMutation({
    mutationFn: (orderId: string) => billingApi.cancelOrder(orderId),
    onSettled: () => {
      setPendingOther(null)
      create.mutate()
    },
  })

  const goTo = (s: CheckoutStep) => {
    setError(null)
    setStep(s)
  }
  const index = STEPS.indexOf(step)
  const back = index > 0 ? () => goTo(STEPS[index - 1]) : null
  const busy = create.isPending || cancelOther.isPending

  const primary: { label: string; disabled: boolean; run: () => void } | null = own
    ? null
    : step === 'tier'
      ? { label: renew ? 'renew' : 'continue', disabled: !tier || blockedRenew || loading || failed || suspended, run: () => goTo('review') }
      : step === 'review'
        ? { label: 'continue', disabled: false, run: () => goTo('method') }
        : step === 'method'
          ? { label: 'continue', disabled: !method, run: () => goTo('confirm') }
          : { label: 'pay', disabled: !agreed || busy, run: () => create.mutate() }

  /** "Chọn lại": back to the tiers with fresh data (the tier was paused, or another tier is live). */
  const chooseAgain = () => {
    void qc.invalidateQueries({ queryKey: billingKeys.tiers(channel.id) })
    if (userId) invalidateAccountBilling(qc, userId)
    goTo('tier')
  }

  return {
    channel,
    own,
    step,
    index,
    tiers: shown,
    tier,
    sub,
    live,
    renew,
    blockedRenew,
    until,
    emotes,
    methods,
    method,
    setMethod,
    agreed,
    setAgreed,
    pick: (l: TierLevel) => setPicked(l),
    loading,
    failed,
    suspended,
    retryLoad: () => void tiersQ.refetch(),
    error,
    clearError: () => setError(null),
    chooseAgain,
    pendingOther,
    dismissPendingOther: () => setPendingOther(null),
    cancelOther: () => pendingOther && cancelOther.mutate(pendingOther.orderId),
    cancelOtherPending: cancelOther.isPending,
    primary,
    back,
    busy,
    now,
  }
}

export type CheckoutFlow = ReturnType<typeof useCheckoutFlow>
