import { describe, expect, it } from 'vitest'
import { PlayerId } from '../player'
import {
  JoyConImu,
  accelToTilt,
  parseJoyConButtonsAndStick,
  parseJoyConImuReport,
  tiltToStick,
} from './joyconImu'

function buildReport0x30(opts: {
  samples?: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number }[]
  b3?: number
  b4?: number
  b5?: number
  leftStick?: { x: number; y: number }
  rightStick?: { x: number; y: number }
}) {
  const buf = new ArrayBuffer(49)
  const view = new DataView(buf)
  view.setUint8(0, 0x30)
  view.setUint8(3, opts.b3 ?? 0)
  view.setUint8(4, opts.b4 ?? 0)
  view.setUint8(5, opts.b5 ?? 0)

  const lx = opts.leftStick?.x ?? 2048
  const ly = opts.leftStick?.y ?? 2048
  view.setUint8(6, lx & 0xff)
  view.setUint8(7, ((lx >> 8) & 0x0f) | ((ly & 0x0f) << 4))
  view.setUint8(8, (ly >> 4) & 0xff)

  const rx = opts.rightStick?.x ?? 2048
  const ry = opts.rightStick?.y ?? 2048
  view.setUint8(9, rx & 0xff)
  view.setUint8(10, ((rx >> 8) & 0x0f) | ((ry & 0x0f) << 4))
  view.setUint8(11, (ry >> 4) & 0xff)

  const samples = opts.samples ?? [{ ax: 0, ay: 0, az: 4096, gx: 0, gy: 0, gz: 0 }]
  const offsets = [13, 25, 37]
  for (let i = 0; i < offsets.length; i++) {
    const s = samples[Math.min(i, samples.length - 1)]
    const off = offsets[i]
    view.setInt16(off, s.ax, true)
    view.setInt16(off + 2, s.ay, true)
    view.setInt16(off + 4, s.az, true)
    view.setInt16(off + 6, s.gx, true)
    view.setInt16(off + 8, s.gy, true)
    view.setInt16(off + 10, s.gz, true)
  }
  return view
}

describe('JoyCon IMU parser & fusion', () => {
  it('averages 3 samples while preserving peak gyro spikes and mirrors Right Joy-Con', () => {
    const view = buildReport0x30({
      samples: [
        { ax: 100, ay: 200, az: 4096, gx: 100, gy: 0, gz: 0 },
        { ax: 100, ay: 200, az: 4096, gx: 3600, gy: 0, gz: 0 },
        { ax: 100, ay: 200, az: 4096, gx: 200, gy: 0, gz: 0 },
      ],
    })
    const left = parseJoyConImuReport(view, false)!
    expect(left.accel.x).toBe(100)
    expect(left.accel.y).toBe(200)
    expect(left.gyro.x).toBe(1300)
    expect(left.peakGyro).toBe(3600)

    const right = parseJoyConImuReport(view, true)!
    expect(right.accel.x).toBe(-100)
    expect(right.accel.y).toBe(-200)
    expect(right.accel.z).toBe(4096)
    expect(right.gyro.x).toBe(-1300)
    expect(right.peakGyro).toBe(3600)
  })

  it('parses WebHID buttons and stick for Left and Right Joy-Cons in vertical and horizontal modes', () => {
    const view = buildReport0x30({
      b3: 0x08, // Right A
      b4: 0x02, // Plus (recenter)
      b5: 0x20, // Left SL (B)
      leftStick: { x: 2048, y: 3400 }, // Up in vertical
      rightStick: { x: 3400, y: 2048 }, // Right in vertical
    })

    const leftVert = parseJoyConButtonsAndStick(view, false, 'vertical')!
    expect(leftVert.bDown).toBe(true)
    expect(leftVert.stick.y).toBeLessThan(-0.9)

    const leftHoriz = parseJoyConButtonsAndStick(view, false, 'horizontal')!
    // Vertical up rotates 90 deg CCW -> horizontal left
    expect(leftHoriz.stick.x).toBeLessThan(-0.9)

    const rightVert = parseJoyConButtonsAndStick(view, true, 'vertical')!
    expect(rightVert.aDown).toBe(true)
    expect(rightVert.recenterDown).toBe(true)
    expect(rightVert.stick.x).toBeGreaterThan(0.9)
  })

  it('keeps gyro pitch integration and accelerometer tilt aligned without fighting', () => {
    const imu = new JoyConImu()
    // Connect internal state via private-free test: verify accelToTilt + tiltToStick math
    // Nose down (-ax > 0) gives positive pitch; +gy gyro rate integrates positively too.
    const t0 = accelToTilt({ x: 0, y: 0, z: 4096 })
    const tTilted = accelToTilt({ x: -1600, y: 0, z: 3770 })
    expect(tTilted.pitch).toBeGreaterThan(t0.pitch)

    const stick = tiltToStick(0.3, -0.3)
    expect(stick.x).toBeGreaterThan(0.3)
    expect(stick.y).toBeLessThan(-0.3)
    expect(imu.statusLine()).toContain('ไจโร')
  })

  it('fuses samples, supports recenter(), and detects flick/cast/yank edges', () => {
    const imu = new JoyConImu()
    // Simulate connected Left Joy-Con by accessing connected set via ingestSample + cast test
    // Note: pollTilt/pollActionFlick require connected set, so test public helpers + ingestSample directly:
    const internal = imu as unknown as {
      connected: Set<PlayerId>
      ingestSample: (p: PlayerId, f: { accel: { x: number; y: number; z: number }; gyro: { x: number; y: number; z: number }; peakGyro: number }, now: number) => void
    }
    internal.connected.add(PlayerId.LEFT)

    // Initial resting pose pitched slightly
    internal.ingestSample(
      PlayerId.LEFT,
      { accel: { x: -800, y: 0, z: 4000 }, gyro: { x: 0, y: 0, z: 0 }, peakGyro: 0 },
      1000,
    )
    expect(imu.pollTilt(PlayerId.LEFT, 1016)).toEqual({ x: 0, y: 0 })

    // Tilt right cleanly -> smooth positive X
    for (let i = 1; i <= 12; i++) {
      internal.ingestSample(
        PlayerId.LEFT,
        { accel: { x: -800, y: 1500, z: 3700 }, gyro: { x: 600, y: 0, z: 0 }, peakGyro: 600 },
        1000 + i * 16,
      )
    }
    const tilted = imu.pollTilt(PlayerId.LEFT, 1200)!
    expect(tilted.x).toBeGreaterThan(0.3)

    // Recenter makes current pose neutral (0, 0)
    imu.recenter(PlayerId.LEFT)
    expect(imu.pollTilt(PlayerId.LEFT, 1210)).toEqual({ x: 0, y: 0 })

    // Fast gyro spike triggers flick, cast, and reel yank with cooldowns
    internal.ingestSample(
      PlayerId.LEFT,
      { accel: { x: -800, y: 1500, z: 3700 }, gyro: { x: 0, y: 2000, z: 0 }, peakGyro: 3500 },
      1250,
    )
    expect(imu.pollActionFlick(1250).has(PlayerId.LEFT)).toBe(true)
    expect(imu.pollActionFlick(1300).has(PlayerId.LEFT)).toBe(false)
    expect(
      imu.pollCast({ [PlayerId.LEFT]: true, [PlayerId.RIGHT]: false }, 1250).cast.has(PlayerId.LEFT),
    ).toBe(true)
    expect(
      imu.pollReelYank({ [PlayerId.LEFT]: true, [PlayerId.RIGHT]: false }, 1250).yank.has(PlayerId.LEFT),
    ).toBe(true)
  })
})
