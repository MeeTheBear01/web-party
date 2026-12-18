import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { memo, type ReactNode } from 'react'
import { StageGrade } from './StageGrade'

type Props = {
  children: ReactNode
  playMode?: boolean
  /** Fish game uses manual split-screen rendering; skip post-processing then. */
  gradeEnabled?: boolean
}

export const WorldCanvas = memo(function WorldCanvas({
  children,
  playMode,
  gradeEnabled = true,
}: Props) {
  return (
    <div className="world-canvas">
      <Canvas
        shadows
        frameloop="always"
        dpr={[1, 1.5]}
        resize={{ scroll: false, debounce: { scroll: 50, resize: 0 } }}
        camera={
          playMode
            ? { position: [0, 11, 7.2], fov: 42, near: 0.1, far: 40 }
            : { position: [0, 3.2, 8.5], fov: 48, near: 0.1, far: 40 }
        }
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        style={{ width: '100%', height: '100%', display: 'block' }}
        onCreated={({ setSize, invalidate, size, gl }) => {
          const container = gl.domElement.parentElement
          if (!container) return
          const sync = () => {
            const { width, height } = container.getBoundingClientRect()
            if (width < 1 || height < 1) return
            if (width !== size.width || height !== size.height) {
              setSize(width, height)
            }
            invalidate()
          }
          const ro = new ResizeObserver(sync)
          ro.observe(container)
          sync()
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
          })
          gl.domElement.addEventListener('webglcontextrestored', () => {
            sync()
          })
        }}
      >
        {children}
        <StageGrade enabled={gradeEnabled} />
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
    </div>
  )
})