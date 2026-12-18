import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import * as THREE from 'three'

/** Hub view after play mode or when OrbitControls last moved the camera. */
export function HubCamera() {
  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return
    camera.position.set(0, 3.2, 8.5)
    camera.fov = 48
    camera.near = 0.1
    camera.far = 40
    camera.lookAt(0, 1.2, 0)
    camera.updateProjectionMatrix()
  }, [camera])
  return null
}