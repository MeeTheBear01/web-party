import type { GamepadBridgePacket, GamepadSlotState, PlayerSlot } from '@/types/game'

const DEADZONE = 0.16

function applyDeadzone(v: number): number {
  if (Math.abs(v) < DEADZONE) return 0
  const sign = v < 0 ? -1 : 1
  return sign * Math.min(1, (Math.abs(v) - DEADZONE) / (1 - DEADZONE))
}

function emptySlot(playerId: PlayerSlot): GamepadSlotState {
  return {
    playerId,
    connected: false,
    padIndex: null,
    padId: null,
    leftStick: { x: 0, y: 0 },
    rightStick: { x: 0, y: 0 },
    buttons: {
      cast: false,
      cancel: false,
      hook: false,
      toggleCamera: false,
      reel: 0,
      tension: 0,
    },
  }
}

/**
 * Stable 2-player Gamepad Manager using the browser Gamepad API.
 * Preserves physical device identity across reconnects and clears input on window blur.
 */
export class GamepadManager {
  private assignments = new Map<PlayerSlot, { index: number; id: string }>([[0, { index: -1, id: '' }]])
  private focused = true
  private started = false
  private rafId: number | null = null
  private listeners = new Set<(slots: [GamepadSlotState, GamepadSlotState]) => void>()
  private packetListeners = new Set<(packet: GamepadBridgePacket) => void>()
  private lastAxisEmitMs = 0
  private wasActive: Record<PlayerSlot, boolean> = { 0: false, 1: false }
  private prevButtons: Record<PlayerSlot, { cast: boolean; cancel: boolean; hook: boolean; toggleCamera: boolean }> = {
    0: { cast: false, cancel: false, hook: false, toggleCamera: false },
    1: { cast: false, cancel: false, hook: false, toggleCamera: false },
  }

  constructor() {
    this.assignments.clear()
  }

  start() {
    if (this.started || typeof window === 'undefined') return
    this.started = true
    this.focused = document.hasFocus()
    window.addEventListener('gamepadconnected', this.onConnected)
    window.addEventListener('gamepaddisconnected', this.onDisconnected)
    window.addEventListener('blur', this.onBlur)
    window.addEventListener('focus', this.onFocus)
    this.syncConnectedPads()
    this.loop()
  }

  stop() {
    if (!this.started || typeof window === 'undefined') return
    this.started = false
    window.removeEventListener('gamepadconnected', this.onConnected)
    window.removeEventListener('gamepaddisconnected', this.onDisconnected)
    window.removeEventListener('blur', this.onBlur)
    window.removeEventListener('focus', this.onFocus)
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  subscribe(cb: (slots: [GamepadSlotState, GamepadSlotState]) => void): () => void {
    this.subscribeState(cb)
    return () => this.listeners.delete(cb)
  }

  private subscribeState(cb: (slots: [GamepadSlotState, GamepadSlotState]) => void) {
    this.listeners.add(cb)
  }

  onPacket(cb: (packet: GamepadBridgePacket) => void): () => void {
    this.packetListeners.add(cb)
    return () => this.packetListeners.delete(cb)
  }

  private onConnected = (e: GamepadEvent) => {
    this.assignPad(e.gamepad)
  }

  private onDisconnected = (e: GamepadEvent) => {
    for (const [slot, info] of this.assignments) {
      if (info.index === e.gamepad.index) {
        this.assignments.delete(slot)
        this.emitZeroPacket(slot)
      }
    }
    this.syncConnectedPads()
  }

  private onBlur = () => {
    this.focused = false
    this.emitZeroPacket(0)
    this.emitZeroPacket(1)
  }

  private onFocus = () => {
    this.focused = true
    this.syncConnectedPads()
  }

  private assignPad(pad: Gamepad) {
    // Re-attach to previous slot if same device id was assigned
    for (const [slot, info] of this.assignments) {
      if (info.index === pad.index || info.id === pad.id) {
        this.assignments.set(slot, { index: pad.index, id: pad.id })
        return
      }
    }
    if (!this.assignments.has(0)) {
      this.assignments.set(0, { index: pad.index, id: pad.id })
    } else if (!this.assignments.has(1)) {
      this.assignments.set(1, { index: pad.index, id: pad.id })
    }
  }

  private syncConnectedPads() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return
    const pads = Array.from(navigator.getGamepads()).filter((p): p is Gamepad => Boolean(p && p.connected))
    for (const pad of pads) {
      this.assignPad(pad)
    }
  }

  private emitZeroPacket(playerId: PlayerSlot) {
    const packet: GamepadBridgePacket = {
      type: 'gamepadInput',
      playerId,
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
      cast: false,
      cancel: false,
      hook: false,
      toggleCamera: false,
      reel: 0,
      tension: 0,
    }
    for (const cb of this.packetListeners) cb(packet)
    this.wasActive[playerId] = false
    this.prevButtons[playerId] = { cast: false, cancel: false, hook: false, toggleCamera: false }
  }

  private loop = () => {
    if (!this.started) return
    const pads =
      typeof navigator !== 'undefined' && navigator.getGamepads
        ? Array.from(navigator.getGamepads())
        : []

    const slots: [GamepadSlotState, GamepadSlotState] = [emptySlot(0), emptySlot(1)]
    const now = performance.now()
    const axisDue = now - this.lastAxisEmitMs >= 33
    if (axisDue) this.lastAxisEmitMs = now

    for (const playerId of [0, 1] as const) {
      const assigned = this.assignments.get(playerId)
      const pad = assigned ? pads[assigned.index] : undefined
      if (!pad || !pad.connected) {
        if (assigned) {
          this.assignments.delete(playerId)
          this.emitZeroPacket(playerId)
        }
        continue
      }

      const moveX = this.focused ? applyDeadzone(pad.axes[0] ?? 0) : 0
      const moveY = this.focused ? applyDeadzone(-(pad.axes[1] ?? 0)) : 0
      const lookX = this.focused ? applyDeadzone(pad.axes[2] ?? 0) : 0
      const lookY = this.focused ? applyDeadzone(-(pad.axes[3] ?? 0)) : 0

      const cast = this.focused && Boolean(pad.buttons[0]?.pressed)
      const cancel = this.focused && Boolean(pad.buttons[1]?.pressed)
      const hook = this.focused && Boolean(pad.buttons[2]?.pressed)
      const toggleCamera = this.focused && Boolean(pad.buttons[3]?.pressed)
      const tension = this.focused ? (pad.buttons[6]?.value ?? 0) : 0
      const reel = this.focused ? (pad.buttons[7]?.value ?? 0) : 0

      slots[playerId] = {
        playerId,
        connected: true,
        padIndex: pad.index,
        padId: pad.id,
        leftStick: { x: moveX, y: moveY },
        rightStick: { x: lookX, y: lookY },
        buttons: { cast, cancel, hook, toggleCamera, reel, tension },
      }

      const buttons = { cast, cancel, hook, toggleCamera }
      const prev = this.prevButtons[playerId]
      const buttonsChanged =
        buttons.cast !== prev.cast ||
        buttons.cancel !== prev.cancel ||
        buttons.hook !== prev.hook ||
        buttons.toggleCamera !== prev.toggleCamera
      const active =
        moveX !== 0 ||
        moveY !== 0 ||
        lookX !== 0 ||
        lookY !== 0 ||
        reel !== 0 ||
        tension !== 0 ||
        cast ||
        cancel ||
        hook ||
        toggleCamera
      const releaseEdge = !active && this.wasActive[playerId]
      if (!active && !this.wasActive[playerId] && !buttonsChanged) continue

      if (buttonsChanged || releaseEdge || axisDue || (active && !this.wasActive[playerId])) {
        const packet: GamepadBridgePacket = {
          type: 'gamepadInput',
          playerId,
          moveX,
          moveY,
          lookX,
          lookY,
          cast,
          cancel,
          hook,
          toggleCamera,
          reel,
          tension,
        }
        for (const cb of this.packetListeners) cb(packet)
        this.prevButtons[playerId] = buttons
        this.wasActive[playerId] = active
      }
    }

    for (const cb of this.listeners) cb(slots)
    this.rafId = requestAnimationFrame(this.loop)
  }
}
