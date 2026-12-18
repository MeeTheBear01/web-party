import { PlayerId } from '../player'
import type { StickIntent } from '../input/stick'
import {
  EGG_BOOST_PADS,
  EGG_BUSHES,
  EGG_HALF_D,
  EGG_HALF_W,
  EGG_NEST_SPOTS,
  insideEggObstacle,
  resolveEggObstacles,
} from './eggMap'

export const EggRules = {
  DURATION_MS: 60_000,
  RUSH_AT_MS: 45_000,
  PICKUP_RADIUS: 1.05,
  AUTO_PICKUP_RADIUS: 0.72,
  SPEED_PER_MS: 0.0038,
  DASH_MULT: 1.45,
  DASH_DURATION_MS: 190,
  DASH_COOLDOWN_MS: 460,
  GRAB_BUFFER_MS: 185,
  MAX_EGGS: 12,
  RUSH_MAX_EGGS: 18,
  SPAWN_EVERY_MS: 780,
  RUSH_SPAWN_EVERY_MS: 460,
  GOLD_EVERY_MS: 9_500,
  SPECIAL_EVERY_MS: 7_500,
  COMBO_WINDOW_MS: 3_200,
  STEAL_RADIUS: 0.88,
  STEAL_STUN_MS: 850,
  STEAL_INVULN_MS: 2_200,
  STEAL_MAX_DROP: 2,
  RAINBOW_DURATION_MS: 4_500,
  RAINBOW_SPEED_MULT: 1.28,
  MAGNET_RADIUS: 2.15,
  BOMB_STUN_MS: 1_100,
  BOMB_LIFETIME_MS: 9_500,
  BOOST_PAD_MS: 1_350,
  BOOST_PAD_MULT: 1.4,
  NEST_INTERVAL_MS: 15_000,
  NEST_DURATION_MS: 9_500,
  CHICK_FLEE_RADIUS: 3.2,
  CHICK_SPEED_PER_MS: 0.0028,
  /** Hearts: lose one per steal/bomb hit; at zero you get knocked out briefly and refill. */
  START_HEARTS: 3,
  KO_STUN_MS: 2_000,
  KO_EXTRA_DROP: 1,
  /** Item inventory (star / shield / bomb / boost). */
  START_ITEM_COUNT: 2,
  MAX_ITEM_COUNT: 5,
  ITEM_COOLDOWN_MS: 350,
  STAR_DURATION_MS: 6_000,
  SHIELD_DURATION_MS: 5_000,
  ITEM_BOOST_MS: 2_600,
  ITEM_BOMB_DISTANCE: 1.15,
} as const

export type EggKind = 'normal' | 'gold' | 'chick' | 'rainbow' | 'bomb' | 'star' | 'shield'

/** Usable items shown in the bottom-right tray, in slot order. */
export const EGG_ITEMS = ['star', 'shield', 'bomb', 'boost'] as const
export type EggItem = (typeof EGG_ITEMS)[number]
/** `'selected'` uses the player's currently selected slot (B button). */
export type EggItemRequest = EggItem | 'selected'

export type Egg = {
  id: number
  x: number
  y: number
  kind: EggKind
  points: number
  vx: number
  vy: number
  ageMs: number
  lockMs: number
  dropped?: boolean
  /** Bombs placed with the bomb item never hurt the player who placed them. */
  owner?: PlayerId
}

export type EggPlayer = {
  x: number
  y: number
  score: number
  facingX: number
  facingY: number
  grabWindowMs: number
  dashMs: number
  dashCooldownMs: number
  combo: number
  comboMs: number
  stunMs: number
  invulnMs: number
  magnetMs: number
  boostPadMs: number
  knockVx: number
  knockVy: number
  hearts: number
  /** Star item: pickups score double while > 0. */
  starMs: number
  /** Shield item: blocks steals and bombs while > 0. */
  shieldMs: number
  itemCooldownMs: number
  items: Record<EggItem, number>
  /** Index into EGG_ITEMS used by the B button. */
  selectedItem: number
}

export type EggEvent =
  | { type: 'pickup'; player: PlayerId; kind: EggKind; delta: number; combo: number; x: number; y: number }
  | { type: 'steal'; thief: PlayerId; victim: PlayerId; dropped: number; x: number; y: number }
  | { type: 'bomb'; player: PlayerId; dropped: number; x: number; y: number }
  | { type: 'powerup'; player: PlayerId; x: number; y: number }
  | { type: 'boost'; player: PlayerId; x: number; y: number }
  | { type: 'nestOpen'; spotIndex: number; x: number; y: number }
  | { type: 'item'; player: PlayerId; item: EggItem; x: number; y: number }
  | { type: 'itemGain'; player: PlayerId; item: EggItem; x: number; y: number }
  | { type: 'blocked'; player: PlayerId; x: number; y: number }
  | { type: 'heartLost'; player: PlayerId; hearts: number; x: number; y: number }
  | { type: 'ko'; player: PlayerId; x: number; y: number }

export type EggState = {
  players: Record<PlayerId, EggPlayer>
  eggs: Egg[]
  elapsedMs: number
  sinceSpawnMs: number
  nextEggId: number
  nextGoldAtMs: number
  nextSpecialAtMs: number
  nextNestAtMs: number
  activeNest: { spotIndex: number; remainingMs: number } | null
  events: EggEvent[]
}

function makePlayer(x: number, y: number): EggPlayer {
  return {
    x,
    y,
    score: 0,
    facingX: 0,
    facingY: -1,
    grabWindowMs: 0,
    dashMs: 0,
    dashCooldownMs: 0,
    combo: 0,
    comboMs: 0,
    stunMs: 0,
    invulnMs: 0,
    magnetMs: 0,
    boostPadMs: 0,
    knockVx: 0,
    knockVy: 0,
    hearts: EggRules.START_HEARTS,
    starMs: 0,
    shieldMs: 0,
    itemCooldownMs: 0,
    items: {
      star: EggRules.START_ITEM_COUNT,
      shield: EggRules.START_ITEM_COUNT,
      bomb: EggRules.START_ITEM_COUNT,
      boost: EggRules.START_ITEM_COUNT,
    },
    selectedItem: 0,
  }
}

export function initialEggState(): EggState {
  return {
    players: {
      [PlayerId.LEFT]: makePlayer(-5.8, 3.4),
      [PlayerId.RIGHT]: makePlayer(5.8, 3.4),
    },
    eggs: [],
    elapsedMs: 0,
    sinceSpawnMs: 0,
    nextEggId: 1,
    nextGoldAtMs: EggRules.GOLD_EVERY_MS,
    nextSpecialAtMs: EggRules.SPECIAL_EVERY_MS,
    nextNestAtMs: 12_000,
    activeNest: null,
    events: [],
  }
}

function dist(px: number, py: number, ex: number, ey: number) {
  return Math.hypot(px - ex, py - ey)
}

function normalizeStick(stick: StickIntent): StickIntent {
  const mag = Math.hypot(stick.x, stick.y)
  if (mag <= 1 || mag < 1e-6) return stick
  return { x: stick.x / mag, y: stick.y / mag }
}

function pickSpawnPos(
  eggs: Egg[],
  players: Record<PlayerId, EggPlayer>,
  rand: () => number,
  nearSpot?: { x: number; z: number; radius: number },
): { x: number; y: number } {
  const marginX = EGG_HALF_W - 0.9
  const marginZ = EGG_HALF_D - 0.9
  let best = { x: (rand() * 2 - 1) * marginX, y: (rand() * 2 - 1) * marginZ }
  let bestClear = -1

  for (let i = 0; i < 12; i++) {
    let cx: number
    let cy: number
    if (nearSpot) {
      const ang = rand() * Math.PI * 2
      const r = 0.5 + rand() * (nearSpot.radius - 0.5)
      cx = nearSpot.x + Math.cos(ang) * r
      cy = nearSpot.z + Math.sin(ang) * r
    } else if (i === 0 && rand() < 0.25 && EGG_BUSHES.length > 0) {
      const b = EGG_BUSHES[Math.floor(rand() * EGG_BUSHES.length)]
      const ang = rand() * Math.PI * 2
      cx = b.x + Math.cos(ang) * (b.radius * 0.55)
      cy = b.z + Math.sin(ang) * (b.radius * 0.55)
    } else {
      cx = (rand() * 2 - 1) * marginX
      cy = (rand() * 2 - 1) * marginZ
    }

    if (insideEggObstacle(cx, cy, 0.45)) continue

    let minD = Infinity
    for (const e of eggs) minD = Math.min(minD, dist(cx, cy, e.x, e.y))
    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      minD = Math.min(minD, dist(cx, cy, players[id].x, players[id].y))
    }
    if (minD >= 1.35) return { x: cx, y: cy }
    if (minD > bestClear) {
      bestClear = minD
      best = { x: cx, y: cy }
    }
  }
  const resolved = resolveEggObstacles(best.x, best.y, 0.45)
  return { x: resolved.x, y: resolved.z }
}

function pointsForKind(kind: EggKind): number {
  switch (kind) {
    case 'gold':
      return 3
    case 'chick':
      return 4
    case 'rainbow':
      return 2
    case 'bomb':
      return 0
    default:
      return 1
  }
}

const PLAYERS = [PlayerId.LEFT, PlayerId.RIGHT] as const

/** First slot (cycling from `from`) that still has items, or -1 if the inventory is empty. */
function findAvailableSlot(items: Record<EggItem, number>, from: number): number {
  for (let i = 0; i < EGG_ITEMS.length; i++) {
    const idx = (from + i) % EGG_ITEMS.length
    if (items[EGG_ITEMS[idx]] > 0) return idx
  }
  return -1
}

function dropEggsFromPlayer(
  victim: EggPlayer,
  eggs: Egg[],
  nextIdRef: { id: number },
  rand: () => number,
  extra = 0,
): { newScore: number; droppedCount: number } {
  const drop = Math.min(victim.score, EggRules.STEAL_MAX_DROP + extra)
  if (drop <= 0) return { newScore: victim.score, droppedCount: 0 }

  for (let i = 0; i < drop; i++) {
    const ang = (i / drop) * Math.PI * 2 + rand() * 0.8
    const speed = 0.0055 + rand() * 0.0025
    eggs.push({
      id: nextIdRef.id++,
      x: victim.x + Math.cos(ang) * 0.35,
      y: victim.y + Math.sin(ang) * 0.35,
      kind: 'normal',
      points: 1,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      ageMs: 0,
      lockMs: 280,
      dropped: true,
    })
  }
  return { newScore: victim.score - drop, droppedCount: drop }
}

type HitOpts = { stunMs: number; invulnMs: number; knockX: number; knockY: number }

/**
 * Applies a steal/bomb hit: a shield blocks it entirely; otherwise the player loses a heart,
 * drops eggs and is stunned. Losing the last heart is a KO (longer stun, extra drop, hearts refill).
 */
function hitPlayer(
  players: Record<PlayerId, EggPlayer>,
  id: PlayerId,
  eggs: Egg[],
  nextIdRef: { id: number },
  rand: () => number,
  events: EggEvent[],
  opts: HitOpts,
): { blocked: boolean; dropped: number } {
  const p = players[id]
  if (p.shieldMs > 0) {
    players[id] = { ...p, knockVx: opts.knockX * 0.6, knockVy: opts.knockY * 0.6 }
    events.push({ type: 'blocked', player: id, x: p.x, y: p.y })
    return { blocked: true, dropped: 0 }
  }
  const hearts = p.hearts - 1
  const ko = hearts <= 0
  const { newScore, droppedCount } = dropEggsFromPlayer(
    p,
    eggs,
    nextIdRef,
    rand,
    ko ? EggRules.KO_EXTRA_DROP : 0,
  )
  players[id] = {
    ...p,
    score: newScore,
    hearts: ko ? EggRules.START_HEARTS : hearts,
    stunMs: ko ? EggRules.KO_STUN_MS : opts.stunMs,
    invulnMs: Math.max(p.invulnMs, opts.invulnMs + (ko ? EggRules.KO_STUN_MS : 0)),
    combo: 0,
    comboMs: 0,
    grabWindowMs: 0,
    dashMs: 0,
    starMs: ko ? 0 : p.starMs,
    knockVx: opts.knockX,
    knockVy: opts.knockY,
  }
  events.push(
    ko
      ? { type: 'ko', player: id, x: p.x, y: p.y }
      : { type: 'heartLost', player: id, hearts, x: p.x, y: p.y },
  )
  return { blocked: false, dropped: droppedCount }
}

export function tickEgg(
  state: EggState,
  dtMs: number,
  move: Map<PlayerId, StickIntent>,
  grab: Set<PlayerId>,
  rand: () => number,
  useItem: Map<PlayerId, EggItemRequest> = new Map(),
): EggState {
  const elapsed = state.elapsedMs + dtMs
  const events: EggEvent[] = []
  const players: Record<PlayerId, EggPlayer> = {
    [PlayerId.LEFT]: { ...state.players[PlayerId.LEFT] },
    [PlayerId.RIGHT]: { ...state.players[PlayerId.RIGHT] },
  }

  // 1. Update players: timers, mud/boost, movement, obstacle collision
  for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
    const p = players[id]
    const raw = move.get(id) ?? { x: 0, y: 0 }
    const stick = normalizeStick(raw)
    const mag = Math.hypot(stick.x, stick.y)

    let stunMs = Math.max(0, p.stunMs - dtMs)
    const invulnMs = Math.max(0, p.invulnMs - dtMs)
    const magnetMs = Math.max(0, p.magnetMs - dtMs)
    let boostPadMs = Math.max(0, p.boostPadMs - dtMs)
    const starMs = Math.max(0, p.starMs - dtMs)
    const shieldMs = Math.max(0, p.shieldMs - dtMs)
    const itemCooldownMs = Math.max(0, p.itemCooldownMs - dtMs)
    let comboMs = Math.max(0, p.comboMs - dtMs)
    const combo = comboMs > 0 ? p.combo : 0

    let grabWindowMs = Math.max(0, p.grabWindowMs - dtMs)
    let dashMs = Math.max(0, p.dashMs - dtMs)
    let dashCooldownMs = Math.max(0, p.dashCooldownMs - dtMs)

    if (stunMs <= 0 && grab.has(id)) {
      grabWindowMs = EggRules.GRAB_BUFFER_MS
      if (dashCooldownMs <= 0) {
        dashMs = EggRules.DASH_DURATION_MS
        dashCooldownMs = EggRules.DASH_COOLDOWN_MS
      }
    } else if (stunMs > 0) {
      grabWindowMs = 0
      dashMs = 0
    }

    const facingX = stunMs <= 0 && mag > 0.15 ? stick.x / mag : p.facingX
    const facingY = stunMs <= 0 && mag > 0.15 ? stick.y / mag : p.facingY

    const dashing = dashMs > 0
    const rainbow = magnetMs > 0

    let speedMult = 1
    if (dashing) speedMult *= EggRules.DASH_MULT
    if (rainbow) speedMult *= EggRules.RAINBOW_SPEED_MULT
    if (boostPadMs > 0) speedMult *= EggRules.BOOST_PAD_MULT

    const vx = stunMs > 0 ? 0 : dashing && mag <= 0.15 ? facingX : stick.x
    const vy = stunMs > 0 ? 0 : dashing && mag <= 0.15 ? facingY : stick.y

    const nx = p.x + (vx * EggRules.SPEED_PER_MS * speedMult + p.knockVx) * dtMs
    const ny = p.y + (vy * EggRules.SPEED_PER_MS * speedMult + p.knockVy) * dtMs
    const resolved = resolveEggObstacles(nx, ny, 0.42)

    const knockDecay = Math.exp(-0.012 * dtMs)
    const knockVx = Math.abs(p.knockVx) < 1e-5 ? 0 : p.knockVx * knockDecay
    const knockVy = Math.abs(p.knockVy) < 1e-5 ? 0 : p.knockVy * knockDecay

    // Check boost pads
    if (boostPadMs <= 0) {
      for (const pad of EGG_BOOST_PADS) {
        if (dist(resolved.x, resolved.z, pad.x, pad.z) <= pad.radius) {
          boostPadMs = EggRules.BOOST_PAD_MS
          events.push({ type: 'boost', player: id, x: resolved.x, y: resolved.z })
          break
        }
      }
    }

    players[id] = {
      ...p,
      x: resolved.x,
      y: resolved.z,
      facingX,
      facingY,
      grabWindowMs,
      dashMs,
      dashCooldownMs,
      combo,
      comboMs,
      stunMs,
      invulnMs,
      magnetMs,
      boostPadMs,
      starMs,
      shieldMs,
      itemCooldownMs,
      knockVx,
      knockVy,
    }
  }

  let eggs = state.eggs.map((e) => ({ ...e }))
  const nextIdRef = { id: state.nextEggId }

  // 1b. Item usage (B button selected slot, or a specific tray item)
  for (const id of PLAYERS) {
    const req = useItem.get(id)
    if (!req) continue
    const p = players[id]
    if (p.stunMs > 0 || p.itemCooldownMs > 0) continue
    const slot =
      req === 'selected' ? findAvailableSlot(p.items, p.selectedItem) : EGG_ITEMS.indexOf(req)
    if (slot < 0) continue
    const item = EGG_ITEMS[slot]
    if (p.items[item] <= 0) continue

    const items = { ...p.items, [item]: p.items[item] - 1 }
    const next: EggPlayer = { ...p, items, itemCooldownMs: EggRules.ITEM_COOLDOWN_MS }
    switch (item) {
      case 'star':
        next.starMs = EggRules.STAR_DURATION_MS
        break
      case 'shield':
        next.shieldMs = EggRules.SHIELD_DURATION_MS
        break
      case 'boost':
        next.boostPadMs = Math.max(next.boostPadMs, EggRules.ITEM_BOOST_MS)
        break
      case 'bomb': {
        const pos = resolveEggObstacles(
          p.x + p.facingX * EggRules.ITEM_BOMB_DISTANCE,
          p.y + p.facingY * EggRules.ITEM_BOMB_DISTANCE,
          0.35,
        )
        eggs.push({
          id: nextIdRef.id++,
          x: pos.x,
          y: pos.z,
          kind: 'bomb',
          points: 0,
          vx: 0,
          vy: 0,
          ageMs: 0,
          lockMs: 300,
          owner: id,
        })
        break
      }
    }
    const after = findAvailableSlot(items, slot + 1)
    next.selectedItem = after < 0 ? slot : after
    players[id] = next
    events.push({ type: 'item', player: id, item, x: p.x, y: p.y })
  }

  // 2. Dash Steal: player-vs-player collision
  const left = players[PlayerId.LEFT]
  const right = players[PlayerId.RIGHT]
  const playerDist = dist(left.x, left.y, right.x, right.y)
  if (playerDist <= EggRules.STEAL_RADIUS) {
    const leftDashing = left.dashMs > 0 && right.invulnMs <= 0 && right.stunMs <= 0
    const rightDashing = right.dashMs > 0 && left.invulnMs <= 0 && left.stunMs <= 0

    if (leftDashing && !rightDashing) {
      const dx = right.x - left.x
      const dy = right.y - left.y
      const len = Math.max(0.01, Math.hypot(dx, dy))
      const { blocked, dropped } = hitPlayer(players, PlayerId.RIGHT, eggs, nextIdRef, rand, events, {
        stunMs: EggRules.STEAL_STUN_MS,
        invulnMs: EggRules.STEAL_INVULN_MS,
        knockX: (dx / len) * 0.008,
        knockY: (dy / len) * 0.008,
      })
      if (!blocked) {
        events.push({
          type: 'steal',
          thief: PlayerId.LEFT,
          victim: PlayerId.RIGHT,
          dropped,
          x: right.x,
          y: right.y,
        })
      }
    } else if (rightDashing && !leftDashing) {
      const dx = left.x - right.x
      const dy = left.y - right.y
      const len = Math.max(0.01, Math.hypot(dx, dy))
      const { blocked, dropped } = hitPlayer(players, PlayerId.LEFT, eggs, nextIdRef, rand, events, {
        stunMs: EggRules.STEAL_STUN_MS,
        invulnMs: EggRules.STEAL_INVULN_MS,
        knockX: (dx / len) * 0.008,
        knockY: (dy / len) * 0.008,
      })
      if (!blocked) {
        events.push({
          type: 'steal',
          thief: PlayerId.RIGHT,
          victim: PlayerId.LEFT,
          dropped,
          x: left.x,
          y: left.y,
        })
      }
    }
  }

  // 3. Update eggs: lifetime, dropped physics, chick flee AI, magnet pull
  const survivingEggs: Egg[] = []
  for (const egg of eggs) {
    egg.ageMs += dtMs
    egg.lockMs = Math.max(0, egg.lockMs - dtMs)
    if (egg.kind === 'bomb' && egg.ageMs >= EggRules.BOMB_LIFETIME_MS) {
      continue
    }

    if (egg.kind === 'chick') {
      // Flee from nearest player within CHICK_FLEE_RADIUS
      let nearP: EggPlayer | null = null
      let nearD = Infinity
      for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
        const d = dist(players[id].x, players[id].y, egg.x, egg.y)
        if (d < nearD) {
          nearD = d
          nearP = players[id]
        }
      }
      if (nearP && nearD < EggRules.CHICK_FLEE_RADIUS && nearD > 1e-4) {
        const fx = (egg.x - nearP.x) / nearD
        const fy = (egg.y - nearP.y) / nearD
        egg.vx = fx * EggRules.CHICK_SPEED_PER_MS
        egg.vy = fy * EggRules.CHICK_SPEED_PER_MS
      } else {
        egg.vx *= Math.exp(-0.004 * dtMs)
        egg.vy *= Math.exp(-0.004 * dtMs)
      }
    } else {
      // Dropped eggs decelerate
      const damp = Math.exp(-0.006 * dtMs)
      egg.vx *= damp
      egg.vy *= damp
    }

    // Magnet pull (ignores bombs and locked eggs)
    if (egg.kind !== 'bomb' && egg.lockMs <= 0) {
      for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
        const pl = players[id]
        if (pl.magnetMs <= 0) continue
        const d = dist(pl.x, pl.y, egg.x, egg.y)
        if (d <= EggRules.MAGNET_RADIUS && d > 1e-4) {
          const pull = 0.0095
          egg.vx = ((pl.x - egg.x) / d) * pull
          egg.vy = ((pl.y - egg.y) / d) * pull
        }
      }
    }

    if (Math.abs(egg.vx) > 1e-5 || Math.abs(egg.vy) > 1e-5) {
      const res = resolveEggObstacles(egg.x + egg.vx * dtMs, egg.y + egg.vy * dtMs, 0.35)
      egg.x = res.x
      egg.y = res.z
    }

    survivingEggs.push(egg)
  }
  eggs = survivingEggs

  // 4. Egg pickups & bomb hits
  const activeNestSpot = state.activeNest ? EGG_NEST_SPOTS[state.activeNest.spotIndex] : null
  const remainingEggs: Egg[] = []
  for (const egg of eggs) {
    if (egg.lockMs > 0) {
      remainingEggs.push(egg)
      continue
    }

    let taker: PlayerId | undefined
    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      const pl = players[id]
      if (pl.stunMs > 0) continue
      const d = dist(pl.x, pl.y, egg.x, egg.y)

      if (egg.kind === 'bomb') {
        if (egg.owner === id || pl.invulnMs > 0) continue
        if (d <= EggRules.AUTO_PICKUP_RADIUS) {
          taker = id
          break
        }
      } else {
        const canGrab = pl.grabWindowMs > 0 && d <= EggRules.PICKUP_RADIUS
        const canMagnet = pl.magnetMs > 0 && d <= EggRules.AUTO_PICKUP_RADIUS
        if (canGrab || canMagnet) {
          taker = id
          break
        }
      }
    }

    if (!taker) {
      remainingEggs.push(egg)
      continue
    }

    const pl = players[taker]
    if (egg.kind === 'bomb') {
      const { blocked, dropped } = hitPlayer(players, taker, remainingEggs, nextIdRef, rand, events, {
        stunMs: EggRules.BOMB_STUN_MS,
        invulnMs: 900,
        knockX: 0,
        knockY: 0,
      })
      if (!blocked) {
        events.push({ type: 'bomb', player: taker, dropped, x: egg.x, y: egg.y })
      }
      continue
    }

    const nextCombo = pl.comboMs > 0 ? pl.combo + 1 : 1
    const comboBonus = nextCombo >= 5 ? 2 : nextCombo >= 3 ? 1 : 0
    const nestBonus =
      activeNestSpot && dist(egg.x, egg.y, activeNestSpot.x, activeNestSpot.z) <= activeNestSpot.radius
        ? 1
        : 0
    const starMult = pl.starMs > 0 ? 2 : 1
    const delta = (egg.points + comboBonus + nestBonus) * starMult

    const gain: EggItem | null =
      egg.kind === 'star'
        ? 'star'
        : egg.kind === 'shield'
          ? 'shield'
          : egg.kind === 'chick'
            ? 'boost'
            : egg.kind === 'rainbow'
              ? 'bomb'
              : null
    let items = pl.items
    if (gain && items[gain] < EggRules.MAX_ITEM_COUNT) {
      items = { ...items, [gain]: items[gain] + 1 }
      events.push({ type: 'itemGain', player: taker, item: gain, x: egg.x, y: egg.y })
    }

    players[taker] = {
      ...pl,
      score: pl.score + delta,
      grabWindowMs: 0,
      combo: nextCombo,
      comboMs: EggRules.COMBO_WINDOW_MS,
      magnetMs: egg.kind === 'rainbow' ? EggRules.RAINBOW_DURATION_MS : pl.magnetMs,
      items,
    }
    events.push({
      type: 'pickup',
      player: taker,
      kind: egg.kind,
      delta,
      combo: nextCombo,
      x: egg.x,
      y: egg.y,
    })
    if (egg.kind === 'rainbow') {
      events.push({ type: 'powerup', player: taker, x: egg.x, y: egg.y })
    }
  }
  eggs = remainingEggs

  // 5. Golden Nest event lifecycle
  let activeNest = state.activeNest ? { ...state.activeNest, remainingMs: state.activeNest.remainingMs - dtMs } : null
  if (activeNest && activeNest.remainingMs <= 0) {
    activeNest = null
  }
  let nextNestAtMs = state.nextNestAtMs
  if (!activeNest && elapsed >= nextNestAtMs && elapsed < EggRules.DURATION_MS - 4_000) {
    const spotIndex = Math.floor(rand() * EGG_NEST_SPOTS.length) % EGG_NEST_SPOTS.length
    const spot = EGG_NEST_SPOTS[spotIndex]
    activeNest = { spotIndex, remainingMs: EggRules.NEST_DURATION_MS }
    nextNestAtMs = elapsed + EggRules.NEST_INTERVAL_MS
    events.push({ type: 'nestOpen', spotIndex, x: spot.x, y: spot.z })
    for (let i = 0; i < 3; i++) {
      const pos = pickSpawnPos(eggs, players, rand, spot)
      const kind: EggKind = i === 0 ? 'gold' : 'normal'
      eggs.push({
        id: nextIdRef.id++,
        x: pos.x,
        y: pos.y,
        kind,
        points: pointsForKind(kind),
        vx: 0,
        vy: 0,
        ageMs: 0,
        lockMs: 0,
      })
    }
  }

  // 6. Regular & Rush egg spawning
  const rush = elapsed >= EggRules.RUSH_AT_MS
  const maxEggs = rush ? EggRules.RUSH_MAX_EGGS : EggRules.MAX_EGGS
  const spawnEvery = rush ? EggRules.RUSH_SPAWN_EVERY_MS : EggRules.SPAWN_EVERY_MS
  let since = state.sinceSpawnMs + dtMs
  let nextGold = state.nextGoldAtMs
  let nextSpecial = state.nextSpecialAtMs

  if (eggs.length < maxEggs && since >= spawnEvery) {
    let kind: EggKind = 'normal'
    if (elapsed >= nextGold) {
      kind = 'gold'
      nextGold += rush ? EggRules.GOLD_EVERY_MS * 0.55 : EggRules.GOLD_EVERY_MS
    } else if (elapsed >= nextSpecial) {
      const r = rand()
      kind = r < 0.25 ? 'chick' : r < 0.45 ? 'rainbow' : r < 0.65 ? 'star' : r < 0.82 ? 'shield' : 'bomb'
      nextSpecial += rush ? EggRules.SPECIAL_EVERY_MS * 0.65 : EggRules.SPECIAL_EVERY_MS
    }
    const pos = pickSpawnPos(eggs, players, rand)
    eggs.push({
      id: nextIdRef.id++,
      x: pos.x,
      y: pos.y,
      kind,
      points: pointsForKind(kind),
      vx: 0,
      vy: 0,
      ageMs: 0,
      lockMs: 0,
    })
    since = 0
  }

  return {
    players,
    eggs,
    elapsedMs: elapsed,
    sinceSpawnMs: since,
    nextEggId: nextIdRef.id,
    nextGoldAtMs: nextGold,
    nextSpecialAtMs: nextSpecial,
    nextNestAtMs,
    activeNest,
    events,
  }
}

export function eggFinished(state: EggState) {
  return state.elapsedMs >= EggRules.DURATION_MS
}
