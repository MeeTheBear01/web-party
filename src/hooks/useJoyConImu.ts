import { useCallback, useEffect, useState } from 'react'
import { joyConImu, type JoyConHoldMode } from '../core/input/joyconImu'

export function useJoyConImu() {
  const [imuStatus, setImuStatus] = useState(() => joyConImu.statusLine())
  const [holdMode, setHoldMode] = useState<JoyConHoldMode>(() => joyConImu.getHoldMode())

  useEffect(() => {
    setImuStatus(joyConImu.statusLine())
    const unsub = joyConImu.onStatus((msg) => {
      setImuStatus(msg)
      setHoldMode(joyConImu.getHoldMode())
    })
    return () => {
      unsub()
    }
  }, [])

  useEffect(() => {
    void joyConImu.reconnectKnown()
  }, [])

  const connectJoyConImu = useCallback(() => joyConImu.requestConnect(), [])
  const recenterJoyConImu = useCallback(() => joyConImu.recenter(), [])
  const toggleHoldMode = useCallback(() => {
    const next: JoyConHoldMode = joyConImu.getHoldMode() === 'vertical' ? 'horizontal' : 'vertical'
    joyConImu.setHoldMode(next)
    setHoldMode(next)
  }, [])

  return {
    imuStatus,
    hasImu: joyConImu.hasAnyConnected(),
    holdMode,
    connectJoyConImu,
    recenterJoyConImu,
    toggleHoldMode,
  }
}
