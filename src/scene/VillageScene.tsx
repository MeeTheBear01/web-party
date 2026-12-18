import { Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { HubCamera } from './HubCamera'
import { Firework, Glow, SkyDome, Snowfall } from './kit/Atmosphere'
import { Gift } from './kit/Gift'
import { Snowman } from './kit/Snowman'
import { snowBumpTexture, snowTexture } from './kit/textures'
import { Tree } from './kit/Tree'

const SNOW_AREA: [number, number, number] = [18, 10, 8]
const SNOW_CENTER: [number, number, number] = [0, 0, -1]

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
      const mesh = (child as THREE.Group).children[0] as THREE.Mesh | undefined
      const m = mesh?.material as THREE.MeshStandardMaterial | undefined
      if (!m) return
      m.emissiveIntensity = 0.55 + Math.sin(clock.elapsedTime * 4 + i) * 0.45
    })
  })
  return (
    <group ref={ref}>
      {bulbs.map((b, i) => (
        <group key={i} position={[b.x, b.y, -2.2]}>
          <mesh>
            <sphereGeometry args={[0.1, 12, 12]} />
            <meshStandardMaterial color={b.c} emissive={b.c} emissiveIntensity={0.8} />
          </mesh>
          <Glow position={[0, 0, 0]} color={b.c} size={0.5} opacity={0.5} />
        </group>
      ))}
    </group>
  )
}

export const VillageScene = memo(function VillageScene() {
  const snowMap = useMemo(() => snowTexture(5), [])
  const snowBump = useMemo(() => snowBumpTexture(5), [])
  return (
    <>
      <HubCamera />
      <SkyDome top="#1a2848" mid="#0d1a32" bottom="#070f1f" />
      <fog attach="fog" args={['#070f1f', 12, 28]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={1.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-camera-near={1}
        shadow-camera-far={26}
      />
      <pointLight position={[-4, 5, 2]} intensity={0.8} color="#9fdbff" />
      <pointLight position={[4, 4, 1]} intensity={0.6} color="#ffd9a3" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 10]} />
        <meshStandardMaterial
          map={snowMap}
          bumpMap={snowBump}
          bumpScale={0.035}
          color="#e8f2ff"
          roughness={0.88}
          metalness={0.04}
        />
      </mesh>
      <Tree position={[-3.3, 0, -0.4]} />
      <Tree position={[0.05, 0, -0.55]} />
      <Tree position={[3.3, 0, -0.4]} />
      <Gift position={[-1.8, 0.45, 0.8]} color="#e23d3d" />
      <Gift position={[0.2, 0.55, 1]} color="#2e9e4f" />
      <Gift position={[1.9, 0.4, 0.75]} color="#2563eb" />
      <Gift position={[-4.2, 0.35, 0.5]} color="#f2c14e" />
      <Snowman position={[-4.8, 0, 0.9]} />
      <Snowman position={[4.6, 0, 0.7]} />
      <mesh position={[-6, 4.5, -4]} castShadow>
        <sphereGeometry args={[0.65, 24, 24]} />
        <meshStandardMaterial color="#fff6d6" emissive="#ffe8a8" emissiveIntensity={0.25} />
      </mesh>
      <Glow position={[-6, 4.5, -4]} color="#ffe8a8" size={3} opacity={0.5} />
      <LightsStrand />
      <Snowfall count={320} area={SNOW_AREA} center={SNOW_CENTER} size={0.12} speed={0.5} />
      <Sparkles count={120} scale={[14, 6, 8]} size={2} speed={0.35} opacity={0.45} color="#ffffff" />
      <Sparkles count={40} scale={[10, 3, 6]} size={4} speed={0.2} opacity={0.25} color="#f2c14e" />
      <Firework position={[-7, 5, -5]} color="#ff6b9d" offset={0} />
      <Firework position={[7, 5.5, -4]} color="#7ee8ff" offset={2.2} />
      <Firework position={[0, 6, -6]} color="#ffe066" offset={1.1} />
    </>
  )
})
