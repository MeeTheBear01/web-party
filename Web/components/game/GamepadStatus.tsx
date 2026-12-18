'use client'

import type { GamepadSlotState } from '@/types/game'

export function GamepadStatus({ slots }: { slots: [GamepadSlotState, GamepadSlotState] }) {
  return (
    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
      {slots.map((slot) => (
        <div
          key={slot.playerId}
          style={{
            padding: '0.45rem 0.85rem',
            borderRadius: 12,
            background: 'rgba(12, 32, 60, 0.85)',
            border: `1px solid ${slot.connected ? (slot.playerId === 0 ? '#f87171' : '#4ade80') : 'rgba(255,255,255,0.18)'}`,
            fontSize: '0.85rem',
          }}
        >
          <strong>Player {slot.playerId + 1}</strong>:{' '}
          <span>{slot.connected ? `จอย #${slot.padIndex ?? 0} เชื่อมต่อแล้ว` : 'รอเชื่อมต่อจอย'}</span>
        </div>
      ))}
    </div>
  )
}
