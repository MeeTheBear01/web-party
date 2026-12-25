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

function IconFishBadge() {
  return (
    <svg viewBox="0 0 48 32" className="fish-hud-fish-svg" aria-hidden>
      <path
        d="M8 17 C12 9, 24 7, 34 13 L42 8 L40 16 L43 23 L34 19 C24 25, 12 23, 8 17 Z"
        fill="url(#fishHudGrad)"
      />
      <path d="M22 10 L27 5 L28 11 Z" fill="#8ee3ff" opacity="0.85" />
      <circle cx="15" cy="15" r="1.8" fill="#073266" />
      <path d="M10 24 Q15 27 22 25" stroke="#47d7ff" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.8" />
      <defs>
        <linearGradient id="fishHudGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d8f5ff" />
          <stop offset="100%" stopColor="#72ccf7" />
        </linearGradient>
      </defs>
    </svg>
  )
}

function IconHook() {
  return (
    <svg viewBox="0 0 28 32" className="fish-hud-hook-svg" aria-hidden>
      <path
        d="M17 4 L17 19 C17 24.5, 12.5 28, 8 27 C4.5 26.2, 3.5 22.5, 5.5 19.5 L8 21.5"
        fill="none"
        stroke="#48e5ff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="4" r="2.2" fill="none" stroke="#48e5ff" strokeWidth="2" />
    </svg>
  )
}

function IconWaveDepth() {
  return (
    <svg viewBox="0 0 40 28" className="fish-hud-wave-svg" aria-hidden>
      <path
        d="M3 15 C9 15, 12 7, 17 5 C15 10, 18 14, 24 14 C29 14, 33 11, 37 13 C33 18, 28 19, 22 18 C16 17, 10 19, 3 15 Z"
        fill="#a8ebff"
      />
      <path
        d="M5 22 C11 19, 16 24, 22 23 C27 22, 31 19, 36 21 C31 25, 26 26, 20 25 C14 24, 9 26, 5 22 Z"
        fill="#24d8ff"
      />
    </svg>
  )
}

function IconHeadingArrow({ deg }: { deg: number }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className="fish-hud-hdg-svg"
      style={{ transform: `rotate(${deg}deg)` }}
      aria-hidden
    >
      <path d="M14 3 L23 23 L14 18.5 L5 23 Z" fill="#20e8ff" />
      <rect x="12.2" y="21.5" width="3.6" height="3.6" transform="rotate(45 14 23.3)" fill="#20e8ff" />
    </svg>
  )
}

const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

function headingToCompass(headingRad: number): { label: string; deg: number } {
  const deg = ((headingRad * 180) / Math.PI % 360 + 360) % 360
  const idx = Math.round(deg / 45) % 8
  return { label: COMPASS_LABELS[idx], deg }
}

export function FishScoreBadge({
  biggest,
  count = 0,
  combo = 0,
  popKey = 0,
  playerLabel = 'P1',
  playerName = 'PLAYER 1',
  totalKg,
}: {
  biggest: number
  count?: number
  combo?: number
  popKey?: number
  playerLabel?: string
  playerName?: string
  totalKg?: number
}) {
  const displayKg = totalKg ?? biggest
  return (
    <div
      key={popKey}
      className={`fish-score-badge fish-hud-glass${popKey > 0 ? ' fish-score-badge--pop' : ''}`}
      aria-label={`${playerName} ปลา ${count} ตัว น้ำหนัก ${displayKg.toFixed(1)} กิโลกรัม`}
    >
      <div className="fish-score-top">
        <span className="fish-score-pbadge">{playerLabel}</span>
        <span className="fish-score-pname">{playerName}</span>
        {combo >= 2 && <span className="fish-score-combo">🔥x{combo}</span>}
      </div>
      <div className="fish-score-divider" aria-hidden />
      <div className="fish-score-bottom">
        <div className="fish-score-stat">
          <IconFishBadge />
          <span className="fish-score-label">FISH</span>
          <span className="fish-score-num">{count}</span>
        </div>
        <span className="fish-score-vsep" aria-hidden />
        <div className="fish-score-stat">
          <span className="fish-score-label">TOTAL</span>
          <span className="fish-score-kg">{displayKg.toFixed(1)} kg</span>
        </div>
      </div>
    </div>
  )
}

export function FishDepthHdgBar({
  depthM = 8.9,
  headingRad = (3 * Math.PI) / 4,
  side,
}: {
  depthM?: number
  headingRad?: number
  side?: 'left' | 'right'
}) {
  const { label, deg } = headingToCompass(headingRad)
  return (
    <div
      className={`fish-depth-bar fish-hud-glass${side ? ` fish-depth-bar--${side}` : ''}`}
      aria-label={`ความลึก ${depthM.toFixed(1)} เมตร ทิศ ${label}`}
    >
      <div className="fish-depth-section">
        <IconWaveDepth />
        <span className="fish-depth-label">DEPTH</span>
        <span className="fish-depth-val">{depthM.toFixed(1)}m</span>
      </div>
      <span className="fish-depth-vsep" aria-hidden />
      <div className="fish-depth-section">
        <IconHeadingArrow deg={deg} />
        <span className="fish-depth-label">HDG</span>
        <span className="fish-depth-hdg">{label}</span>
      </div>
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
  pulls,
}: {
  fight: FishFightHud
  side: 'left' | 'right'
  pulls?: number
}) {
  const zoneLeft = Math.max(0, (fight.zoneCenter - fight.zoneWidth * 0.5) * 100)
  const zoneW = Math.min(100 - zoneLeft, fight.zoneWidth * 100)
  const cursorLeft = Math.min(98, Math.max(2, fight.barPos * 100))
  const inZone = Math.abs(fight.barPos - fight.zoneCenter) <= fight.zoneWidth * 0.5
  const tensionPct = Math.round(fight.tension * 100)
  const pullsCount = pulls ?? Math.max(1, Math.ceil((1 - fight.progress) / 0.42))
  const progressPct = Math.min(100, Math.max(0, Math.round(fight.progress * 100)))

  return (
    <div
      className={`fish-reel-panel fish-hud-glass ${side}${fight.pulling ? ' pulling' : ''}${fight.beatActive ? ' beat' : ''}`}
      aria-label={fight.pulling ? 'ปลาดึงแรง ปล่อยมือ' : 'ดึงเบ็ดให้อยู่ในโซนเขียว'}
    >
      <div className="fish-reel-header">
        <div className="fish-reel-title-group">
          <IconFishBadge />
          <span className="fish-reel-title">LINE TENSION</span>
        </div>

        <span className={`fish-reel-tension-pct${fight.tension > 0.72 || fight.pulling ? ' critical' : ''}`}>
          {tensionPct}%
        </span>

        <div className="fish-reel-pulls-group">
          <span className="fish-reel-vsep" aria-hidden />
          <span className="fish-reel-pulls-label">PULLS</span>
          <span className="fish-reel-pulls-val">{pullsCount}</span>
          <IconHook />
        </div>
      </div>

      <div className="fish-reel-hsep" aria-hidden />

      <div className="fish-reel-track-wrap">
        <div className={`fish-reel-track${fight.beatActive ? ' beat-active' : ''}`}>
          <div
            className={`fish-reel-zone${fight.pulling ? ' danger' : ''}${inZone ? ' hit' : ''}`}
            style={{ left: `${zoneLeft}%`, width: `${zoneW}%` }}
          >
            <span className="fish-reel-zone-tick" aria-hidden />
          </div>
          <span className="fish-reel-track-tick" aria-hidden />
          {fight.beatActive && <div className="fish-reel-beat-ring" aria-hidden />}
        </div>
        <div
          className={`fish-reel-cursor${inZone ? ' hit' : ''}`}
          style={{ left: `${cursorLeft}%` }}
          aria-hidden
        />
      </div>

      <div className="fish-reel-progress-bar">
        <div className="fish-reel-progress-fill" style={{ width: `${progressPct}%` }} />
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
        <IconFishBadge />
      </div>
    </div>
  )
}