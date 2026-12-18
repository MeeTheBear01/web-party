import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Character3D, type Character3DProps } from './Character3D'
import { type ClipName } from './CharacterAnimations'

export type CharacterControllerProps = Omit<Character3DProps, 'animation' | 'position' | 'rotation'> & {
  enabled?: boolean
  walkSpeed?: number
  runSpeed?: number
}

const GRAVITY = 14
const JUMP_SPEED = 4.6

/**
 * Keyboard locomotion kept apart from the skinned mesh.
 * WASD and the arrow keys move the character. Shift runs. Space jumps.
 * The ground is y = 0 until a world collision system is connected.
 */
export function CharacterController({
  enabled = true,
  walkSpeed = 1.15,
  runSpeed = 2.45,
  ...character
}: CharacterControllerProps) {
  const group = useRef<THREE.Group>(null)
  const keys = useRef(new Set<string>())
  const yaw = useRef(0)
  const velocityY = useRef(0)
  const grounded = useRef(true)
  const clipRef = useRef<ClipName>('Idle')
  const [clip, setClip] = useState<ClipName>('Idle')

  useEffect(() => {
    if (!enabled) return
    const down = (event: KeyboardEvent) => {
      keys.current.add(event.code)
      if (event.code === 'Space') event.preventDefault()
    }
    const up = (event: KeyboardEvent) => {
      keys.current.delete(event.code)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      keys.current.clear()
    }
  }, [enabled])

  useFrame((_, delta) => {
    const root = group.current
    if (!root || !enabled) return
    const pressed = keys.current
    let x = 0
    let z = 0
    if (pressed.has('KeyW') || pressed.has('ArrowUp')) z -= 1
    if (pressed.has('KeyS') || pressed.has('ArrowDown')) z += 1
    if (pressed.has('KeyA') || pressed.has('ArrowLeft')) x -= 1
    if (pressed.has('KeyD') || pressed.has('ArrowRight')) x += 1
    const length = Math.hypot(x, z)
    const running = pressed.has('ShiftLeft') || pressed.has('ShiftRight')
    const speed = running ? runSpeed : walkSpeed
    if (length > 0) {
      x /= length
      z /= length
      root.position.x += x * speed * delta
      root.position.z += z * speed * delta
      const targetYaw = Math.atan2(x, z)
      const turn = Math.atan2(Math.sin(targetYaw - yaw.current), Math.cos(targetYaw - yaw.current))
      yaw.current += turn * Math.min(1, delta * 10)
      root.rotation.y = yaw.current
    }

    if (pressed.has('Space') && grounded.current) {
      velocityY.current = JUMP_SPEED
      grounded.current = false
    }
    velocityY.current -= GRAVITY * delta
    root.position.y += velocityY.current * delta
    if (root.position.y <= 0) {
      root.position.y = 0
      velocityY.current = 0
      grounded.current = true
    }

    let next: ClipName = 'Idle'
    if (!grounded.current) next = 'Jump'
    else if (length > 0) next = running ? 'Run' : 'Walk'
    if (next !== clipRef.current) {
      clipRef.current = next
      setClip(next)
    }
  })

  return (
    <group ref={group}>
      <Character3D
        {...character}
        animation={clip}
        onClipFinished={(name) => {
          character.onClipFinished?.(name)
          if (name === 'Jump' && grounded.current && clipRef.current === 'Jump') {
            clipRef.current = 'Idle'
            setClip('Idle')
          }
        }}
      />
    </group>
  )
}
