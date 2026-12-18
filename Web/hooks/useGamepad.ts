'use client'

import { useEffect, useRef, useState } from 'react'
import { GamepadManager } from '@/lib/game/gamepad-manager'
import type { GamepadBridgePacket, GamepadSlotState } from '@/types/game'

const INITIAL_SLOTS: [GamepadSlotState, GamepadSlotState] = [
  {
    playerId: 0,
    connected: false,
    padIndex: null,
    padId: null,
    leftStick: { x: 0, y: 0 },
    rightStick: { x: 0, y: 0 },
    buttons: { cast: false, cancel: false, hook: false, toggleCamera: false, reel: 0, tension: 0 },
  },
  {
    playerId: 1,
    connected: false,
    padIndex: null,
    padId: null,
    leftStick: { x: 0, y: 0 },
    rightStick: { x: 0, y: 0 },
    buttons: { cast: false, cancel: false, hook: false, toggleCamera: false, reel: 0, tension: 0 },
  },
]

export function useGamepad(onPacket?: (packet: GamepadBridgePacket) => void) {
  const [slots, setSlots] = useState<[GamepadSlotState, GamepadSlotState]>(INITIAL_SLOTS)
  const onPacketRef = useRef(onPacket)
  onPacketRef.current = onPacket

  useEffect(() => {
    const manager = new GamepadManager()
    const unsubState = manager.subscribe((next) => setSlots(next))
    const unsubPacket = manager.onPacket((pkt) => onPacketRef.current?.(pkt))
    manager.start()
    return () => {
      unsubState()
      unsubPacket()
      manager.stop()
    }
  }, [])

  return slots
}
