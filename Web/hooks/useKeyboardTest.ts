'use client'

import { useEffect, useRef } from 'react'
import type { GamepadBridgePacket } from '@/types/game'

export function useKeyboardTest(
  enabled: boolean,
  onPacket: (packet: GamepadBridgePacket) => void,
) {
  const keysRef = useRef<Set<string>>(new Set())
  const callbackRef = useRef(onPacket)
  callbackRef.current = onPacket

  useEffect(() => {
    if (!enabled) {
      keysRef.current.clear()
      return
    }

    const trackedCodes = new Set([
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'KeyR', 'KeyC', 'KeyX',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Comma', 'Period', 'Enter', 'ShiftRight', 'KeyP', 'Backspace',
    ])

    const buildPacket = (playerId: 0 | 1): GamepadBridgePacket => {
      const k = keysRef.current
      if (playerId === 0) {
        return {
          type: 'gamepadInput',
          playerId: 0,
          moveX: (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
          moveY: (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0),
          lookX: (k.has('KeyE') ? 0.75 : 0) - (k.has('KeyQ') ? 0.75 : 0),
          lookY: 0,
          cast: k.has('Space'),
          cancel: k.has('KeyX'),
          hook: k.has('Space'),
          toggleCamera: k.has('KeyC'),
          reel: k.has('KeyR') ? 1 : 0,
          tension: 0,
        }
      }
      return {
        type: 'gamepadInput',
        playerId: 1,
        moveX: (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0),
        moveY: (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0),
        lookX: (k.has('Period') ? 0.75 : 0) - (k.has('Comma') ? 0.75 : 0),
        lookY: 0,
        cast: k.has('Enter'),
        cancel: k.has('Backspace'),
        hook: k.has('Enter'),
        toggleCamera: k.has('KeyP'),
        reel: k.has('ShiftRight') ? 1 : 0,
        tension: 0,
      }
    }

    let rafId = 0
    const axisIntervalMs = 33
    let lastAxisSentMs = 0
    const wasActive: [boolean, boolean] = [false, false]
    const prevButtons: Array<{ cast: boolean; hook: boolean; cancel: boolean; toggleCamera: boolean }> = [
      { cast: false, hook: false, cancel: false, toggleCamera: false },
      { cast: false, hook: false, cancel: false, toggleCamera: false },
    ]

    const tick = (nowMs?: number) => {
      const now = nowMs ?? performance.now()
      const axisDue = now - lastAxisSentMs >= axisIntervalMs
      if (axisDue) lastAxisSentMs = now

      for (const playerId of [0, 1] as const) {
        const packet = buildPacket(playerId)
        const buttons = {
          cast: packet.cast,
          hook: packet.hook,
          cancel: packet.cancel,
          toggleCamera: packet.toggleCamera,
        }
        const prev = prevButtons[playerId]
        const buttonsChanged =
          buttons.cast !== prev.cast ||
          buttons.hook !== prev.hook ||
          buttons.cancel !== prev.cancel ||
          buttons.toggleCamera !== prev.toggleCamera
        const active =
          packet.moveX !== 0 ||
          packet.moveY !== 0 ||
          packet.lookX !== 0 ||
          packet.lookY !== 0 ||
          packet.reel !== 0 ||
          packet.tension !== 0 ||
          buttons.cast ||
          buttons.hook ||
          buttons.cancel ||
          buttons.toggleCamera
        const releaseEdge = !active && wasActive[playerId]
        if (!active && !wasActive[playerId] && !buttonsChanged) continue
        if (buttonsChanged || releaseEdge || axisDue || (active && !wasActive[playerId])) {
          callbackRef.current(packet)
          prevButtons[playerId] = buttons
          wasActive[playerId] = active
        }
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const isTextInput = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false
      return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target) || !trackedCodes.has(e.code)) return
      if (e.code === 'Space' || e.code.startsWith('Arrow')) {
        e.preventDefault()
      }
      keysRef.current.add(e.code)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (!trackedCodes.has(e.code)) return
      keysRef.current.delete(e.code)
    }

    const onBlur = () => {
      keysRef.current.clear()
      wasActive[0] = false
      wasActive[1] = false
      prevButtons[0] = { cast: false, hook: false, cancel: false, toggleCamera: false }
      prevButtons[1] = { cast: false, hook: false, cancel: false, toggleCamera: false }
      callbackRef.current(buildPacket(0))
      callbackRef.current(buildPacket(1))
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [enabled])
}
