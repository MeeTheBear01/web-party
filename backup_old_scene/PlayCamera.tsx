import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
export function PlayCamera() {
  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => {
    camera.position.set(0, 11, 7.2)
    camera.lookAt(0, 0, -0.3)
    camera.updateProjectionMatrix()
  }, [camera])
  return null
}