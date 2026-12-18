import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { rng, softDotTexture, type V3 } from './utils'

export type BurstSpec = { id: number; at: V3; color: string; t0: number }

const N = 48

export function PickupBurst({ burst, duration = 0.65 }: { burst: BurstSpec; duration?: number }) {
  const ref = useRef<THREE.Points>(null)
  const mat = useRef<THREE.PointsMaterial>(null)
  const dirs = useMemo(() => {
    const r = rng(burst.id)
    const out: V3[] = []
    for (let i = 0; i < N; i++) {
      const a = r() * Math.PI * 2
      const u = r() * 2 - 1
      const s = Math.sqrt(1 - u * u)
      out.push([Math.cos(a) * s, Math.abs(u) + 0.2, Math.sin(a) * s])
    }
    return out
  }, [burst.id])
  const positions = useMemo(() => new Float32Array(N * 3), [])

  useFrame(({ clock }) => {
    const age = clock.elapsedTime - burst.t0
    const p = ref.current
    const m = mat.current
    if (!p || !m) return
    if (age > duration) {
      p.visible = false
      return
    }
    p.visible = true
    const ease = age / duration
    const arr = p.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < N; i++) {
      const k = 1.2 * ease
      arr[i * 3] = burst.at[0] + dirs[i][0] * k
      arr[i * 3 + 1] = burst.at[1] + dirs[i][1] * k + (1 - ease) * 0.3
      arr[i * 3 + 2] = burst.at[2] + dirs[i][2] * k
    }
    p.geometry.attributes.position.needsUpdate = true
    m.opacity = 1 - ease
    m.size = 0.22 * (1 - ease * 0.5)
  })

  return (
    <points ref={ref} position={[0, 0, 0]} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={mat}
        map={softDotTexture()}
        color={burst.color}
        size={0.22}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
        sizeAttenuation
      />
    </points>
  )
}

const HEART_GEO = (() => {
  const s = new THREE.Shape()
  s.moveTo(0, -0.1)
  s.bezierCurveTo(0.14, -0.02, 0.16, 0.12, 0.07, 0.14)
  s.bezierCurveTo(0.02, 0.15, 0, 0.1, 0, 0.07)
  s.bezierCurveTo(0, 0.1, -0.02, 0.15, -0.07, 0.14)
  s.bezierCurveTo(-0.16, 0.12, -0.14, -0.02, 0, -0.1)
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  })
  geo.center()
  return geo
})()

export function HeartFloater({ at, t0 }: { at: V3; t0: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const age = clock.elapsedTime - t0
    if (!ref.current) return
    if (age > 1.2) {
      ref.current.visible = false
      return
    }
    ref.current.visible = true
    ref.current.position.set(at[0], at[1] + age * 1.2, at[2])
    ref.current.rotation.y = age * 2.2
    ref.current.scale.setScalar(0.85 + age * 0.45)
    const m = (ref.current.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
    m.opacity = 1 - age / 1.2
  })
  return (
    <group ref={ref}>
      <mesh geometry={HEART_GEO}>
        <meshStandardMaterial color="#ff5c8a" emissive="#ff3366" emissiveIntensity={0.45} transparent opacity={1} roughness={0.3} />
      </mesh>
    </group>
  )
}