import * as THREE from 'three'

export const CLIP_NAMES = [
  'Idle',
  'Walk',
  'Run',
  'Jump',
  'Wave',
  'Celebrate',
  'Look_Around',
  'Turn_Left',
  'Turn_Right',
  'Fish_Aim',
  'Fish_Cast',
  'Fish_Idle',
  'Fish_Bite',
  'Fish_Reel',
  'Fish_Catch',
] as const

export type ClipName = (typeof CLIP_NAMES)[number]

export type ClipMeta = {
  loop: boolean
  fade: number
}

export const CLIP_CATALOG: Record<ClipName, ClipMeta> = {
  Idle: { loop: true, fade: 0.28 },
  Walk: { loop: true, fade: 0.22 },
  Run: { loop: true, fade: 0.16 },
  Jump: { loop: false, fade: 0.1 },
  Wave: { loop: false, fade: 0.18 },
  Celebrate: { loop: true, fade: 0.16 },
  Look_Around: { loop: false, fade: 0.2 },
  Turn_Left: { loop: false, fade: 0.16 },
  Turn_Right: { loop: false, fade: 0.16 },
  Fish_Aim: { loop: true, fade: 0.2 },
  Fish_Cast: { loop: false, fade: 0.1 },
  Fish_Idle: { loop: true, fade: 0.22 },
  Fish_Bite: { loop: true, fade: 0.12 },
  Fish_Reel: { loop: true, fade: 0.12 },
  Fish_Catch: { loop: false, fade: 0.14 },
}

export const MORPH_NAMES = [
  'Blink_Left',
  'Blink_Right',
  'Happy',
  'Sad',
  'Angry',
  'Surprised',
  'Mouth_Open',
  'Smile',
] as const

export type MorphName = (typeof MORPH_NAMES)[number]

export const EXPRESSION_NAMES = ['Happy', 'Sad', 'Angry', 'Surprised', 'Mouth_Open', 'Smile'] as const

export type ExpressionName = (typeof EXPRESSION_NAMES)[number]

export function isClipName(value: string): value is ClipName {
  return (CLIP_NAMES as readonly string[]).includes(value)
}

/**
 * Crossfades AnimationMixer actions on the deform skeleton.
 * One-shot clips play once and clamp; locomotion clips loop.
 */
export class CharacterAnimationDriver {
  readonly mixer: THREE.AnimationMixer
  readonly actions = new Map<string, THREE.AnimationAction>()
  current: THREE.AnimationAction | null = null
  currentName: ClipName | null = null

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root)
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip)
      action.enabled = true
      const meta = isClipName(clip.name) ? CLIP_CATALOG[clip.name] : null
      const loop = meta ? meta.loop : true
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      action.clampWhenFinished = !loop
      this.actions.set(clip.name, action)
    }
  }

  play(name: ClipName, fade = CLIP_CATALOG[name].fade): boolean {
    const next = this.actions.get(name)
    if (!next) return false
    const meta = CLIP_CATALOG[name]
    next.setLoop(meta.loop ? THREE.LoopRepeat : THREE.LoopOnce, meta.loop ? Infinity : 1)
    next.clampWhenFinished = !meta.loop
    next.enabled = true
    const prev = this.current
    if (prev && prev !== next) {
      next.reset()
      next.fadeIn(fade).play()
      prev.fadeOut(fade)
    } else {
      next.reset()
      next.fadeIn(fade).play()
    }
    this.current = next
    this.currentName = name
    return true
  }

  update(delta: number) {
    this.mixer.update(delta)
  }

  dispose() {
    this.mixer.stopAllAction()
    this.current = null
    this.currentName = null
  }
}
