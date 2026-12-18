import { FishKind, fishBiteTiming, type FishLane } from '../core/games/fish'
import type { FishFightHud } from '../scene/playStore'
import './fishActionCue.css'

export type FishCue = 'drive' | 'walk' | 'cast' | 'wait' | 'nibble' | 'pull' | 'fight' | 'celebrate' | 'miss'

export function fishCueForLane(lane: FishLane, elapsedMs?: number): FishCue | null {
  if (!lane.casting) return 'drive'
  if (lane.castPhase === 'walk') return 'walk'
  if (lane.castPhase === 'celebrate' && lane.caught) return 'celebrate'
  if (
    elapsedMs !== undefined &&
    lane.lastMissAtMs !== undefined &&
    elapsedMs - lane.lastMissAtMs < 550 &&
    !lane.bite &&
    !lane.fight
  ) {
    return 'miss'
  }
  if (lane.castPhase === 'aim') return 'cast'
  if (lane.castPhase === 'fight' && lane.fight) return 'fight'
  if (lane.bite) {
    if (elapsedMs !== undefined && !fishBiteTiming(lane.bite, elapsedMs).inStrikeWindow) {
      return 'nibble'
    }
    return 'pull'
  }
  if (lane.lineOut) return 'wait'
  if (lane.castPhase === 'fishing') return 'wait'
  return 'walk'
}

const CUE_LABEL: Record<FishCue, string> = {
  drive: 'ขับเรือ',
  walk: 'ไปท้ายเรือ',
  cast: 'เหวี่ยงทอน',
  wait: 'รอปลา',
  nibble: 'ปลากำลังมา รอจังหวะ',
  pull: 'ตวัดเบ็ดเลย!',
  fight: 'ดึงปลาเข้าจังหวะ!',
  celebrate: 'จับปลาได้แล้ว!',
  miss: 'พลาดจังหวะ ปลาหลุด!',
}

function IconBoat() {
  return (
    <svg viewBox="0 0 64 40" className="fish-cue-svg fish-cue-boat" aria-hidden>
      <path
        d="M8 28 L32 14 L56 28 L48 32 L16 32 Z"
        fill="#4a8fd4"
        stroke="#1a3a5c"
        strokeWidth="2"
      />
      <path d="M32 14 L32 8" stroke="#6d4426" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

function IconStick({ className }: { className?: string }) {
  return (
    <div className={`fish-cue-stick ${className ?? ''}`} aria-hidden>
      <div className="fish-cue-stick-cap" />
      <div className="fish-cue-stick-shaft" />
    </div>
  )
}

function IconJoyCon() {
  return (
    <div className="fish-cue-joycon" aria-hidden>
      <span className="fish-cue-joycon-body" />
      <span className="fish-cue-joycon-stick" />
    </div>
  )
}

function IconBobber() {
  return (
    <div className="fish-cue-bobber" aria-hidden>
      <span className="fish-cue-bobber-top" />
      <span className="fish-cue-bobber-stem" />
      <span className="fish-cue-bobber-wave" />
    </div>
  )
}

function IconFishJump() {
  return (
    <svg viewBox="0 0 48 32" className="fish-cue-svg fish-cue-fish-jump" aria-hidden>
      <ellipse cx="22" cy="18" rx="14" ry="9" fill="#7dffb2" />
      <path d="M36 16 L44 10 L44 22 Z" fill="#5ed492" />
      <circle cx="14" cy="16" r="2" fill="#1a3a2e" />
    </svg>
  )
}

function IconFoot() {
  return <span className="fish-cue-foot" aria-hidden />
}

function IconFishScore({ scale }: { scale: number }) {
  const s = 0.85 + Math.min(4.2, Math.max(0, scale)) * 0.12
  return (
    <svg
      viewBox="0 0 48 32"
      className="fish-score-fish-icon"
      style={{ transform: `scale(${s})` }}
      aria-hidden
    >
      <ellipse cx="22" cy="18" rx="14" ry="9" fill="#f2c14e" />
      <path d="M36 16 L44 10 L44 22 Z" fill="#d4a83a" />
      <circle cx="14" cy="16" r="2" fill="#3a2e14" />
    </svg>
  )
}

export function FishScoreBadge({
  biggest,
  count = 0,
  combo = 0,
  popKey = 0,
}: {
  biggest: number
  count?: number
  combo?: number
  popKey?: number
}) {
  return (
    <div
      key={popKey}
      className={`fish-score-badge${popKey > 0 ? ' fish-score-badge--pop' : ''}`}
      aria-label={`ปลาใหญ่สุด ${biggest.toFixed(1)} จับได้ ${count} ตัว`}
    >
      <IconFishScore scale={biggest} />
      <span className="fish-score-num">{biggest > 0 ? biggest.toFixed(1) : '0.0'}</span>
      {count > 0 && <span className="fish-score-count">×{count}</span>}
      {combo >= 2 && <span className="fish-score-combo">🔥x{combo}</span>}
    </div>
  )
}

const KIND_ICON: Record<FishKind, string> = {
  [FishKind.TINY]: '🐠',
  [FishKind.COMMON]: '🐟',
  [FishKind.CLOWN]: '🐡',
  [FishKind.SILVER]: '✨🐟',
  [FishKind.KOI]: '🎏',
  [FishKind.TREASURE]: '💎',
  [FishKind.RAINBOW]: '🌈🐟',
  [FishKind.SHARK]: '🦈',
}

export function FishReelGauge({
  fight,
  side,
}: {
  fight: FishFightHud
  side: 'left' | 'right'
}) {
  const zoneLeft = Math.max(0, (fight.zoneCenter - fight.zoneWidth * 0.5) * 100)
  const zoneW = Math.min(100 - zoneLeft, fight.zoneWidth * 100)
  const cursorLeft = Math.min(98, Math.max(2, fight.barPos * 100))
  const inZone = Math.abs(fight.barPos - fight.zoneCenter) <= fight.zoneWidth * 0.5

  return (
    <div
      className={`fish-reel-panel ${side}${fight.pulling ? ' pulling' : ''}${fight.beatActive ? ' beat' : ''}`}
      aria-label={fight.pulling ? 'ปลาดึงแรง ปล่อยมือ' : 'ดึงเบ็ดให้อยู่ในโซนเขียว'}
    >
      <div className="fish-reel-kid-cue">
        <span className="fish-reel-kind-icon" aria-hidden>
          {KIND_ICON[fight.kind]}
        </span>
        {fight.beatHit ? (
          <span className="fish-kid-action crit" aria-hidden>
            ⚡ ⭐ ⬆️
          </span>
        ) : fight.pulling ? (
          <span className="fish-kid-action stop" aria-hidden>
            ✋ 🛑
          </span>
        ) : inZone ? (
          <span className="fish-kid-action pull" aria-hidden>
            ⬆️ 🎣
          </span>
        ) : (
          <span className="fish-kid-action wait" aria-hidden>
            ⏳ 🎣
          </span>
        )}
      </div>

      <div className={`fish-reel-track${fight.beatActive ? ' beat-active' : ''}`}>
        <div
          className={`fish-reel-zone${fight.pulling ? ' danger' : ''}${inZone ? ' hit' : ''}`}
          style={{ left: `${zoneLeft}%`, width: `${zoneW}%` }}
        />
        <div className={`fish-reel-cursor${inZone ? ' hit' : ''}`} style={{ left: `${cursorLeft}%` }} />
        {fight.beatActive && <div className="fish-reel-beat-ring" aria-hidden />}
      </div>

      <div className="fish-reel-meters">
        <div className="fish-meter-row">
          <span className="fish-meter-ico" aria-hidden>
            🐟
          </span>
          <div className="fish-meter-bar">
            <div
              className="fish-meter-fill progress"
              style={{ width: `${Math.round(fight.progress * 100)}%` }}
            />
          </div>
          <span className="fish-meter-ico" aria-hidden>
            ⭐
          </span>
        </div>
        <div className="fish-meter-row">
          <span className="fish-meter-ico" aria-hidden>
            〰️
          </span>
          <div className="fish-meter-bar">
            <div
              className={`fish-meter-fill tension${fight.tension > 0.72 ? ' critical' : ''}`}
              style={{ width: `${Math.round(fight.tension * 100)}%` }}
            />
          </div>
          <span className="fish-meter-ico" aria-hidden>
            💥
          </span>
        </div>
      </div>
    </div>
  )
}

export function FishCatchBanner({
  kind,
  weightKg,
  side,
}: {
  kind: FishKind
  weightKg: number
  side: 'left' | 'right'
}) {
  return (
    <div
      className={`fish-catch-banner fish-catch-banner--${side}`}
      role="status"
      aria-label={`จับปลาได้ ${weightKg.toFixed(1)} กิโลกรัม`}
    >
      <span className="fish-catch-banner-icon" aria-hidden>
        {KIND_ICON[kind]}
      </span>
      <span className="fish-catch-banner-weight">
        {weightKg.toFixed(1)} <small>kg</small>
      </span>
      <span className="fish-catch-banner-star" aria-hidden>
        ⭐
      </span>
    </div>
  )
}

/** Brief "+1" pop when any fish is reeled in (kid-friendly, minimal text). */
export function FishCatchPop({ variant }: { variant: 'normal' | 'record' }) {
  return (
    <span
      className={`fish-catch-pop fish-catch-pop--${variant}`}
      role="img"
      aria-label={variant === 'record' ? 'ปลาใหญ่ใหม่' : 'ได้ปลา'}
    >
      <svg viewBox="0 0 48 32" className="fish-catch-pop-fish" aria-hidden>
        <ellipse cx="22" cy="18" rx="14" ry="9" fill={variant === 'record' ? '#f2c14e' : '#9ed9b8'} />
        <path
          d="M36 16 L44 10 L44 22 Z"
          fill={variant === 'record' ? '#d4a83a' : '#7bc49a'}
        />
        <circle cx="14" cy="16" r="2" fill="#1a3028" />
      </svg>
      <span className="fish-catch-pop-plus">+1</span>
    </span>
  )
}

type Props = {
  cue: FishCue | null
  side: 'left' | 'right'
  showExit?: boolean
}

export function FishActionCue({ cue, side, showExit }: Props) {
  if (!cue) return null
  return (
    <div
      className={`fish-action-cue fish-action-cue--${cue} fish-action-cue--${side}`}
      role="img"
      aria-label={CUE_LABEL[cue]}
    >
      {cue === 'drive' && (
        <div className="fish-cue-stage">
          <IconBoat />
          <IconStick className="fish-cue-stick-drive" />
        </div>
      )}
      {cue === 'walk' && (
        <div className="fish-cue-stage fish-cue-stage-walk">
          <IconFoot />
          <IconFoot />
          <IconBoat />
        </div>
      )}
      {cue === 'cast' && (
        <div className="fish-cue-stage fish-cue-stage-cast">
          <div className="fish-cue-cast-arm">
            <IconJoyCon />
            <span className="fish-cue-mini-rod" />
          </div>
        </div>
      )}
      {cue === 'wait' && (
        <div className="fish-cue-stage">
          <IconBobber />
          <span className="fish-cue-ripple" />
        </div>
      )}
      {cue === 'nibble' && (
        <div className="fish-cue-stage fish-cue-stage-nibble">
          <IconBobber />
          <span className="fish-cue-nibble-ring" />
        </div>
      )}
      {cue === 'pull' && (
        <div className="fish-cue-stage fish-cue-stage-pull">
          <span className="fish-cue-up-arrow" aria-hidden>
            ⬆️
          </span>
          <IconStick className="fish-cue-stick-pull" />
          <IconFishJump />
        </div>
      )}
      {cue === 'miss' && (
        <div className="fish-cue-stage fish-cue-stage-miss">
          <span className="fish-cue-miss-x" aria-hidden>
            ✕
          </span>
        </div>
      )}
      {showExit && cue !== 'drive' && (
        <span className="fish-cue-exit" aria-label="กลับขับเรือ">
          <span className="fish-cue-exit-key">B</span>
          <IconBoat />
        </span>
      )}
    </div>
  )
}

/** Pictogram strip before fish game starts (no reading required). */
export function FishHowToStrip() {
  const steps: FishCue[] = ['drive', 'walk', 'cast', 'wait', 'pull']
  return (
    <div className="fish-howto-strip" aria-label="วิธีเล่นตกปลา">
      {steps.map((cue) => (
        <div key={cue} className={`fish-howto-step fish-action-cue--${cue}`}>
          <FishActionCue cue={cue} side="left" />
        </div>
      ))}
      <div className="fish-howto-trophy">
        <IconFishScore scale={4.2} />
      </div>
    </div>
  )
}