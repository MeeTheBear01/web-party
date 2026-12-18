import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { rng, softDotTexture, type V3 } from './utils'

const SKY_VERT = /* glsl */ `
varying float vH;
void main() {
  vH = normalize(position).y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uBottom;
varying float vH;
void main() {
  float h = clamp(vH, -0.1, 1.0);
  vec3 c = mix(uBottom, uMid, smoothstep(-0.02, 0.28, h));
  c = mix(c, uTop, smoothstep(0.25, 0.85, h));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Gradient sky dome. */
export function SkyDome({ top, mid, bottom }: { top: string; mid: string; bottom: string }) {
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(top) },
      uMid: { value: new THREE.Color(mid) },
      uBottom: { value: new THREE.Color(bottom) },
    }),
    [top, mid, bottom],
  )
  return (
    <mesh scale={90} renderOrder={-10}>
      <sphereGeometry args={[1, 32, 20]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        uniforms={uniforms}
        vertexShader={SKY_VERT}
        fragmentShader={SKY_FRAG}
      />
    </mesh>
  )
}

/** Soft falling snow. */
export function Snowfall({
  count = 500,
  area = [26, 12, 18],
  center = [0, 0, -2],
  size = 0.13,
  speed = 0.45,
}: {
  count?: number
  area?: V3
  center?: V3
  size?: number
  speed?: number
}) {
  const ref = useRef<THREE.Points>(null)
  const { positions, seeds } = useMemo(() => {
    const r = rng(11)
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = center[0] + (r() - 0.5) * area[0]
      positions[i * 3 + 1] = r() * area[1]
      positions[i * 3 + 2] = center[2] + (r() - 0.5) * area[2]
      seeds[i] = 0.5 + r()
    }
    return { positions, seeds }
  }, [count, area, center])
  useFrame(({ clock }, dt) => {
    const p = ref.current
    if (!p) return
    const arr = p.geometry.attributes.position.array as Float32Array
    const t = clock.elapsedTime
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= speed * seeds[i] * dt
      arr[i * 3] += Math.sin(t * 0.7 + i) * 0.12 * dt
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = area[1]
    }
    p.geometry.attributes.position.needsUpdate = true
  })
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={softDotTexture()}
        size={size}
        transparent
        depthWrite={false}
        color="#ffffff"
        opacity={0.9}
        sizeAttenuation
      />
    </points>
  )
}

const BURST_N = 70

/** One firework that repeats forever. */
export function Firework({
  position,
  color,
  period = 4.5,
  offset = 0,
  power = 3.2,
}: {
  position: V3
  color: string
  period?: number
  offset?: number
  power?: number
}) {
  const ref = useRef<THREE.Points>(null)
  const matRef = useRef<THREE.PointsMaterial>(null)
  const { positions, dirs } = useMemo(() => {
    const r = rng(Math.floor(position[0] * 100 + offset * 10))
    const dirs: V3[] = []
    for (let i = 0; i < BURST_N; i++) {
      const u = r() * 2 - 1
      const a = r() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      const k = 0.65 + r() * 0.35
      dirs.push([Math.cos(a) * s * k, u * k, Math.sin(a) * s * k])
    }
    return { positions: new Float32Array(BURST_N * 3), dirs }
  }, [position, offset])
  const life = 2.4
  useFrame(({ clock }) => {
    const p = ref.current
    const m = matRef.current
    if (!p || !m) return
    const t = (clock.elapsedTime + offset) % period
    if (t > life) {
      p.visible = false
      return
    }
    p.visible = true
    const arr = p.geometry.attributes.position.array as Float32Array
    const ease = 1 - Math.pow(1 - t / life, 2.4)
    for (let i = 0; i < BURST_N; i++) {
      arr[i * 3] = dirs[i][0] * power * ease
      arr[i * 3 + 1] = dirs[i][1] * power * ease - 0.55 * t * t * 0.5
      arr[i * 3 + 2] = dirs[i][2] * power * ease
    }
    p.geometry.attributes.position.needsUpdate = true
    m.opacity = Math.max(0, 1 - Math.pow(t / life, 2.2))
    m.size = 0.32 * (1 - 0.35 * (t / life))
  })
  return (
    <group position={position}>
      <points ref={ref} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={matRef}
          map={softDotTexture()}
          color={color}
          size={0.32}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          sizeAttenuation
        />
      </points>
    </group>
  )
}

/** Glowing halo sprite (moon glow, star glow, lamp glow). */
export function Glow({ position, color, size = 2, opacity = 0.6 }: { position: V3; color: string; size?: number; opacity?: number }) {
  return (
    <sprite position={position} scale={[size, size, 1]}>
      <spriteMaterial
        map={softDotTexture()}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
        fog={false}
      />
    </sprite>
  )
}
