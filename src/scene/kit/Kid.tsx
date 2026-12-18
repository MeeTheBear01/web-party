import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { CharacterAnimationDriver, type ClipName } from '../../components/game/CharacterAnimations'
import { FishingRodProp } from '../../components/game/FishingRodProp'
import { useToyMaterials } from './toon'
import type { V3 } from './utils'

export const GIRL_CHARACTER_URL = '/models/character/character-girl.glb'
export const BOY_CHARACTER_URL = '/models/character/character.glb?v=3'

const Y_AXIS = new THREE.Vector3(0, 1, 0)
const UNIT_Y = new THREE.Vector3(0, 1, 0)
const _parentScale = new THREE.Vector3()
const _decompPos = new THREE.Vector3()
const _decompQuat = new THREE.Quaternion()
const _rodDir = new THREE.Vector3()
const _poseEuler = new THREE.Euler()
const _poseQuat = new THREE.Quaternion()

function fitCharacter(scene: THREE.Object3D, yaw = 0) {
  const cloned = cloneSkeleton(scene)
  cloned.rotation.y = yaw
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true
      obj.receiveShadow = true
    }
  })
  cloned.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(cloned)
  const size = new THREE.Vector3()
  box.getSize(size)
  if (size.y > 0.01 && (Math.abs(size.y - 1.48) > 0.15 || Math.abs(box.min.y) > 0.05)) {
    const s = 1.48 / size.y
    cloned.scale.multiplyScalar(s)
    cloned.updateMatrixWorld(true)
    const scaledBox = new THREE.Box3().setFromObject(cloned)
    cloned.position.y -= scaledBox.min.y
  }
  return cloned
}

function poseBone(
  obj: THREE.Object3D | null,
  x: number,
  y: number,
  z: number,
  rest: Map<THREE.Object3D, THREE.Quaternion>,
) {
  if (!obj) return
  const base = rest.get(obj)
  if (!base) {
    obj.rotation.set(x, y, z)
    return
  }
  // Toy-rig angles crumple a Mixamo bind pose. Keep that pose and add only a short step.
  const step = Math.max(-0.55, Math.min(0.55, x)) * 0.45
  _poseEuler.set(step, 0, 0)
  obj.quaternion.copy(base).multiply(_poseQuat.setFromEuler(_poseEuler))
}

/**
 * Place a unit-height cylinder (Y) as child of `space` so it spans two world points with a
 * consistent world-space radius. Zero per-frame heap allocations.
 */
function placeRodWorld(
  mesh: THREE.Mesh,
  aWorld: THREE.Vector3,
  bWorld: THREE.Vector3,
  space: THREE.Object3D,
  worldRadius: number,
  aLocal: THREE.Vector3,
  bLocal: THREE.Vector3,
) {
  space.updateWorldMatrix(true, false)
  aLocal.copy(aWorld)
  bLocal.copy(bWorld)
  space.worldToLocal(aLocal)
  space.worldToLocal(bLocal)
  _rodDir.subVectors(bLocal, aLocal)
  const len = _rodDir.length()
  if (len < 0.03) {
    mesh.visible = false
    return
  }
  mesh.visible = true
  _rodDir.multiplyScalar(1 / len)
  mesh.position.set(
    (aLocal.x + bLocal.x) * 0.5,
    (aLocal.y + bLocal.y) * 0.5,
    (aLocal.z + bLocal.z) * 0.5,
  )
  mesh.quaternion.setFromUnitVectors(UNIT_Y, _rodDir)
  space.matrixWorld.decompose(_decompPos, _decompQuat, _parentScale)
  const s =
    (Math.abs(_parentScale.x) + Math.abs(_parentScale.y) + Math.abs(_parentScale.z)) / 3 || 1
  const radial = worldRadius / s
  mesh.scale.set(radial, len, radial)
}

export type FishingMotion = {
  active?: boolean
  biteActive: boolean
  reeling: boolean
  pull: number
  castPhase?: 'walk' | 'aim' | 'fishing' | 'fight'
  deckT?: number
  /** 0..1 forward cast animation (decays in scene). */
  castSwing?: number
  /** World-space line end at the pond (rod tip / splash). */
  lineEnd: V3
  /** Matches PlayCamera shoulder side — tips rod slightly toward lens for profile. */
  viewSide?: -1 | 1
}

export type KidMotion = {
  x: number
  z: number
  facing?: number
  cheer?: boolean
  reach?: boolean
  dash?: boolean
  stun?: boolean
  magnet?: boolean
  fishing?: FishingMotion
}

/** TV-readable rod: thick pole from reel grip toward lineEnd, bright line to splash. */
function FishingRodVisual({
  space,
  armL,
  armR,
  handR,
  motion,
  motionRef,
  reelPulse,
}: {
  space: RefObject<THREE.Group | null>
  armL: RefObject<THREE.Object3D | null>
  armR: RefObject<THREE.Object3D | null>
  handR?: RefObject<THREE.Object3D | null>
  motion?: FishingMotion
  motionRef?: RefObject<KidMotion>
  reelPulse: RefObject<number>
}) {
  const poleLow = useRef<THREE.Mesh>(null)
  const poleHigh = useRef<THREE.Mesh>(null)
  const lineRef = useRef<THREE.Mesh>(null)
  const bobberRef = useRef<THREE.Group>(null)
  const grip = useRef(new THREE.Vector3())
  const gripL = useRef(new THREE.Vector3())
  const rodTip = useRef(new THREE.Vector3())
  const bend = useRef(new THREE.Vector3())
  const end = useRef(new THREE.Vector3())
  const la = useRef(new THREE.Vector3())
  const lb = useRef(new THREE.Vector3())
  const rodDir = useRef(new THREE.Vector3())
  const rodAcross = useRef(new THREE.Vector3())

  useFrame(({ clock }) => {
    const fMotion = motionRef?.current?.fishing ?? motion
    const visible = Boolean(fMotion && fMotion.active !== false)
    if (
      !poleLow.current ||
      !poleHigh.current ||
      !lineRef.current
    )
      return
    if (!visible || !fMotion || !space.current || !armL.current || !armR.current) {
      poleLow.current.visible = false
      poleHigh.current.visible = false
      lineRef.current.visible = false
      if (bobberRef.current) bobberRef.current.visible = false
      return
    }
    if (handR?.current) {
      handR.current.updateWorldMatrix(true, false)
      grip.current.set(-0.016, 0.068, -0.012)
      handR.current.localToWorld(grip.current)
    } else {
      armR.current.updateWorldMatrix(true, true)
      grip.current.set(0.02, -0.29, -0.12)
      armR.current.localToWorld(grip.current)
    }
    armL.current.updateWorldMatrix(true, true)
    gripL.current.set(-0.02, -0.28, -0.22)
    armL.current.localToWorld(gripL.current)
    end.current.set(fMotion.lineEnd[0], fMotion.lineEnd[1], fMotion.lineEnd[2])
    rodTip.current.copy(grip.current).lerp(end.current, 0.72)
    const pullBend = fMotion.biteActive ? 0.09 + fMotion.pull * 0.26 : 0.04
    const reelWobble = reelPulse.current * 0.05
    bend.current.copy(grip.current).lerp(rodTip.current, 0.48)
    bend.current.y += pullBend + reelWobble
    const viewSide = fMotion.viewSide ?? 1
    rodDir.current.subVectors(end.current, grip.current)
    if (rodDir.current.lengthSq() > 1e-6) {
      rodDir.current.normalize()
      rodAcross.current.crossVectors(rodDir.current, Y_AXIS).normalize()
      if (rodAcross.current.lengthSq() < 1e-6) {
        rodAcross.current.set(viewSide, 0, 0)
      }
      bend.current.addScaledVector(rodAcross.current, viewSide * 0.18)
      rodTip.current.addScaledVector(rodAcross.current, viewSide * 0.08)
    }
    bend.current.z += fMotion.reeling
      ? Math.sin(clock.elapsedTime * 28) * 0.03 * reelPulse.current
      : 0
    const parent = space.current
    placeRodWorld(poleLow.current, grip.current, bend.current, parent, 0.042, la.current, lb.current)
    placeRodWorld(poleHigh.current, bend.current, rodTip.current, parent, 0.032, la.current, lb.current)
    placeRodWorld(lineRef.current, rodTip.current, end.current, parent, 0.016, la.current, lb.current)
    if (bobberRef.current) {
      bobberRef.current.visible = lineRef.current.visible
      if (lineRef.current.visible) {
        const dip = fMotion.biteActive
          ? Math.sin(clock.elapsedTime * 16) * 0.08
          : Math.sin(clock.elapsedTime * 3) * 0.02
        bobberRef.current.position.copy(lb.current)
        bobberRef.current.position.y += dip
      }
    }
  }, 2)

  return (
    <>
      <mesh ref={poleLow} castShadow frustumCulled={false} renderOrder={6}>
        <cylinderGeometry args={[1, 0.88, 1, 10]} />
        <meshStandardMaterial
          color="#c46b2a"
          roughness={0.42}
          emissive="#8f4018"
          emissiveIntensity={0.28}
        />
      </mesh>
      <mesh ref={poleHigh} castShadow frustumCulled={false} renderOrder={6}>
        <cylinderGeometry args={[0.88, 0.55, 1, 10]} />
        <meshStandardMaterial
          color="#a85a22"
          roughness={0.42}
          emissive="#7a3814"
          emissiveIntensity={0.22}
        />
      </mesh>
      <mesh ref={lineRef} frustumCulled={false} renderOrder={7}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial
          color="#fff4a8"
          roughness={0.2}
          emissive="#ffe566"
          emissiveIntensity={0.55}
          transparent
          opacity={0.95}
        />
      </mesh>
      <group ref={bobberRef} frustumCulled={false} renderOrder={8}>
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.095, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial color="#ff4757" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.095, 12, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
      </group>
    </>
  )
}

/** Handle + reel — child of the reel hand so it always reads as gripped. */
function FishingRodHandle({
  reeling,
  motionRef,
  reelPulse,
  embedded,
}: {
  reeling: boolean
  motionRef?: RefObject<KidMotion>
  reelPulse: RefObject<number>
  /** When parented to GLB reelMount — transform comes from the arm rig. */
  embedded?: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const reelRef = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    const f = motionRef?.current?.fishing
    const active = f ? f.active !== false : true
    if (groupRef.current) groupRef.current.visible = active
    const isReeling = f ? f.reeling : reeling
    if (!active || !reelRef.current || !isReeling) return
    reelRef.current.rotation.x += dt * 14 * reelPulse.current
  })
  return (
    <group
      ref={groupRef}
      position={embedded ? [0, 0, 0] : [0.02, -0.29, -0.12]}
      rotation={embedded ? [0, 0, 0] : [0.55, 0.02, -0.06]}
    >
      {/* Cork grip */}
      <mesh>
        <cylinderGeometry args={[0.028, 0.032, 0.16, 10]} />
        <meshStandardMaterial color="#b97b45" roughness={0.62} />
      </mesh>
      {/* Metallic reel seat */}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.034, 0.034, 0.04, 10]} />
        <meshStandardMaterial color="#cfd6de" metalness={0.6} roughness={0.28} />
      </mesh>
      {/* Spinning reel */}
      <mesh ref={reelRef} position={[0, 0.03, 0.052]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.042, 0.046, 0.052, 12]} />
        <meshStandardMaterial color="#aeb6c2" metalness={0.62} roughness={0.32} />
      </mesh>
    </group>
  )
}

const SKIN = '#ffd2b0'
const DARK = '#2b1d2e'
const PARTY_RIM_ANGLES = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2)

type Props = {
  x: number
  z: number
  /** jacket + party hat color (player color) */
  color: string
  hair?: string
  accent?: string
  /** fixed yaw (radians). undefined = face walking direction */
  facing?: number
  cheer?: boolean
  /** Arms reach forward to grab (egg hunt). */
  reach?: boolean
  /** Enable fishing gear meshes (mount once in Fish game). */
  angler?: boolean
  /** `girl` uses the Tripo fisher. `boy` keeps the built-in kid unless `angler` or `rigged` is set. */
  model?: 'boy' | 'girl'
  /** Render the rigged 3D GLB character even outside the fishing game. */
  rigged?: boolean
  fishing?: FishingMotion
  /** High-frequency mutable motion state (eliminates 60Hz React re-renders). */
  motionRef?: RefObject<KidMotion>
}

/** Cute chibi kid with party hat, scarf, mittens and a walking animation. */
export const Kid = memo(function Kid({
  x,
  z,
  color,
  hair = '#5a3520',
  accent = '#fff4cf',
  facing,
  cheer = false,
  reach = false,
  angler,
  fishing,
  motionRef,
  model = 'boy',
  rigged = false,
}: Props) {
  const hasFishingGear = angler ?? Boolean(fishing)
  const showTripoGirl = model === 'girl'
  const showRiggedBoy = model === 'boy'
  const show3dModel = hasFishingGear || showTripoGirl || rigged
  const boyGltf = useGLTF(BOY_CHARACTER_URL)
  const girlGltf = useGLTF(GIRL_CHARACTER_URL)
  const boyModel = useMemo(() => fitCharacter(boyGltf.scene, 0), [boyGltf.scene])
  const girlModel = useMemo(() => fitCharacter(girlGltf.scene, -Math.PI / 2), [girlGltf.scene])
  const activeModel = showTripoGirl ? girlModel : boyModel
  const boyDriver = useMemo(
    () => (showRiggedBoy ? new CharacterAnimationDriver(boyModel, boyGltf.animations) : null),
    [showRiggedBoy, boyModel, boyGltf.animations],
  )
  const [rootGroup, setRootGroup] = useState<THREE.Group | null>(null)
  const [rightHandNode, setRightHandNode] = useState<THREE.Object3D | null>(null)
  const [boyClip, setBoyClip] = useState<ClipName>('Idle')
  const rodSyncRef = useRef<((elapsed: number, delta: number) => void) | null>(null)
  const activeClipRef = useRef<ClipName | null>(null)
  const restPose = useRef(new Map<THREE.Object3D, THREE.Quaternion>())
  const reelHost = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  const bob = useRef<THREE.Group>(null)
  const torso = useRef<THREE.Object3D>(null)
  const legL = useRef<THREE.Object3D>(null)
  const legR = useRef<THREE.Object3D>(null)
  const armL = useRef<THREE.Object3D>(null)
  const armR = useRef<THREE.Object3D>(null)
  const handR = useRef<THREE.Object3D>(null)
  const head = useRef<THREE.Object3D>(null)
  const dashRing = useRef<THREE.Mesh>(null)
  const magnetRing = useRef<THREE.Mesh>(null)
  const stunGroup = useRef<THREE.Group>(null)
  const reelPulse = useRef(0)
  const castAnim = useRef(0)
  const smooth = useRef({ x, z })
  const prevTarget = useRef({ x, z })
  const yawRef = useRef(facing ?? 0)
  const walkSpeedRef = useRef(0)
  const walkPhaseRef = useRef(0)
  useToyMaterials(root, hasFishingGear, !showRiggedBoy)
  useToyMaterials(reelHost, hasFishingGear, !showRiggedBoy)

  useEffect(() => {
    if (!boyDriver) return
    activeClipRef.current = 'Idle'
    boyDriver.play('Idle', 0)
    return () => {
      boyDriver.dispose()
      activeClipRef.current = null
    }
  }, [boyDriver])

  useLayoutEffect(() => {
    root.current?.position.set(x, 0, z)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useLayoutEffect(() => {
    if (!hasFishingGear && !showTripoGirl) return
    restPose.current.clear()
    const bindAny = (names: string[], ref: RefObject<THREE.Object3D | null>) => {
      for (const name of names) {
        const node = activeModel.getObjectByName(name)
        if (node) {
          ref.current = node
          if (node.name.startsWith('mixamorig')) restPose.current.set(node, node.quaternion.clone())
          return node
        }
      }
      return null
    }
    bindAny(['legL', 'LeftUpperLeg', 'LeftUpLeg', 'mixamorigLeftUpLeg', 'thigh_L', 'Thigh_L', 'L_Thigh', 'LeftLeg'], legL)
    bindAny(['legR', 'RightUpperLeg', 'RightUpLeg', 'mixamorigRightUpLeg', 'thigh_R', 'Thigh_R', 'R_Thigh', 'RightLeg'], legR)
    bindAny(['torso', 'Chest', 'Spine1', 'Spine', 'mixamorigSpine1', 'mixamorigSpine', 'chest'], torso)
    bindAny(['armL', 'LeftUpperArm', 'LeftArm', 'mixamorigLeftArm', 'upper_arm_L', 'UpperArm_L', 'L_UpperArm'], armL)
    bindAny(['armR', 'RightUpperArm', 'RightArm', 'mixamorigRightArm', 'upper_arm_R', 'UpperArm_R', 'R_UpperArm'], armR)
    bindAny(['RightHand', 'handR', 'mixamorigRightHand', 'Hand_R'], handR)
    setRightHandNode(handR.current)
    bindAny(['head', 'Head', 'mixamorigHead'], head)
    if (!hasFishingGear || showRiggedBoy) return
    const mount =
      activeModel.getObjectByName('reelMount') ??
      activeModel.getObjectByName('handR') ??
      activeModel.getObjectByName('RightHand') ??
      activeModel.getObjectByName('mixamorigRightHand') ??
      activeModel.getObjectByName('Hand_R')
    if (mount && reelHost.current && mount.children.indexOf(reelHost.current) < 0) {
      mount.add(reelHost.current)
      if (showRiggedBoy) {
        reelHost.current.position.set(-0.016, 0.068, -0.012)
        reelHost.current.rotation.set(-0.45, 0.06, 0.12)
      } else {
        reelHost.current.position.set(0, 0, 0)
        reelHost.current.rotation.set(0, 0, 0)
      }
    }
  }, [hasFishingGear, showTripoGirl, showRiggedBoy, activeModel])

  useFrame(({ clock }, dt) => {
    const m = motionRef?.current
    const tx = m ? m.x : x
    const tz = m ? m.z : z
    const tFacing = m ? m.facing : facing
    const isCheer = m ? Boolean(m.cheer) : cheer
    const isReach = m ? Boolean(m.reach) : reach
    const isDash = m ? Boolean(m.dash) : false
    const isStun = m ? Boolean(m.stun) : false
    const isMagnet = m ? Boolean(m.magnet) : false
    const fMotion = m ? m.fishing : fishing
    const fActive = Boolean(fMotion && fMotion.active !== false)

    const dx = tx - prevTarget.current.x
    const dz = tz - prevTarget.current.z
    const step = Math.hypot(dx, dz)
    if (tFacing !== undefined) {
      yawRef.current = tFacing
    } else if (step > 0.0004) {
      const targetYaw = Math.atan2(dx, dz)
      const diff = Math.atan2(Math.sin(targetYaw - yawRef.current), Math.cos(targetYaw - yawRef.current))
      yawRef.current += diff * Math.min(1, dt * 14)
    }
    const instSpeed = Math.min(step / Math.max(dt, 0.001), 7)
    const speedLerp = 1 - Math.exp(-12 * dt)
    walkSpeedRef.current += (instSpeed - walkSpeedRef.current) * speedLerp
    prevTarget.current.x = tx
    prevTarget.current.z = tz

    const t = clock.elapsedTime
    const walkRaw = Math.min(1, walkSpeedRef.current / 3.2)
    const deckWalk = fActive && fMotion?.castPhase === 'walk' ? (fMotion.deckT ?? 0) * 1.1 : 0
    const walk = isDash
      ? Math.max(1, walkRaw)
      : fActive && fMotion?.castPhase !== 'walk'
        ? 0
        : Math.max(walkRaw, deckWalk)
    const phaseSpeed = isDash ? Math.max(walkSpeedRef.current, 5.2) : Math.max(walkSpeedRef.current, deckWalk * 2.5)
    walkPhaseRef.current += dt * phaseSpeed * 3.1

    if (!root.current || !bob.current) return

    if (Math.hypot(tx - smooth.current.x, tz - smooth.current.z) > 2.5) {
      smooth.current.x = tx
      smooth.current.z = tz
    } else {
      const k = 1 - Math.exp(-28 * dt)
      smooth.current.x += (tx - smooth.current.x) * k
      smooth.current.z += (tz - smooth.current.z) * k
    }
    root.current.position.set(smooth.current.x, 0, smooth.current.z)
    root.current.rotation.y = yawRef.current

    if (dashRing.current) {
      dashRing.current.visible = isDash
      if (isDash) {
        const s = 1.05 + Math.sin(t * 28) * 0.14
        dashRing.current.scale.setScalar(s)
      }
    }
    if (magnetRing.current) {
      magnetRing.current.visible = isMagnet
      if (isMagnet) {
        magnetRing.current.rotation.z = t * 4
        magnetRing.current.scale.setScalar(1 + Math.sin(t * 8) * 0.08)
      }
    }
    if (stunGroup.current) {
      stunGroup.current.visible = isStun
      if (isStun) {
        stunGroup.current.rotation.y = t * 6.5
      }
    }

    if (boyDriver && showRiggedBoy) {
      if (fActive && fMotion) {
        if ((fMotion.castSwing ?? 0) > castAnim.current) {
          castAnim.current = fMotion.castSwing ?? 0
        }
        castAnim.current = Math.max(0, castAnim.current - dt * 2.8)
        if (fMotion.reeling) reelPulse.current = 1
        reelPulse.current = Math.max(0, reelPulse.current - dt * 7)
      }
      let nextClip: ClipName = 'Idle'
      if (isCheer) {
        nextClip = boyDriver.actions.has('Celebrate') ? 'Celebrate' : 'Fish_Catch'
      } else if (fActive && fMotion) {
        if (castAnim.current > 0.35) nextClip = 'Fish_Cast'
        else if (fMotion.reeling) nextClip = 'Fish_Reel'
        else if (fMotion.biteActive) nextClip = 'Fish_Bite'
        else if (fMotion.castPhase === 'aim') nextClip = 'Fish_Aim'
        else if (fMotion.castPhase === 'walk' && walk > 0.15) nextClip = 'Walk'
        else nextClip = 'Fish_Idle'
      } else if (isDash && boyDriver.actions.has('Run')) {
        nextClip = 'Run'
      } else if (walk > 0.1) {
        nextClip = 'Walk'
      }
      if (nextClip !== activeClipRef.current) {
        activeClipRef.current = nextClip
        boyDriver.play(nextClip, nextClip === 'Run' ? 0.05 : undefined)
        setBoyClip(nextClip)
      }
      const isLocomotion = nextClip === 'Walk' || nextClip === 'Run'
      const strideScale =
        nextClip === 'Run'
          ? 1.25
          : isLocomotion
            ? Math.max(0.45, Math.min(1.65, (walkSpeedRef.current || deckWalk * 2.5) / 3.2))
            : 1
      boyDriver.update(dt * strideScale)
      bob.current.position.y = 0
      bob.current.rotation.set(0, 0, 0)
      rodSyncRef.current?.(t, dt)
      return
    }

    const swing = Math.sin(walkPhaseRef.current) * (isDash ? 1.05 : 0.75) * walk

    const pose = (obj: THREE.Object3D | null, x: number, y: number, z: number) =>
      poseBone(obj, x, y, z, restPose.current)

    if (fActive) {
      pose(legL.current, 0.06, 0, 0)
      pose(legR.current, -0.06, 0, 0)
    } else {
      pose(legL.current, swing, 0, 0)
      pose(legR.current, -swing, 0, 0)
    }

    if (armL.current && armR.current) {
      if (isCheer) {
        const w = Math.sin(t * 10) * 0.25
        pose(armL.current, 0, 0, -2.5 + w)
        pose(armR.current, 0, 0, 2.5 - w)
      } else if (isDash) {
        pose(armL.current, -swing * 1.15 - 0.35, 0, -0.18)
        pose(armR.current, swing * 1.15 - 0.35, 0, 0.18)
      } else if (isReach) {
        const w = Math.sin(t * 14) * 0.08
        pose(armL.current, -1.35 + w, 0.2, -0.25)
        pose(armR.current, -1.35 - w, -0.15, 0.35)
      } else if (fActive && fMotion) {
        const bite = fMotion.biteActive
        const pullLean = fMotion.pull * 0.28
        if ((fMotion.castSwing ?? 0) > castAnim.current) {
          castAnim.current = fMotion.castSwing ?? 0
        }
        castAnim.current = Math.max(0, castAnim.current - dt * 2.8)
        const cast = castAnim.current
        if (fMotion.reeling) reelPulse.current = 1
        reelPulse.current = Math.max(0, reelPulse.current - dt * 7)
        const jerk = reelPulse.current * 0.42
        const castFwd = cast * 0.95
        const aiming = fMotion.castPhase === 'aim'
        const viewSide = fMotion.viewSide ?? 1
        const sideYaw = viewSide * 0.32
        pose(
          armR.current,
          (bite ? -1.05 : aiming ? -0.7 : -0.86) - pullLean * 0.4 + jerk * 0.3 - castFwd * 0.5,
          0.2 + sideYaw * 0.55 + jerk * 0.12 + castFwd * 0.35,
          0.28 + viewSide * 0.14,
        )
        pose(
          armL.current,
          (bite ? -1.22 : aiming ? -0.88 : -0.98) - pullLean + jerk * 0.45 - castFwd * 0.85,
          -0.08 + sideYaw * 0.45 - jerk * 0.1 + castFwd * 0.2,
          -0.14 + viewSide * 0.1,
        )
      } else {
        pose(armL.current, -swing * 0.9, 0, -0.12)
        pose(armR.current, swing * 0.9, 0, 0.12)
      }
    }

    let bobY =
      Math.abs(Math.sin(walkPhaseRef.current)) * 0.06 * walk +
      (isCheer ? Math.abs(Math.sin(t * 8)) * 0.18 : Math.sin(t * 2) * 0.012)
    let bobRx = isDash ? 0.16 : 0
    let bobRz = Math.sin(walkPhaseRef.current * 0.5) * 0.05 * walk
    if (fActive && fMotion) {
      bobY = 0.02 + Math.sin(t * 1.4) * 0.015
      bobRx = fMotion.biteActive ? 0.1 + fMotion.pull * 0.12 : 0.06
      bobRz = fMotion.reeling ? Math.sin(t * 28) * 0.04 * reelPulse.current : 0
      if (fMotion.reeling) bobRx -= reelPulse.current * 0.2
    }
    bob.current.position.y = bobY
    bob.current.rotation.x = bobRx
    bob.current.rotation.z = bobRz

    if (torso.current && fActive) {
      pose(torso.current, bobRx * 0.35, 0, 0)
    } else if (torso.current) {
      pose(torso.current, 0, 0, 0)
    }

    if (head.current) {
      pose(
        head.current,
        fActive && fMotion?.biteActive ? -0.08 : 0,
        0,
        fActive ? Math.sin(t * 1.2) * 0.02 : Math.sin(t * 1.7) * 0.04,
      )
    }
  })

  return (
    <group
      ref={(el) => {
        root.current = el
        setRootGroup(el)
      }}
    >
      {!hasFishingGear && (
        <>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.34, 20]} />
            <meshBasicMaterial color="#1a2a1e" transparent opacity={0.22} depthWrite={false} />
          </mesh>
          <mesh ref={dashRing} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[0.34, 0.46, 24]} />
            <meshBasicMaterial color={color} transparent opacity={0.6} depthWrite={false} />
          </mesh>
          <mesh ref={magnetRing} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[0.52, 0.66, 24]} />
            <meshBasicMaterial color="#ff7ad9" transparent opacity={0.75} depthWrite={false} />
          </mesh>
          <group ref={stunGroup} position={[0, 1.68, 0]} visible={false}>
            {[0, 1, 2].map((i) => {
              const ang = (i / 3) * Math.PI * 2
              return (
                <mesh key={i} position={[Math.cos(ang) * 0.28, 0, Math.sin(ang) * 0.28]}>
                  <octahedronGeometry args={[0.075, 0]} />
                  <meshStandardMaterial color="#ffe066" emissive="#ffd13b" emissiveIntensity={0.8} />
                </mesh>
              )
            })}
          </group>
        </>
      )}
      {show3dModel ? (
        <>
          <primitive object={activeModel} ref={bob}>
            {hasFishingGear && !showRiggedBoy ? (
              <FishingRodVisual
                space={bob}
                armL={armL}
                armR={armR}
                handR={undefined}
                motion={fishing}
                motionRef={motionRef}
                reelPulse={reelPulse}
              />
            ) : null}
          </primitive>
          {hasFishingGear && showRiggedBoy ? (
            <FishingRodProp
              rightHand={rightHandNode}
              hostGroup={rootGroup}
              animation={boyClip}
              onSyncRef={rodSyncRef}
              motionRef={motionRef}
            />
          ) : hasFishingGear ? (
            <group ref={reelHost}>
              <FishingRodHandle
                reeling={Boolean(fishing?.reeling)}
                motionRef={motionRef}
                reelPulse={reelPulse}
                embedded
              />
            </group>
          ) : null}
        </>
      ) : (
      <group ref={bob}>
        {([-1, 1] as const).map((s) => (
          <group key={s} ref={s === -1 ? legL : legR} position={[s * 0.1, 0.36, 0]}>
            <mesh position={[0, -0.13, 0]} castShadow>
              <capsuleGeometry args={[0.072, 0.14, 6, 12]} />
              <meshStandardMaterial color="#35446e" roughness={0.78} />
            </mesh>
            {/* Fluffy boot cuff */}
            <mesh position={[0, -0.22, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.072, 0.024, 6, 14]} />
              <meshStandardMaterial color={accent} roughness={0.82} />
            </mesh>
            {/* Boot upper */}
            <mesh position={[0, -0.28, 0.032]} scale={[0.96, 0.68, 1.38]} castShadow>
              <sphereGeometry args={[0.09, 14, 10]} />
              <meshStandardMaterial color="#4a3126" roughness={0.55} />
            </mesh>
            {/* Boot sole */}
            <mesh position={[0, -0.325, 0.036]} scale={[0.98, 0.34, 1.42]}>
              <sphereGeometry args={[0.09, 12, 8]} />
              <meshStandardMaterial color="#231926" roughness={0.75} />
            </mesh>
          </group>
        ))}

        <group ref={torso}>
          {/* torso parka */}
          <mesh position={[0, 0.63, 0]} castShadow>
            <capsuleGeometry args={[0.195, 0.22, 8, 16]} />
            <meshStandardMaterial color={color} roughness={0.52} />
          </mesh>
          {/* Flared coat hem trim */}
          <mesh position={[0, 0.44, 0]}>
            <cylinderGeometry args={[0.195, 0.23, 0.11, 16]} />
            <meshStandardMaterial color={color} roughness={0.52} />
          </mesh>
          <mesh position={[0, 0.39, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.225, 0.022, 6, 20]} />
            <meshStandardMaterial color={accent} roughness={0.82} />
          </mesh>
          {/* Belt + metallic gold buckle */}
          <mesh position={[0, 0.51, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.198, 0.026, 8, 20]} />
            <meshStandardMaterial color={DARK} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.51, 0.215]}>
            <boxGeometry args={[0.072, 0.058, 0.024]} />
            <meshStandardMaterial color="#f5c94d" metalness={0.68} roughness={0.25} />
          </mesh>
          {/* Coat buttons */}
          {[0.64, 0.74].map((y) => (
            <mesh key={y} position={[0, y, 0.195]}>
              <sphereGeometry args={[0.024, 10, 8]} />
              <meshStandardMaterial color={accent} roughness={0.28} />
            </mesh>
          ))}
          {/* Fishing backpack + rolled bedroll + straps */}
          {hasFishingGear && (
            <group position={[0, 0.65, -0.22]}>
              <mesh castShadow>
                <capsuleGeometry args={[0.145, 0.14, 6, 14]} />
                <meshStandardMaterial color="#d46e2a" roughness={0.56} />
              </mesh>
              <mesh position={[0, 0.11, -0.02]} scale={[1.05, 0.55, 1.05]}>
                <sphereGeometry args={[0.14, 14, 10]} />
                <meshStandardMaterial color="#b9561a" roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.05, -0.145]}>
                <boxGeometry args={[0.06, 0.045, 0.02]} />
                <meshStandardMaterial color="#f2c14e" metalness={0.6} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.055, 0.055, 0.34, 10]} />
                <meshStandardMaterial color={accent} roughness={0.8} />
              </mesh>
              {([-1, 1] as const).map((s) => (
                <mesh key={s} position={[s * 0.14, 0.04, 0.16]} rotation={[0.18, 0, 0]}>
                  <torusGeometry args={[0.12, 0.018, 6, 14, Math.PI]} />
                  <meshStandardMaterial color="#8f4216" roughness={0.65} />
                </mesh>
              ))}
            </group>
          )}
          {/* Cozy knit scarf */}
          <mesh position={[0, 0.855, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.16, 0.058, 10, 22]} />
            <meshStandardMaterial color={accent} roughness={0.86} />
          </mesh>
          <mesh position={[0.1, 0.72, 0.155]} rotation={[0.22, 0, 0.14]}>
            <capsuleGeometry args={[0.042, 0.16, 6, 10]} />
            <meshStandardMaterial color={accent} roughness={0.86} />
          </mesh>

          {/* arms + cuffs + mittens with thumb */}
          {([-1, 1] as const).map((s) => (
            <group key={s} ref={s === -1 ? armL : armR} position={[s * 0.25, 0.78, 0]}>
              <mesh position={[0, -0.13, 0]} castShadow>
                <capsuleGeometry args={[0.058, 0.14, 6, 10]} />
                <meshStandardMaterial color={color} roughness={0.52} />
              </mesh>
              <mesh position={[0, -0.225, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.058, 0.018, 6, 14]} />
                <meshStandardMaterial color={accent} roughness={0.82} />
              </mesh>
              <mesh position={[0, -0.3, 0]} scale={[0.95, 1.08, 0.95]}>
                <sphereGeometry args={[0.068, 12, 10]} />
                <meshStandardMaterial color={accent} roughness={0.78} />
              </mesh>
              <mesh position={[-s * 0.045, -0.285, 0.035]} rotation={[0, 0, s * 0.5]}>
                <capsuleGeometry args={[0.022, 0.03, 4, 6]} />
                <meshStandardMaterial color={accent} roughness={0.78} />
              </mesh>
              {hasFishingGear && s === 1 && (
                <FishingRodHandle
                  reeling={Boolean(fishing?.reeling)}
                  motionRef={motionRef}
                  reelPulse={reelPulse}
                />
              )}
              {hasFishingGear && s === -1 && (
                <mesh position={[-0.02, -0.28, -0.22]} rotation={[0.5, 0, 0]}>
                  <cylinderGeometry args={[0.014, 0.014, 0.05, 6]} />
                  <meshStandardMaterial color="#4a2a14" roughness={0.55} />
                </mesh>
              )}
            </group>
          ))}
        </group>

        <group ref={head} position={[0, 1.13, 0]}>
          <mesh scale={[1.02, 0.96, 0.98]} castShadow>
            <sphereGeometry args={[0.3, 24, 18]} />
            <meshStandardMaterial color={SKIN} roughness={0.58} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.295, -0.02, 0]} scale={[0.5, 0.95, 0.85]}>
              <sphereGeometry args={[0.055, 10, 10]} />
              <meshStandardMaterial color={SKIN} roughness={0.58} />
            </mesh>
          ))}
          <mesh rotation={[-0.52, 0, 0]}>
            <sphereGeometry args={[0.318, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
            <meshStandardMaterial color={hair} roughness={0.72} />
          </mesh>
          {[-0.13, 0, 0.13].map((bx, i) => (
            <mesh
              key={bx}
              position={[bx, 0.175 - Math.abs(bx) * 0.18, 0.255 - Math.abs(bx) * 0.22]}
              rotation={[0.55, bx * 1.4, i === 1 ? 0.1 : -bx * 1.6]}
              scale={[1.05, 1.25, 0.65]}
            >
              <sphereGeometry args={[0.075, 12, 10]} />
              <meshStandardMaterial color={hair} roughness={0.72} />
            </mesh>
          ))}
          {([-1, 1] as const).map((s) => (
            <mesh
              key={s}
              position={[s * 0.255, -0.01, 0.1]}
              rotation={[0.1, 0, s * 0.18]}
              scale={[0.55, 1.25, 0.8]}
            >
              <capsuleGeometry args={[0.05, 0.1, 6, 8]} />
              <meshStandardMaterial color={hair} roughness={0.72} />
            </mesh>
          ))}
          <mesh position={[0, 0.14, -0.27]}>
            <sphereGeometry args={[0.125, 12, 12]} />
            <meshStandardMaterial color={hair} roughness={0.72} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <group key={s} position={[s * 0.105, 0.02, 0.268]}>
              <mesh scale={[1, 1.22, 0.58]}>
                <sphereGeometry args={[0.047, 14, 12]} />
                <meshStandardMaterial color={DARK} roughness={0.18} metalness={0.08} />
              </mesh>
              <mesh position={[0.014, 0.022, 0.02]}>
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <mesh position={[-0.011, -0.013, 0.018]}>
                <sphereGeometry args={[0.007, 6, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
          {([-1, 1] as const).map((s) => (
            <mesh
              key={s}
              position={[s * 0.105, 0.108, 0.274]}
              rotation={[0, 0, -s * 0.12]}
              scale={[1.5, 0.55, 0.5]}
            >
              <sphereGeometry args={[0.022, 8, 8]} />
              <meshStandardMaterial color={hair} roughness={0.7} />
            </mesh>
          ))}
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.185, -0.068, 0.228]} scale={[1.1, 0.62, 0.35]}>
              <sphereGeometry args={[0.052, 10, 10]} />
              <meshStandardMaterial color="#ff93a6" roughness={0.85} transparent opacity={0.75} />
            </mesh>
          ))}
          <mesh position={[0, -0.028, 0.298]}>
            <sphereGeometry args={[0.023, 10, 10]} />
            <meshStandardMaterial color="#f0a58a" roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.075, 0.282]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.056, 0.012, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#b3423a" roughness={0.48} />
          </mesh>
          {
            /* Party hat with ruffled pom-pom rim */
            <group position={[0, 0.265, 0]} rotation={[0, 0, 0.16]}>
              <mesh position={[0, 0.17, 0]} castShadow>
                <coneGeometry args={[0.185, 0.38, 20]} />
                <meshStandardMaterial color={color} roughness={0.44} />
              </mesh>
              {PARTY_RIM_ANGLES.map((a) => (
                <mesh key={a} position={[Math.cos(a) * 0.185, 0, Math.sin(a) * 0.185]}>
                  <sphereGeometry args={[0.04, 8, 8]} />
                  <meshStandardMaterial color={accent} roughness={0.75} />
                </mesh>
              ))}
              {[0.09, 0.19, 0.28].map((y, i) => (
                <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.145 - i * 0.048, 0.014, 6, 18]} />
                  <meshStandardMaterial color={accent} roughness={0.35} />
                </mesh>
              ))}
              <mesh position={[0, 0.38, 0]}>
                <sphereGeometry args={[0.064, 12, 12]} />
                <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.22} roughness={0.78} />
              </mesh>
            </group>
          }
        </group>
      </group>
      )}
    </group>
  )
})

useGLTF.preload(BOY_CHARACTER_URL)
useGLTF.preload(GIRL_CHARACTER_URL)
