import { Trans, useTranslation } from 'react-i18next'
import {
  BadgeCheckIcon,
  CircleAlertIcon,
  ClockIcon,
  FileXIcon,
  FlagIcon,
  GiftIcon,
  HeadsetIcon,
  ReceiptTextIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  StarIcon,
  StarOffIcon,
  VideoOffIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react'
import { ChannelAvatar } from '@/features/channels/components/channel-avatar'
import { usernameColor } from '@/features/chat/lib/appearance'
import { sentenceOf, type FailureKey } from '@/features/notifications/lib/sentence'
import type { AppNotification, PersonRef } from '@/features/notifications/types'
import { cn } from '@/lib/utils'

/** The sentence with bold names (`<b>` → <strong>), as React text — never HTML from the server. */
export function NotificationSentence({ n, className }: { n: AppNotification; className?: string }) {
  const { t } = useTranslation('notifications')
  const sentence = sentenceOf(n, { channel: t('item.aChannel'), person: t('item.someone') })
  const { key } = sentence
  // A payment failure ends with its reason, translated here (the reason is data, the sentence is copy).
  const values = key === 'item.subFailed' ? { ...sentence.values, reason: t(`reasons.${sentence.values.reason as FailureKey}`) } : sentence.values

  return (
    <p className={cn('text-body-md leading-5 break-words text-foreground', className)}>
      <Trans t={t} i18nKey={key} values={values} count={typeof values.count === 'number' ? values.count : undefined} components={{ b: <strong className="font-semibold" /> }} />
    </p>
  )
}

function Initials({ person }: { person: PersonRef | null }) {
  const name = person?.displayName || person?.username || '?'
  const letters = name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '?'

  return (
    <span className="grid size-10 place-items-center rounded-full bg-avatar text-body-md font-semibold" style={{ color: usernameColor(person?.id ?? name) }} aria-hidden>
      {letters}
    </span>
  )
}

function IconBox({ icon: Icon, tone }: { icon: LucideIcon; tone: 'primary' | 'cyan' | 'danger' | 'warning' | 'neutral' }) {
  return (
    <span
      className={cn(
        'grid size-10 place-items-center rounded-lg',
        tone === 'primary' && 'bg-primary/12 text-primary',
        tone === 'cyan' && 'bg-cyan/15 text-cyan-soft',
        tone === 'danger' && 'bg-destructive/15 text-destructive-text',
        tone === 'warning' && 'bg-warning/15 text-warning',
        tone === 'neutral' && 'bg-card text-muted-foreground',
      )}
      aria-hidden
    >
      <Icon className="size-5" />
    </span>
  )
}

/** Notification/Item lead: channel picture (+ live dot), the person's initials, or a system icon box. */
export function NotificationLead({ n, ring = 'ring-surface' }: { n: AppNotification; ring?: string }) {
  const p = n.payload
  switch (p.type) {
    case 'CREATOR_LIVE':
      return (
        <span className="relative inline-flex size-10 shrink-0">
          <ChannelAvatar channel={p.channel} size="lg" className="size-10 outline outline-border" />
          <span className={cn('absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-live ring-2', ring)} aria-hidden />
        </span>
      )
    case 'STREAM_STARTING':
    case 'SCHEDULE':
      return <ChannelAvatar channel={p.channel} size="lg" className="size-10 shrink-0 outline outline-border" />
    case 'MENTION':
      return <Initials person={p.lastSender} />
    case 'NEW_FOLLOWER':
      return <Initials person={p.lastFollower} />
    case 'CREATOR_APPLICATION':
      return <IconBox icon={p.result === 'APPROVED' ? BadgeCheckIcon : FileXIcon} tone="primary" />
    case 'REPORT_RESULT':
      return <IconBox icon={FlagIcon} tone="cyan" />
    case 'SYSTEM':
      if (p.kind === 'CHANNEL_RESTORED') return <IconBox icon={ShieldCheckIcon} tone="warning" />

      return <IconBox icon={p.kind === 'STREAM_TAKEDOWN' ? VideoOffIcon : ShieldAlertIcon} tone="danger" />
    case 'SUBSCRIPTION':
      switch (p.kind) {
        case 'PAYMENT_SUCCEEDED':
        case 'PAYMENT_CONFIRMED_LATE':
          return (
            <span className="relative inline-flex size-10 shrink-0">
              <ChannelAvatar channel={p.channel} size="lg" className="size-10 outline outline-border" />
              <span className={cn('absolute -right-1 -bottom-1 grid size-4.5 place-items-center rounded-full bg-primary text-primary-foreground ring-2', ring)} aria-hidden>
                <StarIcon className="size-2.5" strokeWidth={3} />
              </span>
            </span>
          )
        case 'NEW_SUBSCRIBER':
          return <Initials person={p.lastSubscriber} />
        case 'PAYMENT_VOIDED':
          return <IconBox icon={ReceiptTextIcon} tone="danger" />
        case 'SUB_EXPIRED':
          return <IconBox icon={StarOffIcon} tone="neutral" />
        case 'PAYMENT_UNDER_REVIEW':
          return <IconBox icon={HeadsetIcon} tone="warning" />
        case 'SUB_EXPIRING':
          return <IconBox icon={ClockIcon} tone="warning" />
        case 'PAYOUT_PAID':
        case 'TOPUP_SUCCEEDED':
          return <IconBox icon={WalletIcon} tone="primary" />
        case 'PAYOUT_FAILED':
        case 'PAYOUT_REJECTED':
        case 'TOPUP_FAILED':
        case 'TOPUP_VOIDED':
          return <IconBox icon={WalletIcon} tone="danger" />
        case 'GIFT_RECEIVED':
          return <IconBox icon={GiftIcon} tone="primary" />
        default:
          return <IconBox icon={CircleAlertIcon} tone="warning" />
      }
    default:
      return <IconBox icon={FlagIcon} tone="cyan" />
  }
}
