import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, type MutableRefObject } from 'react'
import { gameSfx } from '../audio/sfx'
import { eggFinished, tickEgg, type EggItem, type EggItemRequest } from '../core/games/egg'
import {
  boatThrottleSteer,
  fishBiggest,
  fishBiteTiming,
  fishFinished,
  tickFish,
} from '../core/games/fish'
import { petFinished, tickPet } from '../core/games/pet'
import { GameId } from '../core/hub'
import { FishCastSwing } from '../core/input/fishCastSwing'
import { FishReelTracker } from '../core/input/fishGrab'
import { joyConImu } from '../core/input/joyconImu'
import { PlayerId } from '../core/player'
import type { InputSampler } from '../hooks/useInputFrame'
import {
  buildHudSnapshot,
  hudSnapshotsEqual,
  type HudSnapshot,
  type PlayRuntime,
} from './playStore'

function rand() {
  return Math.random()
}

function randInt(max: number) {
  return Math.floor(Math.random() * max)
}

const ITEM_LABEL: Record<EggItem, string> = {
  star: '⭐ แต้ม x2!',
  shield: '🛡️ โล่ป้องกัน!',
  bomb: '💣 วางระเบิด!',
  boost: '⏩ บูสต์!',
}

const ITEM_ICON: Record<EggItem, string> = {
  star: '⭐',
  shield: '🛡️',
  bomb: '💣',
  boost: '⏩',
}

type Props = {
  runtimeRef: MutableRefObject<PlayRuntime>
  inputSampler: InputSampler
  onHudChange: (hud: HudSnapshot) => void
  onEggFeedback: (player: PlayerId, text: string, tone?: 'pos' | 'neg' | 'special') => void
  onFishCatch: (player: PlayerId, tier: 'record' | 'normal') => void
  onFinish: (scores: Record<PlayerId, number>) => void
}

/**
 * Runs the active game simulation inside R3F's VSync `useFrame` (priority -1),
 * eliminating `setInterval` vs `requestAnimationFrame` judder and 60Hz React re-renders.
 */
export function PlaySimulationBridge({
  runtimeRef,
  inputSampler,
  onHudChange,
  onEggFeedback,
  onFishCatch,
  onFinish,
}: Props) {
  const fishReelTracker = useRef(new FishReelTracker())
  const fishCastSwingTracker = useRef(new FishCastSwing())
  const lastHudRef = useRef<HudSnapshot | null>(null)
  const finishedRef = useRef(false)
  const prevLineOut = useRef({ [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false })
  const prevBite = useRef({ [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false })
  const prevStrike = useRef({ [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false })

  const game = runtimeRef.current.game

  useEffect(() => {
    finishedRef.current = false
    fishReelTracker.current.reset()
    fishCastSwingTracker.current.reset()
    prevLineOut.current = { [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false }
    prevBite.current = { [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false }
    prevStrike.current = { [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false }
    const initialHud = buildHudSnapshot(runtimeRef.current)
    lastHudRef.current = initialHud
    onHudChange(initialHud)
    return () => {
      gameSfx.setMotor(0)
    }
  }, [game, runtimeRef, onHudChange])

  useFrame((_, dt) => {
    if (finishedRef.current) return
    const rt = runtimeRef.current
    if (rt.paused) {
      // Keep sampling so edge detectors don't fire a stale press on resume.
      inputSampler.sample(performance.now(), false)
      const pausedHud = buildHudSnapshot(rt)
      if (!hudSnapshotsEqual(lastHudRef.current, pausedHud)) {
        lastHudRef.current = pausedHud
        onHudChange(pausedHud)
      }
      return
    }
    const dtMs = Math.min(50, Math.max(0.5, dt * 1000))
    const f = inputSampler.sample(performance.now(), true)

    switch (rt.game) {
      case GameId.EGG: {
        const prev = rt.egg
        const useItem = new Map<PlayerId, EggItemRequest>()
        for (const id of f.bEdges) useItem.set(id, 'selected')
        for (const req of rt.eggItemQueue) useItem.set(req.player, req.item)
        rt.eggItemQueue = []
        const next = tickEgg(prev, dtMs, f.move, f.aEdges, rand, useItem)
        rt.egg = next

        for (const ev of next.events) {
          switch (ev.type) {
            case 'pickup': {
              const gold = ev.kind === 'gold' || ev.kind === 'chick' || ev.kind === 'rainbow'
              gameSfx.eggPop(gold)
              joyConImu.pulseRumble(ev.player, gold ? 'strong' : 'soft', gold ? 105 : 55)
              const label =
                ev.combo >= 3
                  ? `+${ev.delta} 🔥x${ev.combo}`
                  : ev.kind === 'chick'
                    ? `+${ev.delta} 🐥`
                    : `+${ev.delta}`
              onEggFeedback(ev.player, label, gold ? 'special' : 'pos')
              break
            }
            case 'item': {
              gameSfx.eggPowerup()
              joyConImu.pulseRumble(ev.player, 'soft', 70)
              onEggFeedback(ev.player, ITEM_LABEL[ev.item], 'special')
              break
            }
            case 'itemGain': {
              onEggFeedback(ev.player, `+1 ${ITEM_ICON[ev.item]}`, 'special')
              break
            }
            case 'blocked': {
              gameSfx.eggBoostPad()
              joyConImu.pulseRumble(ev.player, 'soft', 80)
              onEggFeedback(ev.player, '🛡️ กันไว้ได้!', 'special')
              break
            }
            case 'heartLost': {
              onEggFeedback(ev.player, '💔 -1', 'neg')
              break
            }
            case 'ko': {
              joyConImu.pulseRumble(ev.player, 'strong', 220)
              onEggFeedback(ev.player, '😵 หัวใจหมด! มึนนาน', 'neg')
              break
            }
            case 'steal': {
              gameSfx.eggStealHit()
              joyConImu.pulseRumble(ev.thief, 'strong', 95)
              joyConImu.pulseRumble(ev.victim, 'strong', 140)
              if (ev.dropped > 0) {
                onEggFeedback(ev.victim, `-${ev.dropped} โดนขโมย!`, 'neg')
                onEggFeedback(ev.thief, 'ชนขโมย!', 'special')
              } else {
                onEggFeedback(ev.thief, 'ชนกระเด็น!', 'special')
              }
              break
            }
            case 'bomb': {
              gameSfx.eggBombPop()
              joyConImu.pulseRumble(ev.player, 'strong', 150)
              onEggFeedback(ev.player, ev.dropped > 0 ? `-${ev.dropped} 💥 มึน!` : '💥 มึน!', 'neg')
              break
            }
            case 'powerup': {
              gameSfx.eggPowerup()
              joyConImu.pulseRumble(ev.player, 'strong', 110)
              onEggFeedback(ev.player, '🌈 ดูดไข่!', 'special')
              break
            }
            case 'boost': {
              gameSfx.eggBoostPad()
              joyConImu.pulseRumble(ev.player, 'soft', 50)
              break
            }
            case 'nestOpen': {
              gameSfx.eggNestOpen()
              break
            }
          }
        }

        if (eggFinished(next)) {
          finishedRef.current = true
          onFinish({
            [PlayerId.LEFT]: next.players[PlayerId.LEFT].score,
            [PlayerId.RIGHT]: next.players[PlayerId.RIGHT].score,
          })
          return
        }
        break
      }

      case GameId.FISH: {
        const prev = rt.fish
        const casting = {
          [PlayerId.LEFT]: prev.lanes[PlayerId.LEFT].casting,
          [PlayerId.RIGHT]: prev.lanes[PlayerId.RIGHT].casting,
        }
        const aiming = {
          [PlayerId.LEFT]: casting[PlayerId.LEFT] && prev.lanes[PlayerId.LEFT].castPhase === 'aim',
          [PlayerId.RIGHT]: casting[PlayerId.RIGHT] && prev.lanes[PlayerId.RIGHT].castPhase === 'aim',
        }
        const hooking = {
          [PlayerId.LEFT]:
            prev.lanes[PlayerId.LEFT].castPhase === 'fishing' ||
            prev.lanes[PlayerId.LEFT].castPhase === 'fight',
          [PlayerId.RIGHT]:
            prev.lanes[PlayerId.RIGHT].castPhase === 'fishing' ||
            prev.lanes[PlayerId.RIGHT].castPhase === 'fight',
        }
        const { cast } = fishCastSwingTracker.current.frame(f.move, aiming)
        const { reel, grab } = fishReelTracker.current.frame(f.move, f.aEdges, casting, hooking)
        rt.fishReel = reel

        const next = tickFish(prev, dtMs, f.move, grab, f.aEdges, f.bEdges, cast, randInt)
        rt.fish = next

        let maxThrottle = 0
        for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
          const prevLane = prev.lanes[id]
          const lane = next.lanes[id]
          if (!lane.casting) {
            const stick = f.move.get(id)
            if (stick) maxThrottle = Math.max(maxThrottle, Math.abs(boatThrottleSteer(stick).throttle))
          }

          if (lane.lineOut && !prevLineOut.current[id]) {
            gameSfx.fishCast()
            joyConImu.pulseRumble(id, 'soft', 60)
          }
          prevLineOut.current[id] = lane.lineOut

          const hadBite = prevBite.current[id]
          const hasBite = lane.bite != null
          const hadStrike = prevStrike.current[id]
          const hasStrike = lane.bite != null && fishBiteTiming(lane.bite, next.elapsedMs).inStrikeWindow
          const missed = (lane.lastMissAtMs ?? 0) > (prevLane.lastMissAtMs ?? 0)

          if (hasBite && !hadBite) {
            joyConImu.pulseRumble(id, 'soft', 45)
          }
          if (hasStrike && !hadStrike) {
            gameSfx.fishBite()
            joyConImu.pulseRumble(id, 'strong', 110)
          } else if (missed) {
            gameSfx.fishMiss()
          }
          prevBite.current[id] = hasBite
          prevStrike.current[id] = hasStrike

          if (lane.fight && !prevLane.fight) {
            gameSfx.fishBite()
            joyConImu.pulseRumble(id, 'strong', 120)
          }
          if (
            lane.fight?.lastBeatHitMs &&
            lane.fight.lastBeatHitMs !== prevLane.fight?.lastBeatHitMs
          ) {
            gameSfx.eggPowerup()
            joyConImu.pulseRumble(id, 'strong', 90)
          }

          if (lane.score > prevLane.score) {
            const isRecord = lane.biggest > prevLane.biggest
            if (isRecord) {
              const size = lane.biggest
              gameSfx.fishCatch(size >= 4 ? 5 : size >= 3 ? 2 : 1)
              joyConImu.pulseRumble(id, 'strong', 130)
              onFishCatch(id, 'record')
            } else {
              gameSfx.fishCatchSmall()
              joyConImu.pulseRumble(id, 'soft', 75)
              onFishCatch(id, 'normal')
            }
          }

          if (reel[id].reeling && reel[id].pull > 0.15) {
            gameSfx.fishReelTick()
          }
        }
        gameSfx.setMotor(maxThrottle)

        if (fishFinished(next)) {
          finishedRef.current = true
          gameSfx.setMotor(0)
          onFinish({
            [PlayerId.LEFT]: fishBiggest(next, PlayerId.LEFT),
            [PlayerId.RIGHT]: fishBiggest(next, PlayerId.RIGHT),
          })
          return
        }
        break
      }

      case GameId.PET: {
        const prev = rt.pet
        const next = tickPet(
          prev,
          dtMs,
          f.move,
          rand,
          () => (rand() < 0.5 ? PlayerId.LEFT : PlayerId.RIGHT),
          f.aEdges,
        )
        rt.pet = next

        for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
          const prevLane = prev.lanes[id]
          const lane = next.lanes[id]
          if (lane.pops > prevLane.pops) {
            gameSfx.petFeed()
            gameSfx.petHappy()
            joyConImu.pulseRumble(id, 'strong', 105)
          } else if (lane.happiness > prevLane.happiness + 0.02) {
            gameSfx.petFeed()
            joyConImu.pulseRumble(id, 'soft', 45)
            if (lane.happiness >= 0.75) gameSfx.petHappy()
          }
        }

        if (petFinished(next)) {
          finishedRef.current = true
          onFinish({
            [PlayerId.LEFT]: next.lanes[PlayerId.LEFT].pops,
            [PlayerId.RIGHT]: next.lanes[PlayerId.RIGHT].pops,
          })
          return
        }
        break
      }
    }

    const nextHud = buildHudSnapshot(rt)
    if (!hudSnapshotsEqual(lastHudRef.current, nextHud)) {
      lastHudRef.current = nextHud
      onHudChange(nextHud)
    }
  }, -1)

  return null
}
