import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ribbonTexture, snowBumpTexture, snowTexture } from './textures'

const SMILE_DOTS: [number, number, number][] = [
  [-0.085, 1.32, 0.275],
  [-0.045, 1.295, 0.29],
  [0, 1.288, 0.295],
  [0.045, 1.295, 0.29],
  [0.085, 1.32, 0.275],
]

/** Festive 3-tier snowman with top hat, knitted scarf, coal face & buttons, and forked twig arms. */
export function Snowman({ position }: { position: [number, number, number] }) {
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const snowMap = useMemo(() => snowTexture(2), [])
  const snowBump = useMemo(() => snowBumpTexture(2), [])
  const scarfMap = useMemo(() => ribbonTexture('#e64545'), [])
  useFrame(({ clock }) => {
    const s = Math.sin(clock.elapsedTime * 1.3 + position[0]) * 0.08
    if (armL.current) armL.current.rotation.z = 0.35 + s
    if (armR.current) armR.current.rotation.z = -0.35 - s
  })
  return (
    <group position={position}>
      {/* Snow mound base */}
      <mesh position={[0, 0.05, 0]} scale={[1, 0.26, 1]} receiveShadow>
        <sphereGeometry args={[0.68, 18, 10]} />
        <meshStandardMaterial map={snowMap} bumpMap={snowBump} bumpScale={0.03} color="#e6f0ff" roughness={0.88} />
      </mesh>
      {/* 3 stacked snowballs */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.48, 22, 20]} />
        <meshStandardMaterial map={snowMap} bumpMap={snowBump} bumpScale={0.03} color="#f2f7ff" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.96, 0]} castShadow>
        <sphereGeometry args={[0.36, 22, 20]} />
        <meshStandardMaterial map={snowMap} bumpMap={snowBump} bumpScale={0.025} color="#f7faff" roughness={0.84} />
      </mesh>
      <mesh position={[0, 1.4, 0]} castShadow>
        <sphereGeometry args={[0.28, 22, 20]} />
        <meshStandardMaterial map={snowMap} bumpMap={snowBump} bumpScale={0.02} color="#fcfdff" roughness={0.82} />
      </mesh>

      {/* Coal buttons */}
      {[0.84, 0.97, 1.1].map((y, i) => (
        <mesh key={y} position={[0, y, 0.34 - i * 0.015]} castShadow>
          <sphereGeometry args={[0.036, 10, 10]} />
          <meshStandardMaterial color="#231c28" roughness={0.65} />
        </mesh>
      ))}

      {/* Cozy red knitted scarf */}
      <mesh position={[0, 1.2, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.24, 0.055, 12, 24]} />
        <meshStandardMaterial map={scarfMap} roughness={0.78} />
      </mesh>
      <mesh position={[0.14, 1.03, 0.22]} rotation={[0.25, 0, 0.16]} castShadow>
        <capsuleGeometry args={[0.045, 0.22, 6, 10]} />
        <meshStandardMaterial map={scarfMap} roughness={0.78} />
      </mesh>

      {/* Coal eyes + catchlight */}
      {([-1, 1] as const).map((s) => (
        <group key={s} position={[s * 0.095, 1.45, 0.25]}>
          <mesh>
            <sphereGeometry args={[0.032, 10, 10]} />
            <meshStandardMaterial color="#1f1a24" roughness={0.35} />
          </mesh>
          <mesh position={[0.01, 0.012, 0.025]}>
            <sphereGeometry args={[0.01, 6, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
      {/* Coal smile */}
      {SMILE_DOTS.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.016, 8, 8]} />
          <meshStandardMaterial color="#231c28" roughness={0.6} />
        </mesh>
      ))}
      {/* Carrot nose */}
      <mesh position={[0, 1.38, 0.32]} rotation={[Math.PI / 2 - 0.08, 0, 0]} castShadow>
        <coneGeometry args={[0.048, 0.2, 10]} />
        <meshStandardMaterial color="#ff7f2a" roughness={0.55} />
      </mesh>

      {/* Proper Top Hat (brim + crown + festive ribbon band) */}
      <group position={[0, 1.63, 0]} rotation={[0.05, 0, -0.06]}>
        <mesh position={[0, 0, 0]} castShadow>
          <cylinderGeometry args={[0.31, 0.32, 0.04, 22]} />
          <meshStandardMaterial color="#241c29" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.21, 0.32, 22]} />
          <meshStandardMaterial color="#241c29" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.214, 0.216, 0.065, 22]} />
          <meshStandardMaterial color="#e64545" roughness={0.45} />
        </mesh>
      </group>

      {/* Forked twig arms */}
      <group ref={armL} position={[-0.33, 1.0, 0]}>
        <mesh position={[-0.18, 0.08, 0]} rotation={[0, 0, 1.15]} castShadow>
          <cylinderGeometry args={[0.024, 0.032, 0.44, 8]} />
          <meshStandardMaterial color="#6b4423" roughness={0.85} />
        </mesh>
        <mesh position={[-0.34, 0.22, 0]} rotation={[0, 0, 0.5]} castShadow>
          <cylinderGeometry args={[0.014, 0.02, 0.16, 6]} />
          <meshStandardMaterial color="#6b4423" roughness={0.85} />
        </mesh>
      </group>
      <group ref={armR} position={[0.33, 1.0, 0]}>
        <mesh position={[0.18, 0.08, 0]} rotation={[0, 0, -1.15]} castShadow>
          <cylinderGeometry args={[0.024, 0.032, 0.44, 8]} />
          <meshStandardMaterial color="#6b4423" roughness={0.85} />
        </mesh>
        <mesh position={[0.34, 0.22, 0]} rotation={[0, 0, -0.5]} castShadow>
          <cylinderGeometry args={[0.014, 0.02, 0.16, 6]} />
          <meshStandardMaterial color="#6b4423" roughness={0.85} />
        </mesh>
      </group>
    </group>
  )
}
