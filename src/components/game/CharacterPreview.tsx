import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Component, Suspense, useRef, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import * as THREE from 'three'
import { Character3D } from './Character3D'
import { GIRL_CHARACTER_URL } from '../../scene/kit/Kid'
import { CharacterController } from './CharacterController'
import {
  CLIP_NAMES,
  EXPRESSION_NAMES,
  MORPH_NAMES,
  type ClipName,
  type ExpressionName,
  type MorphName,
} from './CharacterAnimations'
import '../../character-preview/preview.css'

type ControlsLike = {
  object: THREE.Camera
  target: THREE.Vector3
  update: () => void
}

const HOME_POSITION = new THREE.Vector3(1.65, 1.12, 2.55)
const HOME_TARGET = new THREE.Vector3(0, 0.78, 0)
const ORBIT_TARGET: [number, number, number] = [0, 0.78, 0]
const CAMERA = { position: [1.65, 1.12, 2.55] as [number, number, number], fov: 32, near: 0.05, far: 40 }

function Lights({ sun, fill }: { sun: number; fill: number }) {
  return (
    <>
      <hemisphereLight args={['#e7f1fb', '#8a6a4a', fill]} />
      <directionalLight
        position={[2.8, 4.6, 2.4]}
        intensity={sun}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0002}
        shadow-camera-near={0.4}
        shadow-camera-far={14}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.4}
        shadow-camera-bottom={-1.4}
      />
      <directionalLight position={[-2.4, 2.2, -1.8]} intensity={0.45} color="#d5e4f8" />
    </>
  )
}

function Stage({
  clip,
  morphs,
  showSkeleton,
  wireframe,
  timeScale,
  stage,
  duo,
  sun,
}: {
  clip: ClipName
  morphs: Partial<Record<MorphName, number>>
  showSkeleton: boolean
  wireframe: boolean
  timeScale: number
  stage: boolean
  duo: boolean
  sun: number
}) {
  const controls = useRef<ControlsLike | null>(null)
  const shared = { morphs, showSkeleton, wireframe, timeScale }

  return (
    <>
      <Lights sun={sun} fill={0.72} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[3.2, 48]} />
        <meshStandardMaterial color="#c5d2df" roughness={0.92} />
      </mesh>
      {stage ? (
        <CharacterController {...shared} />
      ) : (
        <Character3D animation={clip} {...shared} />
      )}
      {duo ? (
        <Character3D
          model={GIRL_CHARACTER_URL}
          animation="Idle"
          position={[1.15, 0, 0]}
          scale={0.92}
          morphs={morphs}
        />
      ) : null}
      <OrbitControls
        ref={(value) => {
          controls.current = value as ControlsLike | null
        }}
        target={ORBIT_TARGET}
        enablePan={false}
        minDistance={0.7}
        maxDistance={7}
      />
      <ResetBridge controls={controls} />
    </>
  )
}

function ResetBridge({ controls }: { controls: { current: ControlsLike | null } }) {
  useStageReset(controls)
  return null
}

function useStageReset(controls: { current: ControlsLike | null }) {
  const assigned = useRef(controls)
  assigned.current = controls
  StageReset.current = () => {
    const orbit = assigned.current.current
    if (!orbit) return
    orbit.object.position.copy(HOME_POSITION)
    orbit.target.copy(HOME_TARGET)
    orbit.update()
  }
}

const StageReset = { current: () => {} }

class PreviewBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null }

  static getDerivedStateFromError(error: Error) {
    return { message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    if (this.state.message) {
      return <p className="load-error">The character file did not load. {this.state.message}</p>
    }
    return this.props.children
  }
}

export function CharacterPreview() {
  const [clip, setClip] = useState<ClipName>('Idle')
  const [expression, setExpression] = useState<ExpressionName | null>(null)
  const [blinkLeft, setBlinkLeft] = useState(0)
  const [blinkRight, setBlinkRight] = useState(0)
  const [timeScale, setTimeScale] = useState(1)
  const [sun, setSun] = useState(2.4)
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [wireframe, setWireframe] = useState(false)
  const [stage, setStage] = useState(false)
  const [duo, setDuo] = useState(false)

  const morphs: Partial<Record<MorphName, number>> = {
    Blink_Left: blinkLeft,
    Blink_Right: blinkRight,
  }
  for (const name of EXPRESSION_NAMES) morphs[name] = name === expression ? 1 : 0

  return (
    <div className="bench">
      <aside className="clipboard">
        <h1>Fisher boy</h1>
        <p className="lede">Turn the model around, play a clip, or walk him on the floor.</p>

        <fieldset>
          <legend>Clip</legend>
          <div className="clips">
            {CLIP_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={!stage && clip === name}
                disabled={stage}
                onClick={() => setClip(name)}
              >
                {name.replace('_', ' ')}
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          Playback speed
          <input
            type="range"
            min={0.25}
            max={1.75}
            step={0.05}
            value={timeScale}
            onChange={(event) => setTimeScale(Number(event.target.value))}
          />
        </label>

        <fieldset>
          <legend>Expression</legend>
          <div className="expressions">
            <button type="button" aria-pressed={expression === null} onClick={() => setExpression(null)}>
              Rest
            </button>
            {EXPRESSION_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={expression === name}
                onClick={() => setExpression(name)}
              >
                {name.replace('_', ' ')}
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          Blink left
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={blinkLeft}
            onChange={(event) => setBlinkLeft(Number(event.target.value))}
          />
        </label>
        <label>
          Blink right
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={blinkRight}
            onChange={(event) => setBlinkRight(Number(event.target.value))}
          />
        </label>

        <label>
          Sun
          <input
            type="range"
            min={0.4}
            max={4}
            step={0.1}
            value={sun}
            onChange={(event) => setSun(Number(event.target.value))}
          />
        </label>

        <label className="check">
          <input type="checkbox" checked={stage} onChange={(event) => setStage(event.target.checked)} />
          Walk the stage
        </label>
        <p className="lede">WASD or arrows. Shift runs. Space jumps.</p>
        <label className="check">
          <input
            type="checkbox"
            checked={showSkeleton}
            onChange={(event) => setShowSkeleton(event.target.checked)}
          />
          Skeleton
        </label>
        <label className="check">
          <input type="checkbox" checked={wireframe} onChange={(event) => setWireframe(event.target.checked)} />
          Wireframe
        </label>
        <label className="check">
          <input type="checkbox" checked={duo} onChange={(event) => setDuo(event.target.checked)} />
          Female character
        </label>
        <button type="button" className="text-button" onClick={() => StageReset.current()}>
          Reset camera
        </button>
        <p className="lede">Morphs: {MORPH_NAMES.join(', ')}</p>
      </aside>
      <div className="stage">
        <PreviewBoundary>
          <Canvas
            shadows
            camera={CAMERA}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <Suspense fallback={null}>
              <Stage
                clip={clip}
                morphs={morphs}
                showSkeleton={showSkeleton}
                wireframe={wireframe}
                timeScale={timeScale}
                stage={stage}
                duo={duo}
                sun={sun}
              />
            </Suspense>
          </Canvas>
        </PreviewBoundary>
      </div>
    </div>
  )
}
