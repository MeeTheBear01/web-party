import { useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { EggKind } from '../../core/games/egg'
import { Glow } from './Atmosphere'
import { STAR_GEO } from './EggCourtyard'
import { eggBumpTexture, eggShellTexture } from './textures'
import { useToyMaterials } from './toon'

/** True ovoid egg silhouette (fuller bottom, tapered top) built once and shared across all eggs. */
const EGG_GEO = (() => {
  const pts: THREE.Vector2[] = []
  const steps = 18
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const angle = t * Math.PI
    const y = -Math.cos(angle) * 1.0
    const asym = 1 - 0.24 * y
    const r = Math.sin(angle) * 0.78 * asym
    pts.push(new THREE.Vector2(Math.max(0, r), y))
  }
  return new THREE.LatheGeometry(pts, 24)
})()

const SHIELD_GEO = (() => {
  const s = new THREE.Shape()
  s.moveTo(0, 0.9)
  s.lineTo(0.75, 0.58)
  s.quadraticCurveTo(0.72, -0.35, 0, -0.92)
  s.quadraticCurveTo(-0.72, -0.35, -0.75, 0.58)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  })
  geo.center()
  return geo
})()

function GroundRing({ color, radius = 0.62 }: { color: string; radius?: number }) {
  return (
    <group position={[0, -0.35, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.82, radius, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius * 0.82, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Collectible egg / golden chick / rainbow / bomb with smooth 60Hz posMapRef tracking. */
export const EggMesh = memo(function EggMesh({
  id,
  x,
  y,
  z,
  kind,
  seed = 0,
  posMapRef,
}: {
  id?: number
  x: number
  y: number
  z: number
  kind: EggKind
  seed?: number
  posMapRef?: RefObject<Map<number, { x: number; y: number }>>
}) {
  const ref = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const prevPos = useRef({ x, z })
  const gold = kind === 'gold' || kind === 'chick'
  const shellVariant =
    kind === 'gold' ? 'gold' : kind === 'rainbow' ? 'rainbow' : kind === 'bomb' ? 'bomb' : 'normal'
  const shellMap = useMemo(() => eggShellTexture(shellVariant), [shellVariant])
  const shellBump = useMemo(() => eggBumpTexture(), [])
  useToyMaterials(ref, gold || kind === 'rainbow')

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed
    if (ref.current) {
      let cx = x
      let cz = z
      if (id !== undefined && posMapRef?.current) {
        const live = posMapRef.current.get(id)
        if (live) {
          cx = live.x
          cz = live.y
        }
      }
      ref.current.position.x = cx
      ref.current.position.z = cz

      if (kind === 'chick') {
        const dx = cx - prevPos.current.x
        const dz = cz - prevPos.current.z
        if (dx * dx + dz * dz > 1e-6) {
          ref.current.rotation.y = Math.atan2(dx, dz)
        }
        prevPos.current.x = cx
        prevPos.current.z = cz
        ref.current.position.y = y + Math.abs(Math.sin(t * 9)) * 0.14
        ref.current.rotation.z = Math.sin(t * 14) * 0.1
      } else {
        ref.current.position.y = y + Math.sin(t * 3.2) * 0.06
        ref.current.rotation.y = t * (kind === 'rainbow' ? 2.1 : 0.85)
        ref.current.rotation.z = Math.sin(t * 2.1) * 0.1
        ref.current.rotation.x = Math.sin(t * 1.7 + seed) * 0.07
      }
    }
    if (mesh.current) {
      const m = mesh.current.material as THREE.MeshStandardMaterial
      if (kind === 'bomb') {
        m.emissiveIntensity = 0.25 + Math.abs(Math.sin(t * 7)) * 0.45
      } else if (kind === 'rainbow') {
        m.emissiveIntensity = 0.45 + Math.sin(t * 6) * 0.25
      } else {
        m.emissiveIntensity = gold ? 0.3 + Math.sin(t * 5) * 0.22 : 0.08 + Math.sin(t * 2) * 0.06
      }
    }
  })

  if (kind === 'chick') {
    return (
      <group ref={ref} position={[x, y, z]} scale={0.44}>
        {/* Body */}
        <mesh ref={mesh} castShadow>
          <sphereGeometry args={[0.78, 18, 14]} />
          <meshStandardMaterial color="#ffd942" emissive="#ffb703" emissiveIntensity={0.25} roughness={0.35} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 0.72, 0.28]} castShadow>
          <sphereGeometry args={[0.48, 16, 12]} />
          <meshStandardMaterial color="#ffe45e" roughness={0.35} />
        </mesh>
        {/* Beak */}
        <mesh position={[0, 0.68, 0.82]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.14, 0.3, 8]} />
          <meshStandardMaterial color="#ff6b2b" roughness={0.4} />
        </mesh>
        {/* Eyes */}
        {([-1, 1] as const).map((s) => (
          <mesh key={s} position={[s * 0.18, 0.82, 0.68]}>
            <sphereGeometry args={[0.07, 8, 8]} />
            <meshStandardMaterial color="#1f1624" roughness={0.2} />
          </mesh>
        ))}
        {/* Wings */}
        {([-1, 1] as const).map((s) => (
          <mesh key={s} position={[s * 0.78, 0.12, 0]} rotation={[0, 0, s * 0.45]} scale={[0.45, 0.7, 0.6]}>
            <sphereGeometry args={[0.45, 10, 8]} />
            <meshStandardMaterial color="#ffc928" roughness={0.38} />
          </mesh>
        ))}
        <Glow position={[0, 0.3, 0]} color="#ffe566" size={2.2} opacity={0.35} />
      </group>
    )
  }

  if (kind === 'normal') {
    return (
      <group ref={ref} position={[x, y, z]}>
        <mesh ref={mesh} castShadow>
          <sphereGeometry args={[0.27, 22, 18]} />
          <meshStandardMaterial
            color="#52b8ff"
            emissive="#1e88ff"
            emissiveIntensity={0.45}
            roughness={0.12}
            metalness={0.15}
          />
        </mesh>
        {/* Specular highlight dot */}
        <mesh position={[-0.09, 0.11, 0.19]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <Glow position={[0, 0, 0]} color="#4ac0ff" size={1.15} opacity={0.42} />
      </group>
    )
  }

  if (kind === 'star') {
    return (
      <group position={[x, y, z]}>
        <GroundRing color="#ffd83b" radius={0.68} />
        <group ref={ref} position={[0, 0.08, 0]} scale={0.42}>
          <mesh ref={mesh} geometry={STAR_GEO} castShadow>
            <meshStandardMaterial
              color="#ffe142"
              emissive="#ffaa00"
              emissiveIntensity={0.5}
              roughness={0.2}
              metalness={0.25}
            />
          </mesh>
          <Glow position={[0, 0, 0]} color="#ffe566" size={2.2} opacity={0.45} />
        </group>
      </group>
    )
  }

  if (kind === 'shield') {
    return (
      <group position={[x, y, z]}>
        <GroundRing color="#4ae0ff" radius={0.68} />
        <group ref={ref} position={[0, 0.1, 0]} scale={0.44}>
          <mesh ref={mesh} geometry={SHIELD_GEO} castShadow>
            <meshStandardMaterial
              color="#38b6ff"
              emissive="#0090ff"
              emissiveIntensity={0.45}
              roughness={0.2}
              metalness={0.35}
            />
          </mesh>
          <mesh position={[0, 0, 0.12]} scale={[0.72, 0.72, 0.4]}>
            <primitive object={SHIELD_GEO} attach="geometry" />
            <meshStandardMaterial color="#e6f7ff" emissive="#8ee8ff" emissiveIntensity={0.35} roughness={0.25} />
          </mesh>
          <Glow position={[0, 0, 0]} color="#5ce1ff" size={2.2} opacity={0.45} />
        </group>
      </group>
    )
  }

  if (kind === 'bomb') {
    return (
      <group position={[x, y, z]}>
        <GroundRing color="#ffbe3b" radius={0.64} />
        <group ref={ref} position={[0, 0.04, 0]} scale={0.38}>
          <mesh ref={mesh} castShadow>
            <sphereGeometry args={[0.78, 22, 18]} />
            <meshStandardMaterial
              color="#e62e3d"
              emissive="#ff1a2e"
              emissiveIntensity={0.35}
              roughness={0.18}
              metalness={0.2}
            />
          </mesh>
          {/* Cap & fuse */}
          <mesh position={[0, 0.74, 0]}>
            <cylinderGeometry args={[0.2, 0.24, 0.18, 12]} />
            <meshStandardMaterial color="#3b3f4a" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0.06, 0.96, 0]} rotation={[0, 0, -0.35]}>
            <cylinderGeometry args={[0.05, 0.05, 0.34, 8]} />
            <meshStandardMaterial color="#8d7b68" roughness={0.8} />
          </mesh>
          <mesh position={[0.14, 1.14, 0]}>
            <sphereGeometry args={[0.13, 10, 10]} />
            <meshStandardMaterial color="#ffe066" emissive="#ff5e00" emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
          <Glow position={[0, 0.1, 0]} color="#ff5566" size={2.0} opacity={0.35} />
        </group>
      </group>
    )
  }

  const s = kind === 'gold' || kind === 'rainbow' ? 0.43 : 0.33
  const color = kind === 'gold' ? '#f6c744' : '#ff7ad9'
  const emissive = kind === 'gold' ? '#f2b830' : '#64d8ff'
  const bandColor = kind === 'gold' ? '#fff6cc' : '#ffe066'

  return (
    <group ref={ref} position={[x, y, z]} scale={s}>
      <mesh ref={mesh} geometry={EGG_GEO} castShadow>
        <meshStandardMaterial
          map={shellMap}
          bumpMap={shellBump}
          bumpScale={0.015}
          color={color}
          emissive={emissive}
          emissiveIntensity={0.2}
          roughness={gold ? 0.2 : 0.24}
          metalness={gold ? 0.45 : 0.08}
        />
      </mesh>
      <mesh position={[0, -0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.78, 0.045, 8, 22]} />
        <meshStandardMaterial color={bandColor} roughness={0.22} metalness={gold ? 0.3 : 0.05} />
      </mesh>
      <group position={[0, 1.02, 0]}>
        <mesh>
          <cylinderGeometry args={[0.26, 0.18, 0.18, 6]} />
          <meshStandardMaterial
            color={kind === 'rainbow' ? '#9bf6ff' : '#ffe270'}
            metalness={0.7}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.16, 0]}>
          <octahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial
            color={kind === 'rainbow' ? '#ff70e0' : '#ff5e7e'}
            emissive={kind === 'rainbow' ? '#ff70e0' : '#ff5e7e'}
            emissiveIntensity={0.55}
            roughness={0.18}
          />
        </mesh>
      </group>
      {kind === 'gold' && <Glow position={[0, 0.25, 0]} color="#ffe566" size={2.6} opacity={0.38} />}
      {kind === 'rainbow' && <Glow position={[0, 0.25, 0]} color="#ff8af0" size={2.8} opacity={0.42} />}
    </group>
  )
})
