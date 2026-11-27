import { useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { billingApi } from '@/features/billing/api/billing-api'
import { invalidateAccountBilling, useCheckoutConfig, useUserId } from '@/features/billing/hooks/use-billing'
import { storeCheckout } from '@/features/billing/lib/checkout-form'
import { createOrderError, type CreateOrderError } from '@/features/billing/lib/errors'
import { createKeyRing } from '@/features/billing/lib/idempotency'
import { topupAmountError } from '@/features/billing/lib/wallet'
import type { MethodChoice } from '@/features/billing/types'

export type TopupStep = 'amount' | 'method' | 'confirm'
export const TOPUP_STEPS: readonly TopupStep[] = ['amount', 'method', 'confirm']

/**
 * Nạp tiền (TSD donate S1): Mức tiền → Phương thức → Xác nhận, then the subscription path (`storeCheckout`,
 * `/checkout/redirect` → `/checkout/result`). One `Idempotency-Key` per body, as in `useCheckoutFlow`.
 */
export function useTopupFlow({ onLeave }: { onLeave: () => void }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const userId = useUserId()
  const configQ = useCheckoutConfig()
  const [step, setStep] = useState<TopupStep>('amount')
  const [amount, setAmount] = useState<number | null>(null)
  const [method, setMethod] = useState<MethodChoice | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<CreateOrderError | null>(null)
  const [pendingOther, setPendingOther] = useState<string | null>(null)
  const keys = useRef(createKeyRing())
  const methods: MethodChoice[] = useMemo(() => [...(configQ.data?.paymentMethods ?? []), 'ON_SEPAY'], [configQ.data])
  const amountError = topupAmountError(amount)

  const create = useMutation({
    mutationFn: async () => {
      if (amount === null || !method) throw new Error('incomplete')
      const body = { amount, paymentMethod: method === 'ON_SEPAY' ? undefined : method }

      return billingApi.createTopup(amount, method, keys.current.keyFor(body))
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
      // ORDER_PENDING: another amount is waiting (the same amount is resumed by the server with 200).
      if (e.kind === 'pendingOther' && e.orderId) {
        setPendingOther(e.orderId)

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

  const goTo = (s: TopupStep) => {
    setError(null)
    setStep(s)
  }
  const index = TOPUP_STEPS.indexOf(step)
  const busy = create.isPending || cancelOther.isPending
  const primary =
    step === 'amount'
      ? { label: 'continue' as const, disabled: amountError !== null, run: () => goTo('method') }
      : step === 'method'
        ? { label: 'continue' as const, disabled: !method, run: () => goTo('confirm') }
        : { label: 'pay' as const, disabled: !agreed || busy, run: () => create.mutate() }

  return {
    step,
    index,
    amount,
    setAmount,
    amountError,
    methods,
    method,
    setMethod,
    agreed,
    setAgreed,
    error,
    pendingOther,
    dismissPendingOther: () => setPendingOther(null),
    cancelOther: () => pendingOther && cancelOther.mutate(pendingOther),
    cancelOtherPending: cancelOther.isPending,
    primary,
    back: index > 0 ? () => goTo(TOPUP_STEPS[index - 1]) : null,
    busy,
  }
}

export type TopupFlow = ReturnType<typeof useTopupFlow>
