import { useEffect, useRef } from 'react'
import { joyConImu, type JoyConHoldMode } from '../core/input/joyconImu'
import { PlayerId } from '../core/player'

type Props = {
  imuStatus: string
  holdMode: JoyConHoldMode
  onConnect: () => void
  onRecenter: () => void
  onToggleHoldMode: () => void
  compact?: boolean
}

/**
 * Joy-Con WebHID connection + hold-mode toggle + live zero-re-render tilt indicator.
 * Uses direct DOM `transform` inside rAF so live gyro preview causes zero React renders.
 */
export function JoyConGyroPanel({
  imuStatus,
  holdMode,
  onConnect,
  onRecenter,
  onToggleHoldMode,
  compact = false,
}: Props) {
  const leftDotRef = useRef<HTMLSpanElement>(null)
  const rightDotRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let raf = 0
    const update = () => {
      const now = performance.now()
      const l = joyConImu.pollTilt(PlayerId.LEFT, now)
      const r = joyConImu.pollTilt(PlayerId.RIGHT, now)
      if (leftDotRef.current) {
        const lx = l ? l.x * 14 : 0
        const ly = l ? l.y * 14 : 0
        leftDotRef.current.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`
        leftDotRef.current.style.opacity = l ? '1' : '0.35'
      }
      if (rightDotRef.current) {
        const rx = r ? r.x * 14 : 0
        const ry = r ? r.y * 14 : 0
        rightDotRef.current.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`
        rightDotRef.current.style.opacity = r ? '1' : '0.35'
      }
      raf = requestAnimationFrame(update)
    }
    raf = requestAnimationFrame(update)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className={`gyro-bar${compact ? ' compact' : ''}`}>
      <div className="gyro-status-row">
        <span className="gyro-status-text">{imuStatus}</span>
        <div className="gyro-dots" aria-label="ตัวเช็กการเอียงไจโรซ้ายและขวา">
          <span className="gyro-pad left" title="จอยซ้าย (แดง)">
            <span ref={leftDotRef} className="gyro-dot left" />
          </span>
          <span className="gyro-pad right" title="จอยขวา (เขียว)">
            <span ref={rightDotRef} className="gyro-dot right" />
          </span>
        </div>
      </div>
      <div className="gyro-actions">
        <button type="button" className="btn ghost small" onClick={onConnect}>
          เชื่อม Joy-Con ไจโร
        </button>
        <button type="button" className="btn ghost small" onClick={onRecenter}>
          ตั้งศูนย์ (R / + / −)
        </button>
        <button type="button" className="btn ghost small" onClick={onToggleHoldMode}>
          ท่าถือ: {holdMode === 'vertical' ? 'ตั้งตรง' : 'แนวนอน'}
        </button>
      </div>
    </div>
  )
}
