import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

type V3 = [number, number, number]

/** One-shot expanding water ring at world position. */
export function WaterRingBurst({
  position,
  color = '#dff6ff',
  duration = 1,
  maxScale = 3.2,
}: {
  position: V3
  color?: string
  duration?: number
  maxScale?: number
}) {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useRef(new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  }))
  const born = useRef<number | null>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    if (born.current === null) born.current = clock.elapsedTime
    const age = clock.elapsedTime - born.current
    if (age >= duration) {
      m.visible = false
      return
    }
    const p = age / duration
    const ease = 1 - (1 - p) ** 2
    m.scale.setScalar(0.3 + ease * maxScale)
    mat.current.opacity = (1 - p) * 0.55
  })
  return (
    <mesh ref={ref} position={position} rotation={[-Math.PI / 2, 0, 0]} material={mat.current}>
      <ringGeometry args={[0.55, 0.72, 48]} />
    </mesh>
  )
}