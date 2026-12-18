import { Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { memo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { EggRules, initialEggState, type Egg, type EggState } from '../core/games/egg'
import { EGG_NEST_SPOTS, EGG_STAR_PLATFORMS } from '../core/games/eggMap'
import { biteNorm, fishBiteTiming, initialFishState, type FishKind } from '../core/games/fish'
import { initialPetState, type Treat as TreatData } from '../core/games/pet'
import { GameId } from '../core/hub'
import { PLAYER_COLORS, PlayerId } from '../core/player'
import { wx, wz } from './coords'
import { FishPlayerLayer, fishPlayerLayer } from './fishLayers'
import { Boat, type BoatMotion } from './kit/Boat'
import { BoatWake, type BoatWakeMotion } from './kit/BoatWake'
import { EggCourtyardScene, StarPlatform } from './kit/EggCourtyard'
import { EggMesh } from './kit/EggMesh'
import { PetYardScene, PondScene } from './kit/Environments'
import {
  FishActor,
  type FishBiteTimingMotion,
  type FishCelebrateMotion,
} from './kit/FishActor'
import { Kid, type KidMotion } from './kit/Kid'
import { Pet, type PetMotion } from './kit/Pet'
import { HeartFloater, PickupBurst, type BurstSpec } from './kit/PickupBurst'
import { Treat } from './kit/Treat'
import { WaterRingBurst } from './kit/WaterRingBurst'
import type { PlayRuntime } from './playStore'

let burstSeq = 0

function eggNearPlayer(px: number, py: number, state: EggState) {
  const r = EggRules.PICKUP_RADIUS * 1.35
  return state.eggs.some((e) => {
    const dx = px - e.x
    const dy = py - e.y
    return dx * dx + dy * dy <= r * r
  })
}

function sameIds<T extends { id: number }>(prev: T[], next: T[]): boolean {
  if (prev.length !== next.length) return false
  for (let i = 0; i < prev.length; i++) {
    if (prev[i].id !== next[i].id) return false
  }
  return true
}

function EggPlay({ runtimeRef }: { runtimeRef: RefObject<PlayRuntime> }) {
  const [eggs, setEggs] = useState<Egg[]>(() => initialEggState().eggs)
  const [bursts, setBursts] = useState<BurstSpec[]>([])
  const [activeNestSpot, setActiveNestSpot] = useState<number | null>(null)
  const shieldLeftRef = useRef<THREE.Mesh>(null)
  const shieldRightRef = useRef<THREE.Mesh>(null)
  const starLeftRef = useRef<THREE.Mesh>(null)
  const starRightRef = useRef<THREE.Mesh>(null)

  const eggsSnapshotRef = useRef<Egg[]>([])
  const eggPosMapRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const prevEggMap = useRef<Map<number, Egg>>(new Map())
  const prevScores = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const cheerUntil = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const lastNestRef = useRef<number | null>(null)

  const initEgg = initialEggState()
  const kidLeftRef = useRef<KidMotion>({
    x: initEgg.players[PlayerId.LEFT].x,
    z: initEgg.players[PlayerId.LEFT].y,
  })
  const kidRightRef = useRef<KidMotion>({
    x: initEgg.players[PlayerId.RIGHT].x,
    z: initEgg.players[PlayerId.RIGHT].y,
  })

  useFrame(({ clock }) => {
    const state = runtimeRef.current.egg
    const t = clock.elapsedTime

    eggPosMapRef.current.clear()
    for (const e of state.eggs) {
      eggPosMapRef.current.set(e.id, { x: e.x, y: e.y })
    }

    const nestIdx = state.activeNest ? state.activeNest.spotIndex : null
    if (nestIdx !== lastNestRef.current) {
      lastNestRef.current = nestIdx
      setActiveNestSpot(nestIdx)
    }

    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      const p = state.players[id]
      if (p.score > prevScores.current[id]) {
        prevScores.current[id] = p.score
        cheerUntil.current[id] = t + 0.75
      } else if (p.score < prevScores.current[id]) {
        prevScores.current[id] = p.score
      }
      const m = id === PlayerId.LEFT ? kidLeftRef.current : kidRightRef.current
      m.x = p.x
      m.z = p.y
      m.cheer = t < cheerUntil.current[id]
      m.reach = !m.cheer && p.stunMs <= 0 && eggNearPlayer(p.x, p.y, state)
      m.dash = p.dashMs > 0
      m.stun = p.stunMs > 0
      m.magnet = p.magnetMs > 0

      const shieldMesh = id === PlayerId.LEFT ? shieldLeftRef.current : shieldRightRef.current
      if (shieldMesh) {
        shieldMesh.visible = p.shieldMs > 0
        shieldMesh.position.set(p.x, 0.72, p.y)
        shieldMesh.rotation.y = t * 1.4
      }
      const starRing = id === PlayerId.LEFT ? starLeftRef.current : starRightRef.current
      if (starRing) {
        starRing.visible = p.starMs > 0
        starRing.position.set(p.x, 0.08, p.y)
        starRing.rotation.z = t * 2.5
      }
    }

    if (!sameIds(eggsSnapshotRef.current, state.eggs)) {
      const nowMap = new Map(state.eggs.map((e) => [e.id, e]))
      const added: BurstSpec[] = []
      for (const [id, egg] of prevEggMap.current) {
        if (!nowMap.has(id)) {
          const burstColor =
            egg.kind === 'bomb'
              ? '#ff4757'
              : egg.kind === 'rainbow'
                ? '#ff7ad9'
                : egg.kind === 'shield'
                  ? '#4ae0ff'
                  : egg.kind === 'gold' || egg.kind === 'chick' || egg.kind === 'star'
                    ? '#f2c14e'
                    : '#52b8ff'
          added.push({
            id: burstSeq++,
            at: [egg.x, 0.45, egg.y],
            color: burstColor,
            t0: t,
          })
        }
      }
      for (const e of state.eggs) {
        if (!prevEggMap.current.has(e.id)) {
          added.push({
            id: burstSeq++,
            at: [e.x, 0.2, e.y],
            color: e.dropped ? '#ffe066' : '#c4a882',
            t0: t,
          })
        }
      }
      prevEggMap.current = nowMap
      eggsSnapshotRef.current = [...state.eggs]
      setEggs(eggsSnapshotRef.current)
      if (added.length) {
        setBursts((b) => [...b.filter((x) => t - x.t0 < 0.75).slice(-14), ...added])
      }
    }
  })

  const nestSpot = activeNestSpot !== null ? EGG_NEST_SPOTS[activeNestSpot] : null

  return (
    <>
      <Kid
        x={initEgg.players[PlayerId.LEFT].x}
        z={initEgg.players[PlayerId.LEFT].y}
        color={PLAYER_COLORS[PlayerId.LEFT]}
        model="boy"
        rigged
        motionRef={kidLeftRef}
      />
      <Kid
        x={initEgg.players[PlayerId.RIGHT].x}
        z={initEgg.players[PlayerId.RIGHT].y}
        color={PLAYER_COLORS[PlayerId.RIGHT]}
        model="girl"
        motionRef={kidRightRef}
      />
      {/* Player active shield bubbles & star x2 rings */}
      <mesh ref={shieldLeftRef} visible={false}>
        <sphereGeometry args={[0.78, 20, 16]} />
        <meshStandardMaterial
          color="#5ce1ff"
          emissive="#1fb6ff"
          emissiveIntensity={0.6}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={shieldRightRef} visible={false}>
        <sphereGeometry args={[0.78, 20, 16]} />
        <meshStandardMaterial
          color="#5ce1ff"
          emissive="#1fb6ff"
          emissiveIntensity={0.6}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={starLeftRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.56, 0.72, 24]} />
        <meshBasicMaterial color="#ffe142" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={starRightRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.56, 0.72, 24]} />
        <meshBasicMaterial color="#ffe142" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {EGG_STAR_PLATFORMS.map((spot, i) => (
        <StarPlatform key={`star-plat-${i}`} spot={spot} active={activeNestSpot === i} />
      ))}
      {nestSpot && (
        <group position={[nestSpot.x, 0.03, nestSpot.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[nestSpot.radius - 0.18, nestSpot.radius + 0.06, 36]} />
            <meshBasicMaterial color="#ffe066" transparent opacity={0.85} />
          </mesh>
          <Sparkles
            count={28}
            position={[0, 0.9, 0]}
            size={3}
            speed={0.6}
            opacity={0.75}
            color="#ffe066"
            scale={[nestSpot.radius * 1.6, 1.8, nestSpot.radius * 1.6]}
          />
        </group>
      )}
      {eggs.map((egg) => (
        <EggMesh
          key={egg.id}
          id={egg.id}
          x={egg.x}
          y={egg.kind === 'gold' || egg.kind === 'rainbow' ? 0.5 : egg.kind === 'chick' ? 0.35 : 0.4}
          z={egg.y}
          kind={egg.kind}
          seed={egg.id}
          posMapRef={eggPosMapRef}
        />
      ))}
      {bursts.map((b) => (
        <PickupBurst key={b.id} burst={b} />
      ))}
    </>
  )
}

const FISH_SPLASH_RECORD = '#7dffb2'
const FISH_SPLASH_CATCH = '#9ed9b8'

type BiteView = { active: boolean; x: number; z: number; kind?: FishKind }
type CaughtView = { active: boolean; kind?: FishKind }

function FishPlay({ runtimeRef }: { runtimeRef: RefObject<PlayRuntime> }) {
  const init = initialFishState()
  const [bites, setBites] = useState<Record<PlayerId, BiteView>>({
    [PlayerId.LEFT]: { active: false, x: 0, z: 0 },
    [PlayerId.RIGHT]: { active: false, x: 0, z: 0 },
  })
  const [caughts, setCaughts] = useState<Record<PlayerId, CaughtView>>({
    [PlayerId.LEFT]: { active: false },
    [PlayerId.RIGHT]: { active: false },
  })
  const [splashes, setSplashes] = useState<BurstSpec[]>([])
  const [castRings, setCastRings] = useState<{ id: number; at: [number, number, number]; t0: number }[]>([])

  const boatLeftRef = useRef<BoatMotion>({
    x: wx(init.lanes[PlayerId.LEFT].x),
    z: wz(init.lanes[PlayerId.LEFT].y),
    heading: init.lanes[PlayerId.LEFT].heading,
  })
  const boatRightRef = useRef<BoatMotion>({
    x: wx(init.lanes[PlayerId.RIGHT].x),
    z: wz(init.lanes[PlayerId.RIGHT].y),
    heading: init.lanes[PlayerId.RIGHT].heading,
  })
  const wakeLeftRef = useRef<BoatWakeMotion>({
    x: wx(init.lanes[PlayerId.LEFT].x),
    z: wz(init.lanes[PlayerId.LEFT].y),
    heading: init.lanes[PlayerId.LEFT].heading,
    speed: 0,
  })
  const wakeRightRef = useRef<BoatWakeMotion>({
    x: wx(init.lanes[PlayerId.RIGHT].x),
    z: wz(init.lanes[PlayerId.RIGHT].y),
    heading: init.lanes[PlayerId.RIGHT].heading,
    speed: 0,
  })
  const kidLeftRef = useRef<KidMotion>({
    x: 0,
    z: 0,
    facing: 0,
    fishing: {
      active: false,
      biteActive: false,
      reeling: false,
      pull: 0,
      lineEnd: [0, 0.12, 0],
      viewSide: -1,
    },
  })
  const kidRightRef = useRef<KidMotion>({
    x: 0,
    z: 0,
    facing: 0,
    fishing: {
      active: false,
      biteActive: false,
      reeling: false,
      pull: 0,
      lineEnd: [0, 0.12, 0],
      viewSide: 1,
    },
  })
  const deckGroupLeft = useRef<THREE.Group>(null)
  const deckGroupRight = useRef<THREE.Group>(null)

  const prevPos = useRef({
    [PlayerId.LEFT]: { x: init.lanes[PlayerId.LEFT].x, y: init.lanes[PlayerId.LEFT].y },
    [PlayerId.RIGHT]: { x: init.lanes[PlayerId.RIGHT].x, y: init.lanes[PlayerId.RIGHT].y },
  })
  const prevBite = useRef<Record<PlayerId, boolean>>({
    [PlayerId.LEFT]: false,
    [PlayerId.RIGHT]: false,
  })
  const lastBiteSpot = useRef<Record<PlayerId, { x: number; y: number }>>({
    [PlayerId.LEFT]: { x: 0.5, y: 0.5 },
    [PlayerId.RIGHT]: { x: 0.5, y: 0.5 },
  })
  const prevScore = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const prevBiggest = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const prevLineOut = useRef({ [PlayerId.LEFT]: false, [PlayerId.RIGHT]: false })
  const prevMissAt = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const castSwingPulse = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const biteTimingLeftRef = useRef<FishBiteTimingMotion>({
    approachProgress: 0,
    strikeRemaining: 1,
    inStrikeWindow: false,
  })
  const biteTimingRightRef = useRef<FishBiteTimingMotion>({
    approachProgress: 0,
    strikeRemaining: 1,
    inStrikeWindow: false,
  })
  const celebratePosLeftRef = useRef<FishCelebrateMotion>({ x: 0, y: 1.9, z: 0, yaw: 0 })
  const celebratePosRightRef = useRef<FishCelebrateMotion>({ x: 0, y: 1.9, z: 0, yaw: 0 })
  const lastBiteActive = useRef<Record<PlayerId, { active: boolean; kind?: FishKind }>>({
    [PlayerId.LEFT]: { active: false, kind: undefined },
    [PlayerId.RIGHT]: { active: false, kind: undefined },
  })
  const lastCaughtActive = useRef<Record<PlayerId, { active: boolean; kind?: FishKind }>>({
    [PlayerId.LEFT]: { active: false, kind: undefined },
    [PlayerId.RIGHT]: { active: false, kind: undefined },
  })

  const fpRodLeft = useRef<THREE.Group>(null)
  const fpRodRight = useRef<THREE.Group>(null)

  useFrame(({ clock }, dt) => {
    const state = runtimeRef.current.fish
    const reel = runtimeRef.current.fishReel
    const t = clock.elapsedTime

    if (state.elapsedMs < 20) {
      for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
        const lane = state.lanes[id]
        prevScore.current[id] = lane.score
        prevBiggest.current[id] = lane.biggest
        prevBite.current[id] = lane.bite != null
        prevLineOut.current[id] = lane.lineOut
        prevMissAt.current[id] = lane.lastMissAtMs ?? 0
      }
    }

    const newSplashes: BurstSpec[] = []
    const newRings: { id: number; at: [number, number, number]; t0: number }[] = []
    let biteChanged = false
    let caughtChanged = false

    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      const lane = state.lanes[id]
      const x = wx(lane.x)
      const z = wz(lane.y)
      const prev = prevPos.current[id]
      const speed = Math.hypot(lane.x - prev.x, lane.y - prev.y) / Math.max(0.001, dt) * 2
      prev.x = lane.x
      prev.y = lane.y

      const boatM = id === PlayerId.LEFT ? boatLeftRef.current : boatRightRef.current
      boatM.x = x
      boatM.z = z
      boatM.heading = lane.heading

      const wakeM = id === PlayerId.LEFT ? wakeLeftRef.current : wakeRightRef.current
      wakeM.x = x
      wakeM.z = z
      wakeM.heading = lane.heading
      wakeM.speed = speed

      const deckG = id === PlayerId.LEFT ? deckGroupLeft.current : deckGroupRight.current
      if (deckG) {
        deckG.position.z = lane.casting ? 0.34 - lane.deckT * 1.48 : 0.34
        deckG.rotation.y = lane.casting && lane.deckT > 0.2 ? Math.PI : 0
      }

      const fpRod = id === PlayerId.LEFT ? fpRodLeft.current : fpRodRight.current
      if (fpRod) {
        fpRod.visible = false
      }

      castSwingPulse.current[id] = Math.max(0, castSwingPulse.current[id] - dt * 2.8)
      if (lane.lineOut && !prevLineOut.current[id]) {
        castSwingPulse.current[id] = 1
        const h = lane.heading
        const sternWx = x - Math.sin(h) * 1.35
        const sternWz = z - Math.cos(h) * 1.35
        newRings.push({
          id: burstSeq++,
          at: [sternWx - Math.sin(h) * 2.2, 0.08, sternWz - Math.cos(h) * 2.2],
          t0: t,
        })
      }
      prevLineOut.current[id] = lane.lineOut

      const bite = biteNorm(lane)
      const fishX = wx(bite.x)
      const fishZ = wz(bite.y)

      const kidM = id === PlayerId.LEFT ? kidLeftRef.current : kidRightRef.current
      const celebrating = lane.castPhase === 'celebrate' && lane.caught != null
      kidM.cheer = celebrating
      if (kidM.fishing) {
        kidM.fishing.active = lane.casting && lane.deckT > 0.15 && !celebrating
        kidM.fishing.biteActive = lane.bite != null || lane.fight != null
        kidM.fishing.reeling = reel[id].reeling || lane.castPhase === 'fight'
        kidM.fishing.pull = lane.fight ? lane.fight.tension : reel[id].pull
        kidM.fishing.castPhase = lane.castPhase === 'celebrate' ? 'aim' : lane.castPhase
        kidM.fishing.deckT = lane.deckT
        kidM.fishing.castSwing = castSwingPulse.current[id]
        const hasTarget = lane.bite != null || lane.fight != null
        kidM.fishing.lineEnd[0] = hasTarget ? fishX : x - Math.sin(lane.heading) * 3.6
        kidM.fishing.lineEnd[1] = 0.12
        kidM.fishing.lineEnd[2] = hasTarget ? fishZ : z - Math.cos(lane.heading) * 3.6
      }

      const celebPos = id === PlayerId.LEFT ? celebratePosLeftRef.current : celebratePosRightRef.current
      celebPos.x = x - Math.sin(lane.heading) * 1.14
      celebPos.y = 1.92
      celebPos.z = z - Math.cos(lane.heading) * 1.14
      // FishActor aligns every fish's length along local X, so lane.heading displays its side profile.
      celebPos.yaw = lane.heading

      const caughtKind = lane.caught?.kind
      if (
        lastCaughtActive.current[id].active !== celebrating ||
        lastCaughtActive.current[id].kind !== caughtKind
      ) {
        lastCaughtActive.current[id] = { active: celebrating, kind: caughtKind }
        caughtChanged = true
      }

      if (lane.score < prevScore.current[id] || lane.biggest < prevBiggest.current[id]) {
        prevScore.current[id] = lane.score
        prevBiggest.current[id] = lane.biggest
      }

      const had = prevBite.current[id]
      const has = lane.bite != null || lane.fight != null
      if (lane.bite || lane.fight) lastBiteSpot.current[id] = bite
      const spot = lastBiteSpot.current[id]
      const sx = wx(spot.x)
      const sz = wz(spot.y)

      const timingM = id === PlayerId.LEFT ? biteTimingLeftRef.current : biteTimingRightRef.current
      if (lane.fight) {
        timingM.approachProgress = 1
        timingM.strikeRemaining = lane.fight.pulling ? 0.2 : 0.85
        timingM.inStrikeWindow = true
        timingM.fighting = true
        timingM.pulling = lane.fight.pulling
      } else if (lane.bite) {
        const bt = fishBiteTiming(lane.bite, state.elapsedMs)
        timingM.approachProgress = bt.approachProgress
        timingM.strikeRemaining = bt.strikeRemaining
        timingM.inStrikeWindow = bt.inStrikeWindow
        timingM.fighting = false
        timingM.pulling = false
      } else {
        timingM.approachProgress = 0
        timingM.strikeRemaining = 1
        timingM.inStrikeWindow = false
        timingM.fighting = false
        timingM.pulling = false
      }

      if (has && !had) {
        newSplashes.push({ id: burstSeq++, at: [sx, 0.25, sz], color: '#a8e8ff', t0: t })
      }
      const missAt = lane.lastMissAtMs ?? 0
      if (missAt > prevMissAt.current[id]) {
        prevMissAt.current[id] = missAt
        const mx = had ? sx : x - Math.sin(lane.heading) * 3.6
        const mz = had ? sz : z - Math.cos(lane.heading) * 3.6
        newSplashes.push({ id: burstSeq++, at: [mx, 0.35, mz], color: '#ff6b6b', t0: t })
      } else if (had && !has && lane.score === prevScore.current[id]) {
        newSplashes.push({ id: burstSeq++, at: [sx, 0.35, sz], color: '#ff6b6b', t0: t })
      }
      if (lane.score > prevScore.current[id]) {
        const isRecord = lane.biggest > prevBiggest.current[id]
        prevScore.current[id] = lane.score
        if (isRecord) {
          prevBiggest.current[id] = lane.biggest
          newSplashes.push({ id: burstSeq++, at: [sx, 0.55, sz], color: FISH_SPLASH_RECORD, t0: t })
        } else {
          newSplashes.push({ id: burstSeq++, at: [sx, 0.42, sz], color: FISH_SPLASH_CATCH, t0: t })
        }
      }
      prevBite.current[id] = has

      const activeBite = Boolean(lane.lineOut && (lane.bite || lane.fight))
      const kind = (lane.bite ?? lane.fight)?.kind
      if (
        lastBiteActive.current[id].active !== activeBite ||
        lastBiteActive.current[id].kind !== kind
      ) {
        lastBiteActive.current[id] = { active: activeBite, kind }
        biteChanged = true
      }
    }

    if (biteChanged) {
      const nextBites: Record<PlayerId, BiteView> = {
        [PlayerId.LEFT]: { active: false, x: 0, z: 0 },
        [PlayerId.RIGHT]: { active: false, x: 0, z: 0 },
      }
      for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
        const lane = state.lanes[id]
        const target = lane.bite ?? lane.fight
        if (lane.lineOut && target) {
          const b = biteNorm(lane)
          nextBites[id] = { active: true, x: wx(b.x), z: wz(b.y), kind: target.kind }
        }
      }
      setBites(nextBites)
    }

    if (caughtChanged) {
      const nextCaughts: Record<PlayerId, CaughtView> = {
        [PlayerId.LEFT]: { active: false },
        [PlayerId.RIGHT]: { active: false },
      }
      for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
        const lane = state.lanes[id]
        if (lane.castPhase === 'celebrate' && lane.caught) {
          nextCaughts[id] = { active: true, kind: lane.caught.kind }
        }
      }
      setCaughts(nextCaughts)
    }

    if (newSplashes.length) {
      setSplashes((s) => [...s.filter((item) => t - item.t0 < 0.8).slice(-10), ...newSplashes])
    }
    if (newRings.length) {
      setCastRings((c) => [...c.filter((item) => t - item.t0 < 1.2).slice(-6), ...newRings])
    }
  })

  return (
    <>
      {[PlayerId.LEFT, PlayerId.RIGHT].map((id) => {
        const isLeft = id === PlayerId.LEFT
        const laneInit = init.lanes[id]
        const boatM = isLeft ? boatLeftRef : boatRightRef
        const wakeM = isLeft ? wakeLeftRef : wakeRightRef
        const kidM = isLeft ? kidLeftRef : kidRightRef
        const deckG = isLeft ? deckGroupLeft : deckGroupRight
        const bite = bites[id]
        const caught = caughts[id]
        const layer = fishPlayerLayer(id)
        const structKey =
          (bite.active ? (bite.kind ?? 1) * 10 : 0) + (caught.active ? (caught.kind ?? 1) * 100 : 0)
        return (
          <FishPlayerLayer key={id} layer={layer} structureKey={structKey}>
            <BoatWake motionRef={wakeM} />
            <Boat
              x={wx(laneInit.x)}
              z={wz(laneInit.y)}
              heading={laneInit.heading}
              color={PLAYER_COLORS[id]}
              motionRef={boatM}
            >
              <group ref={deckG} position={[0, 0.38, 0.34]} scale={0.76}>
                <Kid
                  x={0}
                  z={0}
                  color={PLAYER_COLORS[id]}
                  facing={0}
                  angler
                  model={isLeft ? 'boy' : 'girl'}
                  motionRef={kidM}
                />
              </group>
              <group ref={isLeft ? fpRodLeft : fpRodRight} position={[0.36, 1.16, -1.62]} visible={false}>
                <mesh position={[0, 0.04, -0.58]} rotation={[Math.PI / 2 - 0.16, 0, 0]}>
                  <cylinderGeometry args={[0.012, 0.028, 1.35, 10]} />
                  <meshStandardMaterial color="#8d5524" roughness={0.45} />
                </mesh>
                <mesh position={[0, -0.02, -0.14]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.04, 0.04, 0.1, 12]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.15, -1.24]}>
                  <sphereGeometry args={[0.022, 8, 8]} />
                  <meshStandardMaterial color="#ff5e5e" emissive="#ff3b3b" emissiveIntensity={0.6} />
                </mesh>
              </group>
            </Boat>
            {bite.active && (
              <>
                <Sparkles
                  count={20}
                  position={[bite.x, 0.35, bite.z]}
                  size={2.2}
                  speed={0.35}
                  opacity={0.55}
                  color="#9ee8ff"
                  scale={[2.5, 1.2, 2.5]}
                />
                <FishActor
                  x={bite.x}
                  z={bite.z}
                  active
                  kind={bite.kind}
                  timingRef={isLeft ? biteTimingLeftRef : biteTimingRightRef}
                  hideFish
                />
              </>
            )}
            {caught.active && (
              <FishActor
                x={0}
                z={0}
                active
                kind={caught.kind}
                celebrate
                celebratePosRef={isLeft ? celebratePosLeftRef : celebratePosRightRef}
              />
            )}
          </FishPlayerLayer>
        )
      })}
      {splashes.map((b) => (
        <PickupBurst
          key={b.id}
          burst={b}
          duration={
            b.color === FISH_SPLASH_RECORD ? 0.7 : b.color === FISH_SPLASH_CATCH ? 0.52 : 0.45
          }
        />
      ))}
      {castRings.map((r) => (
        <WaterRingBurst key={r.id} position={r.at} duration={1.1} maxScale={2.8} />
      ))}
    </>
  )
}

function PetPlay({ runtimeRef }: { runtimeRef: RefObject<PlayRuntime> }) {
  const init = initialPetState()
  const [treats, setTreats] = useState<TreatData[]>(() => init.treats)
  const [hearts, setHearts] = useState<{ id: number; at: [number, number, number]; t0: number }[]>([])
  const [pops, setPops] = useState<BurstSpec[]>([])

  const treatsSnapshotRef = useRef<TreatData[]>([])
  const treatPosMapRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const feedPulse = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const prevHappy = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })
  const prevPops = useRef({ [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 })

  const petLeftRef = useRef<PetMotion>({
    x: wx(init.lanes[PlayerId.LEFT].x),
    z: wz(init.lanes[PlayerId.LEFT].y),
    lift: 0,
    happiness: 0,
    feedPulse: 0,
  })
  const petRightRef = useRef<PetMotion>({
    x: wx(init.lanes[PlayerId.RIGHT].x),
    z: wz(init.lanes[PlayerId.RIGHT].y),
    lift: 0,
    happiness: 0,
    feedPulse: 0,
  })

  useFrame(({ clock }) => {
    const state = runtimeRef.current.pet
    const t = clock.elapsedTime

    treatPosMapRef.current.clear()
    for (const tr of state.treats) {
      treatPosMapRef.current.set(tr.id, { x: tr.x, y: tr.y })
    }

    const newHearts: { id: number; at: [number, number, number]; t0: number }[] = []
    const newPops: BurstSpec[] = []

    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      const lane = state.lanes[id]
      const popped = lane.pops > prevPops.current[id]
      if (popped || lane.happiness > prevHappy.current[id] + 0.05) {
        feedPulse.current[id] += 1
        newHearts.push({
          id: burstSeq++,
          at: [wx(lane.x), 0.9 + lane.happiness * 0.3, wz(lane.y)],
          t0: t,
        })
      }
      if (popped) {
        newPops.push({
          id: burstSeq++,
          at: [wx(lane.x), 0.6, wz(lane.y)],
          color: '#ffd27a',
          t0: t,
        })
      }
      prevHappy.current[id] = lane.happiness
      prevPops.current[id] = lane.pops

      let treatX: number | undefined
      let treatZ: number | undefined
      let bestD = Infinity
      for (const tr of state.treats) {
        if (tr.lane !== id) continue
        const d = (tr.x - lane.x) ** 2 + (tr.y - lane.y) ** 2
        if (d < bestD) {
          bestD = d
          treatX = wx(tr.x)
          treatZ = wz(tr.y)
        }
      }

      const pm = id === PlayerId.LEFT ? petLeftRef.current : petRightRef.current
      pm.x = wx(lane.x)
      pm.z = wz(lane.y)
      pm.lift = lane.happiness * 0.2
      pm.happiness = lane.happiness
      pm.treatX = treatX
      pm.treatZ = treatZ
      pm.feedPulse = feedPulse.current[id]
      pm.dash = lane.dashMs > 0
    }

    if (newHearts.length) {
      setHearts((h) => [...h.filter((item) => t - item.t0 < 1.3).slice(-8), ...newHearts])
    }
    if (newPops.length) {
      setPops((p) => [...p.filter((item) => t - item.t0 < 1.0).slice(-5), ...newPops])
    }
    if (!sameIds(treatsSnapshotRef.current, state.treats)) {
      treatsSnapshotRef.current = [...state.treats]
      setTreats(treatsSnapshotRef.current)
    }
  })

  return (
    <>
      <Pet
        x={wx(init.lanes[PlayerId.LEFT].x)}
        z={wz(init.lanes[PlayerId.LEFT].y)}
        color={PLAYER_COLORS[PlayerId.LEFT]}
        motionRef={petLeftRef}
      />
      <Pet
        x={wx(init.lanes[PlayerId.RIGHT].x)}
        z={wz(init.lanes[PlayerId.RIGHT].y)}
        color={PLAYER_COLORS[PlayerId.RIGHT]}
        motionRef={petRightRef}
      />
      {treats.map((t) => (
        <Treat
          key={t.id}
          id={t.id}
          x={wx(t.x)}
          z={wz(t.y)}
          gold={t.gold}
          posMapRef={treatPosMapRef}
        />
      ))}
      {hearts.map((h) => (
        <HeartFloater key={h.id} at={h.at} t0={h.t0} />
      ))}
      {pops.map((b) => (
        <PickupBurst key={b.id} burst={b} duration={0.9} />
      ))}
    </>
  )
}

export const PlayArena = memo(function PlayArena({
  game,
  runtimeRef,
}: {
  game: GameId
  runtimeRef: RefObject<PlayRuntime>
}) {
  return (
    <>
      {game === GameId.EGG ? (
        <EggCourtyardScene />
      ) : game === GameId.FISH ? (
        <PondScene />
      ) : (
        <PetYardScene />
      )}
      {game === GameId.PET && (
        <>
          <mesh position={[-5.35, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.35, 7.2]} />
            <meshStandardMaterial color="#e23d3d" transparent opacity={0.35} />
          </mesh>
          <mesh position={[5.35, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.35, 7.2]} />
            <meshStandardMaterial color="#2e9e4f" transparent opacity={0.35} />
          </mesh>
          <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.06, 7.2]} />
            <meshStandardMaterial color="#9fdbff" transparent opacity={0.5} />
          </mesh>
        </>
      )}
      <Sparkles count={45} scale={[10, 2, 6]} size={1.5} speed={0.15} opacity={0.2} />
      {game === GameId.EGG ? (
        <EggPlay runtimeRef={runtimeRef} />
      ) : game === GameId.FISH ? (
        <FishPlay runtimeRef={runtimeRef} />
      ) : (
        <PetPlay runtimeRef={runtimeRef} />
      )}
    </>
  )
})
