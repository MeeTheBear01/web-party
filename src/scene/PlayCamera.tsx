import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { initialFishState, lerpAngleRad, type FishState } from '../core/games/fish'
import { GameId } from '../core/hub'
import { PlayerId } from '../core/player'
import { wx, wz } from './coords'
import { FISH_LAYER_LEFT, FISH_LAYER_RIGHT, FISH_LAYER_SHARED } from './fishLayers'
import type { PlayRuntime } from './playStore'

const FISH_CAM_BACK = 8.4
const FISH_CAM_HEIGHT = 4.2
const FISH_CAM_LOOK_Y = 0.95

const FISH_TOP_CAM = {
  /** Close high-angle top view: clearly shows character cast/pull motion, full rod, and fish. */
  lookAft: 1.85,
  lookY: 0.45,
  /** Above mid-boat so the character at stern (-1.14) and rod swing are large and centered. */
  camAft: -0.05,
  height: 5.4,
  fov: 58,
} as const

// Pre-allocated scratch vectors — zero heap allocations inside useFrame.
const _camPos = new THREE.Vector3()
const _lookAt = new THREE.Vector3()
const _topPos = new THREE.Vector3()
const _topLook = new THREE.Vector3()
const _celebPos = new THREE.Vector3()
const _celebLook = new THREE.Vector3()

function fishTopViewMix(lane: FishState['lanes'][PlayerId]) {
  if (!lane.casting) return 0
  if (lane.castPhase === 'walk') return lane.deckT
  return 1
}

function applyFishFollowCam(
  camera: THREE.PerspectiveCamera,
  lane: FishState['lanes'][PlayerId],
  heading: number,
  topMix: number,
  celebrateMix: number,
  player: PlayerId,
) {
  const bx = wx(lane.x)
  const bz = wz(lane.y)
  const fx = Math.sin(heading)
  const fz = Math.cos(heading)
  const sideX = Math.cos(heading)
  const sideZ = -Math.sin(heading)
  const sideSign = player === PlayerId.LEFT ? -1 : 1
  const { lookAft, lookY, camAft, height } = FISH_TOP_CAM

  _camPos.set(bx - fx * FISH_CAM_BACK, FISH_CAM_HEIGHT, bz - fz * FISH_CAM_BACK)
  _lookAt.set(bx, FISH_CAM_LOOK_Y, bz)

  if (topMix > 0.001) {
    _topPos.set(bx - fx * camAft, height, bz - fz * camAft)
    _topLook.set(bx - fx * lookAft, lookY, bz - fz * lookAft)
    _camPos.lerp(_topPos, topMix)
    _lookAt.lerp(_topLook, topMix)
  }

  if (celebrateMix > 0.001) {
    _celebPos.set(
      bx - fx * 3.55 + sideX * 0.7 * sideSign,
      2.05,
      bz - fz * 3.55 + sideZ * 0.7 * sideSign,
    )
    _celebLook.set(bx - fx * 1.14, 1.48, bz - fz * 1.14)
    _camPos.lerp(_celebPos, celebrateMix)
    _lookAt.lerp(_celebLook, celebrateMix)
  }

  camera.position.copy(_camPos)
  camera.lookAt(_lookAt)
  camera.updateMatrixWorld()
}

function FishSplitCamera({ runtimeRef }: { runtimeRef: RefObject<PlayRuntime> }) {
  const defaultCamera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)
  const leftCam = useRef(new THREE.PerspectiveCamera(42, 1, 0.18, 450))
  const rightCam = useRef(new THREE.PerspectiveCamera(42, 1, 0.18, 450))
  const initFish = initialFishState()
  const smoothHeading = useRef({
    [PlayerId.LEFT]: initFish.lanes[PlayerId.LEFT].heading,
    [PlayerId.RIGHT]: initFish.lanes[PlayerId.RIGHT].heading,
  })
  const smoothCeleb = useRef({
    [PlayerId.LEFT]: 0,
    [PlayerId.RIGHT]: 0,
  })
  const lastElapsed = useRef(0)

  useLayoutEffect(() => {
    defaultCamera.layers.disableAll()
    leftCam.current.layers.enable(FISH_LAYER_SHARED)
    leftCam.current.layers.enable(FISH_LAYER_LEFT)
    rightCam.current.layers.enable(FISH_LAYER_SHARED)
    rightCam.current.layers.enable(FISH_LAYER_RIGHT)
    gl.autoClear = false
    return () => {
      gl.autoClear = true
      defaultCamera.layers.enableAll()
    }
  }, [defaultCamera, gl])

  useFrame((_, dt) => {
    const fish = runtimeRef.current.fish
    if (fish.elapsedMs < lastElapsed.current) {
      smoothHeading.current[PlayerId.LEFT] = fish.lanes[PlayerId.LEFT].heading
      smoothHeading.current[PlayerId.RIGHT] = fish.lanes[PlayerId.RIGHT].heading
    }
    lastElapsed.current = fish.elapsedMs

    const w = Math.max(1, size.width)
    const h = Math.max(1, size.height)
    const half = Math.floor(w * 0.5)
    const lanes = fish.lanes
    const camBlend = 1 - Math.exp(-14 * dt)
    for (const id of [PlayerId.LEFT, PlayerId.RIGHT]) {
      smoothHeading.current[id] = lerpAngleRad(
        smoothHeading.current[id],
        lanes[id].heading,
        camBlend,
      )
      const targetCeleb = lanes[id].castPhase === 'celebrate' ? 1 : 0
      smoothCeleb.current[id] += (targetCeleb - smoothCeleb.current[id]) * Math.min(1, dt * 8)
    }

    const mixL = fishTopViewMix(lanes[PlayerId.LEFT])
    const mixR = fishTopViewMix(lanes[PlayerId.RIGHT])
    const celebL = smoothCeleb.current[PlayerId.LEFT]
    const celebR = smoothCeleb.current[PlayerId.RIGHT]
    const fovL = 40 + (FISH_TOP_CAM.fov - 40) * mixL - 12 * celebL
    const fovR = 40 + (FISH_TOP_CAM.fov - 40) * mixR - 12 * celebR
    if (leftCam.current.fov !== fovL || leftCam.current.aspect !== half / h) {
      leftCam.current.fov = fovL
      leftCam.current.aspect = half / h
      leftCam.current.updateProjectionMatrix()
    }
    if (rightCam.current.fov !== fovR || rightCam.current.aspect !== (w - half) / h) {
      rightCam.current.fov = fovR
      rightCam.current.aspect = (w - half) / h
      rightCam.current.updateProjectionMatrix()
    }

    applyFishFollowCam(
      leftCam.current,
      lanes[PlayerId.LEFT],
      smoothHeading.current[PlayerId.LEFT],
      mixL,
      celebL,
      PlayerId.LEFT,
    )
    applyFishFollowCam(
      rightCam.current,
      lanes[PlayerId.RIGHT],
      smoothHeading.current[PlayerId.RIGHT],
      mixR,
      celebR,
      PlayerId.RIGHT,
    )

    gl.setScissorTest(true)
    gl.clear()

    gl.setViewport(0, 0, half, h)
    gl.setScissor(0, 0, half, h)
    gl.render(scene, leftCam.current)

    gl.setViewport(half, 0, w - half, h)
    gl.setScissor(half, 0, w - half, h)
    gl.render(scene, rightCam.current)

    gl.setScissorTest(false)
    gl.setViewport(0, 0, w, h)
  }, 100)

  return null
}

/** Shared pan-and-zoom camera for the 20x14 Egg Hunt arena. */
function EggSharedCamera({ runtimeRef }: { runtimeRef: RefObject<PlayRuntime> }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const smoothPos = useRef(new THREE.Vector3(0, 11.2, 7.6))
  const smoothLook = useRef(new THREE.Vector3(0, 0.4, 0))

  useLayoutEffect(() => {
    const persp = camera as THREE.PerspectiveCamera
    persp.layers.enableAll()
    persp.fov = 44
    persp.position.copy(smoothPos.current)
    persp.lookAt(smoothLook.current)
    persp.updateProjectionMatrix()
  }, [camera])

  useFrame((_, dt) => {
    const state = runtimeRef.current.egg
    const l = state.players[PlayerId.LEFT]
    const r = state.players[PlayerId.RIGHT]

    const midX = THREE.MathUtils.clamp((l.x + r.x) * 0.5, -4.5, 4.5)
    const midZ = THREE.MathUtils.clamp((l.y + r.y) * 0.5, -2.6, 2.6)

    const aspect = Math.max(0.9, size.width / Math.max(1, size.height))
    const aspectScale = Math.max(1, 1.77 / aspect)
    const sep = Math.hypot((l.x - r.x) * 0.85, (l.y - r.y) * 1.25)
    const zoomT = THREE.MathUtils.clamp((sep - 3.5) / 14.5, 0, 1)

    const targetY = (10.2 + zoomT * 7.0) * aspectScale
    const targetBackZ = (7.0 + zoomT * 4.6) * aspectScale

    _camPos.set(midX * 0.72, targetY, midZ * 0.75 + targetBackZ)
    _lookAt.set(midX * 0.72, 0.35, midZ * 0.75 - 0.35)

    const blend = 1 - Math.exp(-5.5 * dt)
    smoothPos.current.lerp(_camPos, blend)
    smoothLook.current.lerp(_lookAt, blend)

    camera.position.copy(smoothPos.current)
    camera.lookAt(smoothLook.current)
  })

  return null
}

/** Overhead for pet, shared dynamic cam for egg, split behind-the-boat for fish. */
export function PlayCamera({
  game,
  runtimeRef,
}: {
  game: GameId
  runtimeRef: RefObject<PlayRuntime>
}) {
  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => {
    if (game === GameId.FISH || game === GameId.EGG) return
    const persp = camera as THREE.PerspectiveCamera
    persp.layers.enableAll()
    persp.fov = 42
    persp.position.set(0, 9.2, 6.4)
    persp.lookAt(0, 0.55, -0.55)
    persp.updateProjectionMatrix()
  }, [camera, game])

  if (game === GameId.FISH) return <FishSplitCamera runtimeRef={runtimeRef} />
  if (game === GameId.EGG) return <EggSharedCamera runtimeRef={runtimeRef} />
  return null
}
