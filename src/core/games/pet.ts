import { PlayerId } from '../player'
import type { StickIntent } from '../input/stick'

export const PetRules = {
  DURATION_MS: 40_000,
  SPEED_PER_MS: 0.00054,
  DASH_MULT: 1.95,
  DASH_DURATION_MS: 185,
  DASH_COOLDOWN_MS: 450,
  TREAT_SPEED_PER_MS: 0.0003,
  SPAWN_EVERY_MS: 680,
  COLLECT_RADIUS: 0.12,
  FEED_AMOUNT: 0.25,
  GOLD_FEED_AMOUNT: 0.5,
} as const

export type Treat = { id: number; x: number; y: number; lane: PlayerId; gold?: boolean }
export type PetLane = {
  happiness: number
  pops: number
  x: number
  y: number
  facingX: number
  facingY: number
  dashMs: number
  dashCooldownMs: number
}
export type PetState = {
  lanes: Record<PlayerId, PetLane>
  treats: Treat[]
  elapsedMs: number
  sinceSpawnMs: number
  nextId: number
}

export function initialPetState(): PetState {
  return {
    lanes: {
      [PlayerId.LEFT]: {
        happiness: 0,
        pops: 0,
        x: 0.25,
        y: 0.5,
        facingX: -1,
        facingY: 0,
        dashMs: 0,
        dashCooldownMs: 0,
      },
      [PlayerId.RIGHT]: {
        happiness: 0,
        pops: 0,
        x: 0.75,
        y: 0.5,
        facingX: 1,
        facingY: 0,
        dashMs: 0,
        dashCooldownMs: 0,
      },
    },
    treats: [],
    elapsedMs: 0,
    sinceSpawnMs: 0,
    nextId: 1,
  }
}

function normalizeStick(stick: StickIntent): StickIntent {
  const mag = Math.hypot(stick.x, stick.y)
  if (mag <= 1 || mag < 1e-6) return stick
  return { x: stick.x / mag, y: stick.y / mag }
}

const emptyEdges = new Set<PlayerId>()

export function tickPet(
  state: PetState,
  dtMs: number,
  move: Map<PlayerId, StickIntent>,
  rand: () => number,
  randLane: () => PlayerId,
  aEdges: Set<PlayerId> = emptyEdges,
): PetState {
  const elapsed = state.elapsedMs + dtMs
  const lanes = { ...state.lanes }
  for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
    const stick = normalizeStick(move.get(id) ?? { x: 0, y: 0 })
    const lane = lanes[id]
    const mag = Math.hypot(stick.x, stick.y)
    const facingX = mag > 0.15 ? stick.x / mag : lane.facingX
    const facingY = mag > 0.15 ? stick.y / mag : lane.facingY

    let dashMs = Math.max(0, lane.dashMs - dtMs)
    let dashCooldownMs = Math.max(0, lane.dashCooldownMs - dtMs)
    if (aEdges.has(id) && dashCooldownMs <= 0) {
      dashMs = PetRules.DASH_DURATION_MS
      dashCooldownMs = PetRules.DASH_COOLDOWN_MS
    }

    const dashing = dashMs > 0
    const vx = dashing && mag <= 0.15 ? facingX : stick.x
    const vy = dashing && mag <= 0.15 ? facingY : stick.y
    const mult = dashing ? PetRules.DASH_MULT : 1

    lanes[id] = {
      ...lane,
      x: Math.min(0.95, Math.max(0.05, lane.x + vx * PetRules.SPEED_PER_MS * mult * dtMs)),
      y: Math.min(0.95, Math.max(0.05, lane.y + vy * PetRules.SPEED_PER_MS * mult * dtMs)),
      facingX,
      facingY,
      dashMs,
      dashCooldownMs,
    }
  }

  let treats = state.treats
    .map((t) => ({
      ...t,
      x: t.x + (t.lane === PlayerId.LEFT ? 1 : -1) * PetRules.TREAT_SPEED_PER_MS * dtMs,
    }))
    .filter((t) => t.x >= 0 && t.x <= 1)

  const eaten = new Set<number>()
  for (const treat of treats) {
    const lane = lanes[treat.lane]
    const dx = lane.x - treat.x
    const dy = lane.y - treat.y
    if (Math.hypot(dx, dy) > PetRules.COLLECT_RADIUS) continue
    eaten.add(treat.id)
    const gain = treat.gold ? PetRules.GOLD_FEED_AMOUNT : PetRules.FEED_AMOUNT
    const filled = lane.happiness + gain
    if (filled >= 1) {
      lanes[treat.lane] = { ...lane, happiness: filled - 1, pops: lane.pops + 1 }
    } else {
      lanes[treat.lane] = { ...lane, happiness: filled }
    }
  }
  treats = treats.filter((t) => !eaten.has(t.id))

  let since = state.sinceSpawnMs + dtMs
  let nextId = state.nextId
  if (since >= PetRules.SPAWN_EVERY_MS) {
    const leftCount = treats.filter((t) => t.lane === PlayerId.LEFT).length
    const rightCount = treats.length - leftCount
    const lane =
      leftCount - rightCount >= 2
        ? PlayerId.RIGHT
        : rightCount - leftCount >= 2
          ? PlayerId.LEFT
          : randLane()
    const gold = nextId % 5 === 0
    treats.push({
      id: nextId,
      x: lane === PlayerId.LEFT ? 0.02 : 0.98,
      y: 0.18 + rand() * 0.64,
      lane,
      gold,
    })
    nextId += 1
    since = 0
  }

  return {
    lanes,
    treats,
    elapsedMs: elapsed,
    sinceSpawnMs: since,
    nextId,
  }
}

export function petFinished(state: PetState) {
  return state.elapsedMs >= PetRules.DURATION_MS
}
