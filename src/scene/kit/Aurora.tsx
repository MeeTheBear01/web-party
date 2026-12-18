import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  float wave = sin(vUv.x * 8.0 + uTime * 0.4) * 0.5 + 0.5;
  wave *= sin(vUv.y * 4.0 - uTime * 0.25) * 0.5 + 0.5;
  vec3 c1 = vec3(0.2, 0.95, 0.55);
  vec3 c2 = vec3(0.45, 0.75, 1.0);
  vec3 c3 = vec3(0.85, 0.45, 0.95);
  vec3 col = mix(c1, c2, wave);
  col = mix(col, c3, sin(uTime * 0.2 + vUv.x * 3.0) * 0.5 + 0.5);
  float a = smoothstep(0.0, 0.55, vUv.y) * (0.15 + wave * 0.35);
  gl_FragColor = vec4(col, a);
}`

/** Curved aurora banner behind the fish ponds. */
export function Aurora() {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  useFrame(({ clock }) => {
    if (mat.current) uniforms.uTime.value = clock.elapsedTime
  })
  return (
    <mesh position={[0, 5, -14]} rotation={[0.15, 0, 0]} scale={[22, 6, 1]}>
      <planeGeometry args={[1, 1, 1, 1]} />
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={VERT}
        fragmentShader={FRAG}
      />
    </mesh>
  )
}