import {
  Config,
  Flags,
  PixelStreaming,
  TextParameters,
} from '@epicgames-ps/lib-pixelstreamingfrontend-ue5.5'
import type { ConnectionPhase, GamepadBridgePacket } from '@/types/game'

export type PixelStreamingAdapterCallbacks = {
  onPhaseChange: (phase: ConnectionPhase, error?: string) => void
}

/**
 * Wraps the official Epic Games Pixel Streaming 2 SDK for single-stream 2P split-screen.
 * Uses emitUIInteraction to route explicit playerId (0 | 1) gamepad packets.
 */
export class PixelStreamingAdapter {
  private ps: PixelStreaming | null = null
  private callbacks: PixelStreamingAdapterCallbacks

  constructor(callbacks: PixelStreamingAdapterCallbacks) {
    this.callbacks = callbacks
  }

  connect(signallingUrl: string, videoParent: HTMLElement) {
    this.disconnect()
    this.callbacks.onPhaseChange('connecting')

    const config = new Config({
      useUrlParams: false,
      initialSettings: {
        [TextParameters.SignallingServerUrl]: signallingUrl,
        [Flags.AutoConnect]: false,
        [Flags.AutoPlayVideo]: true,
        // Disable native single-player input forwarding; we use our explicit 2P Gamepad/Keyboard Bridge.
        [Flags.GamepadInput]: false,
        [Flags.KeyboardInput]: false,
        [Flags.MouseInput]: false,
        [Flags.MatchViewportResolution]: false,
        [Flags.StartVideoMuted]: false,
      },
    })

    const ps = new PixelStreaming(config, { videoElementParent: videoParent })
    ps.addEventListener('webRtcConnected', () => {
      this.callbacks.onPhaseChange('connected')
    })
    ps.addEventListener('webRtcDisconnected', () => {
      this.callbacks.onPhaseChange('disconnected')
    })
    ps.addEventListener('webRtcFailed', () => {
      this.callbacks.onPhaseChange('error', 'WebRTC connection failed')
    })
    ps.addEventListener('playStreamError', () => {
      this.callbacks.onPhaseChange('error', 'Failed to play composite video stream')
    })

    this.ps = ps
    ps.connect()
  }

  sendGamepadPacket(packet: GamepadBridgePacket): boolean {
    if (!this.ps) return false
    return this.ps.emitUIInteraction(packet)
  }

  disconnect() {
    if (this.ps) {
      this.ps.disconnect()
      this.ps = null
    }
    this.callbacks.onPhaseChange('disconnected')
  }
}
