'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GamepadBridgePacket } from '@/types/game'

interface HidDeviceLike {
  productName?: string
  opened: boolean
  open(): Promise<void>
  close(): Promise<void>
  sendReport(reportId: number, data: BufferSource): Promise<void>
  addEventListener(type: 'inputreport', listener: (ev: { reportId: number; data: DataView }) => void): void
  removeEventListener(type: 'inputreport', listener: (ev: { reportId: number; data: DataView }) => void): void
}

interface NavigatorWithHid extends Navigator {
  hid?: {
    requestDevice(options: { filters: Array<{ vendorId: number }> }): Promise<HidDeviceLike[]>
  }
}

export function useJoyConGyro(onPacket: (packet: GamepadBridgePacket) => void) {
  const [joyConNames, setJoyConNames] = useState<[string | null, string | null]>([null, null])
  const [hidError, setHidError] = useState<string | null>(null)
  const devicesRef = useRef<[HidDeviceLike | null, HidDeviceLike | null]>([null, null])
  const callbackRef = useRef(onPacket)
  callbackRef.current = onPacket

  const connectJoyCon = useCallback(async (playerId: 0 | 1) => {
    setHidError(null)
    const nav = navigator as NavigatorWithHid
    if (!nav.hid) {
      setHidError('เบราว์เซอร์นี้ไม่รองรับ WebHID (แนะนำ Chrome หรือ Edge)')
      return
    }
    try {
      const devices = await nav.hid.requestDevice({
        filters: [{ vendorId: 0x057e }], // Nintendo Co., Ltd.
      })
      const device = devices[0]
      if (!device) return
      if (!device.opened) {
        await device.open()
      }

      // Enable standard 60Hz 0x30 input report + IMU (0x40 0x01)
      let packetNum = 0
      const sendSubcommand = async (subCmd: number, arg: number) => {
        const buf = new Uint8Array(11)
        buf[0] = packetNum++ & 0x0f
        buf[9] = subCmd
        buf[10] = arg
        await device.sendReport(0x01, buf)
      }
      await sendSubcommand(0x40, 0x01)
      await sendSubcommand(0x03, 0x30)

      const onInputReport = (ev: { reportId: number; data: DataView }) => {
        if (ev.reportId !== 0x30 || ev.data.byteLength < 25) return
        const btnRight = ev.data.getUint8(2)
        const btnShared = ev.data.getUint8(3)
        const btnLeft = ev.data.getUint8(4)

        // First IMU sample gyro (bytes 18..23 in payload after reportId)
        const gx = ev.data.getInt16(18, true)
        const gy = ev.data.getInt16(20, true)
        const gz = ev.data.getInt16(22, true)
        const gyroMag = Math.abs(gx) + Math.abs(gy) + Math.abs(gz)
        const gyroSwing = gyroMag > 9500
        const swingPower = gyroSwing
          ? Math.max(0.35, Math.min(1, (gyroMag - 9500) / 22000))
          : 0

        const buttonAction =
          (btnRight & 0x08) !== 0 || // A
          (btnRight & 0x04) !== 0 || // B
          (btnLeft & 0x02) !== 0 || // Down
          (btnRight & 0x80) !== 0 || // ZR
          (btnLeft & 0x80) !== 0 // ZL
        const actionPressed = buttonAction || gyroSwing

        const cancelPressed = (btnShared & 0x02) !== 0 || (btnShared & 0x01) !== 0
        const camPressed = (btnRight & 0x01) !== 0 || (btnLeft & 0x01) !== 0

        callbackRef.current({
          type: 'gamepadInput',
          playerId,
          moveX: 0,
          moveY: 0,
          lookX: Math.max(-1, Math.min(1, gz / 6000)),
          lookY: Math.max(-1, Math.min(1, gy / 6000)),
          cast: actionPressed,
          cancel: cancelPressed,
          hook: actionPressed,
          toggleCamera: camPressed,
          reel: gyroSwing ? swingPower : (buttonAction ? 0.55 : 0),
          tension: 0,
        })
      }

      device.addEventListener('inputreport', onInputReport)
      devicesRef.current[playerId] = device
      setJoyConNames((prev) => {
        const next: [string | null, string | null] = [...prev] as [string | null, string | null]
        next[playerId] = device.productName || `Nintendo Joy-Con P${playerId + 1}`
        return next
      })
    } catch (err) {
      setHidError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    return () => {
      for (const dev of devicesRef.current) {
        if (dev && dev.opened) {
          void dev.close()
        }
      }
    }
  }, [])

  return { joyConNames, hidError, connectJoyCon }
}
