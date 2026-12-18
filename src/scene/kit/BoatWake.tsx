import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'

export type BoatWakeMotion = {
  x: number
  z: number
  heading: number
  speed: number
}

const POOL_SIZE = 10
const RING_DURATION = 1.0
const MAX_SCALE = 2.4

type RingSlot = {
  active: boolean
  born: number
  x: number
  z: number
}

/** Zero-allocation pooled fading rings behind the boat when moving. */
export function BoatWake({
  motionRef,
}: {
  motionRef: RefObject<BoatWakeMotion>
}) {
  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const slots = useRef<RingSlot[]>(
    Array.from({ length: POOL_SIZE }, () => ({ active: false, born: 0, x: 0, z: 0 })),
  )
  const cursor = useRef(0)
  const since = useRef(0)

  const geo = useMemo(() => new THREE.RingGeometry(0.55, 0.72, 32), [])
  const mats = useMemo(
    () =>
      Array.from(
        { length: POOL_SIZE },
        () =>
          new THREE.MeshBasicMaterial({
            color: '#cfeef8',
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [],
  )

  useEffect(() => {
    return () => {
      geo.dispose()
      for (const m of mats) m.dispose()
    }
  }, [geo, mats])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const m = motionRef.current
    if (m.speed >= 0.08) {
      since.current += dt
      const interval = 0.38 - Math.min(0.22, m.speed * 0.25)
      if (since.current >= interval) {
        since.current = 0
        const idx = cursor.current
        cursor.current = (idx + 1) % POOL_SIZE
        const slot = slots.current[idx]
        slot.active = true
        slot.born = t
        slot.x = m.x - Math.sin(m.heading) * 1.1
        slot.z = m.z - Math.cos(m.heading) * 1.1
      }
    }

    for (let i = 0; i < POOL_SIZE; i++) {
      const mesh = meshRefs.current[i]
      if (!mesh) continue
      const slot = slots.current[i]
      if (!slot.active) {
        mesh.visible = false
        continue
      }
      const age = t - slot.born
      if (age >= RING_DURATION) {
        slot.active = false
        mesh.visible = false
        continue
      }
      const p = age / RING_DURATION
      const ease = 1 - (1 - p) * (1 - p)
      mesh.visible = true
      mesh.position.set(slot.x, 0.06, slot.z)
      mesh.scale.setScalar(0.3 + ease * MAX_SCALE)
      mats[i].opacity = (1 - p) * 0.55
    }
  })

  return (
    <>
      {mats.map((mat, i) => (
        <mesh
          key={i}
          ref={(el) => {
            meshRefs.current[i] = el
          }}
          geometry={geo}
          material={mat}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        />
      ))}
    </>
  )
}
