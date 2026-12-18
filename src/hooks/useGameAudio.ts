import { useEffect, useRef } from 'react'
import { gameSfx, unlockGameAudio } from '../audio/sfx'
import type { Route } from '../core/hub'

export function useGameAudio(route: Route) {
  const unlocked = useRef(false)

  useEffect(() => {
    const unlock = () => {
      if (unlocked.current) return
      unlocked.current = true
      unlockGameAudio()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    window.addEventListener('gamepadconnected', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('gamepadconnected', unlock)
    }
  }, [])

  const prizeGame = route.type === 'prize' ? route.game : ''
  useEffect(() => {
    if (route.type === 'prize') gameSfx.winStinger()
  }, [route.type, prizeGame])
}
