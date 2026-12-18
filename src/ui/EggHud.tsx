import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { EGG_ITEMS, EggRules, type EggItem } from '../core/games/egg'
import { GameId } from '../core/hub'
import { PlayerId } from '../core/player'
import type { InputSampler } from '../hooks/useInputFrame'
import type { EggHudPlayer, HudSnapshot, PlayRuntime } from '../scene/playStore'

type EggHudData = Extract<HudSnapshot, { game: typeof GameId.EGG }>

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      className={`egg-heart${filled ? ' filled' : ' empty'}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  )
}

function ItemSvg({ item }: { item: EggItem }) {
  switch (item) {
    case 'star':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#ffe44d"
            stroke="#fff7b2"
            strokeWidth="1"
            d="M12 2.5l2.95 6 6.6.96-4.78 4.65 1.13 6.58L12 17.58l-5.9 3.11 1.13-6.58L2.45 9.46l6.6-.96z"
          />
        </svg>
      )
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4ac8ff"
            stroke="#d8f5ff"
            strokeWidth="1.4"
            d="M12 2.5L4.5 5.8v5.6c0 4.9 3.2 9.4 7.5 10.6 4.3-1.2 7.5-5.7 7.5-10.6V5.8L12 2.5z"
          />
        </svg>
      )
    case 'bomb':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="14" r="6.8" fill="#ff3b4e" stroke="#ffd2d6" strokeWidth="1.1" />
          <circle cx="9" cy="11.5" r="1.6" fill="#ff9ca6" />
          <rect x="9.5" y="5.5" width="3" height="2.4" rx="0.6" fill="#464b58" />
          <path d="M12 5.5c1.5-2 3.2-2.2 4.5-1.5" stroke="#c89e64" strokeWidth="1.6" fill="none" />
          <circle cx="17.2" cy="4.2" r="1.7" fill="#ffe066" />
        </svg>
      )
    case 'boost':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#ffffff"
            d="M5.5 6.5l5.5 5.5-5.5 5.5 1.8 1.8L14.6 12 7.3 4.7 5.5 6.5zm6.5 0l5.5 5.5-5.5 5.5 1.8 1.8L21.1 12l-7.3-7.3L12 6.5z"
          />
        </svg>
      )
  }
}

function PlayerCard({
  side,
  label,
  avatar,
  score,
  combo,
  statusTag,
  player,
}: {
  side: 'left' | 'right'
  label: string
  avatar: string
  score: number
  combo: number
  statusTag: 'magnet' | 'stun' | null
  player: EggHudPlayer
}) {
  return (
    <div className={`egg-player-card ${side}`}>
      <div className="egg-avatar-wrap">
        <img src={avatar} alt={label} className="egg-avatar" />
      </div>
      <div className="egg-player-meta">
        <div className="egg-player-top">
          <span className="egg-player-name">{label}</span>
          <strong className="egg-player-score">{score}</strong>
        </div>
        <div className="egg-hearts-row" aria-label={`หัวใจ ${player.hearts} จาก ${EggRules.START_HEARTS}`}>
          {Array.from({ length: EggRules.START_HEARTS }, (_, i) => (
            <HeartIcon key={i} filled={i < player.hearts} />
          ))}
          {combo >= 2 && <span className="egg-badge combo">🔥x{combo}</span>}
          {player.star && <span className="egg-badge star">⭐x2</span>}
          {player.shield && <span className="egg-badge shield">🛡️</span>}
          {statusTag === 'magnet' && <span className="egg-badge magnet">🌈</span>}
          {statusTag === 'stun' && <span className="egg-badge stun">💫</span>}
        </div>
      </div>
    </div>
  )
}

function VirtualDpad({ inputSampler }: { inputSampler: InputSampler }) {
  const padRef = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false })

  const updateFromPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = padRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const maxR = rect.width * 0.36
    let dx = e.clientX - cx
    let dy = e.clientY - cy
    const dist = Math.hypot(dx, dy)
    if (dist > maxR) {
      dx = (dx / dist) * maxR
      dy = (dy / dist) * maxR
    }
    setKnob({ x: dx, y: dy, active: true })
    inputSampler.setVirtualStick(PlayerId.LEFT, {
      x: dx / maxR,
      y: dy / maxR,
    })
  }

  const release = () => {
    setKnob({ x: 0, y: 0, active: false })
    inputSampler.setVirtualStick(PlayerId.LEFT, null)
  }

  return (
    <div
      ref={padRef}
      className={`egg-dpad${knob.active ? ' active' : ''}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        updateFromPointer(e)
      }}
      onPointerMove={(e) => {
        if (knob.active) updateFromPointer(e)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      aria-label="ปุ่มทิศทาง"
    >
      <span className="egg-dpad-arrow up" />
      <span className="egg-dpad-arrow down" />
      <span className="egg-dpad-arrow left" />
      <span className="egg-dpad-arrow right" />
      <div
        className="egg-dpad-knob"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  )
}

export function EggHud({
  hud,
  runtimeRef,
  inputSampler,
  onTogglePause,
}: {
  hud: EggHudData
  runtimeRef: React.RefObject<PlayRuntime>
  inputSampler: InputSampler
  onTogglePause: () => void
}) {
  const leftP = hud.players[PlayerId.LEFT]
  const rightP = hud.players[PlayerId.RIGHT]

  const triggerItem = (item: EggItem) => {
    if (leftP.items[item] <= 0 || hud.paused) return
    runtimeRef.current.eggItemQueue.push({ player: PlayerId.LEFT, item })
  }

  return (
    <>
      <PlayerCard
        side="left"
        label="ซ้าย แดง"
        avatar="/avatars/avatar-red.jpg"
        score={hud.scores[PlayerId.LEFT]}
        combo={hud.combos[PlayerId.LEFT]}
        statusTag={hud.statusTag[PlayerId.LEFT]}
        player={leftP}
      />

      <PlayerCard
        side="right"
        label="ขวา เขียว"
        avatar="/avatars/avatar-green.jpg"
        score={hud.scores[PlayerId.RIGHT]}
        combo={hud.combos[PlayerId.RIGHT]}
        statusTag={hud.statusTag[PlayerId.RIGHT]}
        player={rightP}
      />

      {/* Center Crown + Golden Timer + Bonus Nest Banner */}
      <div className="egg-center-top">
        <svg className="egg-crown" viewBox="0 0 32 24" aria-hidden="true">
          <path
            fill="#ffd84a"
            stroke="#fff4b8"
            strokeWidth="1.2"
            d="M3 19L1 7l7.5 5.5L16 3l7.5 9.5L31 7l-2 12H3z"
          />
          <rect x="3" y="19.5" width="26" height="3" rx="1.5" fill="#f59e0b" />
        </svg>
        <div className={`egg-timer-num${hud.timeLeftSec <= 10 ? ' urgent' : ''}`}>
          {hud.timeLeftSec}
        </div>
        {(hud.nestActive || hud.rushActive) && (
          <div className={`egg-nest-banner${hud.rushActive ? ' rush' : ''}`}>
            <span aria-hidden="true">{hud.rushActive ? '⚡' : '🐣'}</span>
            <span>{hud.rushActive ? 'GOLDEN RUSH!' : 'รังทองโบนัสเปิดแล้ว!'}</span>
          </div>
        )}
      </div>

      {/* Bottom Controls: D-pad (left), Stop (center), 4 Skill Items x2 (right) */}
      <div className="egg-bottom-bar">
        <VirtualDpad inputSampler={inputSampler} />

        <button
          type="button"
          className={`egg-stop-btn${hud.paused ? ' paused' : ''}`}
          onClick={onTogglePause}
        >
          <span className="egg-stop-icon" aria-hidden="true" />
          <span>{hud.paused ? 'Resume' : 'Stop'}</span>
        </button>

        <div className="egg-item-tray">
          {EGG_ITEMS.map((item) => {
            const count = leftP.items[item]
            const active =
              (item === 'star' && leftP.star) ||
              (item === 'shield' && leftP.shield)
            return (
              <button
                key={item}
                type="button"
                className={`egg-item-btn ${item}${count <= 0 ? ' empty' : ''}${active ? ' active' : ''}`}
                disabled={count <= 0 || hud.paused}
                onClick={() => triggerItem(item)}
                title={item}
              >
                <ItemSvg item={item} />
                <span className="egg-item-count">x{count}</span>
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}
