import { describe, expect, it } from 'vitest'
import { PlayerId } from '../player'
import { FishCastSwing } from '../input/fishCastSwing'
import { type StickIntent } from '../input/stick'
import { EggRules, eggFinished, initialEggState, tickEgg } from './egg'
import { EGG_OBSTACLES, resolveEggObstacles } from './eggMap'
import { FishRules, boatThrottleSteer, initialFishState, tickFish } from './fish'
import { PetRules, initialPetState, petFinished, tickPet } from './pet'

describe('Egg Hunt gameplay', () => {
  it('normalizes diagonal stick movement so diagonal speed matches cardinal speed', () => {
    const start = initialEggState()
    const move = new Map<PlayerId, StickIntent>([
      [PlayerId.LEFT, { x: 1, y: 0 }],
      [PlayerId.RIGHT, { x: 1, y: 1 }],
    ])
    const next = tickEgg(start, 100, move, new Set(), () => 0.5)
    const dLeft = Math.hypot(
      next.players[PlayerId.LEFT].x - start.players[PlayerId.LEFT].x,
      next.players[PlayerId.LEFT].y - start.players[PlayerId.LEFT].y,
    )
    const dRight = Math.hypot(
      next.players[PlayerId.RIGHT].x - start.players[PlayerId.RIGHT].x,
      next.players[PlayerId.RIGHT].y - start.players[PlayerId.RIGHT].y,
    )
    expect(dRight).toBeCloseTo(dLeft, 5)
  })

  it('buffers A-button grab window and dash lunge to catch nearby eggs', () => {
    let state = initialEggState()
    const lx = state.players[PlayerId.LEFT].x
    const ly = state.players[PlayerId.LEFT].y
    state = {
      ...state,
      eggs: [
        {
          id: 99,
          x: lx,
          y: ly - 0.9,
          kind: 'gold',
          points: 3,
          vx: 0,
          vy: 0,
          ageMs: 0,
          lockMs: 0,
        },
      ],
    }
    const move = new Map<PlayerId, StickIntent>([[PlayerId.LEFT, { x: 0, y: -1 }]])
    // Press A slightly before reaching the egg — opens grab buffer + dash
    state = tickEgg(state, 16, move, new Set([PlayerId.LEFT]), () => 0.5)
    expect(state.players[PlayerId.LEFT].dashMs).toBeGreaterThan(0)
    // Next tick arrives within pickup radius without needing a second A press
    state = tickEgg(state, 50, move, new Set(), () => 0.5)
    expect(state.players[PlayerId.LEFT].score).toBe(3)
    expect(state.eggs).toHaveLength(0)
  })

  it('resolves sliding collision against map obstacles', () => {
    const ob = EGG_OBSTACLES[0]
    const res = resolveEggObstacles(ob.x, ob.z, 0.42)
    const inside =
      Math.abs(res.x - ob.x) < ob.halfX + 0.41 && Math.abs(res.z - ob.z) < ob.halfZ + 0.41
    expect(inside).toBe(false)
  })

  it('allows dash-stealing eggs from opponent with stun and invulnerability', () => {
    let state = initialEggState()
    state = {
      ...state,
      players: {
        ...state.players,
        [PlayerId.LEFT]: { ...state.players[PlayerId.LEFT], x: 0, y: 0 },
        [PlayerId.RIGHT]: { ...state.players[PlayerId.RIGHT], x: 0.6, y: 0, score: 4 },
      },
    }
    const move = new Map<PlayerId, StickIntent>([[PlayerId.LEFT, { x: 1, y: 0 }]])
    state = tickEgg(state, 16, move, new Set([PlayerId.LEFT]), () => 0.5)
    expect(state.players[PlayerId.RIGHT].score).toBe(2)
    expect(state.players[PlayerId.RIGHT].stunMs).toBeGreaterThan(0)
    expect(state.players[PlayerId.RIGHT].invulnMs).toBeGreaterThan(0)
    expect(state.eggs.some((e) => e.dropped)).toBe(true)
  })

  it('makes golden chick flee and rainbow powerup magnetize non-bomb eggs', () => {
    let state = initialEggState()
    state = {
      ...state,
      players: {
        ...state.players,
        [PlayerId.LEFT]: {
          ...state.players[PlayerId.LEFT],
          x: 0,
          y: 0,
          magnetMs: EggRules.RAINBOW_DURATION_MS,
        },
      },
      eggs: [
        { id: 1, x: 1.5, y: 0, kind: 'normal', points: 1, vx: 0, vy: 0, ageMs: 0, lockMs: 0 },
        { id: 2, x: 1.5, y: 1.0, kind: 'bomb', points: 0, vx: 0, vy: 0, ageMs: 0, lockMs: 0 },
        { id: 3, x: -2.6, y: 0, kind: 'chick', points: 4, vx: 0, vy: 0, ageMs: 0, lockMs: 0 },
      ],
    }
    state = tickEgg(state, 50, new Map(), new Set(), () => 0.5)
    const normalEgg = state.eggs.find((e) => e.id === 1)
    const bombEgg = state.eggs.find((e) => e.id === 2)
    const chick = state.eggs.find((e) => e.id === 3)
    expect(normalEgg!.x).toBeLessThan(1.5) // pulled toward player at 0,0
    expect(bombEgg!.x).toBe(1.5) // bomb not pulled
    expect(chick!.x).toBeLessThan(-2.6) // chick flees away from 0,0
  })

  it('awards combo bonus on consecutive pickups', () => {
    let state = initialEggState()
    state = {
      ...state,
      players: {
        ...state.players,
        [PlayerId.LEFT]: {
          ...state.players[PlayerId.LEFT],
          x: 0,
          y: 0,
          combo: 2,
          comboMs: 2000,
        },
      },
      eggs: [
        { id: 10, x: 0.2, y: 0, kind: 'normal', points: 1, vx: 0, vy: 0, ageMs: 0, lockMs: 0 },
      ],
    }
    state = tickEgg(state, 16, new Map(), new Set([PlayerId.LEFT]), () => 0.5)
    expect(state.players[PlayerId.LEFT].combo).toBe(3)
    expect(state.players[PlayerId.LEFT].score).toBe(2) // 1 base + 1 combo bonus
  })

  it('finishes only when full duration elapses', () => {
    let state = initialEggState()
    expect(eggFinished(state)).toBe(false)
    state = { ...state, elapsedMs: EggRules.DURATION_MS }
    expect(eggFinished(state)).toBe(true)
  })
})

describe('Egg Hunt hearts & items', () => {
  const stealSetup = (rightOverrides: Partial<ReturnType<typeof initialEggState>['players'][PlayerId]>) => {
    const state = initialEggState()
    return {
      ...state,
      players: {
        ...state.players,
        [PlayerId.LEFT]: { ...state.players[PlayerId.LEFT], x: 0, y: 1.0 },
        [PlayerId.RIGHT]: { ...state.players[PlayerId.RIGHT], x: 0.6, y: 1.0, score: 4, ...rightOverrides },
      },
    }
  }
  const dashRight = new Map<PlayerId, StickIntent>([[PlayerId.LEFT, { x: 1, y: 0 }]])

  it('starts each player with 3 hearts and 2 of every item', () => {
    const s = initialEggState()
    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      expect(s.players[id].hearts).toBe(3)
      expect(s.players[id].items).toEqual({ star: 2, shield: 2, bomb: 2, boost: 2 })
    }
  })

  it('loses a heart when stolen from, and a KO refills hearts with a longer stun', () => {
    let s = tickEgg(stealSetup({}), 16, dashRight, new Set([PlayerId.LEFT]), () => 0.5)
    expect(s.players[PlayerId.RIGHT].hearts).toBe(2)

    s = tickEgg(stealSetup({ hearts: 1 }), 16, dashRight, new Set([PlayerId.LEFT]), () => 0.5)
    expect(s.players[PlayerId.RIGHT].hearts).toBe(EggRules.START_HEARTS)
    expect(s.players[PlayerId.RIGHT].stunMs).toBeGreaterThan(EggRules.STEAL_STUN_MS)
    expect(s.players[PlayerId.RIGHT].score).toBe(4 - EggRules.STEAL_MAX_DROP - EggRules.KO_EXTRA_DROP)
    expect(s.events.some((e) => e.type === 'ko')).toBe(true)
  })

  it('shield blocks a steal: no heart loss, no dropped eggs, no stun', () => {
    const s = tickEgg(stealSetup({ shieldMs: 3000 }), 16, dashRight, new Set([PlayerId.LEFT]), () => 0.5)
    const r = s.players[PlayerId.RIGHT]
    expect(r.hearts).toBe(3)
    expect(r.score).toBe(4)
    expect(r.stunMs).toBe(0)
    expect(s.events.some((e) => e.type === 'blocked')).toBe(true)
  })

  it('uses the selected item with B, consumes it and advances the selection', () => {
    const s = tickEgg(
      initialEggState(),
      16,
      new Map(),
      new Set(),
      () => 0.5,
      new Map([[PlayerId.LEFT, 'selected' as const]]),
    )
    const l = s.players[PlayerId.LEFT]
    expect(l.items.star).toBe(1)
    expect(l.starMs).toBeGreaterThan(0)
    expect(l.selectedItem).toBe(1)
  })

  it('placed bombs never hurt their owner but do hurt the opponent', () => {
    let s = tickEgg(initialEggState(), 16, new Map(), new Set(), () => 0.5, new Map([[PlayerId.LEFT, 'bomb' as const]]))
    const bomb = s.eggs.find((e) => e.kind === 'bomb')!
    expect(bomb.owner).toBe(PlayerId.LEFT)
    expect(s.players[PlayerId.LEFT].items.bomb).toBe(1)

    s = {
      ...s,
      eggs: [{ ...bomb, lockMs: 0 }],
      players: {
        ...s.players,
        [PlayerId.LEFT]: { ...s.players[PlayerId.LEFT], x: bomb.x, y: bomb.y },
      },
    }
    s = tickEgg(s, 16, new Map(), new Set(), () => 0.5)
    expect(s.players[PlayerId.LEFT].hearts).toBe(3)
    expect(s.eggs).toHaveLength(1)

    s = {
      ...s,
      players: {
        ...s.players,
        [PlayerId.LEFT]: { ...s.players[PlayerId.LEFT], x: -6, y: 3 },
        [PlayerId.RIGHT]: { ...s.players[PlayerId.RIGHT], x: bomb.x, y: bomb.y },
      },
    }
    s = tickEgg(s, 16, new Map(), new Set(), () => 0.5)
    expect(s.players[PlayerId.RIGHT].hearts).toBe(2)
    expect(s.players[PlayerId.RIGHT].stunMs).toBeGreaterThan(0)
  })

  it('star power doubles points and star pickups add to the inventory', () => {
    let s = initialEggState()
    s = {
      ...s,
      players: {
        ...s.players,
        [PlayerId.LEFT]: { ...s.players[PlayerId.LEFT], x: -6, y: 3, starMs: 3000 },
      },
      eggs: [{ id: 5, x: -5.8, y: 3, kind: 'star', points: 1, vx: 0, vy: 0, ageMs: 0, lockMs: 0 }],
    }
    s = tickEgg(s, 16, new Map(), new Set([PlayerId.LEFT]), () => 0.5)
    expect(s.players[PlayerId.LEFT].score).toBe(2)
    expect(s.players[PlayerId.LEFT].items.star).toBe(3)
  })
})

describe('Pet Care gameplay', () => {
  it('runs the full 40s round even after both players pop once', () => {
    let state = initialPetState()
    state = {
      ...state,
      elapsedMs: 10_000,
      lanes: {
        ...state.lanes,
        [PlayerId.LEFT]: { ...state.lanes[PlayerId.LEFT], pops: 2 },
        [PlayerId.RIGHT]: { ...state.lanes[PlayerId.RIGHT], pops: 1 },
      },
    }
    expect(petFinished(state)).toBe(false)
    state = { ...state, elapsedMs: PetRules.DURATION_MS }
    expect(petFinished(state)).toBe(true)
  })

  it('carries over golden treat happiness past pop threshold and balances lane spawns', () => {
    let state = initialPetState()
    state = {
      ...state,
      lanes: {
        ...state.lanes,
        [PlayerId.LEFT]: { ...state.lanes[PlayerId.LEFT], happiness: 0.75 },
      },
      treats: [{ id: 1, x: 0.25, y: 0.5, lane: PlayerId.LEFT, gold: true }],
    }
    state = tickPet(state, 16, new Map(), () => 0.5, () => PlayerId.LEFT)
    expect(state.lanes[PlayerId.LEFT].pops).toBe(1)
    expect(state.lanes[PlayerId.LEFT].happiness).toBeCloseTo(0.25, 5)
  })

  it('triggers dash boost when pressing A', () => {
    const start = initialPetState()
    const move = new Map<PlayerId, StickIntent>([[PlayerId.LEFT, { x: -1, y: 0 }]])
    const dashed = tickPet(start, 50, move, () => 0.5, () => PlayerId.LEFT, new Set([PlayerId.LEFT]))
    const normal = tickPet(start, 50, move, () => 0.5, () => PlayerId.LEFT)
    expect(start.lanes[PlayerId.LEFT].x - dashed.lanes[PlayerId.LEFT].x).toBeGreaterThan(
      start.lanes[PlayerId.LEFT].x - normal.lanes[PlayerId.LEFT].x,
    )
  })
})

describe('Fishing gameplay and input', () => {
  it('drives forward when stick.y is negative (up)', () => {
    expect(boatThrottleSteer({ x: 0, y: -1 }).throttle).toBeGreaterThan(0.9)
    expect(boatThrottleSteer({ x: 0, y: 1 }).throttle).toBeLessThan(-0.9)
  })

  it('buffers cast press during walk-to-stern and casts automatically on arrival', () => {
    let state = initialFishState()
    // Park & press A to start walking to stern
    state = tickFish(state, 16, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('walk')
    // Press A mid-walk to buffer cast
    state = tickFish(state, 100, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].queuedCast).toBe(true)
    // Finish walk
    state = tickFish(
      state,
      FishRules.WALK_TO_STERN_MS,
      new Map(),
      new Set(),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('fishing')
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(true)
  })

  it('detects cast swing flick in either vertical stick direction', () => {
    const swing = new FishCastSwing()
    const aiming = { [PlayerId.LEFT]: true, [PlayerId.RIGHT]: true }
    const res = swing.frame(
      new Map<PlayerId, StickIntent>([
        [PlayerId.LEFT, { x: 0, y: -0.9 }],
        [PlayerId.RIGHT, { x: 0, y: 0.9 }],
      ]),
      aiming,
    )
    expect(res.cast.has(PlayerId.LEFT)).toBe(true)
    expect(res.cast.has(PlayerId.RIGHT)).toBe(true)
  })

  it('does not cancel fishing aim from gyro tilt and exits cleanly on B button', () => {
    let state = initialFishState()
    state = tickFish(state, 16, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    state = tickFish(
      state,
      FishRules.WALK_TO_STERN_MS,
      new Map(),
      new Set(),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('aim')
    // Strong forward/back tilt during aim windup must not kick player back to boat driving
    state = tickFish(
      state,
      16,
      new Map<PlayerId, StickIntent>([[PlayerId.LEFT, { x: 0, y: 0.95 }]]),
      new Set(),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].casting).toBe(true)
    // Pressing B exits back to boat driving
    state = tickFish(state, 16, new Map(), new Set(), new Set(), new Set([PlayerId.LEFT]), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].casting).toBe(false)
  })

  it('catches fish only when lifting during the strike window and misses on wrong timing', () => {
    let state = initialFishState()
    // Walk to stern with buffered cast
    state = tickFish(state, 16, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    state = tickFish(
      state,
      FishRules.WALK_TO_STERN_MS,
      new Map(),
      new Set(),
      new Set([PlayerId.LEFT]),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(true)

    // Pulling when no fish is biting misses and requires re-casting
    state = tickFish(
      state,
      100,
      new Map(),
      new Set([PlayerId.LEFT]),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].score).toBe(0)
    expect(state.lanes[PlayerId.LEFT].lastMissAtMs).toBe(state.elapsedMs)
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('aim')
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(false)

    // Re-cast the rod, then advance until bite spawns
    state = tickFish(state, 16, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(true)
    const waitMs = state.lanes[PlayerId.LEFT].nextBiteAtMs - state.elapsedMs + 10
    state = tickFish(state, waitMs, new Map(), new Set(), new Set(), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].bite).not.toBeNull()

    // Pulling too early (during approach phase, before BITE_READY_MS) misses and requires re-casting
    state = tickFish(
      state,
      100,
      new Map(),
      new Set([PlayerId.LEFT]),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].bite).toBeNull()
    expect(state.lanes[PlayerId.LEFT].score).toBe(0)
    expect(state.lanes[PlayerId.LEFT].lastMissAtMs).toBe(state.elapsedMs)
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('aim')
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(false)

    // Re-cast, advance until next bite spawns, then wait into the strike window
    state = tickFish(state, 16, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    const nextWaitMs = state.lanes[PlayerId.LEFT].nextBiteAtMs - state.elapsedMs + 10
    state = tickFish(state, nextWaitMs, new Map(), new Set(), new Set(), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].bite).not.toBeNull()

    state = tickFish(
      state,
      FishRules.BITE_READY_MS + 50,
      new Map(),
      new Set(),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].bite).not.toBeNull()

    // Lifting during the strike window hooks the fish and enters the fight phase
    state = tickFish(
      state,
      16,
      new Map(),
      new Set([PlayerId.LEFT]),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('fight')
    expect(state.lanes[PlayerId.LEFT].fight).not.toBeNull()
    expect(state.lanes[PlayerId.LEFT].bite).toBeNull()

    // Move white scroll into the green range and pull to advance progress
    const fight = state.lanes[PlayerId.LEFT].fight!
    state = {
      ...state,
      lanes: {
        ...state.lanes,
        [PlayerId.LEFT]: {
          ...state.lanes[PlayerId.LEFT],
          fight: { ...fight, barPos: fight.zoneCenter },
        },
      },
    }
    state = tickFish(
      state,
      16,
      new Map(),
      new Set([PlayerId.LEFT]),
      new Set([PlayerId.LEFT]),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].fight!.progress).toBeGreaterThan(FishRules.FIGHT_START_PROGRESS)

    // Second pull inside the green range lands the fish
    state = {
      ...state,
      lanes: {
        ...state.lanes,
        [PlayerId.LEFT]: {
          ...state.lanes[PlayerId.LEFT],
          fight: { ...state.lanes[PlayerId.LEFT].fight!, barPos: fight.zoneCenter },
        },
      },
    }
    state = tickFish(state, 16, new Map(), new Set([PlayerId.LEFT]), new Set(), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].score).toBe(1)
    expect(state.lanes[PlayerId.LEFT].combo).toBe(1)
    expect(state.lanes[PlayerId.LEFT].biggest).toBeGreaterThan(0)
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('celebrate')
    expect(state.lanes[PlayerId.LEFT].caught).not.toBeNull()
    expect(state.lanes[PlayerId.LEFT].caught!.weightKg).toBeGreaterThan(0)
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(false)

    // After CELEBRATE_MS (~8s), returns to 'aim' ready to cast again
    state = tickFish(
      state,
      FishRules.CELEBRATE_MS + 16,
      new Map(),
      new Set(),
      new Set(),
      new Set(),
      new Set(),
      () => 0,
    )
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('aim')
    expect(state.lanes[PlayerId.LEFT].caught).toBeNull()
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(false)
  })

  it('snaps the line if pulling repeatedly outside the green range', () => {
    let state = initialFishState()
    state = tickFish(state, 16, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    state = tickFish(state, FishRules.WALK_TO_STERN_MS, new Map(), new Set(), new Set([PlayerId.LEFT]), new Set(), new Set(), () => 0)
    const waitMs = state.lanes[PlayerId.LEFT].nextBiteAtMs - state.elapsedMs + 10
    state = tickFish(state, waitMs, new Map(), new Set(), new Set(), new Set(), new Set(), () => 0)
    state = tickFish(state, FishRules.BITE_READY_MS + 50, new Map(), new Set(), new Set(), new Set(), new Set(), () => 0)
    state = tickFish(state, 16, new Map(), new Set([PlayerId.LEFT]), new Set(), new Set(), new Set(), () => 0)

    state = {
      ...state,
      lanes: {
        ...state.lanes,
        [PlayerId.LEFT]: {
          ...state.lanes[PlayerId.LEFT],
          fight: {
            ...state.lanes[PlayerId.LEFT].fight!,
            barPos: 0.02,
            zoneCenter: 0.5,
            zoneWidth: 0.3,
            tension: 0.8,
          },
        },
      },
    }
    state = tickFish(state, 16, new Map(), new Set([PlayerId.LEFT]), new Set(), new Set(), new Set(), () => 0)
    expect(state.lanes[PlayerId.LEFT].fight).toBeNull()
    expect(state.lanes[PlayerId.LEFT].castPhase).toBe('aim')
    expect(state.lanes[PlayerId.LEFT].lineOut).toBe(false)
    expect(state.lanes[PlayerId.LEFT].combo).toBe(0)
    expect(state.lanes[PlayerId.LEFT].lastMissAtMs).toBe(state.elapsedMs)
  })
})
