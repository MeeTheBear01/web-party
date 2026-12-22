import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
  playMode?: boolean
}

export function WorldCanvas({ children, playMode }: Props) {
  return (
    <Canvas
      shadows
      camera={
        playMode
          ? { position: [0, 11, 7.2], fov: 42, near: 0.1, far: 40 }
          : { position: [0, 3.2, 8.5], fov: 48, near: 0.1, far: 40 }
      }
      gl={{ antialias: true, alpha: true }}
      style={{ position: 'fixed', inset: 0, background: '#070f1f' }}
    >
      {children}
      {!playMode && (
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI / 3.2}
          maxPolarAngle={Math.PI / 2.4}
          target={[0, 1.2, 0]}
        />
      )}
    </Canvas>
  )
}