import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CLIP_CATALOG, CharacterAnimationDriver } from './CharacterAnimations'

describe('CharacterAnimationDriver', () => {
  it('crossfades a one-shot onto a looping clip', () => {
    const root = new THREE.Group()
    const bone = new THREE.Bone()
    bone.name = 'Hips'
    root.add(bone)
    const idle = new THREE.AnimationClip('Idle', 1, [
      new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    ])
    const jump = new THREE.AnimationClip('Jump', 0.4, [
      new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 0.4], [0, 0, 0, 1, 0.2, 0, 0, 1]),
    ])
    const driver = new CharacterAnimationDriver(root, [idle, jump])
    expect(driver.play('Idle', 0)).toBe(true)
    driver.update(0.1)
    expect(driver.play('Jump', 0.1)).toBe(true)
    driver.update(0.05)
    expect(driver.actions.get('Jump')?.isRunning()).toBe(true)
    expect(CLIP_CATALOG.Jump.loop).toBe(false)
    expect(CLIP_CATALOG.Walk.loop).toBe(true)
    driver.dispose()
  })
})
