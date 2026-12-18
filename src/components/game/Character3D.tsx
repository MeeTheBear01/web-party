import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import {
  CLIP_CATALOG,
  CharacterAnimationDriver,
  type ClipName,
  type MorphName,
} from './CharacterAnimations'
import { FishingRodProp } from './FishingRodProp'

export type CharacterApi = {
  play: (name: ClipName, fade?: number) => void
  setMorph: (name: string, value: number) => void
}

export type Character3DProps = {
  model?: string
  animation?: ClipName
  position?: [number, number, number]
  scale?: number
  rotation?: [number, number, number]
  morphs?: Partial<Record<MorphName | string, number>>
  showSkeleton?: boolean
  wireframe?: boolean
  timeScale?: number
  fadeDuration?: number
  paused?: boolean
  onClipFinished?: (name: ClipName) => void
  onReady?: (api: CharacterApi) => void
}

const DEFAULT_MODEL = '/models/character/character.glb?v=3'

/** Tripo baked several views into one mesh. Keep only the leftmost figure along that row. */
function keepLargestFigure(root: THREE.Object3D) {
  let hasSkinned = false
  root.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) hasSkinned = true
  })
  if (hasSkinned) return

  root.updateWorldMatrix(true, true)
  const bounds = new THREE.Box3().setFromObject(root)
  const size = bounds.getSize(new THREE.Vector3())
  const axis: 'x' | 'y' | 'z' =
    size.x >= size.y && size.x >= size.z ? 'x' : size.z >= size.y ? 'z' : 'y'
  if (axis === 'y') return
  const ordered = [size.x, size.y, size.z].sort((a, b) => b - a)
  if ((ordered[0] ?? 0) < (ordered[1] ?? 1) * 1.35) return

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry.index) return
    const geometry = obj.geometry
    const position = geometry.getAttribute('position')
    const index = geometry.index
    if (!index) return
    const src = index.array
    const triCount = src.length / 3
    const centers = new Float32Array(triCount)
    let min = Infinity
    let max = -Infinity
    const read =
      axis === 'x' ? (i: number) => position.getX(i) : (i: number) => position.getZ(i)
    for (let tri = 0; tri < triCount; tri++) {
      const a = src[tri * 3] ?? 0
      const b = src[tri * 3 + 1] ?? 0
      const c = src[tri * 3 + 2] ?? 0
      const value = (read(a) + read(b) + read(c)) / 3
      centers[tri] = value
      if (value < min) min = value
      if (value > max) max = value
    }
    const step = Math.max(0.04, (max - min) / 48)
    const binCount = Math.max(1, Math.ceil((max - min) / step))
    const hist = new Uint32Array(binCount)
    for (let tri = 0; tri < triCount; tri++) {
      const bin = Math.min(binCount - 1, Math.max(0, Math.floor((centers[tri]! - min) / step)))
      hist[bin] = (hist[bin] ?? 0) + 1
    }
    let peak = 0
    for (const count of hist) if (count > peak) peak = count
    const threshold = peak * 0.18
    const clusters: { start: number; end: number }[] = []
    let cursor = 0
    while (cursor < binCount) {
      while (cursor < binCount && (hist[cursor] ?? 0) < threshold) cursor++
      if (cursor >= binCount) break
      const start = cursor
      while (cursor < binCount && (hist[cursor] ?? 0) >= threshold) cursor++
      clusters.push({ start, end: cursor })
    }
    if (clusters.length === 0) return
    const first = clusters[0]
    if (!first) return
    // Keep everything to the left of the gap before the next figure, including thin parts like the cap brim.
    const high =
      clusters.length > 1 && clusters[1]
        ? min + ((first.end + clusters[1].start) / 2) * step
        : Infinity
    const kept: number[] = []
    for (let tri = 0; tri < triCount; tri++) {
      const a = src[tri * 3] ?? 0
      const b = src[tri * 3 + 1] ?? 0
      const c = src[tri * 3 + 2] ?? 0
      const values = [read(a), read(b), read(c)]
      const inside = values.filter((value) => value <= high).length
      if (inside < 2) continue
      kept.push(a, b, c)
    }
    if (kept.length > 0 && kept.length < src.length) {
      geometry.setIndex(kept)
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
    }
  })
}

function placeOnGround(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true)
  let box = new THREE.Box3().setFromObject(root)
  let size = box.getSize(new THREE.Vector3())
  if (size.z > size.y * 1.35 && size.z >= size.x && size.y < size.z * 0.45) {
    root.rotation.x = -Math.PI / 2
    root.updateWorldMatrix(true, true)
    box = new THREE.Box3().setFromObject(root)
    size = box.getSize(new THREE.Vector3())
  }
  if (size.y > 0.01 && size.y < 1.1) {
    root.scale.multiplyScalar(1.55 / size.y)
    root.updateWorldMatrix(true, true)
    box = new THREE.Box3().setFromObject(root)
  }
  const mid = box.getCenter(new THREE.Vector3())
  root.position.x -= mid.x
  root.position.y -= box.min.y
  root.position.z -= mid.z
}

function applyMorphs(root: THREE.Object3D, morphs: Partial<Record<string, number>>) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.morphTargetDictionary || !obj.morphTargetInfluences) return
    for (const [name, value] of Object.entries(morphs)) {
      const index = obj.morphTargetDictionary[name]
      if (index !== undefined && value !== undefined) obj.morphTargetInfluences[index] = value
    }
  })
}

function setWireframe(root: THREE.Object3D, enabled: boolean) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const material of materials) {
      if (material && 'wireframe' in material) material.wireframe = enabled
    }
  })
}

export function Character3D({
  model = DEFAULT_MODEL,
  animation = 'Idle',
  position = [0, 0, 0],
  scale = 1,
  rotation = [0, 0, 0],
  morphs,
  showSkeleton = false,
  wireframe = false,
  timeScale = 1,
  fadeDuration,
  paused = false,
  onClipFinished,
  onReady,
}: Character3DProps) {
  const gltf = useGLTF(model)
  const [hostGroup, setHostGroup] = useState<THREE.Group | null>(null)
  const rodSyncRef = useRef<((elapsed: number, delta: number) => void) | null>(null)
  const morphRef = useRef(morphs)
  morphRef.current = morphs
  const finishedRef = useRef(onClipFinished)
  finishedRef.current = onClipFinished

  const instance = useMemo(() => {
    const root = cloneSkeleton(gltf.scene)
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const heavy = (obj.geometry.getAttribute('position')?.count ?? 0) > 150_000
      obj.castShadow = !heavy
      obj.receiveShadow = !heavy
      obj.material = Array.isArray(obj.material) ? obj.material.map((item) => item.clone()) : obj.material.clone()
    })
    keepLargestFigure(root)
    placeOnGround(root)
    return root
  }, [gltf.scene])

  const driver = useMemo(
    () => new CharacterAnimationDriver(instance, gltf.animations),
    [instance, gltf.animations],
  )

  const helper = useMemo(() => {
    let skinned = false
    instance.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) skinned = true
    })
    if (!skinned) return null
    const skeleton = new THREE.SkeletonHelper(instance)
    skeleton.visible = false
    return skeleton
  }, [instance])

  const rightHand = useMemo(() => instance.getObjectByName('RightHand') ?? null, [instance])

  const apiRef: MutableRefObject<CharacterApi | null> = useRef(null)
  if (!apiRef.current) {
    apiRef.current = {
      play: (name, fade) => {
        driver.play(name, fade ?? fadeDuration ?? CLIP_CATALOG[name].fade)
      },
      setMorph: (name, value) => applyMorphs(instance, { [name]: value }),
    }
  }

  useEffect(() => {
    onReady?.(apiRef.current as CharacterApi)
  }, [onReady])

  useEffect(() => {
    driver.play(animation, fadeDuration ?? CLIP_CATALOG[animation].fade)
  }, [animation, driver, fadeDuration])

  useEffect(() => {
    driver.mixer.timeScale = timeScale
  }, [driver, timeScale])

  useEffect(() => {
    if (helper) helper.visible = showSkeleton
  }, [helper, showSkeleton])

  useEffect(() => {
    setWireframe(instance, wireframe)
  }, [instance, wireframe])

  useEffect(() => {
    if (morphs) applyMorphs(instance, morphs)
  }, [instance, morphs])

  useEffect(() => {
    const onFinished = (event: { action: THREE.AnimationAction }) => {
      if (event.action !== driver.current) return
      const name = driver.currentName
      if (name && !CLIP_CATALOG[name].loop) finishedRef.current?.(name)
    }
    driver.mixer.addEventListener('finished', onFinished)
    return () => driver.mixer.removeEventListener('finished', onFinished)
  }, [driver])

  useEffect(() => {
    return () => {
      driver.dispose()
      helper?.dispose()
      instance.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
        materials.forEach((material) => material.dispose())
      })
    }
  }, [driver, helper, instance])

  useFrame(({ clock }, delta) => {
    if (!paused) driver.update(delta)
    const liveMorphs = morphRef.current
    if (liveMorphs) applyMorphs(instance, liveMorphs)
    rodSyncRef.current?.(clock.elapsedTime, delta)
  })

  return (
    <group ref={setHostGroup} position={position} scale={scale} rotation={rotation}>
      <primitive object={instance} />
      {helper ? <primitive object={helper} /> : null}
      <FishingRodProp
        rightHand={rightHand}
        hostGroup={hostGroup}
        animation={animation}
        onSyncRef={rodSyncRef}
      />
    </group>
  )
}

useGLTF.preload(DEFAULT_MODEL)
