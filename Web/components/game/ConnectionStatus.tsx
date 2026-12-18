'use client'

import type { ConnectionPhase } from '@/types/game'

const LABELS: Record<ConnectionPhase, string> = {
  idle: 'พร้อมเชื่อมต่อ',
  connecting: 'กำลังเชื่อมต่อ...',
  connected: 'เชื่อมต่อแล้ว',
  disconnected: 'ตัดการเชื่อมต่อแล้ว',
  error: 'เกิดข้อผิดพลาด',
}

export function ConnectionStatus({
  phase,
  error,
}: {
  phase: ConnectionPhase
  error: string | null
}) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.4rem 0.85rem',
        borderRadius: 999,
        background: 'rgba(10, 28, 52, 0.85)',
        border: `1px solid ${phase === 'connected' ? '#4ade80' : phase === 'error' ? '#f87171' : '#60a5fa'}`,
        fontSize: '0.9rem',
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: '50%',
          background:
            phase === 'connected'
              ? '#4ade80'
              : phase === 'connecting'
                ? '#facc15'
                : phase === 'error'
                  ? '#f87171'
                  : '#94a3b8',
        }}
      />
      <span>{LABELS[phase]}</span>
      {error && <span style={{ color: '#fca5a5', marginLeft: '0.35rem' }}>({error})</span>}
    </div>
  )
}
