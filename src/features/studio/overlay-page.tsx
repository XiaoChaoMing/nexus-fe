import { useId, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { LayersIcon, MessageSquareIcon, SendIcon, SparklesIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CopyField } from '@/components/ui/copy-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ErrorPanel } from '@/features/discover/components/list-states'
import { overlayApi } from '@/features/overlay/api/overlay-api'
import { OverlayAlertView } from '@/features/overlay/components/overlay-alert-view'
import { OverlayChatView, type OverlayChatLine } from '@/features/overlay/components/overlay-chat-view'
import { overlayKeys, useOverlaySettings } from '@/features/overlay/hooks/use-overlay-settings'
import {
  OVERLAY_ANIMATIONS,
  OVERLAY_BACKGROUNDS,
  OVERLAY_FONTS,
  OVERLAY_LIMITS,
  OVERLAY_POSITIONS,
  OVERLAY_PRESETS,
  OVERLAY_USERNAME_COLORS,
  type OverlayAlertSettings,
  type OverlayChatSettings,
  type OverlayGift,
  type OverlaySettings,
} from '@/features/overlay/types'
import { NotCreatorYet } from '@/features/studio/components/not-creator'
import { useStudioChannel } from '@/features/studio/hooks/use-studio-data'
import { StudioPageHeader } from '@/features/studio/studio-layout'
import { errorCode } from '@/lib/api-error'
import { cn } from '@/lib/utils'

const SAMPLE_AT = 1_700_000_000_000
const SAMPLE_LINES = sampleLines()
const SAMPLE_GIFT: OverlayGift = { id: 'preview', username: 'viewer_demo', itemName: 'Hoa hồng', icon: 'rose', quantity: 1, total: 10000, message: 'Chúc stream thật vui nhé!', test: true }

function sampleLines(): OverlayChatLine[] {
  const mk = (id: string, name: string, body: string, badges: OverlayChatLine['message']['user']['badges'] = [], color: string | null = null): OverlayChatLine => ({
    at: SAMPLE_AT,
    message: {
      id,
      streamId: 'preview',
      user: { id: `u-${id}`, username: name, displayName: name, color, badges },
      body,
      fragments: [{ type: 'text', text: body }],
      type: 'NORMAL',
      createdAt: new Date(SAMPLE_AT).toISOString(),
      deleted: false,
      pinned: false,
      clientMsgId: null,
    },
  })

  return [
    mk('1', 'minh_an', 'Xin chào mọi người! 👋'),
    mk('2', 'moderator_lan', 'Nhớ follow kênh nhé', ['MODERATOR']),
    mk('3', 'sub_hung', 'Stream hôm nay đỉnh quá', ['SUB_T1']),
    mk('4', 'streamer', 'Cảm ơn mọi người đã ghé thăm!', ['STREAMER']),
  ]
}

const CHECKER = {
  backgroundColor: '#3a3a40',
  backgroundImage: 'linear-gradient(45deg,#4a4a52 25%,transparent 25%),linear-gradient(-45deg,#4a4a52 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#4a4a52 75%),linear-gradient(-45deg,transparent 75%,#4a4a52 75%)',
  backgroundSize: '20px 20px',
  backgroundPosition: '0 0,0 10px,10px -10px,-10px 0',
} as const

function Field({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()

  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="text-body-md text-foreground">
        {label}
      </label>
      <div className="flex items-center gap-2" id={id}>
        {children}
      </div>
    </div>
  )
}

const CONTROL = 'h-9 rounded-lg border border-border bg-card px-2.5 text-body-sm text-foreground'

function Select<T extends string>({ value, options, label, onChange }: { value: T; options: readonly T[]; label: (o: T) => string; onChange: (v: T) => void }) {
  return (
    <select className={CONTROL} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {label(o)}
        </option>
      ))}
    </select>
  )
}

function Num({ value, min, max, suffix, onChange }: { value: number; min: number; max: number; suffix?: string; onChange: (v: number) => void }) {
  return (
    <>
      <input
        type="number"
        className={cn(CONTROL, 'w-24 text-right tabular-nums')}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Math.trunc(Number(e.target.value) || 0))))}
      />
      {suffix && <span className="text-body-sm text-subtle-foreground">{suffix}</span>}
    </>
  )
}

function Color({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input type="color" className="h-9 w-14 cursor-pointer rounded-lg border border-border bg-card p-1" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} />
}

function Box({ id, title, icon: Icon, children }: { id: string; title: string; icon: typeof LayersIcon; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl bg-surface p-5">
      <header className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-primary/12 text-primary" aria-hidden>
          <Icon className="size-4" />
        </span>
        <h2 id={id} className="font-heading text-[15px] font-semibold text-foreground">
          {title}
        </h2>
      </header>
      {children}
    </section>
  )
}

/**
 * /studio/overlay — the streamer's OBS overlay: two Browser Source links (chat, donate alerts), the look of each with a
 * live preview on a checkerboard (transparent = see-through), a save that reaches open overlays at once, and "Gửi thử".
 */
export function StudioOverlayPage() {
  const { t } = useTranslation('studio')
  const channel = useStudioChannel()
  const c = channel.data
  const saved = useOverlaySettings(c?.id ?? null)
  const qc = useQueryClient()
  // Unsaved edits; null = what the server has (a save clears it, and a look pushed from elsewhere shows at once).
  const [edits, setEdits] = useState<OverlaySettings | null>(null)
  const draft = c ? (edits ?? saved) : null

  const dirty = edits !== null && JSON.stringify(edits) !== JSON.stringify(saved)
  const origin = typeof window === 'undefined' ? '' : window.location.origin

  const save = useMutation({
    mutationFn: (s: OverlaySettings) => overlayApi.update(c?.id ?? '', s),
    onSuccess: (s) => {
      qc.setQueryData(overlayKeys.settings(c?.id ?? null), s)
      setEdits(null)
      toast.success(t('overlay.saved'))
    },
    onError: () => toast.error(t('overlay.saveFailed')),
  })
  const test = useMutation({
    mutationFn: () => overlayApi.testGift(c?.id ?? ''),
    onSuccess: () => toast.success(t('overlay.testSent')),
    onError: (e) => toast.error(errorCode(e) === 'RATE_LIMITED' ? t('overlay.testSlow') : t('overlay.testFailed')),
  })

  const chat = draft?.chat
  const alert = draft?.alert
  const setChat = (p: Partial<OverlayChatSettings>) => setEdits((d) => ({ ...(d ?? saved), chat: { ...(d ?? saved).chat, ...p } }))
  const setAlert = (p: Partial<OverlayAlertSettings>) => setEdits((d) => ({ ...(d ?? saved), alert: { ...(d ?? saved).alert, ...p } }))

  return (
    <div className="flex flex-col gap-5 px-4 py-6 md:px-10 md:pt-6 md:pb-12" data-testid="studio-overlay">
      <div className="flex flex-col gap-1">
        <StudioPageHeader
          title={t('overlay.title')}
          actions={
            <Button onClick={() => draft && save.mutate(draft)} disabled={!dirty} loading={save.isPending} data-testid="overlay-save">
              {t('overlay.save')}
            </Button>
          }
        />
        <p className="text-body-md text-muted-foreground">{t('overlay.subtitle')}</p>
      </div>

      {errorCode(channel.error) === 'NOT_CREATOR' ? (
        <NotCreatorYet />
      ) : channel.isError ? (
        <ErrorPanel icon={LayersIcon} title={t('overlay.loadFailed')} onRetry={() => void channel.refetch()} />
      ) : !c || !chat || !alert ? (
        <Skeleton className="h-60 w-full max-w-[1100px] rounded-panel bg-card" />
      ) : (
        <div className="grid max-w-[1200px] gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            <Box id="ov-links" title={t('overlay.links.title')} icon={LayersIcon}>
              <CopyField label={t('overlay.links.chat')} value={`${origin}/overlay/chat/${c.handle}`} />
              <CopyField label={t('overlay.links.alerts')} value={`${origin}/overlay/alerts/${c.handle}`} />
              <p className="text-body-sm text-subtle-foreground">{t('overlay.links.guide')}</p>
            </Box>

            <Box id="ov-chat" title={t('overlay.chat.title')} icon={MessageSquareIcon}>
              <Field label={t('overlay.chat.preset')}>
                <Select value={chat.preset} options={OVERLAY_PRESETS} label={(o) => t(`overlay.chat.presets.${o}`)} onChange={(preset) => setChat({ preset })} />
              </Field>
              <Field label={t('overlay.chat.background')}>
                <Select value={chat.background} options={OVERLAY_BACKGROUNDS} label={(o) => t(`overlay.chat.backgrounds.${o}`)} onChange={(background) => setChat({ background })} />
              </Field>
              {chat.background === 'SOLID' && (
                <>
                  <Field label={t('overlay.chat.bgColor')}>
                    <Color value={chat.bgColor} onChange={(bgColor) => setChat({ bgColor })} />
                  </Field>
                  <Field label={t('overlay.chat.bgOpacity')}>
                    <Num value={chat.bgOpacity} {...OVERLAY_LIMITS.bgOpacity} suffix="%" onChange={(bgOpacity) => setChat({ bgOpacity })} />
                  </Field>
                </>
              )}
              <Field label={t('overlay.chat.textColor')}>
                <Color value={chat.textColor} onChange={(textColor) => setChat({ textColor })} />
              </Field>
              <Field label={t('overlay.chat.font')}>
                <Select value={chat.fontFamily} options={OVERLAY_FONTS} label={(o) => t(`overlay.chat.fonts.${o}`)} onChange={(fontFamily) => setChat({ fontFamily })} />
              </Field>
              <Field label={t('overlay.chat.fontSize')}>
                <Num value={chat.fontSize} {...OVERLAY_LIMITS.fontSize} suffix="px" onChange={(fontSize) => setChat({ fontSize })} />
              </Field>
              <Field label={t('overlay.chat.usernameColor')}>
                <Select value={chat.usernameColor} options={OVERLAY_USERNAME_COLORS} label={(o) => t(`overlay.chat.usernameColors.${o}`)} onChange={(usernameColor) => setChat({ usernameColor })} />
              </Field>
              <Field label={t('overlay.chat.showBadges')}>
                <Switch checked={chat.showBadges} onCheckedChange={(showBadges) => setChat({ showBadges })} />
              </Field>
              <Field label={t('overlay.chat.maxMessages')}>
                <Num value={chat.maxMessages} {...OVERLAY_LIMITS.maxMessages} onChange={(maxMessages) => setChat({ maxMessages })} />
              </Field>
              <Field label={t('overlay.chat.fadeAfter')}>
                <Num value={chat.fadeAfterSec} {...OVERLAY_LIMITS.fadeAfterSec} suffix={t('overlay.chat.fadeHint')} onChange={(fadeAfterSec) => setChat({ fadeAfterSec })} />
              </Field>
            </Box>

            <Box id="ov-alert" title={t('overlay.alert.title')} icon={SparklesIcon}>
              <Field label={t('overlay.alert.accent')}>
                <Color value={alert.accentColor} onChange={(accentColor) => setAlert({ accentColor })} />
              </Field>
              <Field label={t('overlay.alert.position')}>
                <Select value={alert.position} options={OVERLAY_POSITIONS} label={(o) => t(`overlay.alert.positions.${o}`)} onChange={(position) => setAlert({ position })} />
              </Field>
              <Field label={t('overlay.alert.animation')}>
                <Select value={alert.animation} options={OVERLAY_ANIMATIONS} label={(o) => t(`overlay.alert.animations.${o}`)} onChange={(animation) => setAlert({ animation })} />
              </Field>
              <Field label={t('overlay.alert.duration')}>
                <Num value={alert.durationSec} {...OVERLAY_LIMITS.durationSec} suffix={t('overlay.alert.seconds')} onChange={(durationSec) => setAlert({ durationSec })} />
              </Field>
              <Field label={t('overlay.alert.minTotal')}>
                <Num value={alert.minTotal} {...OVERLAY_LIMITS.minTotal} suffix="₫" onChange={(minTotal) => setAlert({ minTotal })} />
              </Field>
              <Field label={t('overlay.alert.showMessage')}>
                <Switch checked={alert.showMessage} onCheckedChange={(showMessage) => setAlert({ showMessage })} />
              </Field>
            </Box>
          </div>

          <div className="flex flex-col gap-5 xl:sticky xl:top-20 xl:self-start">
            <Box id="ov-preview-chat" title={t('overlay.preview.chat')} icon={MessageSquareIcon}>
              <div className="h-64 overflow-hidden rounded-lg" style={CHECKER} data-testid="overlay-preview-chat">
                <OverlayChatView lines={SAMPLE_LINES} settings={chat} now={SAMPLE_AT} />
              </div>
            </Box>
            <Box id="ov-preview-alert" title={t('overlay.preview.alert')} icon={SparklesIcon}>
              <div className="h-56 overflow-hidden rounded-lg" style={CHECKER} data-testid="overlay-preview-alert">
                {/* Half scale: the card is sized for a 1920×1080 OBS source. */}
                <div style={{ width: '200%', height: '200%', transform: 'scale(.5)', transformOrigin: '0 0' }}>
                  <OverlayAlertView gift={SAMPLE_GIFT} settings={{ ...alert, animation: 'FADE' }} />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button variant="secondary" onClick={() => test.mutate()} loading={test.isPending} disabled={dirty} data-testid="overlay-test">
                  <SendIcon aria-hidden />
                  {t('overlay.test.button')}
                </Button>
                <p className="text-body-sm text-subtle-foreground">{dirty ? t('overlay.test.saveFirst') : t('overlay.test.hint')}</p>
              </div>
            </Box>
          </div>
        </div>
      )}
    </div>
  )
}
