import { useRef } from 'react'
import * as THREE from 'three'

export type V3 = [number, number, number]

/** Deterministic random so decorations don't jump around on re-render. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Round soft glow sprite texture (used for snow, fireworks, glows). */
let dot: THREE.CanvasTexture | null = null
export function softDotTexture() {
  if (dot) return dot
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.4, 'rgba(255,255,255,0.65)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  dot = new THREE.CanvasTexture(c)
  dot.colorSpace = THREE.SRGBColorSpace
  return dot
}

/** Grass texture with blades + optional mowing stripes. */
const grassCache = new Map<string, THREE.CanvasTexture>()
export function grassTexture(base: string, alt: string, stripes: number, repeat = 1) {
  const key = `${base}|${alt}|${stripes}|${repeat}`
  const hit = grassCache.get(key)
  if (hit) return hit
  const size = 512
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, size, size)
  if (stripes > 0) {
    g.fillStyle = alt
    const w = size / stripes
    for (let i = 0; i < stripes; i += 2) g.fillRect(i * w, 0, w, size)
  }
  const r = rng(7)
  for (let i = 0; i < 5200; i++) {
    const x = r() * size
    const y = r() * size
    const len = 3 + r() * 6
    const light = r() > 0.5
    g.strokeStyle = light ? 'rgba(255,255,200,0.16)' : 'rgba(10,60,10,0.15)'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (r() - 0.5) * 3, y - len)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 8
  grassCache.set(key, tex)
  return tex
}

/** Straight cylinder between two points (fishing line, rod...). */
export function Segment({ a, b, radius = 0.02, color }: { a: V3; b: V3; radius?: number; color: string }) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const dir = vb.clone().sub(va)
  const len = Math.max(dir.length(), 0.0001)
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  const mid = va.add(vb).multiplyScalar(0.5)
  return (
    <mesh position={mid} quaternion={quat} castShadow>
      <cylinderGeometry args={[radius, radius, len, 8]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  )
}

/** Tracks movement of a character to derive facing + walk amount (0..1). */
export function useWalker(x: number, z: number, fixedYaw?: number) {
  const prev = useRef({ x, z })
  const yaw = useRef(fixedYaw ?? 0)
  const speed = useRef(0)
  return (dt: number) => {
    const dx = x - prev.current.x
    const dz = z - prev.current.z
    const step = Math.hypot(dx, dz)
    if (fixedYaw !== undefined) {
      yaw.current = fixedYaw
    } else if (step > 0.0004) {
      const target = Math.atan2(dx, dz)
      const diff = Math.atan2(Math.sin(target - yaw.current), Math.cos(target - yaw.current))
      yaw.current += diff * Math.min(1, dt * 12)
    }
    speed.current = THREE.MathUtils.lerp(speed.current, Math.min(step / Math.max(dt, 0.001), 6), 0.12)
    prev.current = { x, z }
    return { yaw: yaw.current, walk: Math.min(1, speed.current / 2) }
  }
}
