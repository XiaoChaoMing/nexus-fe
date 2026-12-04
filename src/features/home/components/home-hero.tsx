import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { HistoryIcon, PlayIcon } from 'lucide-react'
import { MEDIA_TRANSITION, nameMediaFrame } from '@/components/motion/media-transition'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ChannelAvatar } from '@/features/channels/components/channel-avatar'
import { FollowButton } from '@/features/channels/components/follow-button'
import { ShareButton } from '@/features/channels/components/share-button'
import { channelName } from '@/features/channels/lib/channel-display'
import { thumbSrc, type FeaturedSlide } from '@/features/home/lib/featured'
import { Thumbnail } from '@/features/home/components/thumbnail'
import { StreamStatusBadge } from '@/features/streams/components/stream-meta'
import { ViewerCount } from '@/features/streams/components/viewer-count'
import type { Stream } from '@/features/streams/types'
import { languageName, relativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Hero chip on the picture: dark scrim, secondary text. */
function HeroChip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-sm bg-overlay px-2 py-0.5 text-label-sm font-normal text-muted-foreground">{children}</span>
}

type SlideView = {
  id: string
  title: string
  path: string
  thumbnail: string
  channel: Stream['channel']
  live: boolean
  status: Stream['status']
  viewerCount?: number | null
  language: string | null
  tags: string[]
  isMature: boolean
  subline: string
}

function useSlideView(slide: FeaturedSlide, now: number): SlideView {
  const { t } = useTranslation('home')
  if (slide.kind === 'live') {
    const s = slide.stream

    return {
      id: s.id, title: s.title, path: `/live/${s.id}`, thumbnail: thumbSrc(s.thumbnailUrl, now), channel: s.channel, live: true,
      status: s.status, viewerCount: s.viewerCount, language: s.language, tags: s.tags, isMature: s.isMature,
      subline: t('hero.started', { time: relativeTime(s.startedAt, now) }),
    }
  }
  const v = slide.vod

  return {
    id: v.id, title: v.title, path: `/vod/${v.id}`, thumbnail: v.thumbnailUrl, channel: v.channel, live: false, status: 'ENDED',
    language: null, tags: [], isMature: Boolean(v.isMature), subline: t('continue.streamed', { time: relativeTime(v.createdAt, now) }),
  }
}

/**
 * Featured card (01 · Trang chủ): full-bleed picture with the copy on the left from 768 px; a stacked card on mobile,
 * with the viewer count when the server knows it. A broadcast on air, or the recording of a recent one ("Xem lại").
 * `testId` goes on the card on show only, so tests find exactly one hero.
 */
export function HeroSlide({ slide, now, testId, className }: { slide: FeaturedSlide; now: number; testId?: string; className?: string }) {
  const { t } = useTranslation(['home', 'common'])
  const s = useSlideView(slide, now)
  const name = channelName(s.channel)
  const picture = useRef<HTMLDivElement>(null)
  const toPlayer = (e: React.MouseEvent) => nameMediaFrame(e, picture.current, s.id)
  const statusLabel = !s.live ? t('home:hero.replay') : s.status === 'LIVE' ? t('home:hero.liveNow') : t('common:status.interrupted')

  return (
    <section
      aria-labelledby={`hero-title-${s.id}`}
      data-testid={testId}
      className={cn('relative overflow-hidden rounded-panel border bg-surface md:flex md:h-100 md:flex-col md:justify-between md:p-5 xl:h-120 xl:p-7', className)}
    >
      <div ref={picture} style={MEDIA_TRANSITION} className="relative h-48 md:absolute md:inset-0 md:h-auto">
        <Thumbnail src={s.thumbnail} className="size-full" eager />
        <div className="absolute inset-0 hidden bg-linear-to-r from-background/95 via-background/60 to-background/0 md:block" aria-hidden />
        <div className="absolute inset-0 hidden bg-linear-to-t from-background/90 via-background/0 to-background/0 md:block" aria-hidden />
        <span className="absolute top-2.5 left-2.5 flex items-center gap-1.5 md:hidden">
          {s.live ? <StreamStatusBadge status={s.status} /> : <HeroChip>{statusLabel}</HeroChip>}
          {s.live && <ViewerCount count={s.viewerCount} variant="overlay" />}
        </span>
      </div>

      <div className="relative hidden justify-end gap-2 md:flex">
        <span className={cn('inline-flex items-center gap-2 rounded-lg border bg-overlay px-3 py-1.75 text-label-sm font-bold tracking-wide', s.live ? 'text-live-text' : 'text-foreground')}>
          {s.live ? <span className="size-1.75 rounded-full bg-live" aria-hidden /> : <HistoryIcon className="size-3.5" aria-hidden />}
          {statusLabel}
        </span>
        {s.live && <ViewerCount count={s.viewerCount} variant="overlay" className="rounded-lg border px-3 py-1.75" />}
      </div>

      <div className="relative flex flex-col gap-3 p-4 md:max-w-180 md:gap-4 md:p-0">
        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
          <span className="rounded-control bg-primary px-2 py-0.75 text-caption font-bold tracking-wide text-primary-foreground uppercase">{t('home:hero.featured')}</span>
          {s.language && <HeroChip>{languageName(s.language)}</HeroChip>}
          {s.tags.slice(0, 3).map((tag) => (
            <HeroChip key={tag}>{tag}</HeroChip>
          ))}
          {s.isMature && <HeroChip>{t('common:status.mature')}</HeroChip>}
        </div>
        <h2 id={`hero-title-${s.id}`} className="line-clamp-3 font-heading text-2xl md:line-clamp-2 leading-8 font-bold tracking-tight text-foreground md:text-[34px] md:leading-[41px] md:tracking-[-0.8px]">
          <Link to={s.path} viewTransition onClick={toPlayer} className="outline-none hover:text-primary focus-visible:underline">
            {s.title}
          </Link>
        </h2>
        {s.channel && (
          <div className="flex items-center gap-2.5 md:gap-3">
            <ChannelAvatar channel={s.channel} size="lg" className="max-md:size-8 md:ring-2 md:ring-primary" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-label-md text-muted-foreground md:text-[15px] md:font-semibold md:text-foreground">{name}</span>
              <span className="hidden truncate text-body-sm text-muted-foreground md:block">
                @{s.channel.handle} · {s.subline}
              </span>
            </div>
          </div>
        )}
        <div className="flex items-center gap-2.5 pt-1.5">
          <Button asChild className="h-12 flex-1 md:h-11.5 md:flex-none md:px-6">
            <Link to={s.path} viewTransition onClick={toPlayer} data-testid={testId ? 'hero-watch' : undefined}>
              <PlayIcon className="fill-current" />
              {t('home:hero.watch')}
            </Link>
          </Button>
          <FollowButton channel={s.channel} className="hidden h-11.5 px-5 md:inline-flex" />
          <ShareButton path={s.path} className="hidden size-11.5 md:inline-flex" />
        </div>
      </div>
    </section>
  )
}

/** The single featured broadcast (kept for the one-card case). */
export function HomeHero({ stream, now }: { stream: Stream; now: number }) {
  return <HeroSlide slide={{ kind: 'live', stream }} now={now} testId="home-hero" />
}

/** Skeleton/Hero: block lines where tags, title, creator and buttons will be. */
export function HomeHeroSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-panel border bg-surface md:h-100 md:justify-end md:p-5 xl:h-120 xl:p-7" aria-hidden>
      <Skeleton className="h-48 rounded-none md:hidden" />
      <div className="flex flex-col gap-4 p-4 md:max-w-180 md:p-0">
        <div className="flex gap-2">
          <Skeleton className="h-5 w-24 rounded-control" />
          <Skeleton className="h-5 w-30 rounded-control" />
        </div>
        <Skeleton className="h-8.5 w-full rounded-control" />
        <Skeleton className="h-8.5 w-105 max-w-full rounded-control" />
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-3.5 w-40 rounded-sm" />
        </div>
        <div className="flex gap-2.5 pt-1.5">
          <Skeleton className="h-11.5 w-33 max-md:flex-1" />
          <Skeleton className="hidden h-11.5 w-29 md:block" />
        </div>
      </div>
    </div>
  )
}
