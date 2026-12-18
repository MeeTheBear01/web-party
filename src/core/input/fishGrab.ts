import { PlayerId } from '../player'
import { joyConImu } from './joyconImu'
import { emptyStick, type StickIntent } from './stick'

/** Strong upward stick past deadzone (gamepad +y, keyboard W/I is -y). */
export const FISH_REEL_PULL = 0.35
/** Upward jerk on unified pull axis triggers a grab edge. */
const FISH_REEL_JERK = 0.45

/** 0..1 how far the stick is lifted into the reel zone. */
export function fishReelPull(stick: StickIntent | undefined): number {
  const s = stick ?? emptyStick()
  if (s.y >= FISH_REEL_PULL) return Math.min(1, s.y)
  if (s.y <= -FISH_REEL_PULL) return Math.min(1, -s.y)
  return 0
}

export function fishReelInZone(stick: StickIntent | undefined): boolean {
  return fishReelPull(stick) > 0
}

export type FishReelVisual = { pull: number; reeling: boolean }

export class FishReelTracker {
  private wasInZone = new Map<PlayerId, boolean>()
  private prevPull = new Map<PlayerId, number>()

  reset() {
    this.wasInZone.clear()
    this.prevPull.clear()
  }

  /**
   * Maps reel pull + A button into grab edges for tickFish, plus per-frame visuals.
   */
  frame(
    move: Map<PlayerId, StickIntent>,
    aEdges: Set<PlayerId>,
    casting?: Record<PlayerId, boolean>,
    hooking?: Record<PlayerId, boolean>,
  ): { grab: Set<PlayerId>; reel: Record<PlayerId, FishReelVisual> } {
    const grab = new Set<PlayerId>()
    const reel = {
      [PlayerId.LEFT]: { pull: 0, reeling: false },
      [PlayerId.RIGHT]: { pull: 0, reeling: false },
    }

    const canHookMap = {
      [PlayerId.LEFT]: hooking?.[PlayerId.LEFT] ?? casting?.[PlayerId.LEFT] ?? true,
      [PlayerId.RIGHT]: hooking?.[PlayerId.RIGHT] ?? casting?.[PlayerId.RIGHT] ?? true,
    }
    const gyroReel = joyConImu.pollReelYank(canHookMap)

    for (const player of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      const stick = move.get(player)
      const stickPull = fishReelPull(stick)
      const gyroPull = gyroReel.pull[player]
      const pull = Math.max(stickPull, gyroPull)
      const inZone = stickPull > 0
      const was = this.wasInZone.get(player) ?? false
      const prev = this.prevPull.get(player) ?? 0
      const jerk = stickPull - prev
      const reelEdge = (inZone && !was) || jerk >= FISH_REEL_JERK || gyroReel.yank.has(player)
      const canHook = canHookMap[player]

      if ((canHook && aEdges.has(player)) || (canHook && reelEdge)) grab.add(player)

      reel[player] = {
        pull,
        reeling: canHook && (inZone || gyroPull > 0 || aEdges.has(player)),
      }

      this.wasInZone.set(player, inZone)
      this.prevPull.set(player, stickPull)
    }

    return { grab, reel }
  }
}

/** One-shot grab set from move + A edges (no internal state). */
export function buildFishGrab(
  move: Map<PlayerId, StickIntent>,
  aEdges: Set<PlayerId>,
  wasInZone: Map<PlayerId, boolean>,
  prevPull: Map<PlayerId, number>,
): Set<PlayerId> {
  const grab = new Set<PlayerId>()
  for (const player of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
    const stick = move.get(player)
    const pull = fishReelPull(stick)
    const inZone = pull > 0
    const was = wasInZone.get(player) ?? false
    const prev = prevPull.get(player) ?? 0
    const jerk = pull - prev
    const reelEdge = (inZone && !was) || jerk >= FISH_REEL_JERK
    if (aEdges.has(player) || reelEdge) grab.add(player)
    wasInZone.set(player, inZone)
    prevPull.set(player, pull)
  }
  return grab
}