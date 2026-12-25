import { useCallback, useEffect, useRef, useState } from 'react'
import { gameSfx, unlockGameAudio } from './audio/sfx'
import { GameId, HUB_CARDS, HubController, type Route } from './core/hub'
import type { FrameInput } from './core/input/gamepad'
import { joyConImu } from './core/input/joyconImu'
import { PlayerId } from './core/player'
import { useGameAudio } from './hooks/useGameAudio'
import { useInputFrame } from './hooks/useInputFrame'
import { useJoyConImu } from './hooks/useJoyConImu'
import { PlayArena } from './scene/PlayArena'
import { PlayCamera } from './scene/PlayCamera'
import { PlaySimulationBridge } from './scene/PlaySimulationBridge'
import { createPlayRuntime, type HudSnapshot, type PlayRuntime } from './scene/playStore'
import { VillageScene } from './scene/VillageScene'
import { WorldCanvas } from './scene/WorldCanvas'
import { EggHud } from './ui/EggHud'
import {
  FishActionCue,
  FishCatchBanner,
  FishCatchPop,
  FishDepthHdgBar,
  FishHowToStrip,
  FishReelGauge,
  FishScoreBadge,
} from './ui/FishActionCue'
import { JoyConGyroPanel } from './ui/JoyConGyroPanel'
import './App.css'

const GAMES = [GameId.EGG, GameId.FISH, GameId.PET] as const

const HUB_META: Record<GameId, { icon: string; tag: string; accent: 'egg' | 'fish' | 'pet' }> = {
  [GameId.EGG]: { icon: '🥚', tag: '40 วินาที · แข่งเก็บไข่', accent: 'egg' },
  [GameId.FISH]: { icon: '🎣', tag: 'Top View · จับจังหวะยกเบ็ด', accent: 'fish' },
  [GameId.PET]: { icon: '🐾', tag: '40 วินาที · รับขนมและดาว', accent: 'pet' },
}

function randInt(max: number) {
  return Math.floor(Math.random() * max)
}

export default function App() {
  const hubRef = useRef(new HubController(randInt))
  const [route, setRoute] = useState<Route>(hubRef.current.route)
  const [session, setSession] = useState(hubRef.current.session)
  const [, setCatalog] = useState(hubRef.current.catalog)
  const [pinBuffer, setPinBuffer] = useState('')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [padStatus, setPadStatus] = useState('กดปุ่มบนจอยเพื่อเชื่อมต่อ (Chrome)')
  const { imuStatus, holdMode, connectJoyConImu, recenterJoyConImu, toggleHoldMode } =
    useJoyConImu()

  const runtimeRef = useRef<PlayRuntime>(createPlayRuntime(GameId.EGG))
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [fishShake, setFishShake] = useState(false)
  const [scoreFloats, setScoreFloats] = useState<
    { id: number; side: 'left' | 'right'; text: string; tone: 'pos' | 'neg' | 'special' }[]
  >([])
  const [fishCatchPops, setFishCatchPops] = useState<
    { id: number; side: 'left' | 'right'; variant: 'normal' | 'record' }[]
  >([])
  const [fishBadgePop, setFishBadgePop] = useState({ left: 0, right: 0 })
  const scoreFloatSeq = useRef(0)
  const fishCatchPopSeq = useRef(0)

  const onEggFeedback = useCallback(
    (player: PlayerId, text: string, tone: 'pos' | 'neg' | 'special' = 'pos') => {
      const id = scoreFloatSeq.current++
      const side = player === PlayerId.LEFT ? 'left' : 'right'
      setScoreFloats((f) => [...f.slice(-8), { id, side, text, tone }])
      window.setTimeout(() => setScoreFloats((f) => f.filter((x) => x.id !== id)), 950)
    },
    [],
  )

  const onFishCatch = useCallback((player: PlayerId, tier: 'record' | 'normal') => {
    const side = player === PlayerId.LEFT ? 'left' : 'right'
    const variant = tier === 'record' ? 'record' : 'normal'
    const id = fishCatchPopSeq.current++
    setFishCatchPops((p) => [...p.slice(-6), { id, side, variant }])
    window.setTimeout(() => setFishCatchPops((p) => p.filter((x) => x.id !== id)), 980)
    if (tier === 'record') {
      setFishShake(true)
      window.setTimeout(() => setFishShake(false), 240)
      setFishBadgePop((b) => ({ ...b, [side]: b[side] + 1 }))
    }
  }, [])

  const refresh = useCallback(() => {
    const h = hubRef.current
    if (h.route.type === 'play') {
      runtimeRef.current = createPlayRuntime(h.route.game)
    }
    setRoute({ ...h.route })
    setSession(h.session)
    setCatalog({ ...h.catalog })
    setPinBuffer(h.pinBuffer)
    setLoadError(h.loadError)
  }, [])

  const onPlayFinish = useCallback(
    (scores: Record<PlayerId, number>) => {
      hubRef.current.finishPlay(scores)
      refresh()
    },
    [refresh],
  )

  useEffect(() => {
    void hubRef.current.loadCatalog().then(refresh)
  }, [refresh])

  useEffect(() => {
    const onConnect = (e: GamepadEvent) => {
      unlockGameAudio()
      setPadStatus(`เชื่อมต่อ: ${e.gamepad.id.slice(0, 48)}…`)
    }
    window.addEventListener('gamepadconnected', onConnect)
    return () => window.removeEventListener('gamepadconnected', onConnect)
  }, [])

  const pendingHowToARef = useRef(false)
  const onHowToFrame = useCallback((f: FrameInput) => {
    if (f.aEdges.size > 0) pendingHowToARef.current = true
  }, [])
  const inputSampler = useInputFrame(route.type === 'howTo', onHowToFrame)

  useGameAudio(route)

  useEffect(() => {
    if (route.type !== 'play') return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        gameSfx.setMotor(0)
        hubRef.current.abortPlay()
        refresh()
        return
      }
      if (route.game === GameId.EGG && !e.repeat) {
        const leftMap: Record<string, 'star' | 'shield' | 'bomb' | 'boost'> = {
          Digit1: 'star',
          Digit2: 'shield',
          Digit3: 'bomb',
          Digit4: 'boost',
        }
        const rightMap: Record<string, 'star' | 'shield' | 'bomb' | 'boost'> = {
          Digit7: 'star',
          Digit8: 'shield',
          Digit9: 'bomb',
          Digit0: 'boost',
        }
        if (leftMap[e.code]) {
          runtimeRef.current.eggItemQueue.push({ player: PlayerId.LEFT, item: leftMap[e.code] })
        } else if (rightMap[e.code]) {
          runtimeRef.current.eggItemQueue.push({ player: PlayerId.RIGHT, item: rightMap[e.code] })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route.type, route.type === 'play' ? route.game : '', refresh])

  useEffect(() => {
    if (route.type !== 'howTo') return
    const started = performance.now()
    pendingHowToARef.current = false
    const id = window.setInterval(() => {
      const elapsed = performance.now() - started
      const aPressed = pendingHowToARef.current
      pendingHowToARef.current = false
      hubRef.current.tickHowTo(elapsed, aPressed)
      if (hubRef.current.route.type === 'play') {
        joyConImu.reset()
        refresh()
      }
    }, 100)
    return () => clearInterval(id)
  }, [route.type, route.type === 'howTo' ? route.game : '', refresh])

  useEffect(() => {
    if (route.type !== 'play') {
      setHud(null)
      return
    }
    joyConImu.reset()
    setScoreFloats([])
    setFishCatchPops([])
    setFishBadgePop({ left: 0, right: 0 })
  }, [route.type, route.type === 'play' ? route.game : ''])

  const timeLeftSec = hud ? hud.timeLeftSec : null

  return (
    <div className={`app${fishShake ? ' shake' : ''}`}>
      <WorldCanvas
        playMode={route.type === 'play'}
        gradeEnabled={route.type !== 'play' || route.game !== GameId.FISH}
      >
        {route.type === 'play' ? (
          <>
            <PlaySimulationBridge
              runtimeRef={runtimeRef}
              inputSampler={inputSampler}
              onHudChange={setHud}
              onEggFeedback={onEggFeedback}
              onFishCatch={onFishCatch}
              onFinish={onPlayFinish}
            />
            <PlayCamera game={route.game} runtimeRef={runtimeRef} />
            <PlayArena game={route.game} runtimeRef={runtimeRef} />
          </>
        ) : (
          <VillageScene />
        )}
      </WorldCanvas>

      <div className="overlay">
        {route.type === 'hub' && (
          <div className="hub-shell">
            <header className="hub-header">
              <div className="hub-hero">
                <span className="hub-eyebrow">✨ 2 PLAYERS · JOY-CON &amp; KEYBOARD</span>
                <h1 className="title">ปาร์ตี้ปีใหม่</h1>
                <p className="pad-hint">{padStatus}</p>
              </div>
              <div className="hub-controls">
                <JoyConGyroPanel
                  imuStatus={imuStatus}
                  holdMode={holdMode}
                  onConnect={() => void connectJoyConImu()}
                  onRecenter={recenterJoyConImu}
                  onToggleHoldMode={toggleHoldMode}
                />
                <button
                  type="button"
                  className="btn hub-prize-btn"
                  onClick={() => {
                    hubRef.current.openPin()
                    refresh()
                  }}
                >
                  🎁 ตั้งค่ารางวัล
                </button>
              </div>
            </header>

            <section className="hub-stage" aria-label="เลือกเกม">
              <div className="cards">
                {GAMES.map((game) => {
                  const meta = HUB_META[game]
                  return (
                    <button
                      key={game}
                      type="button"
                      className={`card card--${meta.accent}`}
                      onClick={() => {
                        unlockGameAudio()
                        gameSfx.uiClick()
                        hubRef.current.openGame(game)
                        refresh()
                      }}
                    >
                      <div className="card-top">
                        <span className="card-icon" aria-hidden="true">
                          {meta.icon}
                        </span>
                        <span className="card-tag">{meta.tag}</span>
                      </div>
                      <strong className="card-title">{HUB_CARDS[game].title}</strong>
                      <span className="card-body">{HUB_CARDS[game].body}</span>
                      <em className="card-cta">
                        <span>เล่นเลย</span>
                        <span className="card-cta-arrow" aria-hidden="true">
                          →
                        </span>
                      </em>
                    </button>
                  )
                })}
              </div>
            </section>
          </div>
        )}

        {route.type === 'howTo' && (
          <div className="center-panel">
            <h2>{HUB_CARDS[route.game].title}</h2>
            <p>{HUB_CARDS[route.game].body}</p>
            {route.game === GameId.FISH ? (
              <>
                <FishHowToStrip />
                <p className="hint parent-only">
                  ไจโร: เอียงขับเรือ · สะบัดจอดเรือ · เหวี่ยงเบ็ด · กระตุกขึ้นเมื่อปลากิน (B กลับขับเรือ)
                </p>
              </>
            ) : (
              <>
                <p>จอยซ้ายสีแดง จอยขวาสีเขียว · เอียงบังคับ · สะบัดข้อมือหรือกด A พุ่งคว้า</p>
                <p className="hint">คีย์บอร์ด: WASD / ลูกศร = ซ้าย · IJKL = ขวา · Space / Enter = A · R = ตั้งศูนย์ไจโร</p>
              </>
            )}
            <JoyConGyroPanel
              compact
              imuStatus={imuStatus}
              holdMode={holdMode}
              onConnect={() => void connectJoyConImu()}
              onRecenter={recenterJoyConImu}
              onToggleHoldMode={toggleHoldMode}
            />
            <button
              type="button"
              className="btn"
              onClick={() => {
                unlockGameAudio()
                gameSfx.uiStart()
                joyConImu.reset()
                hubRef.current.tickHowTo(0, true)
                refresh()
              }}
            >
              เริ่ม
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                hubRef.current.backToHub()
                refresh()
              }}
            >
              กลับ
            </button>
          </div>
        )}

        {route.type === 'play' && timeLeftSec !== null && (
          <>
            {hud?.game !== GameId.EGG && (
              <div className={`hud hud-timer${timeLeftSec <= 10 ? ' urgent' : ''}`}>
                {timeLeftSec}
              </div>
            )}
            <button
              type="button"
              className="btn ghost small hud-exit"
              onClick={() => {
                gameSfx.setMotor(0)
                hubRef.current.abortPlay()
                refresh()
              }}
            >
              ออก
            </button>
            <button
              type="button"
              className="btn ghost small hud-recenter"
              onClick={recenterJoyConImu}
              title="กด R หรือ + / − บน Joy-Con เพื่อตั้งศูนย์ไจโร"
            >
              ตั้งศูนย์ไจโร
            </button>
          </>
        )}

        {route.type === 'play' && hud?.game === GameId.EGG && (
          <EggHud
            hud={hud}
            runtimeRef={runtimeRef}
            inputSampler={inputSampler}
            onTogglePause={() => {
              runtimeRef.current.paused = !runtimeRef.current.paused
            }}
          />
        )}

        {route.type === 'play' && hud?.game === GameId.PET && (
          <>
            <div className="hud-score-pill left">
              <span>ซ้าย แดง</span>
              <strong>{hud.pops[PlayerId.LEFT]} ★</strong>
            </div>
            <div className="hud-score-pill right">
              <span>ขวา เขียว</span>
              <strong>{hud.pops[PlayerId.RIGHT]} ★</strong>
            </div>
            <div className="pet-meters">
              {([PlayerId.LEFT, PlayerId.RIGHT] as const).map((id) => {
                const pct = hud.happinessPct[id]
                const label = id === PlayerId.LEFT ? 'ซ้าย แดง' : 'ขวา เขียว'
                return (
                  <div key={id} className="pet-meter">
                    <label>{label}</label>
                    <div className="pet-meter-track">
                      <div
                        className={`pet-meter-fill ${id === PlayerId.LEFT ? 'left' : 'right'}`}
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {route.type === 'play' && hud?.game === GameId.FISH && (
          <>
            <div className="hud hud-split left hud-fish">
              <FishScoreBadge
                biggest={hud.lanes[PlayerId.LEFT].biggest}
                count={hud.lanes[PlayerId.LEFT].score}
                combo={hud.lanes[PlayerId.LEFT].combo}
                popKey={fishBadgePop.left}
                playerLabel="P1"
                playerName="PLAYER 1"
              />
              <FishDepthHdgBar headingRad={hud.lanes[PlayerId.LEFT].heading} />
            </div>
            <div className="hud hud-split right hud-fish">
              <FishScoreBadge
                biggest={hud.lanes[PlayerId.RIGHT].biggest}
                count={hud.lanes[PlayerId.RIGHT].score}
                combo={hud.lanes[PlayerId.RIGHT].combo}
                popKey={fishBadgePop.right}
                playerLabel="P2"
                playerName="PLAYER 2"
              />
              <FishDepthHdgBar headingRad={hud.lanes[PlayerId.RIGHT].heading} />
            </div>
            {(() => {
              const l = hud.lanes[PlayerId.LEFT]
              if (l.caught) {
                return <FishCatchBanner kind={l.caught.kind} weightKg={l.caught.weightKg} side="left" />
              }
              return l.fight ? (
                <FishReelGauge fight={l.fight} side="left" />
              ) : (
                <FishActionCue
                  cue={l.cue}
                  side="left"
                  showExit={l.casting}
                />
              )
            })()}
            {(() => {
              const r = hud.lanes[PlayerId.RIGHT]
              if (r.caught) {
                return <FishCatchBanner kind={r.caught.kind} weightKg={r.caught.weightKg} side="right" />
              }
              return r.fight ? (
                <FishReelGauge fight={r.fight} side="right" />
              ) : (
                <FishActionCue
                  cue={r.cue}
                  side="right"
                  showExit={r.casting}
                />
              )
            })()}
          </>
        )}

        {scoreFloats.map((s) => (
          <div key={s.id} className={`score-float ${s.side} ${s.tone}`}>
            {s.text}
          </div>
        ))}

        {fishCatchPops.map((p) => (
          <div key={p.id} className={`fish-catch-float ${p.side}`}>
            <FishCatchPop variant={p.variant} />
          </div>
        ))}

        {route.type === 'prize' &&
          session &&
          (() => {
            const leftScore = route.scores[PlayerId.LEFT]
            const rightScore = route.scores[PlayerId.RIGHT]
            const winner =
              leftScore > rightScore
                ? PlayerId.LEFT
                : rightScore > leftScore
                  ? PlayerId.RIGHT
                  : null
            const fmt = (v: number) => (route.game === GameId.FISH ? v.toFixed(1) : String(v))
            return (
              <div className="prize-panel">
                <h2>ของรางวัล</h2>
                <p className="winner-banner">
                  {winner === PlayerId.LEFT
                    ? '🏆 ซ้าย แดง ชนะ!'
                    : winner === PlayerId.RIGHT
                      ? '🏆 ขวา เขียว ชนะ!'
                      : '🤝 เสมอกันทั้งคู่!'}
                </p>
                <div className="prize-sides">
                  {([PlayerId.LEFT, PlayerId.RIGHT] as const).map((p) => {
                    const prize = session.shown(p)
                    const label = p === PlayerId.LEFT ? 'ซ้าย แดง' : 'ขวา เขียว'
                    const isWin = winner === p
                    return (
                      <div key={p} className={`prize-side${isWin ? ' winner' : ''}`}>
                        <h3>
                          {label} · {fmt(route.scores[p])}
                        </h3>
                        {prize ? (
                          <>
                            <div className="gift">🎁</div>
                            <p>{prize.name}</p>
                            <button
                              type="button"
                              className="btn small"
                              onClick={() => {
                                hubRef.current.reroll(p)
                                refresh()
                              }}
                            >
                              สุ่มใหม่
                            </button>
                          </>
                        ) : (
                          <p>ของรางวัลหมด เติมใน prizes.json แล้วโหลดใหม่</p>
                        )}
                      </div>
                    )
                  })}
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    hubRef.current.confirmHandoff()
                    refresh()
                  }}
                >
                  มอบแล้ว
                </button>
              </div>
            )
          })()}

        {route.type === 'pin' && (
          <div className="center-panel">
            <h2>PIN ผู้ใหญ่</h2>
            <p className="pin-dots">{'•'.repeat(pinBuffer.length).padEnd(4, '○')}</p>
            <div className="pin-grid">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    hubRef.current.digitPin(String(d))
                    refresh()
                  }}
                >
                  {d}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                hubRef.current.backToHub()
                refresh()
              }}
            >
              กลับ
            </button>
          </div>
        )}

        {route.type === 'settings' && (
          <div className="center-panel">
            <h2>ตั้งค่ารางวัล</h2>
            {loadError && <p className="error">{loadError}</p>}
            <p>ไฟล์ public/prizes.json · แก้แล้วกดโหลดใหม่</p>
            <button
              type="button"
              className="btn"
              onClick={() => hubRef.current.reloadPrizesFromServer().then(refresh)}
            >
              โหลดใหม่
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                hubRef.current.backToHub()
                refresh()
              }}
            >
              กลับ
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
