import { PlayerId } from '../player'
import { joyConImu } from './joyconImu'
import { emptyStick, type StickIntent } from './stick'

/** Stick shoved forward this far (after deadzone) counts as a cast swing. */
export const FISH_CAST_STICK = 0.52
/** Minimum upward jerk on stick Y between frames (gamepad forward = +y). */
export const FISH_CAST_JERK = 0.28

export type FishCastSwingResult = { cast: Set<PlayerId>; power: Record<PlayerId, number> }

export class FishCastSwing {
  private prevY = new Map<PlayerId, number>()

  reset() {
    this.prevY.clear()
  }

  /** Detect one-shot forward stick flick while in aim phase. */
  frame(move: Map<PlayerId, StickIntent>, aiming: Record<PlayerId, boolean>): FishCastSwingResult {
    const cast = new Set<PlayerId>()
    const power = { [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 }
    for (const player of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      if (!aiming[player]) {
        this.prevY.set(player, 0)
        continue
      }
      const stick = move.get(player) ?? emptyStick()
      const prev = this.prevY.get(player) ?? 0
      const jerk = Math.abs(stick.y - prev)
      this.prevY.set(player, stick.y)
      if (Math.abs(stick.y) >= FISH_CAST_STICK && jerk >= FISH_CAST_JERK) {
        cast.add(player)
        power[player] = Math.min(1, Math.abs(stick.y))
      }
    }

    const gyro = joyConImu.pollCast(aiming)
    for (const player of gyro.cast) {
      cast.add(player)
      power[player] = Math.max(power[player], gyro.power[player])
    }

    return { cast, power }
  }
}