'use client'

import { useRef, useState } from 'react'
import { useGamepad } from '@/hooks/useGamepad'
import { useJoyConGyro } from '@/hooks/useJoyConGyro'
import { useKeyboardTest } from '@/hooks/useKeyboardTest'
import { usePixelStreaming } from '@/hooks/usePixelStreaming'
import { ConnectionStatus } from './ConnectionStatus'
import { GamepadStatus } from './GamepadStatus'
import { PixelStreamingPlayer } from './PixelStreamingPlayer'

export function GameLauncher() {
  const [signallingUrl, setSignallingUrl] = useState('ws://127.0.0.1:80')
  const stageRef = useRef<HTMLDivElement | null>(null)
  const { phase, error, videoHostRef, connect, disconnect, sendGamepadPacket } =
    usePixelStreaming()
  const slots = useGamepad((packet) => {
    if (phase === 'connected') {
      sendGamepadPacket(packet)
    }
  })
  const { joyConNames, hidError, connectJoyCon } = useJoyConGyro((packet) => {
    if (phase === 'connected') {
      sendGamepadPacket(packet)
    }
  })
  useKeyboardTest(phase === 'connected', sendGamepadPacket)

  const toggleFullscreen = async () => {
    if (!stageRef.current) return
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen()
    } else {
      await document.exitFullscreen()
    }
  }

  return (
    <main
      ref={stageRef}
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        padding: '1rem 1.25rem',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: '1.35rem', color: '#f5cb5c' }}>
            🎣 Realistic Fishing — 2P Split-Screen
          </h1>
          <ConnectionStatus phase={phase} error={error} />
        </div>

        <GamepadStatus slots={slots} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={signallingUrl}
            onChange={(e) => setSignallingUrl(e.target.value)}
            aria-label="Signalling Server URL"
            style={{
              padding: '0.45rem 0.75rem',
              borderRadius: 10,
              border: '1px solid rgba(148, 210, 255, 0.35)',
              background: 'rgba(8, 22, 42, 0.9)',
              color: '#eaf4ff',
            }}
          />
          {phase !== 'connected' && phase !== 'connecting' ? (
            <button
              type="button"
              onClick={() => connect(signallingUrl)}
              style={{
                padding: '0.5rem 1.1rem',
                borderRadius: 999,
                border: 'none',
                background: '#14b8a6',
                color: '#042f2e',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Start Game
            </button>
          ) : (
            <button
              type="button"
              onClick={disconnect}
              style={{
                padding: '0.5rem 1.1rem',
                borderRadius: 999,
                border: 'none',
                background: '#ef4444',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Disconnect
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            style={{
              padding: '0.5rem 0.95rem',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.28)',
              background: 'transparent',
              color: '#eaf4ff',
              cursor: 'pointer',
            }}
          >
            Fullscreen
          </button>
          <button
            type="button"
            onClick={() => void connectJoyCon(0)}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: 999,
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: joyConNames[0] ? 'rgba(14, 116, 144, 0.45)' : 'transparent',
              color: '#bae6fd',
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            {joyConNames[0] ? `P1: ${joyConNames[0]}` : 'Joy-Con 1 (Gyro)'}
          </button>
          <button
            type="button"
            onClick={() => void connectJoyCon(1)}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: 999,
              border: '1px solid rgba(74, 222, 128, 0.45)',
              background: joyConNames[1] ? 'rgba(21, 128, 61, 0.45)' : 'transparent',
              color: '#bbf7d0',
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            {joyConNames[1] ? `P2: ${joyConNames[1]}` : 'Joy-Con 2 (Gyro)'}
          </button>
        </div>
      </header>

      {hidError ? (
        <div style={{ fontSize: '0.82rem', color: '#fca5a5' }}>
          Joy-Con WebHID: {hidError}
        </div>
      ) : null}

      <PixelStreamingPlayer videoHostRef={videoHostRef} />

      <footer
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          fontSize: '0.8rem',
          color: '#cbd5e1',
          padding: '0.45rem 0.75rem',
          borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.75)',
          border: '1px solid rgba(148, 210, 255, 0.16)',
        }}
      >
        <span>
          <strong style={{ color: '#38bdf8' }}>P1 (Keyboard):</strong> WASD เดิน | Q/E หันกล้อง | Space เหวี่ยง/ดึง | R หมุนรอก | C สลับกล้อง | X ยกเลิก
        </span>
        <span>
          <strong style={{ color: '#4ade80' }}>P2 (Keyboard):</strong> ลูกศร เดิน | ,/. หันกล้อง | Enter เหวี่ยง/ดึง | RightShift หมุนรอก | P สลับกล้อง | Backspace ยกเลิก
        </span>
      </footer>
    </main>
  )
}
