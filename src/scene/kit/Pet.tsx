import { useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useToyMaterials } from './toon'

const DARK = '#231926'

export type PetMotion = {
  x: number
  z: number
  lift: number
  happiness: number
  treatX?: number
  treatZ?: number
  feedPulse: number
  dash?: boolean
}

type Props = {
  x: number
  z: number
  /** height above the floor (happy pets float a little) */
  lift?: number
  color: string
  accent?: string
  /** 0..1, happier pets hop and wag harder */
  happiness?: number
  treatX?: number
  treatZ?: number
  /** Bumps when a treat is eaten (triggers head dip). */
  feedPulse?: number
  motionRef?: RefObject<PetMotion>
}

function createTailGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.1, -0.14),
    new THREE.Vector3(0, 0.28, -0.2),
    new THREE.Vector3(0, 0.4, -0.1),
  ])
  return new THREE.TubeGeometry(curve, 14, 0.055, 10, false)
}

/** Stylized chibi puppy/shiba pet: distinct head & torso, sculpted ears, collar bell, 4 paws & curved tail. */
export const Pet = memo(function Pet({
  x,
  z,
  lift = 0,
  color,
  accent = '#fff4cf',
  happiness = 0,
  treatX,
  treatZ,
  feedPulse = 0,
  motionRef,
}: Props) {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const earL = useRef<THREE.Group>(null)
  const earR = useRef<THREE.Group>(null)
  const pawFL = useRef<THREE.Mesh>(null)
  const pawFR = useRef<THREE.Mesh>(null)
  const pawBL = useRef<THREE.Mesh>(null)
  const pawBR = useRef<THREE.Mesh>(null)
  const shadowRef = useRef<THREE.Mesh>(null)
  const dashRing = useRef<THREE.Mesh>(null)
  const prev = useRef({ x, z })
  const smooth = useRef({ x, y: lift, z })
  const yaw = useRef(0)
  const walk = useRef(0)

  const tailGeo = useMemo(() => createTailGeometry(), [])

  useToyMaterials(root, color)

  useLayoutEffect(() => {
    root.current?.position.set(x, lift, z)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame(({ clock }, dt) => {
    const m = motionRef?.current
    const tx = m ? m.x : x
    const tz = m ? m.z : z
    const tLift = m ? m.lift : lift
    const happy = m ? m.happiness : happiness
    const tTreatX = m ? m.treatX : treatX
    const tTreatZ = m ? m.treatZ : treatZ
    const fPulse = m ? m.feedPulse : feedPulse
    const isDash = m ? Boolean(m.dash) : false

    const t = clock.elapsedTime
    const dx = tx - prev.current.x
    const dz = tz - prev.current.z
    prev.current.x = tx
    prev.current.z = tz
    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001)
    const walkLerp = 1 - Math.exp(-10 * dt)
    walk.current += (Math.min(1, speed / 2) - walk.current) * walkLerp

    if (speed > 0.05) {
      const target = Math.atan2(dx, dz)
      const diff = Math.atan2(Math.sin(target - yaw.current), Math.cos(target - yaw.current))
      yaw.current += diff * Math.min(1, dt * 12)
    } else if (tTreatX != null && tTreatZ != null) {
      const target = Math.atan2(tTreatX - tx, tTreatZ - tz)
      const diff = Math.atan2(Math.sin(target - yaw.current), Math.cos(target - yaw.current))
      yaw.current += diff * Math.min(1, dt * 8)
    }

    if (root.current) {
      if (Math.hypot(tx - smooth.current.x, tz - smooth.current.z) > 2.5) {
        smooth.current = { x: tx, y: tLift, z: tz }
      } else {
        const k = 1 - Math.exp(-28 * dt)
        smooth.current.x += (tx - smooth.current.x) * k
        smooth.current.y += (tLift - smooth.current.y) * k
        smooth.current.z += (tz - smooth.current.z) * k
      }
      root.current.position.set(smooth.current.x, smooth.current.y, smooth.current.z)
      root.current.rotation.y = yaw.current
    }
    if (shadowRef.current) {
      shadowRef.current.position.y = 0.014 - smooth.current.y
    }
    if (dashRing.current) {
      dashRing.current.visible = isDash
      dashRing.current.position.y = 0.03 - smooth.current.y
      if (isDash) {
        dashRing.current.scale.setScalar(1.05 + Math.sin(t * 28) * 0.14)
      }
    }
    if (body.current) {
      const hop =
        Math.abs(Math.sin(t * 7)) * 0.1 * walk.current +
        Math.max(0, Math.sin(t * 4.2)) * 0.08 * happy
      const dip = fPulse > 0 ? Math.max(0, Math.sin(fPulse * 5)) * 0.06 : 0
      body.current.position.y = 0.28 + hop - dip
      body.current.rotation.z = Math.sin(t * 7) * 0.06 * walk.current
      const breathe = 1 + Math.sin(t * 2.5) * 0.02
      body.current.scale.set(1 / breathe, breathe, 1 / breathe)
    }
    if (head.current) {
      const nod = fPulse > 0 ? Math.max(0, Math.sin(fPulse * 5)) * 0.25 : 0
      head.current.rotation.x = nod - happy * 0.06
      head.current.rotation.z = Math.sin(t * 2.6) * 0.04 + happy * Math.sin(t * 5.2) * 0.05
    }
    const stride = Math.sin(t * 11) * 0.11 * walk.current
    if (pawFL.current) pawFL.current.position.z = 0.19 + stride
    if (pawFR.current) pawFR.current.position.z = 0.19 - stride
    if (pawBL.current) pawBL.current.position.z = -0.17 - stride
    if (pawBR.current) pawBR.current.position.z = -0.17 + stride

    if (earL.current && earR.current) {
      const bounce = Math.sin(t * 8) * 0.06 * (walk.current + happy * 0.7)
      earL.current.rotation.z = 0.36 + bounce
      earR.current.rotation.z = -0.36 - bounce
    }
    if (tail.current) {
      tail.current.rotation.y = Math.sin(t * (7 + happy * 9)) * (0.35 + happy * 0.45)
    }
    if (eyes.current) eyes.current.scale.y = t % 3.6 < 0.12 ? 0.1 : 1
  })

  return (
    <group ref={root}>
      <mesh ref={shadowRef} position={[0, 0.014 - lift, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 20]} />
        <meshBasicMaterial color="#2a2216" transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={dashRing} position={[0, 0.03 - lift, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.38, 0.5, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <group ref={body} position={[0, 0.28, 0]}>
        {/* Sculpted torso */}
        <mesh rotation={[Math.PI / 2 - 0.15, 0, 0]} scale={[1.05, 1.0, 0.92]} castShadow>
          <capsuleGeometry args={[0.24, 0.24, 8, 16]} />
          <meshStandardMaterial color={color} roughness={0.52} />
        </mesh>
        {/* Cream chest fluff */}
        <mesh position={[0, 0.02, 0.2]} scale={[0.88, 0.86, 0.55]}>
          <sphereGeometry args={[0.21, 14, 12]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>

        {/* 4 articulated paws */}
        <mesh ref={pawFL} position={[-0.14, -0.2, 0.19]} scale={[0.95, 0.72, 1.2]} castShadow>
          <sphereGeometry args={[0.085, 12, 10]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>
        <mesh ref={pawFR} position={[0.14, -0.2, 0.19]} scale={[0.95, 0.72, 1.2]} castShadow>
          <sphereGeometry args={[0.085, 12, 10]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>
        <mesh ref={pawBL} position={[-0.15, -0.2, -0.17]} scale={[1.0, 0.72, 1.2]} castShadow>
          <sphereGeometry args={[0.085, 12, 10]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>
        <mesh ref={pawBR} position={[0.15, -0.2, -0.17]} scale={[1.0, 0.72, 1.2]} castShadow>
          <sphereGeometry args={[0.085, 12, 10]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>

        {/* Curved wagging tail with cream tip */}
        <group ref={tail} position={[0, 0.04, -0.25]}>
          <mesh geometry={tailGeo} castShadow>
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.4, -0.1]}>
            <sphereGeometry args={[0.072, 12, 10]} />
            <meshStandardMaterial color={accent} roughness={0.68} />
          </mesh>
        </group>

        {/* Collar + golden bell */}
        <group position={[0, 0.19, 0.14]} rotation={[0.42, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.2, 0.036, 8, 20]} />
            <meshStandardMaterial color="#e64e6e" roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.05, 0.2]}>
            <sphereGeometry args={[0.052, 12, 12]} />
            <meshStandardMaterial color="#ffd447" metalness={0.65} roughness={0.22} />
          </mesh>
        </group>

        {/* Chibi head */}
        <group ref={head} position={[0, 0.42, 0.16]}>
          <mesh scale={[1.06, 0.94, 0.98]} castShadow>
            <sphereGeometry args={[0.31, 22, 18]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.075, 0.22]} scale={[1.18, 0.78, 0.85]}>
            <sphereGeometry args={[0.18, 18, 14]} />
            <meshStandardMaterial color={accent} roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.06, 0.3]} scale={[1.05, 0.8, 0.92]}>
            <sphereGeometry args={[0.105, 14, 12]} />
            <meshStandardMaterial color={accent} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.015, 0.395]} scale={[1.2, 0.85, 0.8]}>
            <sphereGeometry args={[0.034, 10, 10]} />
            <meshStandardMaterial color={DARK} roughness={0.18} metalness={0.1} />
          </mesh>
          <mesh position={[0, -0.075, 0.372]} rotation={[0.15, 0, Math.PI]}>
            <torusGeometry args={[0.038, 0.009, 6, 14, Math.PI]} />
            <meshStandardMaterial color="#8f3b4a" roughness={0.5} />
          </mesh>

          {([-1, 1] as const).map((s) => (
            <group
              key={s}
              ref={s === -1 ? earL : earR}
              position={[s * 0.21, 0.23, -0.02]}
              rotation={[0.12, 0, -s * 0.36]}
            >
              <mesh position={[0, 0.09, 0]} scale={[1, 1.25, 0.58]} castShadow>
                <coneGeometry args={[0.105, 0.24, 14]} />
                <meshStandardMaterial color={color} roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.075, 0.024]} scale={[0.62, 0.95, 0.35]}>
                <coneGeometry args={[0.095, 0.21, 12]} />
                <meshStandardMaterial color="#ffb0c4" roughness={0.65} />
              </mesh>
            </group>
          ))}

          <group ref={eyes}>
            {([-1, 1] as const).map((s) => (
              <group key={s} position={[s * 0.125, 0.045, 0.278]}>
                <mesh scale={[1, 1.18, 0.55]}>
                  <sphereGeometry args={[0.048, 12, 12]} />
                  <meshStandardMaterial color={DARK} roughness={0.16} metalness={0.08} />
                </mesh>
                <mesh position={[0.015, 0.022, 0.022]}>
                  <sphereGeometry args={[0.015, 8, 8]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
                <mesh position={[-0.012, -0.014, 0.02]}>
                  <sphereGeometry args={[0.008, 6, 6]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
              </group>
            ))}
          </group>
          {([-1, 1] as const).map((s) => (
            <mesh
              key={s}
              position={[s * 0.12, 0.135 + happiness * 0.015, 0.268]}
              rotation={[0, 0, -s * (0.18 + happiness * 0.12)]}
              scale={[1.4, 0.7, 0.6]}
            >
              <sphereGeometry args={[0.026, 8, 8]} />
              <meshStandardMaterial color={accent} roughness={0.65} />
            </mesh>
          ))}
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.205, -0.045, 0.23]} scale={[1.1, 0.65, 0.35]}>
              <sphereGeometry args={[0.046, 10, 10]} />
              <meshStandardMaterial color="#ff93a6" transparent opacity={0.78} roughness={0.85} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
})
