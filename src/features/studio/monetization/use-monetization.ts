import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { billingApi } from '@/features/billing/api/billing-api'
import { billingKeys, useUserId } from '@/features/billing/hooks/use-billing'
import type { SummaryRange } from '@/features/billing/types'
import { isApiError } from '@/lib/api-error'
import { browserTimeZone } from '@/lib/timezone'

/** NOT_CREATOR and other 4xx do not get better by retrying. */
const retry = (count: number, err: unknown) => !(isApiError(err) && err.status >= 400 && err.status < 500) && count < 1

function useStudioKey() {
  return billingKeys.studio(useUserId() ?? 'guest')
}

/** `GET /v1/studio/monetization/summary` in the viewer's time zone ("Doanh thu hôm nay" = today there). */
export function useMonetizationSummary(range: SummaryRange) {
  const key = useStudioKey()
  const tz = browserTimeZone()

  return useQuery({ queryKey: [...key, 'summary', range, tz], queryFn: () => billingApi.summary(range, tz), retry, staleTime: 30_000 })
}

export function useStudioTiers() {
  const key = useStudioKey()

  return useQuery({ queryKey: [...key, 'tiers'], queryFn: billingApi.studioTiers, retry })
}

export function useLedger() {
  const key = useStudioKey()

  return useInfiniteQuery({
    queryKey: [...key, 'ledger'],
    queryFn: ({ pageParam }) => billingApi.ledger(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    retry,
  })
}

export function usePayoutHistory() {
  const key = useStudioKey()

  return useInfiniteQuery({
    queryKey: [...key, 'payouts'],
    queryFn: ({ pageParam }) => billingApi.payouts(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    retry,
  })
}

export { useStudioKey }
