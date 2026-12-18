'use client'

import type { RefObject } from 'react'

export function PixelStreamingPlayer({
  videoHostRef,
}: {
  videoHostRef: RefObject<HTMLDivElement | null>
}) {
  return (
    <div
      ref={videoHostRef}
      style={{
        position: 'relative',
        width: '100%',
        flex: 1,
        minHeight: '72vh',
        background: '#02060d',
        borderRadius: 16,
        overflow: 'hidden',
        border: '1px solid rgba(148, 210, 255, 0.25)',
      }}
    />
  )
}
