import { useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/stores/auth-store'
import { billingApi } from '@/features/billing/api/billing-api'
import type { PaymentUpdate } from '@/features/billing/types'

/** Query keys; per-account data carries the user id so a sign-out never shows the previous account's. */
export const billingKeys = {
  all: ['billing'] as const,
  tiers: (channelId: string) => ['billing', 'tiers', channelId] as const,
  config: ['billing', 'config'] as const,
  tierContext: (tierId: string) => ['billing', 'tier-context', tierId] as const,
  account: (userId: string) => ['billing', 'me', userId] as const,
  mySub: (userId: string, channelId: string) => ['billing', 'me', userId, 'sub', channelId] as const,
  mySubs: (userId: string, status: 'current' | 'expired') => ['billing', 'me', userId, 'subs', status] as const,
  payments: (userId: string) => ['billing', 'me', userId, 'payments'] as const,
  order: (userId: string, orderId: string) => ['billing', 'me', userId, 'order', orderId] as const,
  // Under `account` so a payment (`invalidateAccountBilling`) refreshes the balance and its entries.
  wallet: (userId: string) => ['billing', 'me', userId, 'wallet'] as const,
  walletEntries: (userId: string) => ['billing', 'me', userId, 'wallet', 'entries'] as const,
  giftItems: ['billing', 'gift-items'] as const,
  studio: (userId: string) => ['billing', 'studio', userId] as const,
}

export function useUserId(): string | null {
  return useAuthStore((s) => (s.status === 'authenticated' ? (s.user?.id ?? null) : null))
}

/** Active tiers of a channel (public). 403 CHANNEL_SUSPENDED / 404 are answers, not retried. */
export function useChannelTiers(channelId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: billingKeys.tiers(channelId ?? ''),
    queryFn: () => billingApi.tiers(channelId ?? ''),
    enabled: Boolean(channelId) && enabled,
    staleTime: 60_000,
    retry: (count, err) => count < 1 && !(err && typeof err === 'object' && 'status' in err && (err.status === 403 || err.status === 404)),
  })
}

export function useCheckoutConfig(enabled = true) {
  return useQuery({ queryKey: billingKeys.config, queryFn: billingApi.config, staleTime: 10 * 60_000, enabled })
}

/** The viewer's subscription to a channel: the live one, else the latest expired one (≤ 1 row). */
export function useMySub(channelId: string | null | undefined) {
  const userId = useUserId()

  return useQuery({
    queryKey: billingKeys.mySub(userId ?? 'guest', channelId ?? ''),
    queryFn: () => billingApi.mySubForChannel(channelId ?? ''),
    enabled: userId !== null && Boolean(channelId),
    staleTime: 30_000,
  })
}

export function useMySubs(status: 'current' | 'expired') {
  const userId = useUserId()

  return useInfiniteQuery({
    queryKey: billingKeys.mySubs(userId ?? 'guest', status),
    queryFn: ({ pageParam }) => billingApi.mySubs(status, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: userId !== null,
  })
}

export function usePayments() {
  const userId = useUserId()

  return useInfiniteQuery({
    queryKey: billingKeys.payments(userId ?? 'guest'),
    queryFn: ({ pageParam }) => billingApi.payments(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: userId !== null,
  })
}

/** The viewer's wallet balance (top bar, wallet page, gift dialog). */
export function useWallet(enabled = true) {
  const userId = useUserId()

  return useQuery({
    queryKey: billingKeys.wallet(userId ?? 'guest'),
    queryFn: billingApi.wallet,
    enabled: userId !== null && enabled,
    staleTime: 30_000,
  })
}

export function useWalletEntries() {
  const userId = useUserId()

  return useInfiniteQuery({
    queryKey: billingKeys.walletEntries(userId ?? 'guest'),
    queryFn: ({ pageParam }) => billingApi.walletEntries(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: userId !== null,
  })
}

export function useGiftItems(enabled = true) {
  return useQuery({ queryKey: billingKeys.giftItems, queryFn: billingApi.giftItems, staleTime: 60_000, enabled })
}

/** Everything that depends on the account's payments (after a payment, a cancel or a renewal). */
export function invalidateAccountBilling(qc: QueryClient, userId: string) {
  void qc.invalidateQueries({ queryKey: billingKeys.account(userId) })
}

/** `payment_updated` on `user:{id}`: the order, the account's subscriptions and history are asked again. */
export function onPaymentUpdated(qc: QueryClient, userId: string, update: PaymentUpdate) {
  void qc.invalidateQueries({ queryKey: billingKeys.order(userId, update.orderId) })
  invalidateAccountBilling(qc, userId)
}
