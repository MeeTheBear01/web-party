import { PlayerId } from '../player'
import type { StickIntent } from '../input/stick'

export const FishRules = {
  DURATION_MS: 60_000,
  /** Delay after bite spawns before the strike (lift-rod) window opens. */
  BITE_READY_MS: 650,
  /** Total bite lifetime; strike window is [BITE_READY_MS, WINDOW_MS]. */
  WINDOW_MS: 1_900,
  GAP_MS: 1_300,
  GAP_JITTER_MS: 550,
  FIRST_BITE_MS: 1_000,
  SPEED_PER_MS: 0.00068,
  /** Play box in world units (initial spawn area; boats can sail freely beyond). */
  PLAY_WX: 6,
  PLAY_WZ: 4.2,
  /** Random bite offset from boat in normalized coords (~2.1–2.7 world units; clears stern). */
  BITE_DIST_MIN: 0.21,
  BITE_DIST_MAX: 0.27,
  /** Bite angle spread aft of boat (degrees, full arc; stays inside close split-screen view). */
  BITE_AFT_ARC_DEG: 52,
  /** Stick magnitude must stay below this to "park" and start fishing with A / wrist flick. */
  PARK_SPEED: 0.34,
  STICK_DEADZONE: 0.18,
  /** Yaw rate from stick X (radians per ms at full deflection). */
  STEER_PER_MS: 0.004,
  WALK_TO_STERN_MS: 550,
  /** Duration to hold up caught fish & show weight before returning to aim. */
  CELEBRATE_MS: 8_000,
  /** Fight / Reeling timing-bar tuning (2 good pulls in the green range catch the fish). */
  FIGHT_START_PROGRESS: 0.25,
  FIGHT_GOOD_PULL_GAIN: 0.42,
  FIGHT_BAD_PULL_TENSION: 0.34,
  FIGHT_BEAT_HALF_WINDOW_MS: 250,
  FIGHT_BEAT_BONUS: 0.42,
} as const

export type FishCastPhase = 'walk' | 'aim' | 'fishing' | 'fight' | 'celebrate'
export type FishPullPattern = 'burst' | 'dart' | 'rhythm'

export const FishKind = {
  TINY: 0.8,
  COMMON: 1,
  CLOWN: 1.5,
  SILVER: 2,
  KOI: 2.5,
  TREASURE: 3,
  RAINBOW: 5,
  SHARK: 6,
} as const

export type FishKind = (typeof FishKind)[keyof typeof FishKind]

export function rollFishKind(roll: number): FishKind {
  if (roll < 16) return FishKind.TINY
  if (roll < 42) return FishKind.COMMON
  if (roll < 60) return FishKind.CLOWN
  if (roll < 74) return FishKind.SILVER
  if (roll < 84) return FishKind.KOI
  if (roll < 91) return FishKind.TREASURE
  if (roll < 96) return FishKind.RAINBOW
  return FishKind.SHARK
}

/** Visual mesh scale — used for “biggest fish” comparison (see FishActor). */
/** Visual mesh scale — used for “biggest fish” comparison (see FishActor). */
export function fishMeshScale(kind: FishKind): number {
  switch (kind) {
    case FishKind.TINY:
      return 1.4
    case FishKind.COMMON:
      return 2.1
    case FishKind.CLOWN:
      return 2.5
    case FishKind.SILVER:
      return 3.2
    case FishKind.KOI:
      return 3.7
    case FishKind.TREASURE:
      return 4.0
    case FishKind.RAINBOW:
      return 4.6
    case FishKind.SHARK:
      return 5.4
    default:
      return 2.1
  }
}

/** Weight in kg for the caught fish (scaled by species + small random variation). */
export function fishWeightKg(kind: FishKind, randInt?: (max: number) => number): number {
  const base = fishMeshScale(kind)
  const jitter = randInt ? (randInt(11) - 5) * 0.08 : 0
  return Math.max(0.3, Math.round((base * 1.15 + jitter) * 10) / 10)
}

export type FishBite = { kind: FishKind; openedAtMs: number; ox: number; oy: number }

export type FishFight = {
  kind: FishKind
  pattern: FishPullPattern
  ox: number
  oy: number
  /** 0..1 catch progress; reaches 1 to land the fish. */
  progress: number
  /** 0..1 line tension; reaches 1 -> line snaps and fish escapes. */
  tension: number
  /** 0..1 player's sweeping white scroll cursor position. */
  barPos: number
  /** Current sweep velocity of the white scroll cursor (units/ms). */
  barVel?: number
  /** 0..1 target green zone center. */
  zoneCenter: number
  /** Width of the green target zone (0..1). */
  zoneWidth: number
  /** Current velocity of the target zone. */
  zoneVel: number
  /** True when the fish is thrashing/pulling hard (player should ease off!). */
  pulling: boolean
  /** Timestamp when pulling state next toggles randomly. */
  nextPullSwitchMs: number
  /** Timestamp when target zone next darts to a new random speed/pos. */
  nextDartAtMs: number
  /** Timestamp of the next golden rhythm beat window. */
  nextBeatAtMs: number
  /** Timestamp of most recent critical rhythm hit (for UI/FX). */
  lastBeatHitMs?: number
}

export type FishBiteTiming = {
  /** 0..1 progress across the approach phase (1 when strike window opens). */
  approachProgress: number
  /** 0..1 remaining time fraction inside the strike window (1 -> 0). */
  strikeRemaining: number
  /** True when lifting the rod right now will catch the fish. */
  inStrikeWindow: boolean
}

export function fishBiteTiming(bite: FishBite, elapsedMs: number): FishBiteTiming {
  const age = Math.max(0, elapsedMs - bite.openedAtMs)
  const ready = FishRules.BITE_READY_MS
  const total = FishRules.WINDOW_MS
  const approachProgress = Math.min(1, age / ready)
  const inStrikeWindow = age >= ready && age <= total
  const strikeLen = Math.max(1, total - ready)
  const strikeRemaining = age < ready ? 1 : Math.max(0, 1 - (age - ready) / strikeLen)
  return { approachProgress, strikeRemaining, inStrikeWindow }
}

export type FishCaught = { kind: FishKind; weightKg: number; untilMs: number }

export type FishLane = {
  x: number
  y: number
  heading: number
  score: number
  biggest: number
  /** True after the player parks and presses A to approach the stern. */
  casting: boolean
  castPhase: FishCastPhase
  /** 0 = mid deck, 1 = stern (for kid + camera blend). */
  deckT: number
  /** Buffered cast press while walking to the stern. */
  queuedCast?: boolean
  /** Line is in the water — bites can spawn after a forward cast swing. */
  lineOut: boolean
  bite: FishBite | null
  fight: FishFight | null
  caught: FishCaught | null
  nextBiteAtMs: number
  /** Consecutive catch streak (gives bonus score). */
  combo: number
  /** Timestamp (elapsedMs) of the most recent wrong-timing pull, missed bite, or line snap. */
  lastMissAtMs?: number
}
export type FishState = { lanes: Record<PlayerId, FishLane>; elapsedMs: number }

const emptyStick: StickIntent = { x: 0, y: 0 }

export function lerpAngleRad(from: number, to: number, alpha: number): number {
  let delta = to - from
  while (delta > Math.PI) delta -= 2 * Math.PI
  while (delta < -Math.PI) delta += 2 * Math.PI
  return from + delta * Math.min(1, Math.max(0, alpha))
}

/** Stick Y = throttle along boat heading, stick X = steer. */
export function boatThrottleSteer(stick: StickIntent): { throttle: number; steer: number } {
  let { x, y } = stick
  const mag = Math.hypot(x, y)
  const dead = FishRules.STICK_DEADZONE
  if (mag < dead) return { throttle: 0, steer: 0 }
  const scale = (mag - dead) / (1 - dead)
  x = (x / mag) * scale
  y = (y / mag) * scale
  // Match Joy-Con / D-pad feel: stick up (y+) = reverse on raw axes, so throttle is -y.
  return { throttle: -y, steer: -x }
}

function rollBiteOffset(
  randInt: (max: number) => number,
  heading: number,
): { ox: number; oy: number } {
  const arc = FishRules.BITE_AFT_ARC_DEG
  const delta = (randInt(arc + 1) - arc / 2) * (Math.PI / 180)
  const angle = heading + Math.PI + delta
  const t = randInt(1000) / 1000
  const dist = FishRules.BITE_DIST_MIN + t * (FishRules.BITE_DIST_MAX - FishRules.BITE_DIST_MIN)
  return { ox: Math.sin(angle) * dist, oy: Math.cos(angle) * dist }
}

/** Normalized map position where the active bite or hooked fight appears (boat + offset). */
export function biteNorm(lane: FishLane): { x: number; y: number } {
  const src = lane.bite ?? lane.fight
  if (!src) return { x: lane.x, y: lane.y }
  return {
    x: lane.x + src.ox,
    y: lane.y + src.oy,
  }
}

export function initialFishState(): FishState {
  return {
    lanes: {
      [PlayerId.LEFT]: {
        x: 0.38,
        y: 0.5,
        heading: Math.PI / 2,
        score: 0,
        biggest: 0,
        casting: false,
        castPhase: 'walk',
        deckT: 0,
        lineOut: false,
        bite: null,
        fight: null,
        caught: null,
        nextBiteAtMs: Number.POSITIVE_INFINITY,
        combo: 0,
      },
      [PlayerId.RIGHT]: {
        x: 0.62,
        y: 0.5,
        heading: -Math.PI / 2,
        score: 0,
        biggest: 0,
        casting: false,
        castPhase: 'walk',
        deckT: 0,
        lineOut: false,
        bite: null,
        fight: null,
        caught: null,
        nextBiteAtMs: Number.POSITIVE_INFINITY,
        combo: 0,
      },
    },
    elapsedMs: 0,
  }
}

function leaveFishingSpot(lane: FishLane): FishLane {
  return {
    ...lane,
    casting: false,
    castPhase: 'walk',
    deckT: 0,
    queuedCast: false,
    lineOut: false,
    bite: null,
    fight: null,
    caught: null,
    nextBiteAtMs: Number.POSITIVE_INFINITY,
  }
}

/** Return the player to the stern aim stance so they must cast the rod again. */
function resetToAim(lane: FishLane): FishLane {
  return {
    ...lane,
    castPhase: 'aim',
    lineOut: false,
    bite: null,
    fight: null,
    caught: null,
    nextBiteAtMs: Number.POSITIVE_INFINITY,
  }
}

function rollPullPattern(kind: FishKind, randInt: (max: number) => number): FishPullPattern {
  const r = randInt(3)
  if (kind === FishKind.RAINBOW) return r === 0 ? 'burst' : 'rhythm'
  return r === 0 ? 'burst' : r === 1 ? 'dart' : 'rhythm'
}

function startFishFight(
  bite: FishBite,
  elapsed: number,
  randInt: (max: number) => number,
): FishFight {
  const pattern = rollPullPattern(bite.kind, randInt)
  const zoneWidth =
    bite.kind >= FishKind.RAINBOW
      ? 0.28
      : bite.kind >= FishKind.SILVER
        ? 0.34
        : 0.4
  const zoneCenter = 0.36 + (randInt(29) / 100)
  const barSpeed =
    bite.kind >= FishKind.RAINBOW
      ? 0.00088
      : bite.kind >= FishKind.SILVER
        ? 0.00078
        : 0.00068
  return {
    kind: bite.kind,
    pattern,
    ox: bite.ox,
    oy: bite.oy,
    progress: FishRules.FIGHT_START_PROGRESS,
    tension: 0.08,
    barPos: 0.05,
    barVel: barSpeed,
    zoneCenter,
    zoneWidth,
    zoneVel: 0,
    pulling: false,
    nextPullSwitchMs: elapsed,
    nextDartAtMs: elapsed,
    nextBeatAtMs: elapsed,
  }
}

/** True when the sweeping white scroll is inside the green target range. */
export function fishBeatWindowActive(fight: FishFight, _elapsedMs: number): boolean {
  return Math.abs(fight.barPos - fight.zoneCenter) <= fight.zoneWidth * 0.5
}

/** B button exits fishing back to boat driving (never cancel mid-cast/aim from gyro tilt). */
function wantsLeaveFishing(bEdge: boolean): boolean {
  return bEdge
}

export function tickFish(
  state: FishState,
  dtMs: number,
  move: Map<PlayerId, StickIntent>,
  grab: Set<PlayerId>,
  aEdges: Set<PlayerId>,
  bEdges: Set<PlayerId>,
  castSwing: Set<PlayerId>,
  randInt: (max: number) => number,
): FishState {
  const elapsed = state.elapsedMs + dtMs
  const lanes = { ...state.lanes }
  for (const player of [PlayerId.LEFT, PlayerId.RIGHT]) {
    const prev = lanes[player]
    let lane: FishLane = { ...prev }

    if (!lane.casting) {
      const { throttle, steer } = boatThrottleSteer(move.get(player) ?? emptyStick)
      const heading = prev.heading + steer * FishRules.STEER_PER_MS * dtMs
      const step = throttle * FishRules.SPEED_PER_MS * dtMs
      const x = prev.x + Math.sin(heading) * step
      const y = prev.y + Math.cos(heading) * step
      const speed = Math.hypot(throttle, steer)
      lane = { ...prev, x, y, heading }
      if (aEdges.has(player) && speed <= FishRules.PARK_SPEED) {
        lane = {
          ...lane,
          casting: true,
          castPhase: 'walk',
          deckT: 0,
          queuedCast: false,
          lineOut: false,
          bite: null,
          nextBiteAtMs: Number.POSITIVE_INFINITY,
        }
      }
      lanes[player] = lane
      continue
    }

    if (wantsLeaveFishing(bEdges.has(player))) {
      lanes[player] = leaveFishingSpot(lane)
      continue
    }

    if (lane.castPhase === 'walk') {
      const deckT = Math.min(1, lane.deckT + dtMs / FishRules.WALK_TO_STERN_MS)
      const queuedCast = Boolean(lane.queuedCast || aEdges.has(player) || castSwing.has(player))
      if (deckT >= 1 && queuedCast) {
        lane = {
          ...lane,
          deckT: 1,
          queuedCast: false,
          castPhase: 'fishing',
          lineOut: true,
          nextBiteAtMs: elapsed + FishRules.FIRST_BITE_MS,
        }
      } else {
        lane = {
          ...lane,
          deckT,
          queuedCast,
          castPhase: deckT >= 1 ? 'aim' : 'walk',
        }
      }
      lanes[player] = lane
      continue
    }

    if (lane.castPhase === 'celebrate') {
      if (!lane.caught || elapsed >= lane.caught.untilMs) {
        lanes[player] = resetToAim(lane)
      } else {
        lanes[player] = lane
      }
      continue
    }

    if (lane.castPhase === 'aim' && (castSwing.has(player) || aEdges.has(player))) {
      lane = {
        ...lane,
        castPhase: 'fishing',
        lineOut: true,
        nextBiteAtMs: elapsed + FishRules.FIRST_BITE_MS,
      }
    }

    if (lane.castPhase === 'fight' && lane.fight) {
      const f = { ...lane.fight }
      const pullAction = aEdges.has(player) || grab.has(player)

      // Clear brief wrong-pull shake after 260ms
      if (f.pulling && elapsed >= f.nextPullSwitchMs) {
        f.pulling = false
      }

      // Sweep white scroll cursor smoothly back and forth (ping-pong 0 <-> 1)
      let barVel = f.barVel ?? 0.00072
      let barPos = f.barPos + barVel * dtMs
      if (barPos >= 1) {
        barPos = 2 - barPos
        barVel = -Math.abs(barVel)
      } else if (barPos <= 0) {
        barPos = -barPos
        barVel = Math.abs(barVel)
      }
      f.barPos = Math.min(1, Math.max(0, barPos))
      f.barVel = barVel

      const inZone = Math.abs(f.barPos - f.zoneCenter) <= f.zoneWidth * 0.5

      if (pullAction) {
        if (inZone) {
          // Good pull inside the green range!
          f.progress = Math.min(1, f.progress + FishRules.FIGHT_GOOD_PULL_GAIN)
          f.tension = Math.max(0, f.tension - 0.16)
          f.pulling = false
          f.lastBeatHitMs = elapsed
        } else {
          // Pulled outside the green range — adds tension and brief red shake.
          f.tension = Math.min(1, f.tension + FishRules.FIGHT_BAD_PULL_TENSION)
          f.pulling = true
          f.nextPullSwitchMs = elapsed + 260
        }
      } else {
        f.tension = Math.max(0, f.tension - 0.00014 * dtMs)
      }

      if (f.progress >= 1) {
        const weightKg = fishWeightKg(f.kind, randInt)
        const basePts = f.kind === FishKind.TREASURE ? 2 : 1
        const nextCombo = lane.combo + 1
        const comboBonus = nextCombo >= 3 ? 1 : 0
        lane = {
          ...lane,
          score: lane.score + basePts + comboBonus,
          biggest: Math.max(lane.biggest, weightKg),
          combo: nextCombo,
          castPhase: 'celebrate',
          lineOut: false,
          fight: null,
          bite: null,
          caught: { kind: f.kind, weightKg, untilMs: elapsed + FishRules.CELEBRATE_MS },
          nextBiteAtMs: Number.POSITIVE_INFINITY,
        }
      } else if (f.tension >= 1) {
        // Line snapped!
        lane = resetToAim({
          ...lane,
          combo: 0,
          lastMissAtMs: elapsed,
        })
      } else {
        lane = { ...lane, fight: f }
      }
      lanes[player] = lane
      continue
    }

    if (lane.bite && elapsed > lane.bite.openedAtMs + FishRules.WINDOW_MS) {
      lane = resetToAim({ ...lane, combo: 0, lastMissAtMs: elapsed })
    } else if (grab.has(player) && lane.bite) {
      const { inStrikeWindow } = fishBiteTiming(lane.bite, elapsed)
      if (inStrikeWindow) {
        lane = {
          ...lane,
          castPhase: 'fight',
          fight: startFishFight(lane.bite, elapsed, randInt),
          bite: null,
        }
      } else {
        // Pulled too early before the strike window opened — scares the fish away.
        lane = resetToAim({
          ...lane,
          combo: 0,
          lastMissAtMs: elapsed,
        })
      }
    } else if (lane.lineOut && lane.castPhase === 'fishing' && !lane.bite) {
      if (grab.has(player)) {
        // Pulled when no fish was biting — must re-cast.
        lane = resetToAim({
          ...lane,
          combo: 0,
          lastMissAtMs: elapsed,
        })
      } else if (elapsed >= lane.nextBiteAtMs) {
        const { ox, oy } = rollBiteOffset(randInt, lane.heading)
        lane = {
          ...lane,
          bite: { kind: rollFishKind(randInt(100)), openedAtMs: elapsed, ox, oy },
        }
      }
    }
    lanes[player] = lane
  }
  return { lanes, elapsedMs: elapsed }
}

export function fishFinished(state: FishState) {
  return state.elapsedMs >= FishRules.DURATION_MS
}

export function fishBiggest(state: FishState, player: PlayerId) {
  return state.lanes[player].biggest
}