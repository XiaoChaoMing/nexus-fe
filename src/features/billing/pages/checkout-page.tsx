import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowLeftIcon, SearchXIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { billingApi } from '@/features/billing/api/billing-api'
import { PendingOtherDialog, PrimaryAction, StepBody, Stepper } from '@/features/billing/components/checkout-flow'
import { useCheckoutFlow } from '@/features/billing/hooks/use-checkout-flow'
import { billingKeys } from '@/features/billing/hooks/use-billing'
import { parseLevel } from '@/features/billing/lib/parse'
import { parseStep } from '@/features/billing/stores/subscribe-store'
import type { ChannelRef, TierLevel } from '@/features/billing/types'
import { profilePath } from '@/features/channels/lib/handle'
import { channelsApi } from '@/features/channels/api/channels-api'
import { ErrorPanel } from '@/features/discover/components/list-states'
import { errorCode } from '@/lib/api-error'

function CheckoutScreen({ channel, ownerId, step, tier }: { channel: ChannelRef; ownerId: string | null; step: ReturnType<typeof parseStep>; tier: TierLevel | null }) {
  const { t } = useTranslation('billing')
  const navigate = useNavigate()
  const flow = useCheckoutFlow({ channel, ownerId, startStep: step, askedTier: tier, onLeave: () => undefined })
  const name = channel.displayName || channel.handle
  const exit = () => (window.history.length > 1 ? navigate(-1) : navigate(profilePath(channel.handle)))

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-140 flex-col md:py-8" data-testid="checkout-page">
      <header className="sticky top-16 z-10 flex h-14 items-center gap-2 border-b bg-background px-2 md:static md:border-0 md:px-0">
        <button
          type="button"
          onClick={flow.back && !flow.own ? flow.back : exit}
          disabled={flow.busy}
          aria-label={t('modal.back')}
          className="grid size-11 shrink-0 place-items-center rounded-control text-foreground outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeftIcon className="size-5" aria-hidden />
        </button>
        <h1 className="min-w-0 flex-1 truncate font-heading text-headline-sm">{t('modal.title', { channel: name })}</h1>
      </header>
      {!flow.own && (
        <div className="px-4 pt-4 md:px-0">
          <Stepper flow={flow} compact />
        </div>
      )}
      {/* Keyed by step: the new step fades in instead of swapping in place. */}
      <div key={flow.step} className="motion-presence flex-1 px-4 pt-4 pb-6 md:px-0">
        <StepBody flow={flow} stacked />
      </div>
      {flow.primary && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] border-t bg-background px-4 py-3 md:bottom-0 md:border-0 md:px-0">
          <PrimaryAction flow={flow} className="items-stretch md:items-end" />
        </div>
      )}
      <PendingOtherDialog flow={flow} />
    </div>
  )
}

/**
 * `/checkout` (28b): the four steps as a page — phones open it instead of the modal; direct links use
 * `?tierId=` (TSD S1, `GET /v1/checkout/tiers/{id}`) or `?channel={handle}` (+ `step`, `tier`).
 */
export function CheckoutPage() {
  const { t } = useTranslation(['billing', 'common'])
  const [params] = useSearchParams()
  const tierId = params.get('tierId')
  const handle = params.get('channel')
  const step = parseStep(params.get('step'))
  const asked = parseLevel(params.get('tier'))

  const byTier = useQuery({ queryKey: billingKeys.tierContext(tierId ?? ''), queryFn: () => billingApi.tierContext(tierId ?? ''), enabled: Boolean(tierId), retry: false })
  const byChannel = useQuery({
    queryKey: ['billing', 'checkout-channel', handle ?? ''],
    queryFn: () => channelsApi.profile(handle ?? ''),
    enabled: !tierId && Boolean(handle),
    retry: false,
  })

  if (tierId && byTier.data) {
    const c = byTier.data.channel
    const level = byTier.data.tiers.find((x) => x.id === tierId)?.level ?? asked

    return <CheckoutScreen channel={c} ownerId={c.ownerId} step={step} tier={level} />
  }
  if (!tierId && handle && byChannel.data) {
    const c = byChannel.data

    return <CheckoutScreen channel={{ id: c.id, handle: c.handle, displayName: c.displayName, avatarUrl: c.avatarUrl }} ownerId={null} step={step} tier={asked} />
  }
  const failed = (tierId && byTier.isError) || (!tierId && handle && byChannel.isError) || (!tierId && !handle)
  if (failed) {
    const missing = errorCode(byTier.error || byChannel.error) === 'NOT_FOUND' || (!tierId && !handle)

    return (
      <div className="mx-auto w-full max-w-140 px-4 py-8">
        <ErrorPanel
          icon={SearchXIcon}
          title={missing ? t('billing:tier.none') : t('billing:tier.loadFailed')}
          onRetry={() => void (tierId ? byTier.refetch() : byChannel.refetch())}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-140 flex-col gap-4 px-4 py-8" aria-busy>
      <Skeleton className="h-8 w-60" />
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  )
}
