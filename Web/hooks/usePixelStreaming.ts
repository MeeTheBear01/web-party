'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { PixelStreamingAdapter } from '@/lib/game/pixel-streaming-adapter'
import type { ConnectionPhase, GamepadBridgePacket } from '@/types/game'

export function usePixelStreaming() {
  const [phase, setPhase] = useState<ConnectionPhase>('idle')
  const [error, setError] = useState<string | null>(null)
  const adapterRef = useRef<PixelStreamingAdapter | null>(null)
  const videoHostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const adapter = new PixelStreamingAdapter({
      onPhaseChange: (nextPhase, err) => {
        setPhase(nextPhase)
        setError(err ?? null)
      },
    })
    adapterRef.current = adapter
    return () => {
      adapter.disconnect()
      adapterRef.current = null
    }
  }, [])

  const connect = useCallback((signallingUrl: string) => {
    if (!adapterRef.current || !videoHostRef.current) return
    adapterRef.current.connect(signallingUrl, videoHostRef.current)
  }, [])

  const disconnect = useCallback(() => {
    adapterRef.current?.disconnect()
  }, [])

  const sendGamepadPacket = useCallback((packet: GamepadBridgePacket) => {
    return adapterRef.current?.sendGamepadPacket(packet) ?? false
  }, [])

  return {
    phase,
    error,
    videoHostRef,
    connect,
    disconnect,
    sendGamepadPacket,
  }
}
