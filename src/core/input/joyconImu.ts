import { PlayerId } from '../player'
import { applyDeadzone, type StickIntent } from './stick'

const NINTENDO = 0x057e
const PRODUCT_LEFT = 0x2006
const PRODUCT_RIGHT = 0x2007

const RUMBLE_NEUTRAL = new Uint8Array([0x00, 0x01, 0x40, 0x40, 0x00, 0x01, 0x40, 0x40])
// Crisp tactile Switch-style LRA rumble presets (encoded HF/LF freq + amplitude).
const RUMBLE_SOFT = new Uint8Array([0x18, 0x98, 0x48, 0x52, 0x18, 0x98, 0x48, 0x52])
const RUMBLE_STRONG = new Uint8Array([0x28, 0xc8, 0x80, 0x72, 0x28, 0xc8, 0x80, 0x72])

/** Gyro spike (raw int16) for fishing cast swing & yank. */
const GYRO_CAST_RAW = 2100
/** Higher threshold for general action flick (dash/grab/pounce) so tilt steering never misfires. */
const GYRO_FLICK_RAW = 3100
/** Continuous reel shake threshold while fishing line is in water. */
const GYRO_REEL_RAW = 1800
const CAST_COOLDOWN_MS = 600
const FLICK_COOLDOWN_MS = 420
const YANK_COOLDOWN_MS = 380

/** ~4096 LSB = 1g on Joy-Con LSM6DS3 (±8g). */
const ACCEL_1G = 4096
/** ~0.070 deg/s per LSB (±2000 dps). */
const GYRO_RAD_PER_LSB = (0.07 * Math.PI) / 180
/** Tilt angle (radians, ~30°) that gives full stick deflection (±1.0). */
const MAX_TILT_RAD = 0.52
const TILT_DEADZONE = 0.08
/** Gyro still threshold (raw LSB) for slow zero-rate bias adaptation. */
const GYRO_STILL_RAW = 140

export type JoyConHoldMode = 'vertical' | 'horizontal'

export type Vec3 = { x: number; y: number; z: number }
type Motion = {
  accel: Vec3
  gyro: Vec3
  peakGyro: number
  at: number
  roll: number
  pitch: number
  neutralRoll: number
  neutralPitch: number
  biasX: number
  biasY: number
  biasZ: number
  smoothX: number
  smoothY: number
}

export type HidControllerState = {
  stick: StickIntent
  aDown: boolean
  bDown: boolean
  recenterDown: boolean
}

export type ImuFrameData = {
  accel: Vec3
  gyro: Vec3
  peakGyro: number
}

function wrapAngleRad(a: number): number {
  let r = a
  while (r > Math.PI) r -= 2 * Math.PI
  while (r < -Math.PI) r += 2 * Math.PI
  return r
}

function playerForDevice(d: HIDDevice): PlayerId | null {
  if (d.vendorId !== NINTENDO) return null
  if (d.productId === PRODUCT_LEFT) return PlayerId.LEFT
  if (d.productId === PRODUCT_RIGHT) return PlayerId.RIGHT
  const name = d.productName ?? ''
  if (/Joy-Con \(L\)/i.test(name)) return PlayerId.LEFT
  if (/Joy-Con \(R\)/i.test(name)) return PlayerId.RIGHT
  return null
}

/**
 * Parse Nintendo Switch `0x30` standard full input report.
 * Contains 3 consecutive 6-axis IMU samples (5ms apart) starting at bytes 13, 25, 37.
 * Averages samples for smooth tilt fusion while tracking peak gyro magnitude so fast flicks are never smoothed away.
 */
export function parseJoyConImuReport(data: DataView, isRight: boolean): ImuFrameData | null {
  const id = data.byteLength > 0 ? data.getUint8(0) : 0
  if (id !== 0x30) return null
  if (data.byteLength < 25) return null

  const offsets = data.byteLength >= 49 ? [13, 25, 37] : [13]
  let ax = 0
  let ay = 0
  let az = 0
  let gx = 0
  let gy = 0
  let gz = 0
  let peakGyro = 0
  for (const off of offsets) {
    const sax = data.getInt16(off, true)
    const say = data.getInt16(off + 2, true)
    const saz = data.getInt16(off + 4, true)
    const sgx = data.getInt16(off + 6, true)
    const sgy = data.getInt16(off + 8, true)
    const sgz = data.getInt16(off + 10, true)
    ax += sax
    ay += say
    az += saz
    gx += sgx
    gy += sgy
    gz += sgz
    const samplePeak = Math.max(Math.abs(sgx), Math.abs(sgy), Math.abs(sgz))
    if (samplePeak > peakGyro) peakGyro = samplePeak
  }
  const n = offsets.length
  ax /= n
  ay /= n
  az /= n
  gx /= n
  gy /= n
  gz /= n

  // Right Joy-Con PCB IMU is mirrored 180° around Z relative to Left Joy-Con.
  if (isRight) {
    ax = -ax
    ay = -ay
    gx = -gx
    gy = -gy
  }

  return {
    accel: { x: ax, y: ay, z: az },
    gyro: { x: gx, y: gy, z: gz },
    peakGyro,
  }
}

/**
 * Parse buttons and analog stick directly from Nintendo Switch `0x30` HID report.
 * Ensures A/B/Stick/Recenter work over WebHID even if the browser Gamepad API has quirks.
 */
export function parseJoyConButtonsAndStick(
  data: DataView,
  isRight: boolean,
  holdMode: JoyConHoldMode = 'vertical',
): HidControllerState | null {
  if (data.byteLength < 12 || data.getUint8(0) !== 0x30) return null

  const b3 = data.getUint8(3)
  const b4 = data.getUint8(4)
  const b5 = data.getUint8(5)

  let aDown = false
  let bDown = false
  let recenterDown = false
  let rawX = 2048
  let rawY = 2048

  if (isRight) {
    // Right Joy-Con: A/X/SR/R/ZR -> A, B/Y/SL -> B, Plus/R-Stick/Home -> Recenter
    aDown = Boolean(b3 & (0x08 | 0x02 | 0x10 | 0x40 | 0x80))
    bDown = Boolean(b3 & (0x04 | 0x01 | 0x20))
    recenterDown = Boolean(b4 & (0x02 | 0x04 | 0x10))
    const b9 = data.getUint8(9)
    const b10 = data.getUint8(10)
    const b11 = data.getUint8(11)
    rawX = b9 | ((b10 & 0x0f) << 8)
    rawY = (b10 >> 4) | (b11 << 4)
  } else {
    // Left Joy-Con: Down/Right/SR/L/ZL -> A, Up/Left/SL -> B, Minus/L-Stick/Capture -> Recenter
    aDown = Boolean(b5 & (0x01 | 0x04 | 0x10 | 0x40 | 0x80))
    bDown = Boolean(b5 & (0x02 | 0x08 | 0x20))
    recenterDown = Boolean(b4 & (0x01 | 0x08 | 0x20))
    const b6 = data.getUint8(6)
    const b7 = data.getUint8(7)
    const b8 = data.getUint8(8)
    rawX = b6 | ((b7 & 0x0f) << 8)
    rawY = (b7 >> 4) | (b8 << 4)
  }

  const vx = Math.max(-1, Math.min(1, (rawX - 2048) / 1350))
  const vy = Math.max(-1, Math.min(1, -(rawY - 2048) / 1350))

  let sx = vx
  let sy = vy
  if (holdMode === 'horizontal') {
    if (isRight) {
      // Right Joy-Con rotated 90° CW so SL/SR sit at top
      sx = -vy
      sy = vx
    } else {
      // Left Joy-Con rotated 90° CCW so SL/SR sit at top
      sx = vy
      sy = -vx
    }
  }

  return {
    stick: {
      x: applyDeadzone(sx, 0.2),
      y: applyDeadzone(sy, 0.2),
    },
    aDown,
    bDown,
    recenterDown,
  }
}

/** Convert normalized gravity vector to roll (left/right) and pitch (forward/back) in radians. */
export function accelToTilt(accel: Vec3): { roll: number; pitch: number } {
  const gMag = Math.hypot(accel.x, accel.y, accel.z)
  if (gMag < ACCEL_1G * 0.25) return { roll: 0, pitch: 0 }
  const roll = Math.atan2(accel.y, Math.hypot(accel.x, accel.z))
  const pitch = Math.atan2(-accel.x, accel.z)
  return { roll, pitch }
}

/** Map tilt radians relative to neutral into normalized -1..+1 stick intent with deadzone & precision curve. */
export function tiltToStick(deltaRoll: number, deltaPitch: number): { x: number; y: number } {
  const mapAxis = (rad: number) => {
    const norm = Math.max(-1, Math.min(1, rad / MAX_TILT_RAD))
    const abs = Math.abs(norm)
    if (abs < TILT_DEADZONE) return 0
    const linear = (abs - TILT_DEADZONE) / (1 - TILT_DEADZONE)
    // Gentle blended curve gives fine control near center while still hitting full speed cleanly.
    const curved = linear * 0.72 + linear * linear * 0.28
    return Math.sign(norm) * curved
  }
  return {
    x: mapAxis(deltaRoll),
    y: mapAxis(deltaPitch),
  }
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}

let packetCounter = 0

async function sendSub(device: HIDDevice, tail: number[]) {
  const body = new Uint8Array(10 + tail.length)
  body[0] = packetCounter & 0x0f
  packetCounter = (packetCounter + 1) & 0x0f
  body.set(RUMBLE_NEUTRAL, 1)
  body.set(tail, 10)
  await device.sendReport(0x01, body)
}

async function enableImuReports(device: HIDDevice) {
  // 0x40 = Enable IMU (0x01 = on), 0x48 = Enable Vibration (0x01 = on), 0x03 0x30 = Standard Full Mode 60Hz.
  await sendSub(device, [0x40, 0x01])
  await sleep(35)
  await sendSub(device, [0x48, 0x01])
  await sleep(35)
  await sendSub(device, [0x03, 0x30])
}

/** WebHID Joy-Con 6-axis IMU + buttons + tactile rumble for all party games. */
export class JoyConImu {
  private motion = new Map<PlayerId, Motion>()
  private devices = new Map<PlayerId, HIDDevice>()
  private hidState = new Map<PlayerId, HidControllerState>()
  private prevRecenterBtn = new Map<PlayerId, boolean>()
  private castCooldownUntil = new Map<PlayerId, number>()
  private flickCooldownUntil = new Map<PlayerId, number>()
  private yankCooldownUntil = new Map<PlayerId, number>()
  private rumbleTimers = new Map<PlayerId, number>()
  private connected = new Set<PlayerId>()
  private listeners = new Set<(msg: string) => void>()
  private holdMode: JoyConHoldMode = 'vertical'

  get supported() {
    return typeof navigator !== 'undefined' && 'hid' in navigator
  }

  getHoldMode(): JoyConHoldMode {
    return this.holdMode
  }

  setHoldMode(mode: JoyConHoldMode) {
    if (this.holdMode === mode) return
    this.holdMode = mode
    this.recenter()
    this.emit(this.statusLine())
  }

  onStatus(cb: (msg: string) => void) {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }

  private emit(msg: string) {
    for (const cb of this.listeners) cb(msg)
  }

  statusLine() {
    if (!this.supported) return 'ไจโร: ใช้ Chrome บน Windows/macOS'
    const parts: string[] = []
    if (this.connected.has(PlayerId.LEFT)) parts.push('L✓')
    if (this.connected.has(PlayerId.RIGHT)) parts.push('R✓')
    const modeLabel = this.holdMode === 'vertical' ? 'ตั้งตรง' : 'แนวนอน'
    return parts.length ? `ไจโร ${parts.join(' ')} (${modeLabel})` : 'ไจโร: ยังไม่เชื่อม'
  }

  isConnected(player: PlayerId) {
    return this.connected.has(player)
  }

  hasAnyConnected() {
    return this.connected.size > 0
  }

  /** Directly ingest a parsed IMU frame (also used by unit tests). */
  ingestSample(player: PlayerId, frame: ImuFrameData, now: number) {
    const prev = this.motion.get(player)
    const { roll: accRoll, pitch: accPitch } = accelToTilt(frame.accel)
    if (!prev) {
      this.motion.set(player, {
        ...frame,
        at: now,
        roll: accRoll,
        pitch: accPitch,
        neutralRoll: accRoll,
        neutralPitch: accPitch,
        biasX: 0,
        biasY: 0,
        biasZ: 0,
        smoothX: 0,
        smoothY: 0,
      })
      return
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - prev.at) / 1000))
    // Adapt zero-rate gyro bias slowly when controller is resting still.
    let { biasX, biasY, biasZ } = prev
    if (frame.peakGyro < GYRO_STILL_RAW) {
      const biasAlpha = Math.min(0.08, dt * 1.5)
      biasX += (frame.gyro.x - biasX) * biasAlpha
      biasY += (frame.gyro.y - biasY) * biasAlpha
      biasZ += (frame.gyro.z - biasZ) * biasAlpha
    }

    const gxRad = (frame.gyro.x - biasX) * GYRO_RAD_PER_LSB
    const gyRad = (frame.gyro.y - biasY) * GYRO_RAD_PER_LSB

    // Complementary filter: +gx integrates roll, +gy integrates pitch matching atan2(-ax, az).
    const gyroRoll = prev.roll + gxRad * dt
    const gyroPitch = prev.pitch + gyRad * dt
    const roll = wrapAngleRad(gyroRoll + wrapAngleRad(accRoll - gyroRoll) * 0.05)
    const pitch = wrapAngleRad(gyroPitch + wrapAngleRad(accPitch - gyroPitch) * 0.05)

    // Compute smoothed tilt output in current holdMode.
    const rawStick = this.rawTiltFor(player, roll - prev.neutralRoll, pitch - prev.neutralPitch)
    const ema = 1 - Math.exp(-22 * dt)
    const smoothX = prev.smoothX + (rawStick.x - prev.smoothX) * ema
    const smoothY = prev.smoothY + (rawStick.y - prev.smoothY) * ema

    this.motion.set(player, {
      ...frame,
      at: now,
      roll,
      pitch,
      neutralRoll: prev.neutralRoll,
      neutralPitch: prev.neutralPitch,
      biasX,
      biasY,
      biasZ,
      smoothX: Math.abs(smoothX) < 0.01 ? 0 : smoothX,
      smoothY: Math.abs(smoothY) < 0.01 ? 0 : smoothY,
    })
  }

  private rawTiltFor(player: PlayerId, dRoll: number, dPitch: number): StickIntent {
    const dr = wrapAngleRad(dRoll)
    const dp = wrapAngleRad(dPitch)
    if (this.holdMode === 'horizontal') {
      if (player === PlayerId.RIGHT) {
        return tiltToStick(-dp, dr)
      }
      return tiltToStick(dp, -dr)
    }
    return tiltToStick(dr, dp)
  }

  /** Set current resting orientation as neutral (0, 0) tilt and snapshot gyro bias if still. */
  recenter(player?: PlayerId) {
    const targets = player ? [player] : ([PlayerId.LEFT, PlayerId.RIGHT] as const)
    for (const p of targets) {
      const m = this.motion.get(p)
      if (!m) continue
      const { roll, pitch } = accelToTilt(m.accel)
      this.motion.set(p, {
        ...m,
        roll,
        pitch,
        neutralRoll: roll,
        neutralPitch: pitch,
        biasX: m.peakGyro < GYRO_STILL_RAW ? m.gyro.x : m.biasX,
        biasY: m.peakGyro < GYRO_STILL_RAW ? m.gyro.y : m.biasY,
        biasZ: m.peakGyro < GYRO_STILL_RAW ? m.gyro.z : m.biasZ,
        smoothX: 0,
        smoothY: 0,
      })
    }
  }

  private bindDevice(device: HIDDevice, player: PlayerId) {
    const isRight = player === PlayerId.RIGHT
    this.devices.set(player, device)
    const onReport = (e: HIDInputReportEvent) => {
      const now = performance.now()
      const ctrl = parseJoyConButtonsAndStick(e.data, isRight, this.holdMode)
      if (ctrl) {
        this.hidState.set(player, ctrl)
        const wasRecenter = this.prevRecenterBtn.get(player) ?? false
        if (ctrl.recenterDown && !wasRecenter) {
          this.recenter(player)
        }
        this.prevRecenterBtn.set(player, ctrl.recenterDown)
      }
      const imu = parseJoyConImuReport(e.data, isRight)
      if (imu) {
        this.ingestSample(player, imu, now)
      }
    }
    device.addEventListener('inputreport', onReport)
    device.addEventListener('close', () => {
      this.connected.delete(player)
      this.motion.delete(player)
      this.devices.delete(player)
      this.hidState.delete(player)
      this.prevRecenterBtn.delete(player)
      device.removeEventListener('inputreport', onReport)
      this.emit(this.statusLine())
    })
  }

  private async openDevice(device: HIDDevice, player: PlayerId) {
    if (!device.opened) await device.open()
    await enableImuReports(device)
    this.bindDevice(device, player)
    this.connected.add(player)
    this.emit(this.statusLine())
  }

  async reconnectKnown() {
    if (!this.supported) return
    const devices = await navigator.hid.getDevices()
    for (const d of devices) {
      const player = playerForDevice(d)
      if (!player || this.connected.has(player)) continue
      try {
        await this.openDevice(d, player)
      } catch {
        /* ignore */
      }
    }
  }

  async requestConnect() {
    if (!this.supported) {
      this.emit('เบราว์เซอร์ไม่รองรับ WebHID')
      return
    }
    const devices = await navigator.hid.requestDevice({
      filters: [
        { vendorId: NINTENDO, productId: PRODUCT_LEFT },
        { vendorId: NINTENDO, productId: PRODUCT_RIGHT },
      ],
    })
    for (const d of devices) {
      const player = playerForDevice(d)
      if (!player) continue
      await this.openDevice(d, player)
    }
    if (!devices.length) this.emit('ไม่ได้เลือก Joy-Con')
  }

  reset() {
    this.castCooldownUntil.clear()
    this.flickCooldownUntil.clear()
    this.yankCooldownUntil.clear()
    this.recenter()
  }

  /** Short non-blocking tactile vibration pulse on the player's Joy-Con (WebHID only). */
  pulseRumble(player: PlayerId, strength: 'soft' | 'strong' = 'soft', durationMs = 75) {
    const device = this.devices.get(player)
    if (!device?.opened) return
    const prevTimer = this.rumbleTimers.get(player)
    if (prevTimer !== undefined) window.clearTimeout(prevTimer)

    const sendRumble = (pattern: Uint8Array) => {
      const body = new Uint8Array(9)
      body[0] = packetCounter & 0x0f
      packetCounter = (packetCounter + 1) & 0x0f
      body.set(pattern, 1)
      void device.sendReport(0x10, body).catch(() => {})
    }

    sendRumble(strength === 'strong' ? RUMBLE_STRONG : RUMBLE_SOFT)
    const tid = window.setTimeout(() => {
      this.rumbleTimers.delete(player)
      if (device.opened) sendRumble(RUMBLE_NEUTRAL)
    }, durationMs)
    this.rumbleTimers.set(player, tid)
  }

  /** Read WebHID button + stick state for a player (null if not connected via WebHID). */
  pollController(player: PlayerId): HidControllerState | null {
    if (!this.connected.has(player)) return null
    return this.hidState.get(player) ?? null
  }

  /** Smooth -1..+1 tilt vector for steering/moving in all games. */
  pollTilt(player: PlayerId, now = performance.now()): StickIntent | null {
    if (!this.connected.has(player)) return null
    const m = this.motion.get(player)
    if (!m || now - m.at > 220) return null
    return { x: m.smoothX, y: m.smoothY }
  }

  /** One-shot wrist flick / shake edges (dash/grab in Egg, pounce in Pet, park in Fish). */
  pollActionFlick(now = performance.now()): Set<PlayerId> {
    const flicked = new Set<PlayerId>()
    for (const player of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      if (!this.connected.has(player)) continue
      const until = this.flickCooldownUntil.get(player) ?? 0
      if (now < until) continue
      const m = this.motion.get(player)
      if (!m || now - m.at > 150) continue
      if (m.peakGyro < GYRO_FLICK_RAW) continue
      flicked.add(player)
      this.flickCooldownUntil.set(player, now + FLICK_COOLDOWN_MS)
    }
    return flicked
  }

  /** Upward yank / continuous reel shake when fishing line is in water. */
  pollReelYank(
    hooking: Record<PlayerId, boolean>,
    now = performance.now(),
  ): { yank: Set<PlayerId>; pull: Record<PlayerId, number> } {
    const yank = new Set<PlayerId>()
    const pull = { [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 }
    for (const player of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      if (!hooking[player] || !this.connected.has(player)) continue
      const m = this.motion.get(player)
      if (!m || now - m.at > 150) continue
      if (m.peakGyro < GYRO_REEL_RAW) continue
      pull[player] = Math.min(1, m.peakGyro / 4000)
      if (m.peakGyro < GYRO_CAST_RAW) continue
      const until = this.yankCooldownUntil.get(player) ?? 0
      if (now >= until) {
        yank.add(player)
        this.yankCooldownUntil.set(player, now + YANK_COOLDOWN_MS)
      }
    }
    return { yank, pull }
  }

  /** Cast edges from gyro swing while aiming. */
  pollCast(
    aiming: Record<PlayerId, boolean>,
    now = performance.now(),
  ): { cast: Set<PlayerId>; power: Record<PlayerId, number> } {
    const cast = new Set<PlayerId>()
    const power = { [PlayerId.LEFT]: 0, [PlayerId.RIGHT]: 0 }
    for (const player of [PlayerId.LEFT, PlayerId.RIGHT] as const) {
      if (!aiming[player] || !this.connected.has(player)) continue
      const until = this.castCooldownUntil.get(player) ?? 0
      if (now < until) continue
      const m = this.motion.get(player)
      if (!m || now - m.at > 150) continue
      if (m.peakGyro < GYRO_CAST_RAW) continue
      cast.add(player)
      power[player] = Math.min(1, m.peakGyro / 4200)
      this.castCooldownUntil.set(player, now + CAST_COOLDOWN_MS)
    }
    return { cast, power }
  }
}

export const joyConImu = new JoyConImu()
