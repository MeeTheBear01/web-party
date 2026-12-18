import { useLayoutEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'

let gradient: THREE.CanvasTexture | null = null

/** Soft-stepped 5-band stylized ramp: crisp Nintendo-toy form without harsh flat banding. */
export function toyGradientMap() {
  if (gradient) return gradient
  const c = document.createElement('canvas')
  c.width = 16
  c.height = 1
  const g = c.getContext('2d')
  if (!g) return null
  const grad = g.createLinearGradient(0, 0, 16, 0)
  grad.addColorStop(0.0, '#666b7a')
  grad.addColorStop(0.28, '#8d92a0')
  grad.addColorStop(0.55, '#c7cad4')
  grad.addColorStop(0.78, '#eceef2')
  grad.addColorStop(1.0, '#ffffff')
  g.fillStyle = grad
  g.fillRect(0, 0, 16, 1)
  const tex = new THREE.CanvasTexture(c)
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.colorSpace = THREE.NoColorSpace
  gradient = tex
  return tex
}

/**
 * Swap MeshStandardMaterial on non-metallic/non-glossy meshes to a cached MeshToonMaterial twin
 * in `useLayoutEffect` (runs only on mount / structural watch changes, never per-frame).
 */
export function useToyMaterials(root: RefObject<THREE.Object3D | null>, watch?: unknown, enabled = true) {
  const grad = useMemo(() => toyGradientMap(), [])
  useLayoutEffect(() => {
    if (!enabled) return
    const node = root.current
    if (!node || !grad) return
    node.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const src = mesh.material
      if (Array.isArray(src)) return
      if (!(src instanceof THREE.MeshStandardMaterial)) return
      if (src.metalness >= 0.25 || src.roughness <= 0.25) return
      let toy = src.userData.toy as THREE.MeshToonMaterial | undefined
      if (!toy) {
        toy = new THREE.MeshToonMaterial({ gradientMap: grad })
        src.userData.toy = toy
      }
      toy.color.copy(src.color)
      toy.emissive.copy(src.emissive)
      toy.emissiveIntensity = src.emissiveIntensity
      toy.transparent = src.transparent
      toy.opacity = src.opacity
      toy.map = src.map
      mesh.material = toy
    })
  }, [root, grad, watch, enabled])
}
