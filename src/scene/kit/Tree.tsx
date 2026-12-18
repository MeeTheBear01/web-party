import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Glow } from './Atmosphere'
import {
  foliageBumpTexture,
  foliageTexture,
  snowBumpTexture,
  snowTexture,
  woodBumpTexture,
  woodTexture,
} from './textures'
import { rng } from './utils'

const TIERS = [
  { y: 0.78, r: 1.15, h: 0.68 },
  { y: 1.28, r: 0.94, h: 0.62 },
  { y: 1.74, r: 0.72, h: 0.54 },
  { y: 2.15, r: 0.5, h: 0.44 },
]
const ORNAMENT_COLORS = ['#ff4d6d', '#ffd447', '#6fd0ff', '#ffffff']

/** Ornaments placed cleanly on each bough tier, computed once. */
const ORN = (() => {
  const r = rng(42)
  const out: { p: [number, number, number]; c: string; seed: number }[] = []
  TIERS.forEach((tier, i) => {
    const count = 6 - i
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + r() * 0.45 + i * 0.7
      const f = 0.24 + r() * 0.42
      const rad = tier.r * (1 - f) + 0.035
      out.push({
        p: [Math.cos(a) * rad, tier.y - tier.h * 0.46 + f * tier.h, Math.sin(a) * rad],
        c: ORNAMENT_COLORS[(k + i) % ORNAMENT_COLORS.length],
        seed: r() * 6,
      })
    }
  })
  return out
})()

function createStarGeometry() {
  const shape = new THREE.Shape()
  const outer = 0.23
  const inner = 0.1
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const rad = i % 2 === 0 ? outer : inner
    const x = Math.cos(a) * rad
    const y = -Math.sin(a) * rad
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  })
  geo.center()
  return geo
}

/** Snowy festive pine: 4 bough tiers, snow mound, metallic baubles & 5-pointed beveled star. */
export function Tree({ position }: { position: [number, number, number] }) {
  const root = useRef<THREE.Group>(null)
  const star = useRef<THREE.Mesh>(null)
  const orns = useRef<THREE.Group>(null)
  const starGeo = useMemo(() => createStarGeometry(), [])
  const barkMap = useMemo(() => woodTexture('#5c3a21', 1), [])
  const barkBump = useMemo(() => woodBumpTexture(1), [])
  const needleMapA = useMemo(() => foliageTexture('#16683a', 2), [])
  const needleMapB = useMemo(() => foliageTexture('#1f8a4c', 2), [])
  const needleBump = useMemo(() => foliageBumpTexture(2), [])
  const snowMap = useMemo(() => snowTexture(2), [])
  const snowBump = useMemo(() => snowBumpTexture(2), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (root.current) root.current.rotation.z = Math.sin(t * 0.9 + position[0]) * 0.012
    if (star.current) {
      const m = star.current.material as THREE.MeshStandardMaterial
      m.emissiveIntensity = 0.55 + Math.sin(t * 2.2) * 0.28
      star.current.rotation.y = t * 0.85
    }
    orns.current?.children.forEach((c, i) => {
      const ball = c.children[0] as THREE.Mesh | undefined
      const m = ball?.material as THREE.MeshStandardMaterial | undefined
      if (m) m.emissiveIntensity = 0.25 + Math.sin(t * 3 + ORN[i].seed) * 0.25
    })
  })

  return (
    <group position={position}>
      <group ref={root}>
        {/* Snow mound around base */}
        <mesh position={[0, 0.05, 0]} scale={[1, 0.28, 1]} receiveShadow>
          <sphereGeometry args={[0.72, 18, 10]} />
          <meshStandardMaterial map={snowMap} bumpMap={snowBump} bumpScale={0.025} color="#eef6ff" roughness={0.85} />
        </mesh>
        {/* Flared trunk */}
        <mesh position={[0, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.28, 0.65, 12]} />
          <meshStandardMaterial map={barkMap} bumpMap={barkBump} bumpScale={0.03} roughness={0.88} />
        </mesh>
        {/* 4 layered pine tiers + snow caps */}
        {TIERS.map((tier, i) => (
          <group key={tier.y}>
            <mesh position={[0, tier.y, 0]} castShadow receiveShadow>
              <coneGeometry args={[tier.r, tier.h, 18]} />
              <meshStandardMaterial
                map={i % 2 ? needleMapB : needleMapA}
                bumpMap={needleBump}
                bumpScale={0.03}
                roughness={0.68}
              />
            </mesh>
            <mesh position={[0, tier.y + tier.h * 0.34, 0]}>
              <coneGeometry args={[tier.r * 0.34, tier.h * 0.32, 18]} />
              <meshStandardMaterial map={snowMap} bumpMap={snowBump} bumpScale={0.02} color="#f5faff" roughness={0.5} />
            </mesh>
          </group>
        ))}
        {/* Glossy baubles with gold caps */}
        <group ref={orns}>
          {ORN.map((o, i) => (
            <group key={i} position={o.p}>
              <mesh castShadow>
                <sphereGeometry args={[0.072, 12, 12]} />
                <meshStandardMaterial
                  color={o.c}
                  emissive={o.c}
                  emissiveIntensity={0.35}
                  roughness={0.2}
                  metalness={0.5}
                />
              </mesh>
              <mesh position={[0, 0.068, 0]}>
                <cylinderGeometry args={[0.022, 0.026, 0.026, 8]} />
                <meshStandardMaterial color="#ffd447" metalness={0.7} roughness={0.25} />
              </mesh>
            </group>
          ))}
        </group>
        {/* 5-pointed star topper */}
        <mesh ref={star} geometry={starGeo} position={[0, 2.55, 0]} castShadow>
          <meshStandardMaterial
            color="#ffd447"
            emissive="#ffca28"
            emissiveIntensity={0.55}
            metalness={0.5}
            roughness={0.22}
          />
        </mesh>
        <Glow position={[0, 2.55, 0]} color="#ffe27a" size={1.0} opacity={0.48} />
      </group>
    </group>
  )
}
