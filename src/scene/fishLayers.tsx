import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { PlayerId } from '../core/player'

/** Layer 0 — environment / dividers (both viewports). */
export const FISH_LAYER_SHARED = 0
export const FISH_LAYER_LEFT = 1
export const FISH_LAYER_RIGHT = 2

export function fishPlayerLayer(id: PlayerId) {
  return id === PlayerId.LEFT ? FISH_LAYER_LEFT : FISH_LAYER_RIGHT
}

/** Applies a render layer to this group and all descendants when structure changes. */
export function FishPlayerLayer({
  layer,
  structureKey,
  children,
}: {
  layer: number
  structureKey?: unknown
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    root.traverse((obj) => {
      obj.layers.set(layer)
    })
  }, [layer, structureKey])
  return <group ref={ref}>{children}</group>
}

/** Scene lights default to layer 0; player boats/kids live on 1/2. */
export function FishLightLayers() {
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    const touched: THREE.Light[] = []
    scene.traverse((obj) => {
      if ((obj as THREE.Light).isLight) {
        const light = obj as THREE.Light
        light.layers.enable(FISH_LAYER_LEFT)
        light.layers.enable(FISH_LAYER_RIGHT)
        touched.push(light)
      }
    })
    return () => {
      for (const light of touched) {
        light.layers.disable(FISH_LAYER_LEFT)
        light.layers.disable(FISH_LAYER_RIGHT)
      }
    }
  }, [scene])
  return null
}
