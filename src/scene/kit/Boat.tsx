import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { lerpAngleRad } from '../../core/games/fish'
import { sampleOceanWave } from './Environments'

export type BoatMotion = {
  x: number
  z: number
  heading: number
}

type Props = {
  x: number
  z: number
  heading: number
  color: string
  motionRef?: RefObject<BoatMotion>
  children?: ReactNode
}

function createPennantGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0.16)
  s.lineTo(0.56, 0.02)
  s.lineTo(0, -0.12)
  s.closePath()
  return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false })
}

/**
 * Lofted V-hull outer shell + deck cutout from stern (z = -1.75) to bow (z = +2.65).
 * Width ~2.2 m, gunwale height ~0.78 m, deck floor at y = 0.36.
 */
function createHullGeometry(): THREE.BufferGeometry {
  const stations: { z: number; halfW: number; keelY: number; chineY: number; sheerY: number }[] = [
    { z: -1.75, halfW: 0.94, keelY: -0.16, chineY: 0.12, sheerY: 0.74 },
    { z: -0.95, halfW: 1.04, keelY: -0.20, chineY: 0.10, sheerY: 0.76 },
    { z: 0.15, halfW: 1.08, keelY: -0.22, chineY: 0.10, sheerY: 0.79 },
    { z: 1.15, halfW: 0.94, keelY: -0.18, chineY: 0.14, sheerY: 0.85 },
    { z: 1.95, halfW: 0.54, keelY: -0.10, chineY: 0.24, sheerY: 0.94 },
    { z: 2.65, halfW: 0.04, keelY: 0.04, chineY: 0.44, sheerY: 1.04 },
  ]

  // 7-point cross-section (port sheer -> port chine -> keel -> stbd chine -> stbd sheer)
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const ring = (s: (typeof stations)[number]) => [
    [-s.halfW, s.sheerY, s.z],
    [-s.halfW * 0.88, s.chineY, s.z],
    [0, s.keelY, s.z],
    [s.halfW * 0.88, s.chineY, s.z],
    [s.halfW, s.sheerY, s.z],
  ]

  const rings = stations.map(ring)
  const ptsPerRing = 5

  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]!
    const vCoord = i / (rings.length - 1)
    for (let j = 0; j < ptsPerRing; j++) {
      const p = r[j]!
      positions.push(p[0]!, p[1]!, p[2]!)
      uvs.push(j / (ptsPerRing - 1), vCoord)
    }
  }

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < ptsPerRing - 1; j++) {
      const a = i * ptsPerRing + j
      const b = a + 1
      const c = (i + 1) * ptsPerRing + j
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }

  // Transom cap at stern (i = 0)
  const centerIdx = positions.length / 3
  positions.push(0, 0.36, stations[0]!.z)
  uvs.push(0.5, 0)
  for (let j = 0; j < ptsPerRing - 1; j++) {
    indices.push(centerIdx, j, j + 1)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function createDeckGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(-0.88, -1.68)
  s.lineTo(0.88, -1.68)
  s.lineTo(0.98, 0.15)
  s.lineTo(0.84, 1.15)
  s.lineTo(0.42, 1.95)
  s.lineTo(0.0, 2.42)
  s.lineTo(-0.42, 1.95)
  s.lineTo(-0.84, 1.15)
  s.lineTo(-0.98, 0.15)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false })
  geo.rotateX(Math.PI / 2)
  return geo
}

function createTeakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#9c6b3e'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 16; i++) {
    const x = i * 16
    ctx.fillStyle = i % 2 === 0 ? '#a87444' : '#8f5e34'
    ctx.fillRect(x + 1, 0, 14, 256)
    ctx.fillStyle = '#3b2514'
    ctx.fillRect(x, 0, 1.5, 256)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 4)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Realistic proportioned sport-fishing boat (~4.4 m long × 2.2 m wide) with teak deck, helm console, windshield & pennant. */
export function Boat({ x, z, heading, color, motionRef, children }: Props) {
  const hullGeo = useMemo(() => createHullGeometry(), [])
  const deckGeo = useMemo(() => createDeckGeometry(), [])
  const pennantGeo = useMemo(() => createPennantGeometry(), [])
  const teakMap = useMemo(() => createTeakTexture(), [])

  const root = useRef<THREE.Group>(null)
  const shell = useRef<THREE.Group>(null)
  const flagRef = useRef<THREE.Mesh>(null)
  const smooth = useRef({ x, z, h: heading })

  useLayoutEffect(() => {
    const g = shell.current
    if (!g) return
    g.traverse((obj) => {
      obj.layers.mask = g.layers.mask
    })
  }, [])

  useLayoutEffect(() => {
    root.current?.position.set(x, 0, z)
    if (root.current) root.current.rotation.y = heading
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame(({ clock }, dt) => {
    const target = motionRef?.current
    const tx = target ? target.x : x
    const tz = target ? target.z : z
    const th = target ? target.heading : heading

    if (Math.hypot(tx - smooth.current.x, tz - smooth.current.z) > 3) {
      smooth.current = { x: tx, z: tz, h: th }
    } else {
      const k = 1 - Math.exp(-20 * dt)
      smooth.current.x += (tx - smooth.current.x) * k
      smooth.current.z += (tz - smooth.current.z) * k
      smooth.current.h = lerpAngleRad(smooth.current.h, th, k)
    }

    const g = root.current
    if (!g) return
    const t = clock.elapsedTime
    const wave = sampleOceanWave(smooth.current.x, smooth.current.z, t)
    const ch = Math.cos(smooth.current.h)
    const sh = Math.sin(smooth.current.h)
    // Transform world wave slope into boat local pitch (X) and roll (Z)
    const localPitch = (wave.slopeX * sh + wave.slopeZ * ch) * 0.22
    const localRoll = (-wave.slopeX * ch + wave.slopeZ * sh) * 0.22
    g.position.set(smooth.current.x, wave.y * 0.55, smooth.current.z)
    g.rotation.set(localPitch, smooth.current.h, localRoll)
    if (flagRef.current) {
      flagRef.current.rotation.y = Math.PI + Math.sin(t * 6.5 + smooth.current.h) * 0.24
    }
  })

  return (
    <group ref={root}>
      <group ref={shell}>
        {/* Outer fiberglass hull */}
        <mesh geometry={hullGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#f2f5fa" roughness={0.32} metalness={0.08} side={THREE.DoubleSide} />
        </mesh>

        {/* Navy lower hull / waterline band */}
        <mesh geometry={hullGeo} scale={[1.006, 0.45, 1.002]} position={[0, -0.04, 0]}>
          <meshStandardMaterial color="#183659" roughness={0.35} side={THREE.DoubleSide} />
        </mesh>

        {/* Player-colored hull accent trim along port & starboard outer gunwale */}
        {([-1, 1] as const).map((s) => (
          <mesh key={`trim-${s}`} position={[s * 1.06, 0.72, -0.45]} rotation={[0.02, s * 0.05, 0]} castShadow>
            <boxGeometry args={[0.04, 0.06, 2.55]} />
            <meshStandardMaterial color={color} roughness={0.35} />
          </mesh>
        ))}

        {/* Teak wood cockpit deck */}
        <mesh geometry={deckGeo} position={[0, 0.36, 0]} receiveShadow>
          <meshStandardMaterial map={teakMap} roughness={0.78} />
        </mesh>

        {/* Wooden gunwale rails (port & starboard + transom) */}
        {([-1, 1] as const).map((s) => (
          <group key={s}>
            <mesh position={[s * 0.99, 0.77, -0.45]} rotation={[0.02, s * 0.05, 0]} castShadow>
              <boxGeometry args={[0.12, 0.08, 2.6]} />
              <meshStandardMaterial color="#7d4f28" roughness={0.62} />
            </mesh>
            <mesh position={[s * 0.72, 0.86, 1.48]} rotation={[-0.08, -s * 0.45, 0]} castShadow>
              <boxGeometry args={[0.11, 0.08, 1.55]} />
              <meshStandardMaterial color="#7d4f28" roughness={0.62} />
            </mesh>
            {/* Inner cockpit coaming wall */}
            <mesh position={[s * 0.91, 0.56, -0.45]} receiveShadow>
              <boxGeometry args={[0.06, 0.42, 2.5]} />
              <meshStandardMaterial color="#e5ebf3" roughness={0.45} />
            </mesh>
          </group>
        ))}

        {/* Transom wall + outboard motor */}
        <mesh position={[0, 0.55, -1.72]} castShadow receiveShadow>
          <boxGeometry args={[1.82, 0.42, 0.1]} />
          <meshStandardMaterial color="#e5ebf3" roughness={0.42} />
        </mesh>
        <group position={[0, 0.48, -1.94]}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <boxGeometry args={[0.34, 0.34, 0.36]} />
            <meshStandardMaterial color="#232c38" roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.34, 0.02]}>
            <boxGeometry args={[0.3, 0.06, 0.28]} />
            <meshStandardMaterial color={color} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.22, 0.04]}>
            <cylinderGeometry args={[0.055, 0.065, 0.44, 10]} />
            <meshStandardMaterial color="#384352" roughness={0.4} metalness={0.4} />
          </mesh>
        </group>

        {/* Forward helm console + steering wheel + tinted windshield */}
        <group position={[0, 0.36, 1.05]}>
          <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.18, 0.72, 0.58]} />
            <meshStandardMaterial color="#eef2f8" roughness={0.4} />
          </mesh>
          {/* Dash top */}
          <mesh position={[0, 0.74, 0.02]}>
            <boxGeometry args={[1.22, 0.05, 0.62]} />
            <meshStandardMaterial color="#7d4f28" roughness={0.6} />
          </mesh>
          {/* Tinted glass windshield */}
          <mesh position={[0, 0.96, 0.18]} rotation={[0.38, 0, 0]}>
            <boxGeometry args={[1.14, 0.42, 0.03]} />
            <meshStandardMaterial color="#7dd3fc" transparent opacity={0.42} roughness={0.08} metalness={0.2} />
          </mesh>
          {/* Steering wheel facing stern */}
          <group position={[0, 0.64, -0.34]} rotation={[0.55, 0, 0]}>
            <mesh>
              <torusGeometry args={[0.16, 0.022, 8, 20]} />
              <meshStandardMaterial color="#1f2733" roughness={0.45} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.014, 0.014, 0.3, 6]} />
              <meshStandardMaterial color="#cfd8e3" metalness={0.7} roughness={0.25} />
            </mesh>
          </group>
        </group>

        {/* Tackle cooler box on starboard cockpit */}
        <group position={[0.62, 0.36, -0.55]}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <boxGeometry args={[0.38, 0.32, 0.52]} />
            <meshStandardMaterial color="#2563c4" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.33, 0]}>
            <boxGeometry args={[0.4, 0.04, 0.54]} />
            <meshStandardMaterial color="#f5f8fc" roughness={0.4} />
          </mesh>
        </group>

        {/* Life ring buoy on port gunwale */}
        <group position={[-0.96, 0.62, -0.45]} rotation={[0, Math.PI / 2, 0]}>
          <mesh castShadow>
            <torusGeometry args={[0.16, 0.045, 10, 18]} />
            <meshStandardMaterial color="#f24949" roughness={0.5} />
          </mesh>
        </group>

        {/* Stern rod holders */}
        {([-0.68, 0.68] as const).map((rx) => (
          <mesh key={rx} position={[rx, 0.78, -1.66]} rotation={[-0.35, 0, 0]}>
            <cylinderGeometry args={[0.03, 0.034, 0.24, 10]} />
            <meshStandardMaterial color="#cfd8e3" metalness={0.75} roughness={0.25} />
          </mesh>
        ))}

        {/* Mast + warm brass lantern + fluttering player-colored pennant */}
        <group position={[0, 1.10, 1.24]}>
          <mesh position={[0, 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.036, 1.05, 10]} />
            <meshStandardMaterial color="#6b4423" roughness={0.72} />
          </mesh>
          <mesh position={[0, 1.06, 0]}>
            <sphereGeometry args={[0.048, 10, 10]} />
            <meshStandardMaterial color="#ffd447" metalness={0.65} roughness={0.25} emissive="#ffb703" emissiveIntensity={0.3} />
          </mesh>
          <mesh ref={flagRef} geometry={pennantGeo} position={[0, 0.84, 0]} rotation={[0, Math.PI, 0]} castShadow>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.4} />
          </mesh>
        </group>
      </group>
      {children}
    </group>
  )
}
