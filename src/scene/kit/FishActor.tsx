import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { FishKind } from '../../core/games/fish'
import { FishKind as FK, fishMeshScale } from '../../core/games/fish'

type FishGlbSpec = {
  url: string
  /** Normalized longest-axis size in world units, scaled by fishMeshScale. */
  targetLength: number
}

const FISH_GLB: Record<FishKind, FishGlbSpec> = {
  [FK.TINY]: { url: '/models/fish/small_fish.glb', targetLength: fishMeshScale(FK.TINY) * 0.42 },
  [FK.COMMON]: { url: '/models/fish/fish.glb', targetLength: fishMeshScale(FK.COMMON) * 0.42 },
  [FK.CLOWN]: {
    url: '/models/fish/fish_tropical.glb',
    targetLength: fishMeshScale(FK.CLOWN) * 0.42,
  },
  [FK.SILVER]: { url: '/models/fish/tilapia.glb', targetLength: fishMeshScale(FK.SILVER) * 0.42 },
  [FK.KOI]: { url: '/models/fish/fish_tropical.glb', targetLength: fishMeshScale(FK.KOI) * 0.42 },
  [FK.TREASURE]: {
    url: '/models/fish/tilapia.glb',
    targetLength: fishMeshScale(FK.TREASURE) * 0.42,
  },
  [FK.RAINBOW]: { url: '/models/fish/tuna.glb', targetLength: fishMeshScale(FK.RAINBOW) * 0.42 },
  [FK.SHARK]: { url: '/models/fish/shark.glb', targetLength: fishMeshScale(FK.SHARK) * 0.42 },
}

export type FishBiteTimingMotion = {
  approachProgress: number
  strikeRemaining: number
  inStrikeWindow: boolean
  fighting?: boolean
  pulling?: boolean
}

export type FishCelebrateMotion = {
  x: number
  y: number
  z: number
  yaw: number
}

/** Real 3D fish GLB models with auto-normalized size, orientation, and swim animation. */
export function FishActor({
  x,
  z = -1.35,
  active,
  kind,
  timingRef,
  hideFish = false,
  celebrate = false,
  celebratePosRef,
}: {
  x: number
  z?: number
  active: boolean
  kind?: FishKind
  timingRef?: RefObject<FishBiteTimingMotion>
  hideFish?: boolean
  celebrate?: boolean
  celebratePosRef?: RefObject<FishCelebrateMotion>
}) {
  const ref = useRef<THREE.Group>(null)
  const targetRing = useRef<THREE.Mesh>(null)
  const targetMat = useRef<THREE.MeshBasicMaterial>(null)
  const timingRing = useRef<THREE.Mesh>(null)
  const timingMat = useRef<THREE.MeshBasicMaterial>(null)

  const spec = kind ? FISH_GLB[kind] : FISH_GLB[FK.COMMON]
  const { scene, animations } = useGLTF(spec.url)

  const { wrapper, mixer } = useMemo(() => {
    const cloned = cloneSkeleton(scene)
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true
        obj.receiveShadow = true
      }
    })
    cloned.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(cloned)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z, 0.001)
    const norm = spec.targetLength / maxDim

    const holder = new THREE.Group()
    cloned.scale.setScalar(norm)
    cloned.position.set(-center.x * norm, -center.y * norm, -center.z * norm)
    holder.add(cloned)
    // Align longest horizontal axis along X so every fish displays its side profile.
    if (size.z > size.x * 1.05) {
      holder.rotation.y = Math.PI / 2
    }

    let animMixer: THREE.AnimationMixer | null = null
    if (animations.length > 0) {
      animMixer = new THREE.AnimationMixer(cloned)
      const action = animMixer.clipAction(animations[0])
      action.play()
    }
    return { wrapper: holder, mixer: animMixer }
  }, [scene, animations, spec.targetLength])

  useEffect(() => {
    return () => {
      mixer?.stopAllAction()
    }
  }, [mixer])

  const strikeColor =
    kind === FK.RAINBOW || kind === FK.SHARK
      ? '#ffd447'
      : kind === FK.TREASURE || kind === FK.KOI
        ? '#ffb703'
        : '#4eff9a'

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    if (mixer) mixer.update(celebrate ? dt * 1.85 : dt)

    const timing = timingRef?.current
    const approach = timing?.approachProgress ?? 1
    const inStrike = timing?.inStrikeWindow ?? true
    const remaining = timing?.strikeRemaining ?? 1
    const fighting = timing?.fighting ?? false
    const pulling = timing?.pulling ?? false
    const activeColor = pulling ? '#ff5a5f' : strikeColor

    if (ref.current) {
      if (active && celebrate && celebratePosRef?.current) {
        const cp = celebratePosRef.current
        // Lively wriggling/flopping animation while held sideways above the head.
        ref.current.position.set(
          cp.x + Math.sin(t * 9) * 0.04,
          cp.y + Math.abs(Math.sin(t * 7.5)) * 0.09,
          cp.z,
        )
        ref.current.rotation.set(
          Math.cos(t * 10) * 0.14,
          cp.yaw + Math.sin(t * 15) * 0.22,
          Math.sin(t * 12) * 0.22,
        )
        ref.current.visible = true
      } else if (active && !hideFish) {
        if (fighting) {
          const dartX = Math.sin(t * (pulling ? 12 : 4.5)) * (pulling ? 0.55 : 0.22)
          const dartZ = Math.cos(t * (pulling ? 9 : 3.5)) * (pulling ? 0.25 : 0.1)
          const splashY = 0.32 + Math.abs(Math.sin(t * (pulling ? 15 : 8))) * (pulling ? 0.52 : 0.24)
          ref.current.position.set(x + dartX, splashY, z + dartZ)
          ref.current.rotation.y = (pulling ? Math.cos(t * 12) : Math.sin(t * 4.5)) * 0.65
          ref.current.rotation.z = Math.sin(t * (pulling ? 18 : 9)) * 0.28
        } else if (inStrike) {
          const jump = Math.max(0, Math.sin(t * 8.5) ** 2)
          ref.current.position.set(x, 0.24 + jump * 0.68, z)
          ref.current.rotation.y = Math.sin(t * 7) * 0.25
          ref.current.rotation.z = Math.sin(t * 10) * 0.18 * jump
        } else {
          const orbitRadius = (1 - approach) * 0.75 + 0.12
          const angle = t * 5.2
          const fx = x + Math.cos(angle) * orbitRadius
          const fz = z + Math.sin(angle) * orbitRadius
          ref.current.position.set(fx, 0.12, fz)
          ref.current.rotation.y = -angle + Math.PI / 2
          ref.current.rotation.z = 0
        }
        ref.current.visible = true
      } else {
        ref.current.visible = false
      }
    }

    if (targetRing.current && targetMat.current) {
      targetRing.current.visible = active && !celebrate
      if (active && !celebrate) {
        const pulse = fighting
          ? 1.15 + Math.sin(t * (pulling ? 22 : 12)) * 0.22
          : inStrike
            ? 1 + Math.sin(t * 16) * 0.12
            : 1
        targetRing.current.scale.setScalar(pulse)
        targetMat.current.color.set(inStrike || fighting ? activeColor : '#ffe28a')
        targetMat.current.opacity = inStrike || fighting ? 0.94 : 0.52
      }
    }

    if (timingRing.current && timingMat.current) {
      timingRing.current.visible = active && !celebrate
      if (active && !celebrate) {
        if (fighting) {
          const s = 1.35 + Math.sin(t * (pulling ? 20 : 10)) * 0.28
          timingRing.current.scale.setScalar(s)
          timingMat.current.color.set(activeColor)
          timingMat.current.opacity = 0.78
        } else if (inStrike) {
          const s = 0.72 + remaining * 0.34
          timingRing.current.scale.setScalar(s)
          timingMat.current.color.set(strikeColor)
          timingMat.current.opacity = 0.85
        } else {
          const s = 2.3 - approach * 1.3
          timingRing.current.scale.setScalar(s)
          timingMat.current.color.set('#fff9c4')
          timingMat.current.opacity = 0.75
        }
      }
    }
  })

  return (
    <>
      <mesh ref={targetRing} position={[x, 0.08, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.48, 0.64, 32]} />
        <meshBasicMaterial ref={targetMat} color="#ffe28a" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh ref={timingRing} position={[x, 0.09, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.56, 0.66, 32]} />
        <meshBasicMaterial ref={timingMat} color="#fff9c4" transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <group ref={ref}>
        <primitive object={wrapper} />
      </group>
    </>
  )
}

useGLTF.preload('/models/fish/small_fish.glb')
useGLTF.preload('/models/fish/fish.glb')
useGLTF.preload('/models/fish/fish_tropical.glb')
useGLTF.preload('/models/fish/tilapia.glb')
useGLTF.preload('/models/fish/tuna.glb')
useGLTF.preload('/models/fish/shark.glb')
