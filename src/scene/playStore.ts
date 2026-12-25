import {
  EGG_ITEMS,
  EggRules,
  initialEggState,
  type EggItem,
  type EggItemRequest,
  type EggState,
} from '../core/games/egg'
import {
  FishRules,
  fishBeatWindowActive,
  fishBiggest,
  initialFishState,
  type FishKind,
  type FishPullPattern,
  type FishState,
} from '../core/games/fish'
import { PetRules, initialPetState, type PetState } from '../core/games/pet'
import type { FishReelVisual } from '../core/input/fishGrab'
import { GameId } from '../core/hub'
import { PlayerId } from '../core/player'
import { fishCueForLane, type FishCue } from '../ui/FishActionCue'

export type PlayRuntime = {
  game: GameId
  egg: EggState
  fish: FishState
  fishReel: Record<PlayerId, FishReelVisual>
  pet: PetState
  /** Set by the HUD Stop button; the simulation bridge skips ticks while true. */
  paused: boolean
  /** Item uses requested from the on-screen tray / number keys, consumed next tick. */
  eggItemQueue: { player: PlayerId; item: EggItemRequest }[]
}

export function createPlayRuntime(game: GameId): PlayRuntime {
  return {
    game,
    egg: initialEggState(),
    fish: initialFishState(),
    fishReel: {
      [PlayerId.LEFT]: { pull: 0, reeling: false },
      [PlayerId.RIGHT]: { pull: 0, reeling: false },
    },
    pet: initialPetState(),
    paused: false,
    eggItemQueue: [],
  }
}

export type EggStatusTag = 'magnet' | 'stun' | null

export type EggHudPlayer = {
  hearts: number
  items: Record<EggItem, number>
  selectedItem: EggItem
  shield: boolean
  star: boolean
}

export type FishFightHud = {
  kind: FishKind
  pattern: FishPullPattern
  progress: number
  tension: number
  barPos: number
  zoneCenter: number
  zoneWidth: number
  pulling: boolean
  beatActive: boolean
  beatHit: boolean
}

export type HudSnapshot =
  | {
      game: typeof GameId.EGG
      timeLeftSec: number
      scores: Record<PlayerId, number>
      combos: Record<PlayerId, number>
      statusTag: Record<PlayerId, EggStatusTag>
      nestActive: boolean
      rushActive: boolean
      paused: boolean
      players: Record<PlayerId, EggHudPlayer>
    }
  | {
      game: typeof GameId.FISH
      timeLeftSec: number
      lanes: Record<
        PlayerId,
        {
          biggest: number
          score: number
          combo: number
          cue: FishCue | null
          heading: number
          casting: boolean
          fight: FishFightHud | null
          caught: { kind: FishKind; weightKg: number } | null
        }
      >
    }
  | {
      game: typeof GameId.PET
      timeLeftSec: number
      pops: Record<PlayerId, number>
      happinessPct: Record<PlayerId, number>
    }

export function buildHudSnapshot(rt: PlayRuntime): HudSnapshot {
  switch (rt.game) {
    case GameId.EGG: {
      const l = rt.egg.players[PlayerId.LEFT]
      const r = rt.egg.players[PlayerId.RIGHT]
      const tag = (p: typeof l): EggStatusTag =>
        p.stunMs > 0 ? 'stun' : p.magnetMs > 0 ? 'magnet' : null
      const hudPlayer = (p: typeof l): EggHudPlayer => ({
        hearts: p.hearts,
        items: p.items,
        selectedItem: EGG_ITEMS[p.selectedItem] ?? 'star',
        shield: p.shieldMs > 0,
        star: p.starMs > 0,
      })
      return {
        game: GameId.EGG,
        timeLeftSec: Math.max(0, Math.ceil((EggRules.DURATION_MS - rt.egg.elapsedMs) / 1000)),
        scores: {
          [PlayerId.LEFT]: l.score,
          [PlayerId.RIGHT]: r.score,
        },
        combos: {
          [PlayerId.LEFT]: l.combo,
          [PlayerId.RIGHT]: r.combo,
        },
        statusTag: {
          [PlayerId.LEFT]: tag(l),
          [PlayerId.RIGHT]: tag(r),
        },
        nestActive: rt.egg.activeNest !== null,
        rushActive: rt.egg.elapsedMs >= EggRules.RUSH_AT_MS,
        paused: rt.paused,
        players: {
          [PlayerId.LEFT]: hudPlayer(l),
          [PlayerId.RIGHT]: hudPlayer(r),
        },
      }
    }
    case GameId.FISH: {
      const fightHud = (lane: FishState['lanes'][PlayerId]): FishFightHud | null => {
        const f = lane.fight
        if (!f) return null
        return {
          kind: f.kind,
          pattern: f.pattern,
          progress: Math.round(f.progress * 100) / 100,
          tension: Math.round(f.tension * 100) / 100,
          barPos: Math.round(f.barPos * 100) / 100,
          zoneCenter: Math.round(f.zoneCenter * 100) / 100,
          zoneWidth: f.zoneWidth,
          pulling: f.pulling,
          beatActive: fishBeatWindowActive(f, rt.fish.elapsedMs),
          beatHit:
            f.lastBeatHitMs !== undefined && rt.fish.elapsedMs - f.lastBeatHitMs < 260,
        }
      }
      const caughtHud = (lane: FishState['lanes'][PlayerId]) =>
        lane.caught ? { kind: lane.caught.kind, weightKg: lane.caught.weightKg } : null
      return {
        game: GameId.FISH,
        timeLeftSec: Math.max(0, Math.ceil((FishRules.DURATION_MS - rt.fish.elapsedMs) / 1000)),
        lanes: {
          [PlayerId.LEFT]: {
            biggest: fishBiggest(rt.fish, PlayerId.LEFT),
            score: rt.fish.lanes[PlayerId.LEFT].score,
            combo: rt.fish.lanes[PlayerId.LEFT].combo,
            cue: fishCueForLane(rt.fish.lanes[PlayerId.LEFT], rt.fish.elapsedMs),
            heading: rt.fish.lanes[PlayerId.LEFT].heading,
            casting: rt.fish.lanes[PlayerId.LEFT].casting,
            fight: fightHud(rt.fish.lanes[PlayerId.LEFT]),
            caught: caughtHud(rt.fish.lanes[PlayerId.LEFT]),
          },
          [PlayerId.RIGHT]: {
            biggest: fishBiggest(rt.fish, PlayerId.RIGHT),
            score: rt.fish.lanes[PlayerId.RIGHT].score,
            combo: rt.fish.lanes[PlayerId.RIGHT].combo,
            cue: fishCueForLane(rt.fish.lanes[PlayerId.RIGHT], rt.fish.elapsedMs),
            heading: rt.fish.lanes[PlayerId.RIGHT].heading,
            casting: rt.fish.lanes[PlayerId.RIGHT].casting,
            fight: fightHud(rt.fish.lanes[PlayerId.RIGHT]),
            caught: caughtHud(rt.fish.lanes[PlayerId.RIGHT]),
          },
        },
      }
    }
    case GameId.PET:
      return {
        game: GameId.PET,
        timeLeftSec: Math.max(0, Math.ceil((PetRules.DURATION_MS - rt.pet.elapsedMs) / 1000)),
        pops: {
          [PlayerId.LEFT]: rt.pet.lanes[PlayerId.LEFT].pops,
          [PlayerId.RIGHT]: rt.pet.lanes[PlayerId.RIGHT].pops,
        },
        happinessPct: {
          [PlayerId.LEFT]: Math.round(Math.min(100, rt.pet.lanes[PlayerId.LEFT].happiness * 100)),
          [PlayerId.RIGHT]: Math.round(Math.min(100, rt.pet.lanes[PlayerId.RIGHT].happiness * 100)),
        },
      }
  }
}

export function hudSnapshotsEqual(a: HudSnapshot | null, b: HudSnapshot): boolean {
  if (!a || a.game !== b.game || a.timeLeftSec !== b.timeLeftSec) return false
  if (a.game === GameId.EGG && b.game === GameId.EGG) {
    for (const p of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      const pa = a.players[p]
      const pb = b.players[p]
      if (
        pa.hearts !== pb.hearts ||
        pa.selectedItem !== pb.selectedItem ||
        pa.shield !== pb.shield ||
        pa.star !== pb.star ||
        EGG_ITEMS.some((it) => pa.items[it] !== pb.items[it])
      ) {
        return false
      }
    }
    return (
      a.paused === b.paused &&
      a.scores[PlayerId.LEFT] === b.scores[PlayerId.LEFT] &&
      a.scores[PlayerId.RIGHT] === b.scores[PlayerId.RIGHT] &&
      a.combos[PlayerId.LEFT] === b.combos[PlayerId.LEFT] &&
      a.combos[PlayerId.RIGHT] === b.combos[PlayerId.RIGHT] &&
      a.statusTag[PlayerId.LEFT] === b.statusTag[PlayerId.LEFT] &&
      a.statusTag[PlayerId.RIGHT] === b.statusTag[PlayerId.RIGHT] &&
      a.nestActive === b.nestActive &&
      a.rushActive === b.rushActive
    )
  }
  if (a.game === GameId.FISH && b.game === GameId.FISH) {
    for (const p of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      const la = a.lanes[p]
      const lb = b.lanes[p]
      if (
        la.biggest !== lb.biggest ||
        la.score !== lb.score ||
        la.combo !== lb.combo ||
        la.cue !== lb.cue ||
        la.casting !== lb.casting ||
        la.caught?.kind !== lb.caught?.kind ||
        la.caught?.weightKg !== lb.caught?.weightKg ||
        Boolean(la.fight) !== Boolean(lb.fight) ||
        (la.fight &&
          lb.fight &&
          (la.fight.progress !== lb.fight.progress ||
            la.fight.tension !== lb.fight.tension ||
            la.fight.barPos !== lb.fight.barPos ||
            la.fight.zoneCenter !== lb.fight.zoneCenter ||
            la.fight.pulling !== lb.fight.pulling ||
            la.fight.beatActive !== lb.fight.beatActive ||
            la.fight.beatHit !== lb.fight.beatHit))
      ) {
        return false
      }
    }
    return true
  }
  if (a.game === GameId.PET && b.game === GameId.PET) {
    for (const p of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      if (a.pops[p] !== b.pops[p] || a.happinessPct[p] !== b.happinessPct[p]) {
        return false
      }
    }
    return true
  }
  return false
}
