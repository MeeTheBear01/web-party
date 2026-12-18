import { useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  EGG_BOOST_PADS,
  EGG_BUSHES,
  EGG_HALF_D,
  EGG_HALF_W,
  EGG_OBSTACLES,
  type EggBoostPad,
  type EggObstacle,
  type EggStarPlatform,
} from '../../core/games/eggMap'
import { Glow } from './Atmosphere'
import { Bush, Butterfly, FLOWER_COLORS, InstancedFlowers, RoundTree, type FlowerSpec } from './Environments'
import { stoneTexture, woodBumpTexture, woodTexture } from './textures'
import { grassTexture, rng, softDotTexture } from './utils'

type V3 = [number, number, number]

/** Fence line sits just outside the walkable bounds. */
const FENCE_W = EGG_HALF_W + 0.38
const FENCE_D = EGG_HALF_D + 0.38
/** Stone courtyard floor; a thin grass/flower border runs between it and the fence. */
const TILE_W = EGG_HALF_W - 0.2
const TILE_D = EGG_HALF_D - 0.2
const PATH_V_WIDTH = 1.9
const PATH_H_WIDTH = 1.7

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------

const texCache = new Map<string, THREE.CanvasTexture>()

/** Hand-laid stone tile texture (rounded tiles with grout, colour jitter and speckles). */
function tileTexture(
  key: string,
  palette: readonly string[],
  grout: string,
  repeatX: number,
  repeatY: number,
  cols = 8,
  rows = 8,
): THREE.CanvasTexture {
  const cacheKey = `${key}:${repeatX.toFixed(2)}:${repeatY.toFixed(2)}`
  const hit = texCache.get(cacheKey)
  if (hit) return hit
  const size = 512
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')!
  const r = rng(key.length * 97 + cols * 13)
  g.fillStyle = grout
  g.fillRect(0, 0, size, size)
  const tw = size / cols
  const th = size / rows
  for (let y = 0; y < rows; y++) {
    // Running bond: offset every other row by half a tile.
    const off = y % 2 ? tw * 0.5 : 0
    for (let x = -1; x < cols + 1; x++) {
      const px = x * tw + off
      const py = y * th
      g.fillStyle = palette[Math.floor(r() * palette.length)]
      const inset = 3
      const rad = 7
      const w = tw - inset * 2
      const h = th - inset * 2
      g.beginPath()
      g.roundRect(px + inset, py + inset, w, h, rad)
      g.fill()
      // soft top-left highlight and bottom-right shade for a bevelled look
      g.strokeStyle = 'rgba(255,255,255,0.18)'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(px + inset + rad, py + inset + 1.5)
      g.lineTo(px + inset + w - rad, py + inset + 1.5)
      g.stroke()
      g.strokeStyle = 'rgba(0,0,0,0.12)'
      g.beginPath()
      g.moveTo(px + inset + rad, py + inset + h - 1.5)
      g.lineTo(px + inset + w - rad, py + inset + h - 1.5)
      g.stroke()
    }
  }
  // speckles
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'
    g.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  texCache.set(cacheKey, tex)
  return tex
}

/** Flowing water streaks (scroll `offset` to animate). */
function waterTexture(key: string, vertical: boolean): THREE.CanvasTexture {
  const hit = texCache.get(key)
  if (hit) return hit
  const w = 256
  const h = 256
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  const grad = vertical ? g.createLinearGradient(0, 0, w, 0) : g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#3fb6ee')
  grad.addColorStop(0.5, '#7fdcff')
  grad.addColorStop(1, '#3fb6ee')
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const r = rng(vertical ? 11 : 23)
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.5})`
    const len = 20 + r() * 60
    const th = 1.5 + r() * 3
    if (vertical) g.fillRect(r() * w, r() * h, th, len)
    else g.fillRect(r() * w, r() * h, len, th)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  texCache.set(key, tex)
  return tex
}

const STAR_SHAPE = (() => {
  const s = new THREE.Shape()
  const outer = 1
  const inner = 0.45
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const rad = i % 2 === 0 ? outer : inner
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
})()

/** Shared extruded 5-point star (unit radius, lies in XY, depth along +Z). */
export const STAR_GEO = new THREE.ExtrudeGeometry(STAR_SHAPE, {
  depth: 0.28,
  bevelEnabled: true,
  bevelThickness: 0.08,
  bevelSize: 0.06,
  bevelSegments: 2,
})
STAR_GEO.center()

// ---------------------------------------------------------------------------
// Small reusable props
// ---------------------------------------------------------------------------

/** Flat cartoon bear face facing +Z (used on banners, plaque and signpost). */
export function BearFace({
  position = [0, 0, 0],
  size = 1,
  head = '#9a6034',
  muzzle = '#e9c49a',
  feature = '#2a1a12',
  ear = '#d89a6a',
}: {
  position?: V3
  size?: number
  head?: string
  muzzle?: string
  feature?: string
  ear?: string
}) {
  return (
    <group position={position} scale={size}>
      {([-1, 1] as const).map((s) => (
        <group key={s} position={[s * 0.36, 0.34, -0.01]}>
          <mesh>
            <circleGeometry args={[0.2, 20]} />
            <meshStandardMaterial color={head} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.005]}>
            <circleGeometry args={[0.11, 16]} />
            <meshStandardMaterial color={ear} roughness={0.7} />
          </mesh>
        </group>
      ))}
      <mesh>
        <circleGeometry args={[0.5, 28]} />
        <meshStandardMaterial color={head} roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.13, 0.01]} scale={[1.25, 0.95, 1]}>
        <circleGeometry args={[0.2, 22]} />
        <meshStandardMaterial color={muzzle} roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.07, 0.02]} scale={[1.4, 1, 1]}>
        <circleGeometry args={[0.055, 14]} />
        <meshStandardMaterial color={feature} roughness={0.4} />
      </mesh>
      {([-1, 1] as const).map((s) => (
        <mesh key={s} position={[s * 0.18, 0.1, 0.02]}>
          <circleGeometry args={[0.05, 14]} />
          <meshStandardMaterial color={feature} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

function Rock({ position, scale = 1, rot = 0 }: { position: V3; scale?: number; rot?: number }) {
  const map = useMemo(() => stoneTexture('#8d939b', 1), [])
  return (
    <mesh position={position} rotation={[rot * 0.6, rot, rot * 0.3]} scale={[scale * 1.2, scale * 0.8, scale]} castShadow receiveShadow>
      <dodecahedronGeometry args={[0.42, 0]} />
      <meshStandardMaterial map={map} color="#b3b8bf" roughness={0.92} flatShading />
    </mesh>
  )
}

/** Little white/yellow blossoms scattered over a bush canopy (one instanced draw call). */
function BushBlossoms({ bushes }: { bushes: { x: number; z: number; s: number }[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => {
    const r = rng(77)
    const out: { p: V3; c: string }[] = []
    const colors = ['#ffffff', '#fff3a6', '#ffffff', '#ffd1e3']
    for (const b of bushes) {
      for (let i = 0; i < 9; i++) {
        const a = r() * Math.PI * 2
        const el = 0.25 + r() * 0.9
        const rad = 0.55 * b.s
        out.push({
          p: [
            b.x + Math.cos(a) * Math.cos(el) * rad,
            0.45 * b.s + Math.sin(el) * rad * 0.95,
            b.z + Math.sin(a) * Math.cos(el) * rad,
          ],
          c: colors[i % colors.length],
        })
      }
    }
    return out
  }, [bushes])
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((it, i) => {
      d.position.set(...it.p)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, col.set(it.c))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <sphereGeometry args={[0.07, 8, 6]} />
      <meshStandardMaterial roughness={0.5} emissive="#ffffff" emissiveIntensity={0.08} />
    </instancedMesh>
  )
}

/** Additive soft glow disc lying on the ground. */
function GroundGlow({ position, radius, color, opacity = 0.5 }: { position: V3; radius: number; color: string; opacity?: number }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial
        map={softDotTexture()}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  )
}

// ---------------------------------------------------------------------------
// Fence, lanterns, plaque, signpost
// ---------------------------------------------------------------------------

function PerimeterFence() {
  const woodMap = useMemo(() => woodTexture('#b0763f', 1), [])
  const woodBump = useMemo(() => woodBumpTexture(1), [])
  const postsRef = useRef<THREE.InstancedMesh>(null)
  const capsRef = useRef<THREE.InstancedMesh>(null)

  const posts = useMemo(() => {
    const out: [number, number][] = []
    const nx = 15
    const nz = 10
    for (let i = 0; i <= nx; i++) {
      const x = -FENCE_W + (i / nx) * FENCE_W * 2
      // leave the bottom-centre slot for the bear plaque gate posts
      out.push([x, -FENCE_D])
      if (Math.abs(x) > 0.9) out.push([x, FENCE_D])
    }
    for (let i = 1; i < nz; i++) {
      const z = -FENCE_D + (i / nz) * FENCE_D * 2
      out.push([-FENCE_W, z])
      out.push([FENCE_W, z])
    }
    return out
  }, [])

  useLayoutEffect(() => {
    const p = postsRef.current
    const c = capsRef.current
    if (!p || !c) return
    const d = new THREE.Object3D()
    posts.forEach(([x, z], i) => {
      d.position.set(x, 0.46, z)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      p.setMatrixAt(i, d.matrix)
      d.position.set(x, 0.96, z)
      d.rotation.set(0, Math.PI / 4, 0)
      d.updateMatrix()
      c.setMatrixAt(i, d.matrix)
    })
    p.instanceMatrix.needsUpdate = true
    c.instanceMatrix.needsUpdate = true
  }, [posts])

  const rails: { p: V3; s: V3 }[] = [
    { p: [0, 0.4, -FENCE_D], s: [FENCE_W * 2, 0.12, 0.08] },
    { p: [0, 0.74, -FENCE_D], s: [FENCE_W * 2, 0.12, 0.08] },
    { p: [-(FENCE_W + 0.9) / 2 - 0.0, 0.4, FENCE_D], s: [FENCE_W - 0.9, 0.12, 0.08] },
    { p: [-(FENCE_W + 0.9) / 2 - 0.0, 0.74, FENCE_D], s: [FENCE_W - 0.9, 0.12, 0.08] },
    { p: [(FENCE_W + 0.9) / 2, 0.4, FENCE_D], s: [FENCE_W - 0.9, 0.12, 0.08] },
    { p: [(FENCE_W + 0.9) / 2, 0.74, FENCE_D], s: [FENCE_W - 0.9, 0.12, 0.08] },
    { p: [-FENCE_W, 0.4, 0], s: [0.08, 0.12, FENCE_D * 2] },
    { p: [-FENCE_W, 0.74, 0], s: [0.08, 0.12, FENCE_D * 2] },
    { p: [FENCE_W, 0.4, 0], s: [0.08, 0.12, FENCE_D * 2] },
    { p: [FENCE_W, 0.74, 0], s: [0.08, 0.12, FENCE_D * 2] },
  ]

  return (
    <group>
      <instancedMesh ref={postsRef} args={[undefined, undefined, posts.length]} castShadow>
        <boxGeometry args={[0.2, 0.92, 0.2]} />
        <meshStandardMaterial map={woodMap} bumpMap={woodBump} bumpScale={0.02} color="#c58a52" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={capsRef} args={[undefined, undefined, posts.length]} castShadow>
        <coneGeometry args={[0.17, 0.14, 4]} />
        <meshStandardMaterial color="#9c6234" roughness={0.8} />
      </instancedMesh>
      {rails.map((r, i) => (
        <mesh key={i} position={r.p} castShadow receiveShadow>
          <boxGeometry args={r.s} />
          <meshStandardMaterial map={woodMap} bumpMap={woodBump} bumpScale={0.02} color="#d39a5e" roughness={0.82} />
        </mesh>
      ))}
      <BearGate />
    </group>
  )
}

/** Bottom-centre gate: two chunky posts with a round wooden bear plaque between them. */
function BearGate() {
  const woodMap = useMemo(() => woodTexture('#b0763f', 1), [])
  return (
    <group position={[0, 0, FENCE_D]}>
      {([-1, 1] as const).map((s) => (
        <group key={s} position={[s * 0.85, 0, 0]}>
          <mesh position={[0, 0.6, 0]} castShadow>
            <boxGeometry args={[0.3, 1.2, 0.3]} />
            <meshStandardMaterial map={woodMap} color="#b97a43" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.27, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.25, 0.18, 4]} />
            <meshStandardMaterial color="#8d5428" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[1.4, 0.12, 0.08]} />
        <meshStandardMaterial map={woodMap} color="#d39a5e" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.66, 0.02]} castShadow>
        <boxGeometry args={[1.25, 0.72, 0.1]} />
        <meshStandardMaterial map={woodMap} color="#c98c52" roughness={0.82} />
      </mesh>
      <BearFace position={[0, 0.63, 0.085]} size={0.55} />
    </group>
  )
}

/** Corner lantern on a wooden post with a warm flickering glow. */
function Lantern({ position, phase }: { position: V3; phase: number }) {
  const glowRef = useRef<THREE.Sprite>(null)
  const coreRef = useRef<THREE.Mesh>(null)
  const woodMap = useMemo(() => woodTexture('#8a5a33', 1), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase
    const f = 0.85 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1) * 0.04
    if (glowRef.current) {
      ;(glowRef.current.material as THREE.SpriteMaterial).opacity = 0.75 * f
      glowRef.current.scale.setScalar(2.4 * f)
    }
    if (coreRef.current) {
      ;(coreRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.2 * f
    }
  })
  return (
    <group position={position}>
      <mesh position={[0, 0.75, 0]} castShadow>
        <boxGeometry args={[0.28, 1.5, 0.28]} />
        <meshStandardMaterial map={woodMap} color="#9b6537" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.53, 0]}>
        <boxGeometry args={[0.46, 0.06, 0.46]} />
        <meshStandardMaterial color="#5b3a22" roughness={0.7} />
      </mesh>
      {/* lantern frame */}
      <group position={[0, 1.82, 0]}>
        <mesh ref={coreRef}>
          <boxGeometry args={[0.32, 0.42, 0.32]} />
          <meshStandardMaterial color="#ffe08a" emissive="#ffb43b" emissiveIntensity={2.2} roughness={0.3} toneMapped={false} />
        </mesh>
        {([-1, 1] as const).flatMap((sx) =>
          ([-1, 1] as const).map((sz) => (
            <mesh key={`${sx}${sz}`} position={[sx * 0.18, 0, sz * 0.18]}>
              <boxGeometry args={[0.05, 0.48, 0.05]} />
              <meshStandardMaterial color="#3b2616" roughness={0.6} />
            </mesh>
          )),
        )}
        <mesh position={[0, 0.3, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.36, 0.24, 4]} />
          <meshStandardMaterial color="#4a2e1a" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.24, 0]}>
          <boxGeometry args={[0.4, 0.06, 0.4]} />
          <meshStandardMaterial color="#4a2e1a" roughness={0.6} />
        </mesh>
      </group>
      <sprite ref={glowRef} position={[0, 1.82, 0]} scale={[2.4, 2.4, 1]}>
        <spriteMaterial
          map={softDotTexture()}
          color="#ffc861"
          transparent
          opacity={0.75}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </sprite>
      <GroundGlow position={[0, 0.03, 0]} radius={1.6} color="#ffb84a" opacity={0.35} />
    </group>
  )
}

function BearSignpost({ position }: { position: V3 }) {
  const woodMap = useMemo(() => woodTexture('#a8703c', 1), [])
  return (
    <group position={position} rotation={[0, 0.25, -0.06]}>
      <mesh position={[0, 0.65, 0]} castShadow>
        <boxGeometry args={[0.16, 1.3, 0.16]} />
        <meshStandardMaterial map={woodMap} color="#9b6537" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.25, 0.1]} castShadow>
        <boxGeometry args={[1.15, 0.85, 0.1]} />
        <meshStandardMaterial map={woodMap} color="#c98c52" roughness={0.82} />
      </mesh>
      <BearFace position={[0, 1.22, 0.16]} size={0.58} />
    </group>
  )
}

// ---------------------------------------------------------------------------
// Courtyard obstacles
// ---------------------------------------------------------------------------

/** Wooden bench with a blue bear banner on the front. */
function Bench({ ob }: { ob: EggObstacle }) {
  const woodMap = useMemo(() => woodTexture('#b8783f', 1), [])
  const woodBump = useMemo(() => woodBumpTexture(1), [])
  const len = ob.halfX * 2 - 0.1
  return (
    <group position={[ob.x, 0, ob.z]}>
      {/* seat planks */}
      {[-0.19, 0, 0.19].map((z) => (
        <mesh key={z} position={[0, 0.44, z]} castShadow receiveShadow>
          <boxGeometry args={[len, 0.08, 0.17]} />
          <meshStandardMaterial map={woodMap} bumpMap={woodBump} bumpScale={0.02} color="#d79b5c" roughness={0.8} />
        </mesh>
      ))}
      {/* side supports */}
      {([-1, 1] as const).map((s) => (
        <group key={s} position={[s * (ob.halfX - 0.25), 0, 0]}>
          <mesh position={[0, 0.2, 0]} castShadow>
            <boxGeometry args={[0.14, 0.4, 0.56]} />
            <meshStandardMaterial map={woodMap} color="#8f5a2e" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.7, -0.26]} castShadow>
            <boxGeometry args={[0.12, 0.6, 0.1]} />
            <meshStandardMaterial map={woodMap} color="#8f5a2e" roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* backrest */}
      {[0.66, 0.88].map((y) => (
        <mesh key={y} position={[0, y, -0.28]} castShadow>
          <boxGeometry args={[len, 0.14, 0.07]} />
          <meshStandardMaterial map={woodMap} bumpMap={woodBump} bumpScale={0.02} color="#d79b5c" roughness={0.8} />
        </mesh>
      ))}
      {/* blue bear banner */}
      <group position={[0, 0.27, 0.33]}>
        <mesh castShadow>
          <boxGeometry args={[0.6, 0.5, 0.04]} />
          <meshStandardMaterial color="#1f5fc9" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0, 0.022]}>
          <planeGeometry args={[0.5, 0.4]} />
          <meshStandardMaterial color="#2f86f0" roughness={0.5} />
        </mesh>
        <BearFace position={[0, -0.02, 0.03]} size={0.26} head="#ffffff" muzzle="#d7e9ff" ear="#cfe3ff" feature="#1f4f9e" />
      </group>
    </group>
  )
}

/** Plank barrier on the vertical path with white chevron arrows painted on top. */
function ArrowBarrier({ ob }: { ob: EggObstacle }) {
  const woodMap = useMemo(() => woodTexture('#a86c38', 1), [])
  const woodBump = useMemo(() => woodBumpTexture(1), [])
  const len = ob.halfZ * 2
  return (
    <group position={[ob.x, 0, ob.z]}>
      {[-0.25, 0, 0.25].map((x, i) => (
        <mesh key={x} position={[x, 0.2 + (i === 1 ? 0.02 : 0), 0]} castShadow receiveShadow>
          <boxGeometry args={[0.23, 0.36, len]} />
          <meshStandardMaterial
            map={woodMap}
            bumpMap={woodBump}
            bumpScale={0.03}
            color={i === 1 ? '#c9884c' : '#b97a42'}
            roughness={0.85}
          />
        </mesh>
      ))}
      {[-ob.halfZ + 0.22, ob.halfZ - 0.22].map((z) => (
        <mesh key={z} position={[0, 0.4, z]} castShadow>
          <boxGeometry args={[0.82, 0.07, 0.12]} />
          <meshStandardMaterial color="#6e4322" roughness={0.75} />
        </mesh>
      ))}
      {[-0.3, 0.18].map((tip) => (
        <group key={tip} position={[0, 0.425, tip]}>
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.12, 0, 0.12]} rotation={[0, s > 0 ? -Math.PI / 4 : Math.PI / 4, 0]}>
              <boxGeometry args={[0.34, 0.03, 0.09]} />
              <meshStandardMaterial color="#fff8ea" emissive="#fff3d6" emissiveIntensity={0.35} roughness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/** Center blue portal or ">>" arrow boost pad. */
function BoostPad({ pad }: { pad: EggBoostPad }) {
  const spinRef = useRef<THREE.Group>(null)
  const pulseRef = useRef<THREE.Mesh>(null)
  const chevRef = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (spinRef.current) spinRef.current.rotation.y = t * 1.6
    if (pulseRef.current) {
      const p = (t * 0.8) % 1
      pulseRef.current.scale.setScalar(0.6 + p * 0.7)
      ;(pulseRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.7
    }
    if (chevRef.current) {
      chevRef.current.children.forEach((c, i) => {
        const m = (c as THREE.Group).children[0] as THREE.Mesh | undefined
        if (!m) return
        const a = 0.5 + 0.5 * Math.sin(t * 6 - i * 1.4)
        for (const arm of (c as THREE.Group).children) {
          ;((arm as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + a * 1.4
        }
      })
    }
  })

  if (pad.style === 'portal') {
    return (
      <group position={[pad.x, 0, pad.z]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[pad.radius + 0.18, pad.radius + 0.24, 0.08, 40]} />
          <meshStandardMaterial color="#5f6f86" metalness={0.4} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[pad.radius, 40]} />
          <meshStandardMaterial color="#0f6fd6" emissive="#1aa8ff" emissiveIntensity={1.4} roughness={0.25} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[pad.radius * 0.35, pad.radius * 0.5, 40]} />
          <meshBasicMaterial color="#c8f2ff" transparent opacity={0.9} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[pad.radius + 0.02, 0.05, 10, 48]} />
          <meshStandardMaterial color="#9ee8ff" emissive="#4fd2ff" emissiveIntensity={2} toneMapped={false} />
        </mesh>
        <group ref={spinRef} position={[0, 0.095, 0]}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[pad.radius * 0.62, pad.radius * 0.74, 24, 1, (i * Math.PI * 2) / 3, Math.PI * 0.42]} />
              <meshBasicMaterial color="#e6fbff" transparent opacity={0.85} toneMapped={false} />
            </mesh>
          ))}
        </group>
        <mesh ref={pulseRef} position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[pad.radius * 0.95, pad.radius * 1.05, 40]} />
          <meshBasicMaterial color="#7fe0ff" transparent opacity={0.6} depthWrite={false} toneMapped={false} />
        </mesh>
        <GroundGlow position={[0, 0.11, 0]} radius={pad.radius * 2.2} color="#3cc4ff" opacity={0.6} />
        <Glow position={[0, 0.5, 0]} color="#58d0ff" size={2.2} opacity={0.35} />
      </group>
    )
  }

  const yaw = Math.atan2(pad.dirX, pad.dirZ)
  return (
    <group position={[pad.x, 0, pad.z]}>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[pad.radius + 0.1, pad.radius + 0.14, 0.06, 40]} />
        <meshStandardMaterial color="#1d4f8f" metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[pad.radius, 40]} />
        <meshStandardMaterial color="#1488ea" emissive="#1aa8ff" emissiveIntensity={1.1} roughness={0.3} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.075, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[pad.radius, 0.045, 10, 48]} />
        <meshStandardMaterial color="#b9f0ff" emissive="#6fdcff" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>
      <group ref={chevRef} rotation={[0, yaw, 0]} position={[0, 0.085, 0]}>
        {[-0.18, 0.2].map((tip) => (
          <group key={tip} position={[0, 0, tip]}>
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.13, 0, -0.13]} rotation={[0, s > 0 ? Math.PI / 4 : -Math.PI / 4, 0]}>
                <boxGeometry args={[0.38, 0.03, 0.11]} />
                <meshStandardMaterial color="#ffffff" emissive="#dff6ff" emissiveIntensity={1.2} toneMapped={false} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <mesh ref={pulseRef} position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[pad.radius * 0.95, pad.radius * 1.05, 40]} />
        <meshBasicMaterial color="#7fe0ff" transparent opacity={0.6} depthWrite={false} toneMapped={false} />
      </mesh>
      <GroundGlow position={[0, 0.1, 0]} radius={pad.radius * 2} color="#3cc4ff" opacity={0.55} />
    </group>
  )
}

/**
 * Dark stone platform with an embossed star and a glowing golden rim.
 * `active` = the golden bonus nest is currently open on this platform.
 */
export function StarPlatform({ spot, active }: { spot: EggStarPlatform; active: boolean }) {
  const stone = useMemo(() => stoneTexture('#555a63', 2), [])
  const rimRef = useRef<THREE.Mesh>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const pulse = active ? 1.6 + Math.sin(t * 6) * 0.7 : 0.9 + Math.sin(t * 2) * 0.15
    if (rimRef.current) (rimRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse
    if (glowRef.current) {
      ;(glowRef.current.material as THREE.MeshBasicMaterial).opacity = active ? 0.55 + Math.sin(t * 6) * 0.2 : 0.3
    }
  })
  const r = spot.radius
  return (
    <group position={[spot.x, 0, spot.z]}>
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r + 0.06, 0.14, 48]} />
        <meshStandardMaterial map={stone} color="#6b7079" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.142, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[r - 0.14, 48]} />
        <meshStandardMaterial map={stone} color="#4a4e56" roughness={0.9} />
      </mesh>
      <mesh geometry={STAR_GEO} position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[r * 0.62, r * 0.62, 0.12]} castShadow receiveShadow>
        <meshStandardMaterial map={stone} color={active ? '#8a7a4a' : '#6f747d'} roughness={0.75} metalness={0.1} />
      </mesh>
      <mesh ref={rimRef} position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r - 0.04, 0.065, 10, 64]} />
        <meshStandardMaterial color="#ffd54a" emissive="#ffae00" emissiveIntensity={1} metalness={0.5} roughness={0.3} toneMapped={false} />
      </mesh>
      <mesh ref={glowRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <ringGeometry args={[r - 0.05, r + 0.55, 64]} />
        <meshBasicMaterial color="#ffc838" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Background: waterfall, stream & bridge
// ---------------------------------------------------------------------------

function WaterfallAndStream() {
  const fallTex = useMemo(() => {
    const t = waterTexture('fall', true).clone()
    t.repeat.set(1, 1.5)
    t.needsUpdate = true
    return t
  }, [])
  const streamTex = useMemo(() => {
    const t = waterTexture('stream', false).clone()
    t.repeat.set(8, 1)
    t.needsUpdate = true
    return t
  }, [])
  const rockMap = useMemo(() => stoneTexture('#8d939b', 2), [])
  const foamRef = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    fallTex.offset.y += dt * 1.4
    streamTex.offset.x -= dt * 0.35
    const t = clock.elapsedTime
    if (foamRef.current) {
      foamRef.current.children.forEach((c, i) => {
        c.position.y = 0.08 + Math.abs(Math.sin(t * 3 + i * 1.7)) * 0.12
        const s = 0.8 + Math.sin(t * 4 + i) * 0.15
        c.scale.set(s, s * 0.55, s)
      })
    }
  })

  const fallX = -7.4
  const cliffZ = -12.2
  const cliffRocks: { p: V3; s: V3; r: number }[] = [
    { p: [-9.9, 1.2, cliffZ], s: [2.2, 2.6, 1.6], r: 0.3 },
    { p: [-8.6, 2.0, cliffZ - 0.4], s: [1.6, 2.6, 1.4], r: 1.1 },
    { p: [-6.2, 2.0, cliffZ - 0.4], s: [1.6, 2.6, 1.4], r: 2.1 },
    { p: [-4.9, 1.1, cliffZ], s: [2.0, 2.2, 1.5], r: 0.8 },
    { p: [-7.4, 3.5, cliffZ - 0.9], s: [2.6, 1.4, 1.5], r: 1.7 },
    { p: [-11.4, 0.6, cliffZ + 0.8], s: [1.5, 1.3, 1.3], r: 2.6 },
    { p: [-3.6, 0.5, cliffZ + 0.9], s: [1.3, 1.1, 1.2], r: 0.4 },
  ]

  return (
    <group>
      {cliffRocks.map((c, i) => (
        <mesh key={i} position={c.p} rotation={[c.r * 0.3, c.r, c.r * 0.2]} scale={c.s} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.75, 1]} />
          <meshStandardMaterial map={rockMap} color="#9aa0a8" roughness={0.9} flatShading />
        </mesh>
      ))}
      {/* moss tufts on top of the cliff */}
      <Bush position={[-8.8, 3.3, cliffZ - 0.6]} scale={0.9} />
      <Bush position={[-5.8, 3.0, cliffZ - 0.6]} scale={0.8} />
      {/* falling water sheet */}
      <mesh position={[fallX, 1.75, cliffZ + 0.55]} rotation={[-0.08, 0, 0]}>
        <planeGeometry args={[1.5, 3.5]} />
        <meshStandardMaterial map={fallTex} emissive="#bfeeff" emissiveIntensity={0.35} transparent opacity={0.92} roughness={0.15} />
      </mesh>
      {/* plunge pool */}
      <mesh position={[fallX, 0.03, cliffZ + 2.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.0, 40]} />
        <meshStandardMaterial color="#3cb0e6" emissive="#1d8fd0" emissiveIntensity={0.25} roughness={0.08} metalness={0.15} />
      </mesh>
      <group ref={foamRef} position={[fallX, 0, cliffZ + 1.0]}>
        {[-0.5, -0.15, 0.2, 0.55].map((x, i) => (
          <mesh key={i} position={[x, 0.1, (i % 2) * 0.25]}>
            <sphereGeometry args={[0.28, 12, 10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.4} emissive="#ffffff" emissiveIntensity={0.25} />
          </mesh>
        ))}
      </group>
      <Glow position={[fallX, 0.6, cliffZ + 1.2]} color="#e8fbff" size={3.2} opacity={0.5} />
      {/* stream flowing right, under the bridge */}
      <mesh position={[3.5, 0.025, -9.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[19, 1.5]} />
        <meshStandardMaterial map={streamTex} emissive="#1d8fd0" emissiveIntensity={0.2} roughness={0.1} metalness={0.1} />
      </mesh>
      {/* stream bank pebbles */}
      {Array.from({ length: 14 }, (_, i) => (
        <Rock key={i} position={[-5 + i * 1.35, 0.05, -9.6 + (i % 2 ? 0.85 : -0.85)]} scale={0.35 + (i % 3) * 0.12} rot={i * 1.3} />
      ))}
      <WoodenBridge position={[7.6, 0, -9.6]} />
    </group>
  )
}

function WoodenBridge({ position }: { position: V3 }) {
  const woodMap = useMemo(() => woodTexture('#b0763f', 1), [])
  const planks = 9
  const span = 2.6
  return (
    <group position={position}>
      {Array.from({ length: planks }, (_, i) => {
        const t = i / (planks - 1)
        const z = -span / 2 + t * span
        const y = 0.12 + Math.sin(t * Math.PI) * 0.38
        const slope = Math.cos(t * Math.PI) * 0.45
        return (
          <mesh key={i} position={[0, y, z]} rotation={[slope, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.25, 0.08, 0.27]} />
            <meshStandardMaterial map={woodMap} color={i % 2 ? '#c98c52' : '#b97a42'} roughness={0.85} />
          </mesh>
        )
      })}
      {([-1, 1] as const).map((s) => (
        <group key={s} position={[s * 0.62, 0, 0]}>
          {[-1.2, 0, 1.2].map((z) => (
            <mesh key={z} position={[0, 0.45 + (z === 0 ? 0.38 : 0.05), z]} castShadow>
              <boxGeometry args={[0.1, 0.7, 0.1]} />
              <meshStandardMaterial map={woodMap} color="#8f5a2e" roughness={0.85} />
            </mesh>
          ))}
          {[-0.6, 0.6].map((z) => (
            <mesh key={z} position={[0, 0.82 + 0.18, z]} rotation={[z < 0 ? 0.3 : -0.3, 0, 0]} castShadow>
              <boxGeometry args={[0.08, 0.08, 1.3]} />
              <meshStandardMaterial map={woodMap} color="#a86c38" roughness={0.85} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------

/** Points in a ring band outside the fence (avoiding the waterfall & stream). */
function outsideScatter(seed: number, count: number, minPad: number, maxPad: number): V3[] {
  const r = rng(seed)
  const out: V3[] = []
  let guard = 0
  while (out.length < count && guard++ < count * 40) {
    const x = (r() * 2 - 1) * (FENCE_W + maxPad)
    const z = (r() * 2 - 1) * (FENCE_D + maxPad)
    const insideMin = Math.abs(x) < FENCE_W + minPad && Math.abs(z) < FENCE_D + minPad
    if (insideMin) continue
    // keep the stream & waterfall pool clear
    if (z < -8.6 && z > -10.6 && x > -9.5) continue
    if (x < -4.5 && x > -10.5 && z < -8.5) continue
    out.push([x, 0, z])
  }
  return out
}

/** Stone-tiled, fenced garden courtyard for the egg game, modelled on the reference art. */
export const EggCourtyardScene = memo(function EggCourtyardScene() {
  const grass = useMemo(() => grassTexture('#79c457', '#6db84d', 12, 10), [])
  const floorTex = useMemo(
    () =>
      tileTexture(
        'floor',
        ['#d8c8b4', '#cdbda9', '#e1d2bf', '#d4c1b3', '#c8b8a6', '#dcc9b8', '#d2c6b9'],
        '#a69078',
        (TILE_W * 2) / 4.8,
        (TILE_D * 2) / 4.8,
      ),
    [],
  )
  const pathVTex = useMemo(
    () => tileTexture('pathV', ['#ecd5c2', '#f1dfcd', '#e6cbb8', '#f3e3d2', '#e9cfbf'], '#c9a68f', PATH_V_WIDTH / 2.4, (TILE_D * 2) / 2.4, 4, 4),
    [],
  )
  const pathHTex = useMemo(
    () => tileTexture('pathH', ['#ecd5c2', '#f1dfcd', '#e6cbb8', '#f3e3d2', '#e9cfbf'], '#c9a68f', (TILE_W * 2) / 2.4, PATH_H_WIDTH / 2.4, 4, 4),
    [],
  )

  const insideBushes = useMemo(() => EGG_BUSHES.map((b) => ({ x: b.x, z: b.z, s: b.radius * 1.05 })), [])
  const borderFlowers = useMemo<FlowerSpec[]>(() => {
    const r = rng(41)
    const out: FlowerSpec[] = []
    for (let i = 0; i < 120; i++) {
      const side = i % 4
      const along = r() * 2 - 1
      const inset = TILE_W + 0.12 + r() * (FENCE_W - TILE_W - 0.3)
      const insetZ = TILE_D + 0.12 + r() * (FENCE_D - TILE_D - 0.3)
      const p: V3 =
        side === 0
          ? [along * FENCE_W, 0, -insetZ]
          : side === 1
            ? [along * FENCE_W, 0, insetZ]
            : side === 2
              ? [-inset, 0, along * FENCE_D]
              : [inset, 0, along * FENCE_D]
      out.push({ p, c: FLOWER_COLORS[i % FLOWER_COLORS.length], ph: i * 0.37 })
    }
    for (const [i, p] of outsideScatter(5, 170, 0.6, 7).entries()) {
      out.push({ p, c: ['#ffffff', '#ffe066', '#ff9a5c', '#ff7aa2'][i % 4], ph: i * 0.41 })
    }
    return out
  }, [])
  const hedge = useMemo(() => outsideScatter(9, 26, 0.7, 2.2), [])
  const trees = useMemo<{ p: V3; s: number; c: string }[]>(
    () => [
      { p: [-13.2, 0, -7.5], s: 1.5, c: '#3fae55' },
      { p: [-14.5, 0, -2.5], s: 1.3, c: '#4cb85a' },
      { p: [-13.8, 0, 2.8], s: 1.45, c: '#3fae55' },
      { p: [-13.6, 0, 7.8], s: 1.3, c: '#4cb85a' },
      { p: [13.4, 0, -7.6], s: 1.45, c: '#4cb85a' },
      { p: [14.4, 0, -2.2], s: 1.35, c: '#3fae55' },
      { p: [13.9, 0, 3.4], s: 1.5, c: '#4cb85a' },
      { p: [13.2, 0, 8.4], s: 1.3, c: '#3fae55' },
      { p: [-2.5, 0, -12.6], s: 1.4, c: '#3fae55' },
      { p: [2.2, 0, -12.2], s: 1.2, c: '#4cb85a' },
      { p: [11.2, 0, -12.2], s: 1.5, c: '#3fae55' },
      { p: [-11.8, 0, -11.6], s: 1.3, c: '#4cb85a' },
      { p: [-5, 0, 10.6], s: 1.4, c: '#3fae55' },
      { p: [4.5, 0, 10.8], s: 1.5, c: '#4cb85a' },
      { p: [10.6, 0, 10.4], s: 1.3, c: '#3fae55' },
      { p: [-10.8, 0, 10.6], s: 1.35, c: '#4cb85a' },
    ],
    [],
  )
  const borderRocks: { p: V3; s: number }[] = [
    { p: [-9.5, 0.12, -3.6], s: 0.7 },
    { p: [9.55, 0.12, 1.2], s: 0.75 },
    { p: [-1.4, 0.12, 6.55], s: 0.8 },
    { p: [4.6, 0.12, 6.55], s: 0.7 },
    { p: [-6.8, 0.12, -6.55], s: 0.6 },
    { p: [7.2, 0.12, -6.55], s: 0.55 },
    { p: [9.55, 0.12, 4.8], s: 0.6 },
    { p: [-9.55, 0.12, 5.0], s: 0.55 },
  ]

  return (
    <>
      <color attach="background" args={['#86c862']} />
      <fog attach="fog" args={['#9fd47c', 34, 70]} />
      <hemisphereLight args={['#fffbea', '#5f8f3f', 0.95]} />
      <directionalLight
        position={[8, 17, 8]}
        intensity={1.55}
        color="#fff1d6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={45}
      />

      {/* meadow ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 90]} />
        <meshStandardMaterial map={grass} roughness={0.95} />
      </mesh>

      {/* stone courtyard floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} receiveShadow>
        <planeGeometry args={[TILE_W * 2, TILE_D * 2]} />
        <meshStandardMaterial map={floorTex} roughness={0.88} />
      </mesh>
      {/* stone kerb around the floor */}
      {[
        { p: [0, 0.035, -TILE_D] as V3, s: [TILE_W * 2 + 0.16, 0.07, 0.14] as V3 },
        { p: [0, 0.035, TILE_D] as V3, s: [TILE_W * 2 + 0.16, 0.07, 0.14] as V3 },
        { p: [-TILE_W, 0.035, 0] as V3, s: [0.14, 0.07, TILE_D * 2] as V3 },
        { p: [TILE_W, 0.035, 0] as V3, s: [0.14, 0.07, TILE_D * 2] as V3 },
      ].map((k, i) => (
        <mesh key={i} position={k.p} receiveShadow>
          <boxGeometry args={k.s} />
          <meshStandardMaterial color="#b3a28d" roughness={0.9} />
        </mesh>
      ))}
      {/* cream cross path */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[PATH_V_WIDTH, TILE_D * 2]} />
        <meshStandardMaterial map={pathVTex} roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, 0]} receiveShadow>
        <planeGeometry args={[TILE_W * 2, PATH_H_WIDTH]} />
        <meshStandardMaterial map={pathHTex} roughness={0.85} />
      </mesh>

      <PerimeterFence />
      <Lantern position={[-FENCE_W, 0, -FENCE_D]} phase={0} />
      <Lantern position={[FENCE_W, 0, -FENCE_D]} phase={1.3} />
      <Lantern position={[-FENCE_W, 0, FENCE_D]} phase={2.1} />
      <Lantern position={[FENCE_W, 0, FENCE_D]} phase={3.4} />

      {EGG_OBSTACLES.map((ob, i) =>
        ob.kind === 'bench' ? <Bench key={i} ob={ob} /> : <ArrowBarrier key={i} ob={ob} />,
      )}
      {EGG_BOOST_PADS.map((pad, i) => (
        <BoostPad key={i} pad={pad} />
      ))}

      {/* walk-through flower bushes */}
      {insideBushes.map((b, i) => (
        <Bush key={i} position={[b.x, 0, b.z]} scale={b.s} />
      ))}
      <BushBlossoms bushes={insideBushes} />
      {borderRocks.map((r, i) => (
        <Rock key={i} position={r.p} scale={r.s} rot={i * 1.7} />
      ))}

      {/* outside scenery */}
      <InstancedFlowers items={borderFlowers} />
      {hedge.map((p, i) => (
        <Bush key={i} position={p} scale={0.9 + (i % 3) * 0.2} />
      ))}
      <BushBlossoms bushes={hedge.filter((_, i) => i % 2 === 0).map((p, i) => ({ x: p[0], z: p[2], s: 0.9 + ((i * 2) % 3) * 0.2 }))} />
      {trees.map((t, i) => (
        <RoundTree key={i} position={t.p} scale={t.s} canopy={t.c} />
      ))}
      <WaterfallAndStream />
      <BearSignpost position={[-8.4, 0, 8.1]} />
      <Butterfly center={[-3, 1.6, -2]} radius={3} speed={0.5} color="#ffb3d1" phase={0} />
      <Butterfly center={[4, 1.8, 2]} radius={2.4} speed={0.7} color="#ffe066" phase={2} />
      <Butterfly center={[-6, 1.4, 4]} radius={2} speed={0.6} color="#9fdbff" phase={4} />
    </>
  )
})
