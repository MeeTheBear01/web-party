import { useEffect, useRef } from 'react'
import { PlayerId } from '../core/player'
import {
  ActionEdges,
  assignPlayers,
  pollPads,
  type FrameInput,
} from '../core/input/gamepad'
import { joyConImu } from '../core/input/joyconImu'
import { emptyStick, type StickIntent } from '../core/input/stick'

const keys = new Set<string>()

type TouchTrack = {
  originX: number
  originY: number
  lastX: number
  lastY: number
  player: PlayerId
  dragged: boolean
}

export class InputSampler {
  private aEdges = new ActionEdges()
  private bEdges = new ActionEdges()
  private touches = new Map<number, TouchTrack>()
  private width = typeof window !== 'undefined' ? window.innerWidth : 1280
  private touchGrab = new Set<PlayerId>()
  private touchMove = new Map<PlayerId, StickIntent>()
  /** Persistent stick from the on-screen D-pad (held until released). */
  private virtualStick = new Map<PlayerId, StickIntent>()
  private wasSpace = false
  private wasEnter = false
  private wasBLeft = false
  private wasBRight = false
  private listenersAttached = false

  private onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code)
    if (e.code === 'KeyR' && !e.repeat) {
      joyConImu.recenter()
    }
  }
  private onKeyUp = (e: KeyboardEvent) => keys.delete(e.code)
  private onResize = () => {
    this.width = window.innerWidth
  }
  private onTouchStart = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      const player = t.clientX < this.width / 2 ? PlayerId.LEFT : PlayerId.RIGHT
      this.touches.set(t.identifier, {
        originX: t.clientX,
        originY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        player,
        dragged: false,
      })
    }
  }
  private onTouchMove = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      const tr = this.touches.get(t.identifier)
      if (!tr) continue
      const fromOrigin = Math.hypot(t.clientX - tr.originX, t.clientY - tr.originY)
      const dragged = tr.dragged || fromOrigin >= 12
      if (dragged) {
        const scale = this.width * 0.25
        const dx = t.clientX - tr.lastX
        const dy = t.clientY - tr.lastY
        this.touchMove.set(tr.player, {
          x: Math.max(-1, Math.min(1, dx / scale)),
          y: Math.max(-1, Math.min(1, dy / scale)),
        })
      }
      this.touches.set(t.identifier, {
        ...tr,
        lastX: t.clientX,
        lastY: t.clientY,
        dragged,
      })
    }
  }
  private onTouchEnd = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      const tr = this.touches.get(t.identifier)
      this.touches.delete(t.identifier)
      if (tr && !tr.dragged) this.touchGrab.add(tr.player)
    }
  }

  /** On-screen D-pad: set a held direction, or `null` on release. */
  setVirtualStick(player: PlayerId, stick: StickIntent | null) {
    if (stick) this.virtualStick.set(player, stick)
    else this.virtualStick.delete(player)
  }

  /** On-screen action button: queue one A press for the next sample. */
  tapVirtualA(player: PlayerId) {
    this.touchGrab.add(player)
  }

  attach() {
    if (this.listenersAttached) return
    this.listenersAttached = true
    this.width = window.innerWidth
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('touchstart', this.onTouchStart, { passive: true })
    window.addEventListener('touchmove', this.onTouchMove, { passive: true })
    window.addEventListener('touchend', this.onTouchEnd)
  }

  detach() {
    if (!this.listenersAttached) return
    this.listenersAttached = false
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('touchstart', this.onTouchStart)
    window.removeEventListener('touchmove', this.onTouchMove)
    window.removeEventListener('touchend', this.onTouchEnd)
  }

  sample(now = performance.now(), includeGyroFlick = true): FrameInput {
    const pads = pollPads()
    const assigned = assignPlayers(pads)
    const byIndex = new Map(pads.map((p) => [p.index, p]))
    const move = new Map<PlayerId, StickIntent>()
    const aDown = new Map<PlayerId, boolean>()
    const bDown = new Map<PlayerId, boolean>()
    const gyroFlicks = includeGyroFlick ? joyConImu.pollActionFlick(now) : null

    for (const [player, index] of assigned) {
      const pad = byIndex.get(index)
      if (!pad) continue
      move.set(player, pad.stick)
      aDown.set(player, pad.aDown)
      bDown.set(player, pad.bDown)
    }

    for (const player of [PlayerId.LEFT, PlayerId.RIGHT]) {
      const hid = joyConImu.pollController(player)
      if (hid) {
        if (hid.aDown) aDown.set(player, true)
        if (hid.bDown) bDown.set(player, true)
        const curStick = move.get(player)
        const curMoved = curStick && Math.hypot(curStick.x, curStick.y) > 0.05
        if (!curMoved && Math.hypot(hid.stick.x, hid.stick.y) > 0.05) {
          move.set(player, hid.stick)
        }
      }

      if (gyroFlicks?.has(player)) aDown.set(player, true)

      const padStick = move.get(player)
      const padMoved = padStick && Math.hypot(padStick.x, padStick.y) > 0.05
      if (!padMoved) {
        const tilt = joyConImu.pollTilt(player, now)
        if (tilt && (tilt.x !== 0 || tilt.y !== 0)) {
          move.set(player, tilt)
        }
      }

      const tm = this.touchMove.get(player)
      if (tm && !move.has(player)) move.set(player, tm)
      const vs = this.virtualStick.get(player)
      const cur = move.get(player)
      if (vs && (!cur || Math.hypot(cur.x, cur.y) <= 0.05)) move.set(player, vs)
      if (this.touchGrab.has(player)) aDown.set(player, true)

      if (!assigned.has(player) && !hid) {
        const stick = emptyStick()
        if (player === PlayerId.LEFT) {
          if (keys.has('KeyA') || keys.has('ArrowLeft')) stick.x -= 1
          if (keys.has('KeyD') || keys.has('ArrowRight')) stick.x += 1
          if (keys.has('KeyW') || keys.has('ArrowUp')) stick.y -= 1
          if (keys.has('KeyS') || keys.has('ArrowDown')) stick.y += 1
        } else {
          if (keys.has('KeyJ')) stick.x -= 1
          if (keys.has('KeyL')) stick.x += 1
          if (keys.has('KeyI')) stick.y -= 1
          if (keys.has('KeyK')) stick.y += 1
        }
        if (stick.x !== 0 || stick.y !== 0) {
          move.set(player, {
            x: stick.x > 0 ? 1 : stick.x < 0 ? -1 : 0,
            y: stick.y > 0 ? 1 : stick.y < 0 ? -1 : 0,
          })
        }
      }
    }

    const space = keys.has('Space')
    const enter = keys.has('Enter')
    if (space && !this.wasSpace) aDown.set(PlayerId.LEFT, true)
    if (enter && !this.wasEnter) aDown.set(PlayerId.RIGHT, true)
    this.wasSpace = space
    this.wasEnter = enter

    const bLeft = keys.has('KeyE') || keys.has('ShiftLeft') || keys.has('Backspace')
    const bRight = keys.has('KeyO') || keys.has('ShiftRight') || keys.has('Backspace')
    if (bLeft && !this.wasBLeft) bDown.set(PlayerId.LEFT, true)
    if (bRight && !this.wasBRight) bDown.set(PlayerId.RIGHT, true)
    this.wasBLeft = bLeft
    this.wasBRight = bRight

    this.touchGrab.clear()
    this.touchMove.clear()

    return {
      move,
      aEdges: this.aEdges.edges(aDown),
      bEdges: this.bEdges.edges(bDown),
    }
  }
}

export function useInputFrame(enabled: boolean, onFrame: (frame: FrameInput) => void) {
  const samplerRef = useRef<InputSampler | null>(null)
  if (!samplerRef.current) samplerRef.current = new InputSampler()

  useEffect(() => {
    const sampler = samplerRef.current!
    sampler.attach()
    return () => sampler.detach()
  }, [])

  useEffect(() => {
    if (!enabled) return
    const sampler = samplerRef.current!
    let raf = 0
    const loop = () => {
      onFrame(sampler.sample(performance.now(), false))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [enabled, onFrame])

  return samplerRef.current
}
