import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { billingApi } from '@/features/billing/api/billing-api'
import { NoteInline, TierBadge, Vnd } from '@/features/billing/components/parts'
import type { StudioTier } from '@/features/billing/types'
import { useEmotes } from '@/features/chat/hooks/use-emotes'
import type { Emote } from '@/features/chat/types'
import { InlineError } from '@/features/discover/components/list-states'
import { useStudioKey, useStudioTiers } from '@/features/studio/monetization/use-monetization'
import { cn } from '@/lib/utils'

const DESCRIPTION_MAX = 200

function TierPanel({ tier, emotes, readOnly, onToggle, toggling }: { tier: StudioTier; emotes: Emote[]; readOnly: boolean; onToggle: (t: StudioTier, active: boolean) => void; toggling: boolean }) {
  const { t } = useTranslation(['studio', 'common', 'billing'])
  const qc = useQueryClient()
  const key = useStudioKey()
  const [draft, setDraft] = useState(tier.description)
  const dirty = draft !== tier.description
  const tooLong = draft.trim().length > DESCRIPTION_MAX
  const required = tier.level === 1
  const mine = emotes.filter((e) => e.tierRequired === tier.level)

  const save = useMutation({
    mutationFn: () => billingApi.updateTier(tier.level, { description: draft.trim() }),
    onSuccess: (next) => {
      qc.setQueryData<StudioTier[]>([...key, 'tiers'], (old) => old?.map((x) => (x.level === next.level ? next : x)))
      setDraft(next.description)
      toast.success(t('monetization.tiers.saved'))
    },
    onError: () => toast.error(t('monetization.tiers.failed')),
  })

  return (
    <section className={cn('flex flex-col gap-4 rounded-xl border bg-surface p-5')} data-testid="studio-tier" data-level={tier.level} data-active={tier.active}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="flex items-center gap-2">
            <span className="text-body-lg font-semibold text-foreground">{tier.name}</span>
            <TierBadge tier={tier.level} />
            {!tier.active && <span className="rounded-sm bg-muted-foreground/15 px-1.5 py-0.5 text-label-sm font-semibold text-muted-foreground">{t('monetization.tiers.paused')}</span>}
          </span>
          <span className={cn('flex items-baseline gap-1', !tier.active && 'opacity-50')}>
            <Vnd value={tier.price.amount} className="text-[20px] font-semibold text-foreground" />
            <span className="text-[13px] text-muted-foreground">{t('billing:tier.perPeriod', { days: tier.periodDays })}</span>
          </span>
          <span className="text-body-sm text-muted-foreground tabular-nums">{t('monetization.tiers.activeCount', { count: tier.activeSubscribers })}</span>
        </div>
        <label className="flex items-center gap-3">
          <span className="flex flex-col items-end gap-0.5 text-right">
            <span className="text-body-md font-medium text-foreground">{t('monetization.tiers.selling')}</span>
            <span className="text-label-sm font-normal text-muted-foreground">
              {required ? t('monetization.tiers.tier1Always') : tier.active ? t('monetization.tiers.sellingOn', { tier: tier.level }) : t('monetization.tiers.sellingOff', { tier: tier.level })}
            </span>
          </span>
          <Switch
            size="md"
            checked={tier.active}
            disabled={required || readOnly || toggling}
            onCheckedChange={(v) => onToggle(tier, v)}
            aria-label={t('monetization.tiers.toggle', { tier: tier.level })}
            data-testid={`tier-toggle-${tier.level}`}
          />
          {required && <span className="text-caption font-medium text-muted-foreground">{t('monetization.tiers.required')}</span>}
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`tier-desc-${tier.level}`} className="text-[13px] font-medium text-foreground">
          {t('monetization.tiers.description')}
        </label>
        <Textarea
          id={`tier-desc-${tier.level}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={readOnly}
          aria-invalid={tooLong || undefined}
          rows={2}
          data-testid={`tier-desc-${tier.level}`}
        />
        <span className="flex justify-between gap-3 text-label-sm font-normal">
          <span className={tooLong ? 'text-destructive-text' : 'text-subtle-foreground'}>{tooLong ? t('monetization.tiers.tooLong') : t('monetization.tiers.descriptionHint')}</span>
          <span className={cn('tabular-nums', tooLong ? 'text-destructive-text' : 'text-subtle-foreground')}>
            {draft.trim().length}/{DESCRIPTION_MAX}
          </span>
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-caption font-semibold tracking-wide text-subtle-foreground uppercase">{t('monetization.tiers.emotes')}</span>
        {mine.length > 0 ? (
          <span className="flex flex-wrap gap-1.5">
            {mine.map((e) => (
              <img key={e.id} src={e.imageUrl} alt={e.code} title={e.code} className="size-7 rounded-sm" />
            ))}
          </span>
        ) : (
          <span className="text-body-sm text-muted-foreground">{t('monetization.tiers.noEmotes')}</span>
        )}
        <span className="text-label-sm font-normal text-subtle-foreground">{t('monetization.tiers.emotesNote')}</span>
      </div>
      {dirty && !readOnly && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-2.5" role="status" data-testid="save-bar">
          <span className="min-w-0 flex-1 text-body-md text-foreground">{t('monetization.tiers.unsaved')}</span>
          <Button variant="ghost" onClick={() => setDraft(tier.description)} disabled={save.isPending}>
            {t('common:actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} disabled={tooLong} loading={save.isPending}>
            {t('monetization.tiers.save')}
          </Button>
        </div>
      )}
    </section>
  )
}

/** Tab Tier (33): fixed prices, pause / resume Tier 2–3 (saved at once), perks text with a Save Bar. */
export function TiersTab({ channelId, readOnly }: { channelId: string | null; readOnly: boolean }) {
  const { t } = useTranslation(['studio', 'common'])
  const qc = useQueryClient()
  const key = useStudioKey()
  const tiers = useStudioTiers()
  const { emotes } = useEmotes(channelId)
  const channelEmotes = emotes.filter((e) => channelId && e.channelId === channelId)
  const [asking, setAsking] = useState<StudioTier | null>(null)

  const toggle = useMutation({
    mutationFn: ({ tier, active }: { tier: StudioTier; active: boolean }) => billingApi.updateTier(tier.level, { active }),
    onMutate: ({ tier, active }) => {
      const before = qc.getQueryData<StudioTier[]>([...key, 'tiers'])
      qc.setQueryData<StudioTier[]>([...key, 'tiers'], (old) => old?.map((x) => (x.level === tier.level ? { ...x, active } : x)))

      return { before }
    },
    onSuccess: (next) => {
      qc.setQueryData<StudioTier[]>([...key, 'tiers'], (old) => old?.map((x) => (x.level === next.level ? next : x)))
      toast.success(next.active ? t('monetization.tiers.resumed_toast', { tier: next.level }) : t('monetization.tiers.paused_toast', { tier: next.level }))
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData([...key, 'tiers'], ctx.before)
      toast.error(t('monetization.tiers.failed'))
    },
    onSettled: () => setAsking(null),
  })

  const onToggle = (tier: StudioTier, active: boolean) => {
    // Pausing a tier people pay for asks first (a plain dialog); resuming does not.
    if (!active && tier.activeSubscribers > 0) setAsking(tier)
    else toggle.mutate({ tier, active })
  }

  if (tiers.isError && !tiers.data) return <InlineError label={t('monetization.tiers.loadFailed')} onRetry={() => void tiers.refetch()} />

  return (
    <div className="flex max-w-200 flex-col gap-4" data-testid="monetization-tiers">
      <NoteInline>{t('monetization.tiers.note')}</NoteInline>
      {!tiers.data
        ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-60 rounded-xl" />)
        : tiers.data.map((tier) => <TierPanel key={tier.id} tier={tier} emotes={channelEmotes} readOnly={readOnly} onToggle={onToggle} toggling={toggle.isPending} />)}
      <ConfirmDialog
        open={asking !== null}
        title={t('monetization.tiers.pauseTitle', { tier: asking?.level ?? '' })}
        confirmLabel={t('monetization.tiers.pauseConfirm')}
        loading={toggle.isPending}
        onConfirm={() => asking && toggle.mutate({ tier: asking, active: false })}
        onClose={() => setAsking(null)}
      >
        {t('monetization.tiers.pauseBody', { count: asking?.activeSubscribers ?? 0, tier: asking?.level ?? '' })}
      </ConfirmDialog>
    </div>
  )
}
