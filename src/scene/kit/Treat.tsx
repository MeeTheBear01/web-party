import { useFrame } from '@react-three/fiber'
import { memo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { wx, wz } from '../coords'
import { Glow } from './Atmosphere'

const SPRINKLES: { pos: [number, number, number]; rot: number; color: string }[] = [
  { pos: [0.1, 0.082, 0.05], rot: 0.4, color: '#ff5c7c' },
  { pos: [-0.08, 0.082, 0.1], rot: 1.2, color: '#6fd0ff' },
  { pos: [0.11, 0.082, -0.07], rot: 2.1, color: '#fff066' },
  { pos: [-0.11, 0.082, -0.05], rot: 0.9, color: '#6ef29e' },
  { pos: [0.01, 0.082, -0.12], rot: 1.7, color: '#ffffff' },
  { pos: [-0.02, 0.082, 0.12], rot: 2.6, color: '#ff5c7c' },
]

const GLAZE_SCALLOPS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2
  return [Math.cos(a) * 0.17, 0.042, Math.sin(a) * 0.17] as [number, number, number]
})

/** Frosted party biscuit with scalloped strawberry (or golden star) glaze, sprinkles, and star topper. */
export const Treat = memo(function Treat({
  id,
  x,
  z,
  gold = false,
  posMapRef,
}: {
  id?: number
  x: number
  z: number
  gold?: boolean
  posMapRef?: RefObject<Map<number, { x: number; y: number }>>
}) {
  const outerRef = useRef<THREE.Group>(null)
  const ref = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    let curX = x
    let curZ = z
    if (id !== undefined && posMapRef?.current) {
      const live = posMapRef.current.get(id)
      if (live) {
        curX = wx(live.x)
        curZ = wz(live.y)
      }
    }
    if (outerRef.current) {
      outerRef.current.position.set(curX, 0, curZ)
    }
    if (ref.current) {
      ref.current.rotation.y = t * (gold ? 2.4 : 1.7)
      ref.current.rotation.z = Math.sin(t * 3 + curZ) * 0.14
      ref.current.position.y = (gold ? 0.36 : 0.32) + Math.sin(t * 2.5 + curX) * 0.07
    }
  })

  const glazeColor = gold ? '#ffd447' : '#ff9ec4'
  const glazeEmissive = gold ? '#ffb703' : '#ff6fa8'
  return (
    <group ref={outerRef} position={[x, 0, z]} scale={gold ? 1.18 : 1}>
      <group ref={ref} position={[0, 0.32, 0]}>
        {/* Baked golden biscuit base */}
        <mesh castShadow>
          <cylinderGeometry args={[0.21, 0.22, 0.08, 20]} />
          <meshStandardMaterial color="#d88f48" roughness={0.68} emissive="#c96b20" emissiveIntensity={0.12} />
        </mesh>
        {/* Biscuit beveled rim */}
        <mesh position={[0, 0.025, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.205, 0.026, 8, 20]} />
          <meshStandardMaterial color="#e6a15c" roughness={0.65} />
        </mesh>
        {/* Glossy icing glaze cap */}
        <mesh position={[0, 0.055, 0]}>
          <cylinderGeometry args={[0.175, 0.19, 0.045, 20]} />
          <meshStandardMaterial
            color={glazeColor}
            roughness={0.22}
            metalness={gold ? 0.35 : 0}
            emissive={glazeEmissive}
            emissiveIntensity={gold ? 0.28 : 0.12}
          />
        </mesh>
        {GLAZE_SCALLOPS.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color={glazeColor} roughness={0.22} metalness={gold ? 0.35 : 0} />
          </mesh>
        ))}
        {/* Candy sprinkles */}
        {SPRINKLES.map((s, i) => (
          <mesh key={i} position={s.pos} rotation={[0, s.rot, Math.PI / 2]}>
            <capsuleGeometry args={[0.012, 0.036, 4, 6]} />
            <meshStandardMaterial color={s.color} roughness={0.28} />
          </mesh>
        ))}
        {/* Sugar star centerpiece */}
        <mesh position={[0, 0.11, 0]} rotation={[0, Math.PI / 4, 0]}>
          <octahedronGeometry args={[0.055, 0]} />
          <meshStandardMaterial
            color={gold ? '#fff7b2' : '#ffe45e'}
            emissive="#ffd02b"
            emissiveIntensity={gold ? 0.6 : 0.35}
            roughness={0.22}
          />
        </mesh>
      </group>
      <Glow position={[0, 0.05, 0]} color={gold ? '#ffe266' : '#ffb36b'} size={gold ? 1.1 : 0.85} opacity={gold ? 0.55 : 0.4} />
    </group>
  )
})
