import { createPortal } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { MutableRefObject, RefObject } from 'react'
import * as THREE from 'three'
import type { ClipName } from './CharacterAnimations'

const _tipWorld = new THREE.Vector3()
const _tipLocal = new THREE.Vector3()
const _endWorld = new THREE.Vector3()
const _endLocal = new THREE.Vector3()
const _lineDir = new THREE.Vector3()

export type RodMotionLike = {
  fishing?: {
    active?: boolean
    biteActive: boolean
    reeling: boolean
    castPhase?: 'walk' | 'aim' | 'fishing' | 'fight'
    lineEnd: [number, number, number]
  }
}

/**
 * Stylized 3D fishing rod + spinning reel + gravity-aligned line & bobber.
 * Mounts the rod onto the character's RightHand bone when a `Fish_*` clip plays.
 */
export function FishingRodProp({
  rightHand,
  hostGroup,
  animation,
  onSyncRef,
  motionRef,
}: {
  rightHand: THREE.Object3D | null
  hostGroup: THREE.Object3D | null
  animation: ClipName
  onSyncRef?: MutableRefObject<((elapsed: number, delta: number) => void) | null>
  motionRef?: RefObject<RodMotionLike>
}) {
  const rodGroupRef = useRef<THREE.Group>(null)
  const reelRef = useRef<THREE.Group>(null)
  const tipMarkerRef = useRef<THREE.Object3D>(null)
  const lineDropRef = useRef<THREE.Group>(null)
  const lineMeshRef = useRef<THREE.Mesh>(null)
  const bobberRef = useRef<THREE.Group>(null)

  const clipVisible = animation.startsWith('Fish_')
  const visible = motionRef ? true : clipVisible
  const guides = useMemo(() => [0.24, 0.44, 0.64, 0.80], [])

  useLayoutEffect(() => {
    if (!hostGroup) return
    const mask = hostGroup.layers.mask
    rodGroupRef.current?.traverse((obj) => {
      obj.layers.mask = mask
    })
    lineDropRef.current?.traverse((obj) => {
      obj.layers.mask = mask
    })
  }, [hostGroup, rightHand, visible])

  useEffect(() => {
    if (!onSyncRef) return
    onSyncRef.current = (t: number, delta: number) => {
      const f = motionRef?.current?.fishing
      const isShowing = motionRef ? Boolean(f && f.active !== false) : clipVisible
      if (rodGroupRef.current) rodGroupRef.current.visible = isShowing
      if (lineDropRef.current) lineDropRef.current.visible = isShowing
      if (!isShowing) return

      const isReeling = f ? f.reeling : animation === 'Fish_Reel'
      const isBiting = f ? f.biteActive : animation === 'Fish_Bite'
      if (reelRef.current && isReeling) {
        reelRef.current.rotation.x += delta * 15
      }

      if (tipMarkerRef.current && lineDropRef.current && hostGroup) {
        hostGroup.updateMatrixWorld(true)
        tipMarkerRef.current.getWorldPosition(_tipWorld)
        _tipLocal.copy(_tipWorld)
        hostGroup.worldToLocal(_tipLocal)
        lineDropRef.current.position.copy(_tipLocal)

        if (f && f.castPhase === 'fishing') {
          _endWorld.set(f.lineEnd[0], f.lineEnd[1], f.lineEnd[2])
          _endLocal.copy(_endWorld)
          hostGroup.worldToLocal(_endLocal)
          _lineDir.subVectors(_endLocal, _tipLocal)
          const dist = Math.max(0.1, _lineDir.length())
          _lineDir.normalize()
          lineDropRef.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), _lineDir)
          if (lineMeshRef.current) {
            lineMeshRef.current.scale.set(1, dist, 1)
            lineMeshRef.current.position.y = -dist * 0.5
          }
          if (bobberRef.current) {
            const dip = isBiting ? Math.sin(t * 16) * 0.06 : Math.sin(t * 3) * 0.015
            bobberRef.current.position.y = -dist + dip
          }
          return
        }

        lineDropRef.current.quaternion.identity()
        let swingZ = Math.sin(t * 2.2) * 0.05
        let swingX = Math.cos(t * 1.7) * 0.03
        let lineLen = 0.44
        let bobberDip = 0

        if (isBiting) {
          swingZ = Math.sin(t * 16) * 0.14
          swingX = Math.cos(t * 12) * 0.1
          lineLen = 0.46 + Math.sin(t * 18) * 0.04
          bobberDip = Math.sin(t * 18) * 0.03
        } else if (isReeling) {
          swingZ = Math.sin(t * 14) * 0.08
          swingX = 0.16 + Math.sin(t * 10) * 0.05
          lineLen = 0.36
        } else if (animation === 'Fish_Cast') {
          swingX = -0.3 + Math.sin(t * 8) * 0.16
          lineLen = 0.42
        } else if (animation === 'Fish_Catch') {
          swingZ = Math.sin(t * 10) * 0.2
          lineLen = 0.38
        }

        lineDropRef.current.rotation.set(swingX, 0, swingZ)
        if (lineMeshRef.current) {
          lineMeshRef.current.scale.set(1, lineLen, 1)
          lineMeshRef.current.position.y = -lineLen * 0.5
        }
        if (bobberRef.current) {
          bobberRef.current.position.y = -lineLen + bobberDip
        }
      }
    }
    return () => {
      onSyncRef.current = null
    }
  }, [animation, clipVisible, hostGroup, motionRef, onSyncRef])

  if (!visible || !rightHand) return null

  return (
    <>
      {createPortal(
        <group ref={rodGroupRef} position={[-0.016, 0.068, -0.012]} rotation={[-0.45, 0.06, 0.12]}>
          {/* Cork grip inside the right hand */}
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.023, 0.18, 10]} />
            <meshStandardMaterial color="#b97b45" roughness={0.62} />
          </mesh>

          {/* Metallic reel seat */}
          <mesh position={[0, 0.115, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.038, 10]} />
            <meshStandardMaterial color="#cfd6de" metalness={0.65} roughness={0.28} />
          </mesh>

          {/* Spinning reel & crank */}
          <group position={[0, 0.115, 0.034]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.026, 0.03, 0.04, 12]} />
              <meshStandardMaterial color="#2563c4" metalness={0.35} roughness={0.35} />
            </mesh>
            <group ref={reelRef} position={[-0.03, 0, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.005, 0.005, 0.026, 8]} />
                <meshStandardMaterial color="#cfd6de" metalness={0.7} roughness={0.25} />
              </mesh>
              <mesh position={[-0.013, 0.02, 0]}>
                <boxGeometry args={[0.008, 0.04, 0.01]} />
                <meshStandardMaterial color="#232936" roughness={0.5} />
              </mesh>
            </group>
          </group>

          {/* Tapered fishing rod shaft */}
          <mesh position={[0, 0.49, 0]} castShadow>
            <cylinderGeometry args={[0.006, 0.016, 0.72, 10]} />
            <meshStandardMaterial color="#c46b2a" roughness={0.4} />
          </mesh>

          {/* Metallic line guide rings */}
          {guides.map((y) => (
            <mesh key={y} position={[0, y, -0.014]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.01, 0.0025, 6, 12]} />
              <meshStandardMaterial color="#d8e0ea" metalness={0.75} roughness={0.25} />
            </mesh>
          ))}

          {/* Rod tip marker for gravity-aligned fishing line */}
          <object3D ref={tipMarkerRef} position={[0, 0.85, 0]} />
        </group>,
        rightHand,
      )}

      <group ref={lineDropRef}>
        <mesh ref={lineMeshRef} position={[0, -0.22, 0]}>
          <cylinderGeometry args={[0.0045, 0.0045, 1, 6]} />
          <meshStandardMaterial
            color="#fff4a8"
            emissive="#ffe566"
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>
        <group ref={bobberRef} position={[0, -0.44, 0]}>
          <mesh>
            <sphereGeometry args={[0.042, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#ff4757" roughness={0.28} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.042, 12, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5]} />
            <meshStandardMaterial color="#ffffff" roughness={0.28} />
          </mesh>
        </group>
      </group>
    </>
  )
}
