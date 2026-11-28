import { GiftItemIcon } from '@/features/billing/components/gift-icon'
import { alertStageStyle, rgba } from '@/features/overlay/lib/theme'
import type { OverlayAlertSettings, OverlayGift } from '@/features/overlay/types'
import { formatVnd } from '@/lib/format'

const KEYFRAMES = `
@keyframes ov-slide { from { opacity: 0; transform: translateY(-40px) } to { opacity: 1; transform: none } }
@keyframes ov-slide-up { from { opacity: 0; transform: translateY(40px) } to { opacity: 1; transform: none } }
@keyframes ov-pop { 0% { opacity: 0; transform: scale(.6) } 70% { opacity: 1; transform: scale(1.06) } 100% { transform: scale(1) } }
@keyframes ov-fade { from { opacity: 0 } to { opacity: 1 } }
@media (prefers-reduced-motion: reduce) { .ov-alert { animation: ov-fade .2s both !important } }
`

function animationOf(a: OverlayAlertSettings): string {
  if (a.animation === 'POP') return 'ov-pop .5s cubic-bezier(.2,.9,.3,1.2) both'
  if (a.animation === 'FADE') return 'ov-fade .5s ease both'

  return `${a.position === 'BOTTOM' ? 'ov-slide-up' : 'ov-slide'} .45s cubic-bezier(.2,.8,.2,1) both`
}

/** One donate alert card in a full-size stage. `gift` null = nothing to show. Presentational (page and Studio preview). */
export function OverlayAlertView({ gift, settings }: { gift: OverlayGift | null; settings: OverlayAlertSettings }) {
  return (
    <div style={alertStageStyle(settings)}>
      <style>{KEYFRAMES}</style>
      {gift && (
        <div
          key={gift.id}
          className="ov-alert"
          style={{
            animation: animationOf(settings),
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            maxWidth: 560,
            padding: '16px 24px',
            borderRadius: 20,
            color: '#fff',
            fontFamily: "'Inter', system-ui, sans-serif",
            background: `linear-gradient(135deg, ${rgba(settings.accentColor, 92)}, rgba(17,17,27,.92))`,
            border: `2px solid ${settings.accentColor}`,
            boxShadow: `0 8px 32px ${rgba(settings.accentColor, 45)}`,
          }}
        >
          <span style={{ display: 'grid', placeItems: 'center', width: 64, height: 64, flexShrink: 0, borderRadius: 16, background: 'rgba(255,255,255,.16)' }}>
            <GiftItemIcon icon={gift.icon} className="size-9" />
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
              {gift.username} <span style={{ fontWeight: 500, opacity: 0.85 }}>→</span> {gift.quantity} × {gift.itemName}
            </div>
            {gift.total > 0 && <div style={{ fontSize: 18, fontWeight: 600, opacity: 0.9 }}>{formatVnd(gift.total)}</div>}
            {settings.showMessage && gift.message && <div style={{ marginTop: 4, fontSize: 18, opacity: 0.95, overflowWrap: 'anywhere' }}>{gift.message}</div>}
            {gift.test && <div style={{ marginTop: 2, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', opacity: 0.7 }}>Test</div>}
          </div>
        </div>
      )}
    </div>
  )
}
