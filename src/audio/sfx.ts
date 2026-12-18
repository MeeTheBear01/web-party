/** Lightweight procedural SFX (no asset files). Call `unlock()` on first user input. */
class GameSfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private motorGain: GainNode | null = null
  private motorOsc: OscillatorNode | null = null
  private lastReelTick = 0

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    this.ctx = new Ctx()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.55
    this.master.connect(this.ctx.destination)
    this.startMotorBed()
  }

  private startMotorBed() {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    this.motorGain = ctx.createGain()
    this.motorGain.gain.value = 0
    this.motorGain.connect(master)

    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 42
    const og = ctx.createGain()
    og.gain.value = 0.04
    osc.connect(og)
    og.connect(this.motorGain)
    osc.start()
    this.motorOsc = osc

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 120
    const ng = ctx.createGain()
    ng.gain.value = 0.03
    noise.connect(filter)
    filter.connect(ng)
    ng.connect(this.motorGain)
    noise.start()
  }

  setMotor(throttle01: number) {
    if (!this.motorGain) return
    const t = Math.min(1, Math.max(0, throttle01))
    const target = t * t * 0.85
    this.motorGain.gain.setTargetAtTime(target, this.ctx?.currentTime ?? 0, 0.08)
    if (this.motorOsc) {
      this.motorOsc.frequency.setTargetAtTime(38 + t * 28, this.ctx?.currentTime ?? 0, 0.1)
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0) {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const t0 = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(g)
    g.connect(master)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  }

  private noiseBurst(dur: number, vol: number, freq = 800) {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const t0 = ctx.currentTime
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = 0.6
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter)
    filter.connect(g)
    g.connect(master)
    src.start(t0)
  }

  uiClick() {
    this.tone(520, 0.06, 'sine', 0.12)
  }

  uiStart() {
    this.tone(330, 0.08, 'triangle', 0.14)
    window.setTimeout(() => this.tone(440, 0.08, 'triangle', 0.12), 70)
    window.setTimeout(() => this.tone(554, 0.12, 'triangle', 0.1), 140)
  }

  eggPop(gold = false) {
    if (gold) {
      this.tone(880, 0.1, 'sine', 0.14)
      this.tone(1175, 0.14, 'sine', 0.1)
    } else {
      this.tone(640, 0.07, 'triangle', 0.11, 120)
    }
  }

  eggStealHit() {
    this.noiseBurst(0.12, 0.16, 420)
    this.tone(240, 0.12, 'sawtooth', 0.1, -90)
    window.setTimeout(() => this.tone(520, 0.08, 'triangle', 0.09, 140), 50)
  }

  eggBombPop() {
    this.noiseBurst(0.24, 0.2, 260)
    this.tone(160, 0.22, 'sawtooth', 0.11, -95)
  }

  eggPowerup() {
    this.tone(523, 0.08, 'sine', 0.11)
    window.setTimeout(() => this.tone(659, 0.08, 'sine', 0.1), 55)
    window.setTimeout(() => this.tone(784, 0.09, 'sine', 0.1), 110)
    window.setTimeout(() => this.tone(1046, 0.14, 'triangle', 0.11), 165)
  }

  eggBoostPad() {
    this.tone(360, 0.11, 'triangle', 0.1, 280)
  }

  eggNestOpen() {
    this.tone(784, 0.14, 'sine', 0.12)
    window.setTimeout(() => this.tone(1046, 0.22, 'sine', 0.11), 100)
  }

  fishCast() {
    this.noiseBurst(0.18, 0.1, 400)
    this.tone(200, 0.15, 'sine', 0.08, -80)
  }

  fishBite() {
    this.noiseBurst(0.22, 0.16, 600)
    this.tone(180, 0.2, 'square', 0.05, 60)
  }

  fishMiss() {
    this.tone(140, 0.2, 'sawtooth', 0.07, -50)
  }

  fishCatch(kind = 1) {
    const base = kind >= 5 ? 784 : kind >= 2 ? 659 : 523
    this.tone(base, 0.12, 'triangle', 0.15)
    window.setTimeout(() => this.tone(base * 1.25, 0.14, 'triangle', 0.12), 90)
    window.setTimeout(() => this.tone(base * 1.5, 0.18, 'sine', 0.1), 180)
    this.noiseBurst(0.08, 0.06, 1200)
  }

  /** Successful reel-in that does not beat the round record. */
  fishCatchSmall() {
    this.tone(440, 0.08, 'triangle', 0.1)
    window.setTimeout(() => this.tone(554, 0.1, 'sine', 0.08), 70)
    this.noiseBurst(0.04, 0.04, 900)
  }

  fishReelTick() {
    const now = performance.now()
    if (now - this.lastReelTick < 110) return
    this.lastReelTick = now
    this.tone(260 + Math.random() * 40, 0.04, 'square', 0.06)
  }

  petFeed() {
    this.tone(400, 0.06, 'triangle', 0.1, 80)
    this.noiseBurst(0.05, 0.04, 900)
  }

  petHappy() {
    this.tone(523, 0.1, 'sine', 0.1)
    window.setTimeout(() => this.tone(659, 0.12, 'sine', 0.09), 80)
  }

  winStinger() {
    this.tone(392, 0.12, 'triangle', 0.12)
    window.setTimeout(() => this.tone(494, 0.12, 'triangle', 0.11), 100)
    window.setTimeout(() => this.tone(587, 0.2, 'triangle', 0.1), 200)
  }
}

export const gameSfx = new GameSfx()

export function unlockGameAudio() {
  gameSfx.unlock()
}