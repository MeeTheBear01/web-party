export type PlayerSlot = 0 | 1

export type ConnectionPhase =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error'

export type GamepadSlotState = {
  playerId: PlayerSlot
  connected: boolean
  padIndex: number | null
  padId: string | null
  leftStick: { x: number; y: number }
  rightStick: { x: number; y: number }
  /** Standard buttons: A, B, X, Y, LT, RT */
  buttons: {
    cast: boolean
    cancel: boolean
    hook: boolean
    toggleCamera: boolean
    reel: number
    tension: number
  }
}

export type GamepadBridgePacket = {
  type: 'gamepadInput'
  playerId: PlayerSlot
  moveX: number
  moveY: number
  lookX: number
  lookY: number
  cast: boolean
  cancel: boolean
  hook: boolean
  toggleCamera: boolean
  reel: number
  tension: number
}
