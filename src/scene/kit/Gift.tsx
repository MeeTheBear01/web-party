import { Float } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Glow } from './Atmosphere'
import { giftWrapTexture, ribbonTexture } from './textures'

type Props = {
  position: [number, number, number]
  color: string
  ribbon?: string
}

const BOW_ANGLES = [0.45, Math.PI - 0.45, Math.PI + 0.45, -0.45]

/** Two-piece lidded gift box with satin cross-ribbons, multi-loop bow, and tag. */
export function Gift({ position, color, ribbon = '#ffe999' }: Props) {
  const ref = useRef<THREE.Group>(null)
  const wrapMap = useMemo(() => giftWrapTexture(color), [color])
  const ribMap = useMemo(() => ribbonTexture(ribbon), [ribbon])
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.8 + position[0]) * 0.35
  })
  return (
    <Float speed={1.6} rotationIntensity={0.08} floatIntensity={0.32}>
      <group ref={ref} position={position}>
        {/* Box body */}
        <mesh position={[0, -0.04, 0]} castShadow>
          <boxGeometry args={[0.68, 0.56, 0.68]} />
          <meshStandardMaterial map={wrapMap} roughness={0.34} metalness={0.14} />
        </mesh>
        {/* Overhanging box lid */}
        <mesh position={[0, 0.28, 0]} castShadow>
          <boxGeometry args={[0.74, 0.14, 0.74]} />
          <meshStandardMaterial map={wrapMap} roughness={0.3} metalness={0.18} />
        </mesh>

        {/* Crossed satin ribbons on lid + sides */}
        <mesh position={[0, 0.285, 0]}>
          <boxGeometry args={[0.14, 0.15, 0.76]} />
          <meshStandardMaterial map={ribMap} roughness={0.22} metalness={0.38} />
        </mesh>
        <mesh position={[0, 0.285, 0]}>
          <boxGeometry args={[0.76, 0.15, 0.14]} />
          <meshStandardMaterial map={ribMap} roughness={0.22} metalness={0.38} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <boxGeometry args={[0.14, 0.57, 0.7]} />
          <meshStandardMaterial map={ribMap} roughness={0.22} metalness={0.38} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <boxGeometry args={[0.7, 0.57, 0.14]} />
          <meshStandardMaterial map={ribMap} roughness={0.22} metalness={0.38} />
        </mesh>

        {/* Sculpted 4-loop satin bow */}
        <group position={[0, 0.39, 0]}>
          {BOW_ANGLES.map((a) => (
            <group key={a} rotation={[0, a, 0]}>
              <mesh position={[0.12, 0.04, 0]} rotation={[Math.PI / 2 - 0.35, 0, 0]} scale={[1.25, 0.75, 0.8]} castShadow>
                <torusGeometry args={[0.11, 0.036, 10, 18]} />
                <meshStandardMaterial map={ribMap} roughness={0.22} metalness={0.38} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.03, 0]} castShadow>
            <sphereGeometry args={[0.072, 12, 12]} />
            <meshStandardMaterial map={ribMap} roughness={0.2} metalness={0.42} />
          </mesh>
        </group>

        {/* Little cream gift tag */}
        <mesh position={[0.2, 0.36, 0.22]} rotation={[-Math.PI / 2, 0, 0.4]}>
          <boxGeometry args={[0.16, 0.1, 0.015]} />
          <meshStandardMaterial color="#fff9eb" roughness={0.6} />
        </mesh>

        <Glow position={[0, 0.78, 0]} color="#fff3c4" size={0.95} opacity={0.32} />
      </group>
    </Float>
  )
}
