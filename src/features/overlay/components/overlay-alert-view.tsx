import type { CSSProperties } from 'react'
import { GiftItemIcon } from '@/features/billing/components/gift-icon'
import { alertStageStyle, mixHex, rgba } from '@/features/overlay/lib/theme'
import type { OverlayAlertSettings, OverlayGift } from '@/features/overlay/types'
import { formatVnd } from '@/lib/format'

const NIGHT = '#0B0814'
const WHITE = '#FFFFFF'

// The page is an OBS Browser Source without the app's stylesheet guarantees, so the card carries its own CSS. Colours
// come from --ov-* variables derived from the channel's accent; the gold of the amount and the orbit is fixed.
const CSS = `
@keyframes ov-slide { from { opacity: 0; transform: translateY(-40px) } to { opacity: 1; transform: none } }
@keyframes ov-slide-up { from { opacity: 0; transform: translateY(40px) } to { opacity: 1; transform: none } }
@keyframes ov-pop { 0% { opacity: 0; transform: scale(.6) } 70% { opacity: 1; transform: scale(1.06) } 100% { transform: scale(1) } }
@keyframes ov-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes ov-shine { 0%, 55% { transform: translateX(-120%) } 80%, 100% { transform: translateX(120%) } }
@keyframes ov-float { 0%, 100% { transform: translateY(0) rotate(-7deg) } 50% { transform: translateY(-8px) rotate(-3deg) } }
@keyframes ov-orbit { from { transform: rotate(-17deg) } to { transform: rotate(343deg) } }
@keyframes ov-twinkle { 0%, 100% { opacity: .45; transform: scale(.8) rotate(-8deg) } 50% { opacity: 1; transform: scale(1.15) rotate(8deg) } }
.ov-alert {
  position: relative; isolation: isolate; overflow: hidden;
  display: grid; grid-template-columns: 168px minmax(0, 1fr); align-items: center; gap: 20px;
  width: min(760px, 100%); padding: 26px 40px 26px 22px; border-radius: 30px;
  color: #FFFAFF; font-family: 'Inter', 'Inter Variable', system-ui, sans-serif;
  border: 1.5px solid var(--ov-edge);
  background: radial-gradient(ellipse at 12% 50%, var(--ov-halo), transparent 38%),
    linear-gradient(112deg, var(--ov-bg-1), var(--ov-bg-2) 56%, var(--ov-bg-3));
  box-shadow: inset 0 0 0 1px var(--ov-glow-soft), 0 0 22px var(--ov-glow), 0 0 58px var(--ov-glow-soft), 0 24px 60px rgba(0,0,0,.35);
}
.ov-alert::before {
  content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
  background: linear-gradient(115deg, transparent 12%, rgba(255,255,255,.10) 22%, transparent 34%);
  transform: translateX(-120%); animation: ov-shine 5s ease-in-out 1.2s infinite;
}
.ov-alert::after {
  content: ''; position: absolute; inset: 7px; z-index: -1; border-radius: 23px; pointer-events: none;
  border: 1px solid var(--ov-inner);
}
.ov-art { position: relative; display: grid; place-items: center; height: 168px; }
.ov-orbit {
  position: absolute; width: 164px; height: 54px; border-radius: 50%;
  border: 3px solid rgba(255,213,126,.95); border-left-color: transparent; border-right-color: rgba(255,213,126,.45);
  filter: drop-shadow(0 0 8px rgba(255,197,100,.8)); animation: ov-orbit 7s linear infinite;
}
.ov-tile {
  position: relative; display: grid; place-items: center; width: 104px; height: 104px; border-radius: 28px; color: #FFF;
  background: linear-gradient(140deg, var(--ov-tile-1), var(--ov-accent) 45%, var(--ov-tile-3));
  box-shadow: 0 16px 35px rgba(0,0,0,.35), 0 0 30px var(--ov-glow), inset 0 1px rgba(255,255,255,.25);
  transform: rotate(-7deg); animation: ov-float 3s ease-in-out infinite;
}
.ov-tile svg { width: 56px; height: 56px; filter: drop-shadow(0 2px 6px rgba(0,0,0,.35)); }
.ov-spark { position: absolute; color: #FFD77B; text-shadow: 0 0 14px currentColor; animation: ov-twinkle 2.4s ease-in-out infinite; }
.ov-spark-1 { top: 10px; left: 8px; font-size: 26px; }
.ov-spark-2 { right: 6px; bottom: 14px; font-size: 21px; animation-delay: .7s; }
.ov-spark-3 { top: 14px; right: 20px; font-size: 17px; color: var(--ov-light); animation-delay: 1.1s; }
.ov-body { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.ov-head {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0;
  font-size: 32px; line-height: 1.18; font-weight: 800; letter-spacing: -.04em; overflow-wrap: anywhere;
  text-shadow: 0 3px 18px rgba(0,0,0,.2);
}
.ov-user {
  color: var(--ov-light); background: linear-gradient(90deg, var(--ov-light), var(--ov-mid));
  -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
}
.ov-arrow { color: var(--ov-soft); font-weight: 500; }
.ov-item { color: #FF83B6; }
.ov-amount {
  display: inline-flex; align-items: center; gap: 12px; padding: 6px 22px 8px 8px; border-radius: 999px;
  border: 1px solid var(--ov-pill-edge); color: #FFD77B; font-size: 30px; font-weight: 800; letter-spacing: -.025em;
  font-variant-numeric: tabular-nums;
  background: linear-gradient(100deg, var(--ov-pill-1), var(--ov-pill-2));
  box-shadow: 0 0 20px var(--ov-glow-soft), inset 0 1px rgba(255,255,255,.13);
}
.ov-coin {
  display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; font-size: 20px; color: #9B4D26;
  background: linear-gradient(145deg, #FFF1BF, #FFB95F); box-shadow: 0 0 15px rgba(255,212,126,.4);
}
.ov-msg { margin: 0; color: var(--ov-soft); font-size: 22px; font-weight: 500; line-height: 1.4; letter-spacing: -.02em; overflow-wrap: anywhere; }
.ov-test {
  padding: 4px 14px; border-radius: 999px; border: 1px solid var(--ov-pill-edge); background: var(--ov-glow-soft);
  color: var(--ov-soft); font-size: 13px; font-weight: 700; letter-spacing: .12em;
}
@media (prefers-reduced-motion: reduce) {
  .ov-alert { animation: ov-fade .2s both !important }
  .ov-alert::before, .ov-orbit, .ov-tile, .ov-spark { animation: none !important }
}
`

function animationOf(a: OverlayAlertSettings): string {
  if (a.animation === 'POP') return 'ov-pop .5s cubic-bezier(.2,.9,.3,1.2) both'
  if (a.animation === 'FADE') return 'ov-fade .5s ease both'

  return `${a.position === 'BOTTOM' ? 'ov-slide-up' : 'ov-slide'} .6s cubic-bezier(.2,.8,.2,1) both`
}

/** The card's palette, all from the accent so a channel's colour carries through (the default violet matches the brief). */
function paletteOf(accent: string): CSSProperties {
  const light = mixHex(accent, WHITE, 0.55)

  return {
    '--ov-accent': accent,
    '--ov-light': light,
    '--ov-mid': mixHex(accent, WHITE, 0.8),
    '--ov-soft': mixHex(accent, WHITE, 0.12),
    '--ov-edge': rgba(light, 90),
    '--ov-inner': rgba(light, 16),
    '--ov-halo': rgba(accent, 32),
    '--ov-glow': rgba(accent, 52),
    '--ov-glow-soft': rgba(accent, 26),
    '--ov-bg-1': rgba(mixHex(accent, NIGHT, 0.36), 97),
    '--ov-bg-2': rgba(mixHex(accent, NIGHT, 0.12), 98),
    '--ov-bg-3': rgba(mixHex(accent, NIGHT, 0.24), 98),
    '--ov-tile-1': mixHex(accent, WHITE, 0.6),
    '--ov-tile-3': mixHex(accent, NIGHT, 0.55),
    '--ov-pill-1': rgba(mixHex(accent, NIGHT, 0.7), 72),
    '--ov-pill-2': rgba(mixHex(accent, NIGHT, 0.45), 82),
    '--ov-pill-edge': rgba(light, 62),
  } as CSSProperties
}

/** One donate alert card in a full-size stage. `gift` null = nothing to show. Presentational (page and Studio preview). */
export function OverlayAlertView({ gift, settings }: { gift: OverlayGift | null; settings: OverlayAlertSettings }) {
  return (
    <div style={alertStageStyle(settings)}>
      <style>{CSS}</style>
      {gift && (
        <section key={gift.id} className="ov-alert" role="status" data-testid="overlay-alert" style={{ ...paletteOf(settings.accentColor), animation: animationOf(settings) }}>
          <div className="ov-art" aria-hidden>
            <span className="ov-spark ov-spark-1">✦</span>
            <span className="ov-spark ov-spark-2">✦</span>
            <span className="ov-spark ov-spark-3">✧</span>
            <span className="ov-orbit" />
            <span className="ov-tile">
              <GiftItemIcon icon={gift.icon} />
            </span>
          </div>
          <div className="ov-body">
            <p className="ov-head">
              <span className="ov-user">{gift.username}</span>
              <span className="ov-arrow">→</span>
              <span>
                {gift.quantity} × <span className="ov-item">{gift.itemName}</span>
              </span>
            </p>
            {gift.total > 0 && (
              <span className="ov-amount">
                <span className="ov-coin" aria-hidden>
                  ♥
                </span>
                {formatVnd(gift.total)}
              </span>
            )}
            {settings.showMessage && gift.message && <p className="ov-msg">{gift.message}</p>}
            {gift.test && <span className="ov-test">TEST</span>}
          </div>
        </section>
      )}
    </div>
  )
}
