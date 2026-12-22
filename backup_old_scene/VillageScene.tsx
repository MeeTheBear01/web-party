import { Float, Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

function Tree({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.3, 0.5, 8]} />
        <meshStandardMaterial color="#3d2817" roughness={0.9} />
      </mesh>
      {[0.9, 1.5, 2.05].map((y, i) => (
        <mesh key={y} position={[0, y, 0]} castShadow>
          <coneGeometry args={[1.1 - i * 0.22, 0.65, 8]} />
          <meshStandardMaterial color="#1a7a42" roughness={0.55} metalness={0.05} />
        </mesh>
      ))}
      <mesh position={[0, 2.55, 0]} castShadow>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshStandardMaterial color="#f2c14e" emissive="#f2c14e" emissiveIntensity={0.35} />
      </mesh>
    </group>
  )
}

function Gift({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <Float speed={1.6} rotationIntensity={0.1} floatIntensity={0.35}>
      <group position={position}>
        <mesh castShadow>
          <boxGeometry args={[0.7, 0.7, 0.7]} />
          <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <boxGeometry args={[0.72, 0.12, 0.72]} />
          <meshStandardMaterial color="#fff0b3" roughness={0.3} />
        </mesh>
      </group>
    </Float>
  )
}

function LightsStrand() {
  const ref = useRef<THREE.Group>(null)
  const colors = ['#ff5555', '#ffdd55', '#55ff88', '#88ccff']
  const bulbs = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const t = i / 13
      const x = -5 + t * 10
      const y = 3.2 + Math.sin(t * Math.PI) * 0.55
      return { x, y, c: colors[i % colors.length] }
    })
  }, [])
  useFrame(({ clock }) => {
    if (!ref.current) return
    ref.current.children.forEach((child, i) => {
      const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial
      const pulse = 0.55 + Math.sin(clock.elapsedTime * 4 + i) * 0.45
      m.emissiveIntensity = pulse
    })
  })
  return (
    <group ref={ref}>
      {bulbs.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, -2.2]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial color={b.c} emissive={b.c} emissiveIntensity={0.8} />
        </mesh>
      ))}
    </group>
  )
}

export function VillageScene() {
  return (
    <>
      <color attach="background" args={['#070f1f']} />
      <fog attach="fog" args={['#070f1f', 12, 28]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 10, 4]} intensity={1.2} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-4, 5, 2]} intensity={0.8} color="#9fdbff" />
      <pointLight position={[4, 4, 1]} intensity={0.6} color="#ffd9a3" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 10]} />
        <meshStandardMaterial color="#e8f2ff" roughness={0.92} metalness={0.02} />
      </mesh>
      <Tree position={[-3.3, 0, -0.4]} />
      <Tree position={[0.05, 0, -0.55]} />
      <Tree position={[3.3, 0, -0.4]} />
      <Gift position={[-1.8, 0.45, 0.8]} color="#e23d3d" />
      <Gift position={[0.2, 0.55, 1]} color="#2e9e4f" />
      <Gift position={[1.9, 0.4, 0.75]} color="#2563eb" />
      <Gift position={[-4.2, 0.35, 0.5]} color="#f2c14e" />
      <mesh position={[-6, 4.5, -4]} castShadow>
        <sphereGeometry args={[0.65, 24, 24]} />
        <meshStandardMaterial color="#fff6d6" emissive="#ffe8a8" emissiveIntensity={0.25} />
      </mesh>
      <LightsStrand />
      <Sparkles count={120} scale={[14, 6, 8]} size={2} speed={0.35} opacity={0.45} color="#ffffff" />
      <Sparkles count={40} scale={[10, 3, 6]} size={4} speed={0.2} opacity={0.25} color="#f2c14e" />
    </>
  )
}