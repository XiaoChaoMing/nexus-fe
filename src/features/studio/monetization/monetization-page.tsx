import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { SummaryRange } from '@/features/billing/types'
import { Segmented } from '@/features/discover/components/filter-select'
import { NotCreatorYet } from '@/features/studio/components/not-creator'
import { useStudioChannel } from '@/features/studio/hooks/use-studio-data'
import { LedgerTab } from '@/features/studio/monetization/ledger-tab'
import { OverviewTab } from '@/features/studio/monetization/overview-tab'
import { PayoutsTab } from '@/features/studio/monetization/payouts-tab'
import { TiersTab } from '@/features/studio/monetization/tiers-tab'
import { useMonetizationSummary } from '@/features/studio/monetization/use-monetization'
import { StudioPageHeader } from '@/features/studio/studio-layout'
import { errorCode } from '@/lib/api-error'

const TABS = ['overview', 'tiers', 'ledger', 'payouts'] as const
type Tab = (typeof TABS)[number]

/**
 * `/studio/monetization` (33 · Studio — Thu nhập): Tổng quan · Tier · Sổ cái · Rút tiền, the tab in `?tab=` so
 * links (NEW_SUBSCRIBER, "Sửa mô tả trong Studio") open the right one. Each block loads and fails on its own.
 */
export function StudioMonetizationPage() {
  const { t } = useTranslation('studio')
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'overview'
  const [range, setRange] = useState<SummaryRange>('7d')
  const channel = useStudioChannel()
  const summary = useMonetizationSummary(range)
  const suspended = channel.data?.status === 'SUSPENDED'
  const notCreator = errorCode(summary.error) === 'NOT_CREATOR' || errorCode(channel.error) === 'NOT_CREATOR'
  const setTab = (next: Tab) => {
    const q = new URLSearchParams(params)
    if (next === 'overview') q.delete('tab')
    else q.set('tab', next)
    setParams(q, { replace: true })
  }

  if (notCreator) {
    return (
      <div className="flex flex-col gap-5 p-4 md:p-6">
        <StudioPageHeader title={t('monetization.title')} />
        <NotCreatorYet />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-4 md:p-6 md:pb-8" data-testid="studio-monetization">
      <StudioPageHeader
        title={t('monetization.title')}
        actions={
          tab === 'overview' ? (
            <Segmented
              label={t('monetization.range.label')}
              value={range}
              onChange={setRange}
              options={[
                { value: '7d', label: t('monetization.range.7d') },
                { value: '28d', label: t('monetization.range.28d') },
              ]}
            />
          ) : undefined
        }
      />
      <p className="-mt-3 text-body-md text-muted-foreground">{t('monetization.subtitle')}</p>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList aria-label={t('monetization.tabs.label')}>
          {TABS.map((x) => (
            <TabsTrigger key={x} value={x} data-testid={`monetization-tab-${x}`}>
              {t(`monetization.tabs.${x}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {tab === 'overview' && <OverviewTab range={range} onWithdraw={() => setTab('payouts')} handle={channel.data?.handle ?? null} />}
      {tab === 'tiers' && <TiersTab channelId={channel.data?.id ?? null} readOnly={suspended} />}
      {tab === 'ledger' && <LedgerTab />}
      {tab === 'payouts' && <PayoutsTab suspended={suspended} />}
    </div>
  )
}
