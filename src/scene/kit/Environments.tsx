import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Suspense, memo, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { FishLightLayers } from '../fishLayers'
import { Glow, SkyDome } from './Atmosphere'
import {
  foliageBumpTexture,
  foliageTexture,
  oceanNormalTexture,
  woodBumpTexture,
  woodTexture,
} from './textures'
import { grassTexture, rng } from './utils'

type V3 = [number, number, number]

/** Play field bounds: props stay inside this box, decor stays outside it. */
const inField = (x: number, z: number) => Math.abs(x) < 6.2 && Math.abs(z) < 4.2

/** Random positions outside the play field. */
export function scatter(seed: number, count: number): V3[] {
  const r = rng(seed)
  const out: V3[] = []
  while (out.length < count) {
    const x = (r() - 0.5) * 40
    const z = (r() - 0.5) * 26
    if (!inField(x, z)) out.push([x, 0, z])
  }
  return out
}

/** Swings children around their base point (grass, flowers, reeds, trees). */
export function Sway({
  children,
  position,
  speed = 1,
  amp = 0.06,
  phase = 0,
}: {
  children: ReactNode
  position: V3
  speed?: number
  amp?: number
  phase?: number
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * speed + phase) * amp
  })
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  )
}

export const FLOWER_COLORS = ['#ff7aa2', '#ffe066', '#ffffff', '#b48cff']
const FLOWER_PETAL_ANGLES = Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2)

export type FlowerSpec = { p: V3; c: string; ph: number }

/** Instanced 5-petal flowers (3 draw calls total instead of 600+). */
export function InstancedFlowers({ items }: { items: FlowerSpec[] }) {
  const stemsRef = useRef<THREE.InstancedMesh>(null)
  const centersRef = useRef<THREE.InstancedMesh>(null)
  const petalsRef = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const stems = stemsRef.current
    const centers = centersRef.current
    const petals = petalsRef.current
    if (!stems || !centers || !petals) return
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((f, i) => {
      dummy.position.set(f.p[0], 0.19, f.p[2])
      dummy.rotation.set(0, f.ph, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      stems.setMatrixAt(i, dummy.matrix)

      dummy.position.set(f.p[0], 0.415, f.p[2])
      dummy.rotation.set(0.25, f.ph, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      centers.setMatrixAt(i, dummy.matrix)

      col.set(f.c)
      FLOWER_PETAL_ANGLES.forEach((a, k) => {
        const idx = i * 5 + k
        const ox = Math.cos(a + f.ph) * 0.055
        const oz = Math.sin(a + f.ph) * 0.055
        dummy.position.set(f.p[0] + ox, 0.4, f.p[2] + oz)
        dummy.rotation.set(0.2, f.ph, 0)
        dummy.scale.set(1, 0.45, 1)
        dummy.updateMatrix()
        petals.setMatrixAt(idx, dummy.matrix)
        petals.setColorAt(idx, col)
      })
    })
    stems.instanceMatrix.needsUpdate = true
    centers.instanceMatrix.needsUpdate = true
    petals.instanceMatrix.needsUpdate = true
    if (petals.instanceColor) petals.instanceColor.needsUpdate = true
  }, [items])

  return (
    <>
      <instancedMesh ref={stemsRef} args={[undefined, undefined, items.length]}>
        <cylinderGeometry args={[0.012, 0.014, 0.38, 6]} />
        <meshStandardMaterial color="#3f9a3a" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={centersRef} args={[undefined, undefined, items.length]}>
        <sphereGeometry args={[0.032, 8, 8]} />
        <meshStandardMaterial color="#ffd447" emissive="#ffc422" emissiveIntensity={0.2} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={petalsRef} args={[undefined, undefined, items.length * 5]}>
        <sphereGeometry args={[0.042, 8, 6]} />
        <meshStandardMaterial roughness={0.55} />
      </instancedMesh>
    </>
  )
}

const BUSH_PARTS: [number, number, number, number][] = [
  [0, 0.45, 0, 0.55],
  [0.45, 0.35, 0.15, 0.4],
  [-0.42, 0.33, 0.1, 0.42],
  [0.1, 0.3, 0.4, 0.36],
]

export function Bush({ position, scale = 1 }: { position: V3; scale?: number }) {
  const leafA = useMemo(() => foliageTexture('#2f8f42', 2), [])
  const leafB = useMemo(() => foliageTexture('#3fa34d', 2), [])
  const leafBump = useMemo(() => foliageBumpTexture(2), [])
  return (
    <group position={position} scale={scale}>
      {BUSH_PARTS.map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <sphereGeometry args={[r, 16, 12]} />
          <meshStandardMaterial map={i % 2 ? leafB : leafA} bumpMap={leafBump} bumpScale={0.025} roughness={0.82} />
        </mesh>
      ))}
    </group>
  )
}

export function RoundTree({ position, scale = 1, canopy = '#4cb85a' }: { position: V3; scale?: number; canopy?: string }) {
  const barkMap = useMemo(() => woodTexture('#8a5a33', 1), [])
  const barkBump = useMemo(() => woodBumpTexture(1), [])
  const leafMap = useMemo(() => foliageTexture(canopy, 2), [canopy])
  const leafLight = useMemo(() => foliageTexture('#6fd47a', 2), [])
  const leafBump = useMemo(() => foliageBumpTexture(2), [])
  return (
    <Sway position={position} speed={0.7} amp={0.015} phase={position[0]}>
      <group scale={scale}>
        {/* Trunk + branch fork */}
        <mesh position={[0, 0.72, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.22, 1.44, 12]} />
          <meshStandardMaterial map={barkMap} bumpMap={barkBump} bumpScale={0.03} roughness={0.88} />
        </mesh>
        <mesh position={[0.22, 1.18, 0.1]} rotation={[0.15, 0, -0.58]} castShadow>
          <cylinderGeometry args={[0.06, 0.09, 0.55, 8]} />
          <meshStandardMaterial map={barkMap} bumpMap={barkBump} bumpScale={0.03} roughness={0.88} />
        </mesh>
        {/* Multi-cluster foliage */}
        <mesh position={[0, 1.95, 0]} castShadow>
          <sphereGeometry args={[0.88, 22, 18]} />
          <meshStandardMaterial map={leafMap} bumpMap={leafBump} bumpScale={0.03} roughness={0.74} />
        </mesh>
        <mesh position={[0.52, 1.62, 0.28]} castShadow>
          <sphereGeometry args={[0.56, 18, 14]} />
          <meshStandardMaterial map={leafLight} bumpMap={leafBump} bumpScale={0.03} roughness={0.74} />
        </mesh>
        <mesh position={[-0.48, 1.72, -0.2]} castShadow>
          <sphereGeometry args={[0.52, 18, 14]} />
          <meshStandardMaterial map={leafMap} bumpMap={leafBump} bumpScale={0.03} roughness={0.74} />
        </mesh>
        <mesh position={[0.1, 2.52, 0.12]} castShadow>
          <sphereGeometry args={[0.48, 16, 12]} />
          <meshStandardMaterial map={leafLight} bumpMap={leafBump} bumpScale={0.03} roughness={0.72} />
        </mesh>
      </group>
    </Sway>
  )
}

const BUTTERFLY_WING_GEO = (() => {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.06, 0.11, 0.16, 0.1, 0.14, 0.02)
  s.bezierCurveTo(0.12, -0.02, 0.05, -0.01, 0.08, -0.04)
  s.bezierCurveTo(0.11, -0.09, 0.04, -0.11, 0, -0.03)
  s.closePath()
  return new THREE.ShapeGeometry(s, 8)
})()

/** Butterfly that loops around a point and flaps shaped wings. */
export function Butterfly({ center, radius, speed, color, phase }: { center: V3; radius: number; speed: number; color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  const wingL = useRef<THREE.Mesh>(null)
  const wingR = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + phase
    if (ref.current) {
      ref.current.position.set(
        center[0] + Math.cos(t) * radius,
        center[1] + Math.sin(t * 2) * 0.25,
        center[2] + Math.sin(t) * radius,
      )
      ref.current.rotation.y = -t + Math.PI / 2
    }
    const flap = Math.sin(clock.elapsedTime * 18) * 0.9
    if (wingL.current) wingL.current.rotation.y = flap
    if (wingR.current) wingR.current.rotation.y = Math.PI - flap
  })
  return (
    <group ref={ref}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.012, 0.07, 4, 6]} />
        <meshStandardMaterial color="#2b1d2e" roughness={0.6} />
      </mesh>
      <mesh ref={wingL} geometry={BUTTERFLY_WING_GEO}>
        <meshStandardMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.92} roughness={0.4} />
      </mesh>
      <mesh ref={wingR} geometry={BUTTERFLY_WING_GEO} rotation={[0, Math.PI, 0]}>
        <meshStandardMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.92} roughness={0.4} />
      </mesh>
    </group>
  )
}

/** Expanding water ring that repeats forever. */
function Ripple({ position, period = 3, offset = 0 }: { position: V3; period?: number; offset?: number }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const p = ((clock.elapsedTime + offset) % period) / period
    m.scale.setScalar(0.2 + p * 2.2)
    const mat = m.material as THREE.MeshBasicMaterial
    mat.opacity = (1 - p) * 0.5
  })
  return (
    <mesh ref={ref} position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.92, 1, 40]} />
      <meshBasicMaterial color="#e6f8ff" transparent opacity={0.4} depthWrite={false} />
    </mesh>
  )
}

function Ball({ position, color, phase }: { position: V3; color: string; phase: number }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 3 + phase
    if (!ref.current) return
    ref.current.position.y = 0.2 + Math.abs(Math.sin(t)) * 0.5
    ref.current.rotation.x = t
  })
  return (
    <mesh ref={ref} position={position} castShadow>
      <sphereGeometry args={[0.2, 16, 16]} />
      <meshStandardMaterial color={color} roughness={0.4} />
    </mesh>
  )
}

/** Exact CPU match for the 4 Gerstner waves in OCEAN_VERT so boats/buoys ride the waves. */
const OCEAN_WAVES: readonly { steepness: number; wavelength: number; dx: number; dz: number; speed: number }[] = [
  { steepness: 0.1, wavelength: 9.0, dx: 1.0, dz: 0.35, speed: 1.45 },
  { steepness: 0.08, wavelength: 5.8, dx: -0.55, dz: 0.85, speed: 1.65 },
  { steepness: 0.06, wavelength: 3.8, dx: 0.35, dz: -0.9, speed: 1.85 },
  { steepness: 0.04, wavelength: 2.3, dx: -0.85, dz: -0.45, speed: 2.1 },
].map((w) => {
  const len = Math.hypot(w.dx, w.dz) || 1
  return { ...w, dx: w.dx / len, dz: w.dz / len }
})

export function sampleOceanWave(x: number, z: number, t: number): { y: number; slopeX: number; slopeZ: number } {
  let y = 0
  let slopeX = 0
  let slopeZ = 0
  for (const w of OCEAN_WAVES) {
    const k = 6.2831853 / w.wavelength
    const c = Math.sqrt(9.8 / k) * w.speed
    const f = k * (w.dx * x + w.dz * z - c * t)
    const a = w.steepness / k
    y += a * Math.sin(f)
    const df = w.steepness * Math.cos(f)
    slopeX += w.dx * df
    slopeZ += w.dz * df
  }
  return { y, slopeX, slopeZ }
}

const OCEAN_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vHeight;
varying float vCrest;

// Trochoidal Gerstner wave: sharp crests, broad troughs, and analytic tangent/binormal.
vec3 gerstnerWave(vec2 pos, float steepness, float wavelength, vec2 dir, float speed, inout vec3 tangent, inout vec3 binormal) {
  float k = 6.2831853 / wavelength;
  float c = sqrt(9.8 / k) * speed;
  vec2 d = normalize(dir);
  float f = k * (dot(d, pos) - c * uTime);
  float a = steepness / k;

  tangent += vec3(
    -d.x * d.x * (steepness * sin(f)),
    d.x * (steepness * cos(f)),
    -d.x * d.y * (steepness * sin(f))
  );
  binormal += vec3(
    -d.x * d.y * (steepness * sin(f)),
    d.y * (steepness * cos(f)),
    -d.y * d.y * (steepness * sin(f))
  );

  return vec3(
    d.x * (a * cos(f)),
    a * sin(f),
    d.y * (a * cos(f))
  );
}

void main() {
  // PlaneGeometry is rotated -PI/2 around X, so local (x, y) maps to world (x, -y).
  vec2 xz = vec2(position.x, -position.y);
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);

  vec3 disp = vec3(0.0);
  disp += gerstnerWave(xz, 0.10, 9.0, vec2(1.0, 0.35), 1.45, tangent, binormal);
  disp += gerstnerWave(xz, 0.08, 5.8, vec2(-0.55, 0.85), 1.65, tangent, binormal);
  disp += gerstnerWave(xz, 0.06, 3.8, vec2(0.35, -0.9), 1.85, tangent, binormal);
  disp += gerstnerWave(xz, 0.04, 2.3, vec2(-0.85, -0.45), 2.10, tangent, binormal);

  vec3 localPos = position + vec3(disp.x, -disp.z, disp.y);
  // tangent & binormal are already in world (X, Y-up, Z) space; do not rotate again by modelMatrix.
  vec3 worldN = normalize(cross(binormal, tangent));

  vec4 wp = modelMatrix * vec4(localPos, 1.0);
  vWorld = wp.xyz;
  vNormalW = worldN;
  vHeight = disp.y;
  vCrest = smoothstep(0.08, 0.22, disp.y);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const OCEAN_FRAG = /* glsl */ `
uniform float uTime;
uniform sampler2D uNormalMap;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSubsurface;
uniform vec3 uSky;
uniform vec3 uSunDir;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vHeight;
varying float vCrest;

void main() {
  vec3 V = normalize(cameraPosition - vWorld);

  // Two opposing scrolling octaves of seamless normal map for lively ocean ripples
  vec2 uv1 = vWorld.xz * 0.095 + vec2(uTime * 0.075, uTime * 0.042);
  vec2 uv2 = vWorld.xz * 0.165 - vec2(uTime * 0.055, uTime * 0.064);
  vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
  vec3 ripple = normalize(vec3(n1.x + n2.x, 1.0, n1.y + n2.y));

  vec3 N = normalize(vNormalW + vec3(ripple.x * 0.22, 0.0, ripple.z * 0.22));

  // Depth & Subsurface Scattering (light glowing through thin wave crests)
  float ndotl = max(dot(N, uSunDir), 0.0);
  float sss = pow(max(dot(V, -uSunDir + N * 0.55), 0.0), 3.0) * (0.35 + vCrest * 0.75);
  vec3 baseWater = mix(uDeep, uShallow, clamp(vHeight * 2.8 + 0.5, 0.0, 1.0));
  baseWater += uSubsurface * sss * 0.45;
  baseWater *= (0.85 + 0.25 * ndotl);

  // Fresnel sky reflection
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  vec3 col = mix(baseWater, uSky, clamp(fresnel * 0.75, 0.0, 0.82));

  // Crisp sun specular sparkles across ripples
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 120.0);
  col += vec3(1.0, 0.97, 0.86) * spec * 1.1;

  // Soft whitecap foam on wave crests
  float foamBreak = clamp((n1.x * n2.y) * 1.8 + 0.65, 0.0, 1.0);
  float foam = vCrest * smoothstep(0.45, 0.9, foamBreak) * 0.35;
  col = mix(col, vec3(0.95, 0.99, 1.0), foam);

  gl_FragColor = vec4(col, 1.0);
}
`

function OceanWaveField() {
  const normalMap = useMemo(() => oceanNormalTexture(), [])
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uNormalMap: { value: normalMap },
      uDeep: { value: new THREE.Color('#064e7a') },
      uShallow: { value: new THREE.Color('#139fc7') },
      uSubsurface: { value: new THREE.Color('#2be8d4') },
      uSky: { value: new THREE.Color('#bdeaff') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, 0.58).normalize() },
    }),
    [normalMap],
  )

  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
  })

  return (
    <group>
      {/* High-density Gerstner wave surface around the play & island area */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} frustumCulled={false}>
        <planeGeometry args={[280, 280, 220, 220]} />
        <shaderMaterial uniforms={uniforms} vertexShader={OCEAN_VERT} fragmentShader={OCEAN_FRAG} />
      </mesh>
      {/* Endless outer ocean plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, 0]} frustumCulled={false}>
        <planeGeometry args={[2400, 2400, 60, 60]} />
        <shaderMaterial uniforms={uniforms} vertexShader={OCEAN_VERT} fragmentShader={OCEAN_FRAG} />
      </mesh>
    </group>
  )
}

function SeaKeepLandmark({ position }: { position: V3 }) {
  const { scene } = useGLTF('/models/sea_keep_lonely_watcher.glb')
  const model = useMemo(() => {
    const cloned = scene.clone(true)
    cloned.updateMatrixWorld(true)

    const seaObj = cloned.getObjectByName('Sea') ?? cloned.getObjectByName('Sea_Sea_0')
    const seaY = seaObj ? new THREE.Box3().setFromObject(seaObj).getCenter(new THREE.Vector3()).y : 0

    const fortObj = cloned.getObjectByName('Fortress') ?? cloned
    const fBox = new THREE.Box3().setFromObject(fortObj)
    const fSize = fBox.getSize(new THREE.Vector3())
    const fCenter = fBox.getCenter(new THREE.Vector3())
    const s = 54 / Math.max(fSize.x, fSize.z, 1)

    cloned.traverse((obj) => {
      if (
        obj.name === 'Sea' ||
        obj.name === 'Sea_Sea_0' ||
        obj.name === 'Sky' ||
        obj.name === 'Sky_Sky_0'
      ) {
        obj.visible = false
        return
      }
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false
        obj.receiveShadow = false
      }
    })

    const wrapper = new THREE.Group()
    cloned.scale.setScalar(s)
    cloned.position.set(-fCenter.x * s, -seaY * s, -fCenter.z * s)
    wrapper.add(cloned)
    return wrapper
  }, [scene])

  return <primitive object={model} position={position} />
}

useGLTF.preload('/models/sea_keep_lonely_watcher.glb')

function TheMillLandmark({ position }: { position: V3 }) {
  const { scene } = useGLTF('/models/the_mill.glb')
  const model = useMemo(() => {
    const cloned = scene.clone(true)
    cloned.updateMatrixWorld(true)

    const waterObj = cloned.getObjectByName('m_Water') ?? cloned.getObjectByName('m_Water_Material #152_0')
    const waterY = waterObj ? new THREE.Box3().setFromObject(waterObj).getCenter(new THREE.Vector3()).y : 0

    if (waterObj) waterObj.visible = false
    cloned.traverse((obj) => {
      if (obj.name.startsWith('m_Water')) obj.visible = false
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false
        obj.receiveShadow = false
      }
    })

    const fBox = new THREE.Box3().setFromObject(cloned)
    const fSize = fBox.getSize(new THREE.Vector3())
    const fCenter = fBox.getCenter(new THREE.Vector3())
    const s = 26 / Math.max(fSize.x, fSize.z, 1)

    const wrapper = new THREE.Group()
    cloned.scale.setScalar(s)
    cloned.position.set(-fCenter.x * s, -waterY * s - 0.15, -fCenter.z * s)
    wrapper.add(cloned)
    return wrapper
  }, [scene])

  return <primitive object={model} position={position} />
}

useGLTF.preload('/models/the_mill.glb')

function PlayField({ color }: { color: string }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
      <planeGeometry args={[11, 7.5]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  )
}

/** Open ocean backdrop for the fish game — vast water, islands, buoys & coastal decor. */
function oceanScatter(seed: number, count: number, span = 120, clearX = 11, clearZ = 9): V3[] {
  const r = rng(seed)
  const out: V3[] = []
  while (out.length < count) {
    const x = (r() - 0.5) * span
    const z = (r() - 0.5) * span
    if (Math.abs(x) > clearX || Math.abs(z) > clearZ) out.push([x, 0, z])
  }
  return out
}

function FloatingBuoy({ position, phase }: { position: V3; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime + phase
    const w = sampleOceanWave(position[0], position[2], clock.elapsedTime)
    ref.current.position.y = w.y * 0.75
    ref.current.rotation.z = -w.slopeX * 0.25 + Math.sin(t * 1.6) * 0.05
    ref.current.rotation.x = w.slopeZ * 0.25 + Math.cos(t * 1.3) * 0.04
  })
  return (
    <group ref={ref} position={position}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.36, 0.28, 14]} />
        <meshStandardMaterial color="#e64545" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.38, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 0.34, 12]} />
        <meshStandardMaterial color="#f5f8fc" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <sphereGeometry args={[0.08, 10, 10]} />
        <meshStandardMaterial color="#ffe066" emissive="#ffd13b" emissiveIntensity={0.8} />
      </mesh>
    </group>
  )
}

export const PondScene = memo(function PondScene() {
  const buoys = useMemo(() => oceanScatter(37, 8, 85, 13, 11), [])
  return (
    <>
      <FishLightLayers />
      <SkyDome top="#2f9bf5" mid="#7fd0ff" bottom="#d8f3ff" />
      <color attach="background" args={['#9be0ff']} />
      <fog attach="fog" args={['#9be0ff', 110, 340]} />
      <ambientLight intensity={0.85} color="#ffffff" />
      <hemisphereLight args={['#ffffff', '#38bdf8', 1.35]} />
      <directionalLight
        position={[16, 28, 24]}
        intensity={1.55}
        color="#fff9eb"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={70}
      />
      <OceanWaveField />
      <Suspense fallback={null}>
        <SeaKeepLandmark position={[-22, 0, -28]} />
        <TheMillLandmark position={[24, 0, -24]} />
      </Suspense>
      {buoys.map((p, i) => (
        <FloatingBuoy key={i} position={p} phase={i * 1.1} />
      ))}
      <Ripple position={[-8, 0.06, -5]} offset={0} />
      <Ripple position={[11, 0.06, 6]} offset={1.2} />
      <Ripple position={[-12, 0.06, 7]} offset={2.4} />
      <mesh position={[28, 26, 38]}>
        <sphereGeometry args={[2.2, 24, 24]} />
        <meshStandardMaterial color="#fff8d6" emissive="#ffe999" emissiveIntensity={0.9} />
      </mesh>
      <Glow position={[28, 26, 38]} color="#fff3b0" size={16} opacity={0.55} />
    </>
  )
})

function Fence() {
  const rails: { p: V3; s: V3 }[] = [
    { p: [0, 0.35, -6], s: [18, 0.08, 0.08] },
    { p: [0, 0.7, -6], s: [18, 0.08, 0.08] },
    { p: [0, 0.35, 6], s: [18, 0.08, 0.08] },
    { p: [0, 0.7, 6], s: [18, 0.08, 0.08] },
    { p: [-9, 0.35, 0], s: [0.08, 0.08, 12] },
    { p: [-9, 0.7, 0], s: [0.08, 0.08, 12] },
    { p: [9, 0.35, 0], s: [0.08, 0.08, 12] },
    { p: [9, 0.7, 0], s: [0.08, 0.08, 12] },
  ]
  const posts: V3[] = [
    [-9, 0.45, -6],
    [9, 0.45, -6],
    [-9, 0.45, 6],
    [9, 0.45, 6],
  ]
  return (
    <group>
      {rails.map((r, i) => (
        <mesh key={i} position={r.p} castShadow>
          <boxGeometry args={r.s} />
          <meshStandardMaterial color="#c98a4b" roughness={0.8} />
        </mesh>
      ))}
      {posts.map((p, i) => (
        <mesh key={i} position={p} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.9, 8]} />
          <meshStandardMaterial color="#b0743c" roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}

function DogHouse({ position }: { position: V3 }) {
  return (
    <group position={position}>
      {/* Wooden deck base */}
      <mesh position={[0, 0.05, 0.06]} receiveShadow castShadow>
        <boxGeometry args={[1.65, 0.1, 1.6]} />
        <meshStandardMaterial color="#a66c3c" roughness={0.85} />
      </mesh>
      {/* Main cabin walls */}
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[1.38, 0.88, 1.28]} />
        <meshStandardMaterial color="#e2a36b" roughness={0.78} />
      </mesh>
      {/* Pitched overhanging roof panels */}
      <mesh position={[-0.42, 1.15, 0]} rotation={[0, 0, 0.58]} castShadow>
        <boxGeometry args={[1.05, 0.1, 1.56]} />
        <meshStandardMaterial color="#c24932" roughness={0.65} />
      </mesh>
      <mesh position={[0.42, 1.15, 0]} rotation={[0, 0, -0.58]} castShadow>
        <boxGeometry args={[1.05, 0.1, 1.56]} />
        <meshStandardMaterial color="#c24932" roughness={0.65} />
      </mesh>
      {/* Roof ridge beam */}
      <mesh position={[0, 1.42, 0]} castShadow>
        <boxGeometry args={[0.16, 0.12, 1.62]} />
        <meshStandardMaterial color="#963422" roughness={0.7} />
      </mesh>
      {/* Gable triangle fill */}
      <mesh position={[0, 1.08, 0]} rotation={[Math.PI / 2, Math.PI / 6, 0]}>
        <cylinderGeometry args={[0.58, 0.58, 1.24, 3]} />
        <meshStandardMaterial color="#e2a36b" roughness={0.78} />
      </mesh>
      {/* Arched doorway frame + interior */}
      <mesh position={[0, 0.34, 0.65]}>
        <boxGeometry args={[0.52, 0.52, 0.04]} />
        <meshStandardMaterial color="#2a1a12" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.6, 0.65]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.26, 0.26, 0.04, 16]} />
        <meshStandardMaterial color="#2a1a12" roughness={0.95} />
      </mesh>
      {/* Bone nameplate over entrance */}
      <group position={[0, 0.96, 0.67]}>
        <mesh>
          <boxGeometry args={[0.34, 0.09, 0.04]} />
          <meshStandardMaterial color="#fff4dc" roughness={0.5} />
        </mesh>
        {([-1, 1] as const).map((sx) =>
          ([-1, 1] as const).map((sy) => (
            <mesh key={`${sx}-${sy}`} position={[sx * 0.17, sy * 0.04, 0]}>
              <sphereGeometry args={[0.045, 8, 8]} />
              <meshStandardMaterial color="#fff4dc" roughness={0.5} />
            </mesh>
          )),
        )}
      </group>
    </group>
  )
}

/** Full-screen backyard for the pet game. */
export const PetYardScene = memo(function PetYardScene() {
  const grass = useMemo(() => grassTexture('#a6dc72', '#94cf62', 8, 6), [])
  const flowers = useMemo(
    () => scatter(33, 70).map((p, i) => ({ p, c: FLOWER_COLORS[i % FLOWER_COLORS.length], ph: i * 0.41 })),
    [],
  )
  return (
    <>
      <color attach="background" args={['#ffe2b8']} />
      <fog attach="fog" args={['#ffe2b8', 16, 36]} />
      <hemisphereLight args={['#fff4e0', '#8a6a3a', 0.9]} />
      <directionalLight
        position={[-6, 12, 4]}
        intensity={1.25}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-camera-near={1}
        shadow-camera-far={28}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[80, 60]} />
        <meshStandardMaterial map={grass} roughness={0.95} />
      </mesh>
      <PlayField color="#f3e2bb" />
      <Fence />
      <DogHouse position={[7.4, 0, -4.4]} />
      <InstancedFlowers items={flowers} />
      <Bush position={[-7.8, 0, -4.9]} scale={1.3} />
      <Bush position={[-10.5, 0, 1]} />
      <RoundTree position={[-13, 0, -3]} scale={1.2} canopy="#e0a84a" />
      <RoundTree position={[13, 0, 2]} scale={1} canopy="#e88a4a" />
      <Ball position={[-2.5, 0.2, 3.2]} color="#ff6b6b" phase={0} />
      <Ball position={[3.4, 0.2, -2]} color="#6bd0ff" phase={1.7} />
      <Butterfly center={[0, 1.6, -2]} radius={3} speed={0.5} color="#ffd27a" phase={0} />
      <Butterfly center={[2, 1.8, 1]} radius={2.4} speed={0.7} color="#ff9ad5" phase={2} />
      <mesh position={[-10, 9, -12]}>
        <sphereGeometry args={[0.9, 24, 24]} />
        <meshStandardMaterial color="#fff6c0" emissive="#ffd27a" emissiveIntensity={0.9} />
      </mesh>
      <Glow position={[-10, 9, -12]} color="#ffd9a0" size={7} opacity={0.6} />
    </>
  )
})
