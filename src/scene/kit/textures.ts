import * as THREE from 'three'
import { rng } from './utils'

const texCache = new Map<string, THREE.CanvasTexture>()

function makeTexture(
  key: string,
  size: number,
  srgb: boolean,
  repeat: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): THREE.CanvasTexture {
  const fullKey = `${key}|${size}|${repeat}`
  const hit = texCache.get(fullKey)
  if (hit) return hit

  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  draw(ctx, size)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 8
  texCache.set(fullKey, tex)
  return tex
}

/** Tactile wind-swept snow albedo with soft crystalline depth. */
export function snowTexture(repeat = 4): THREE.CanvasTexture {
  return makeTexture('snow-albedo', 256, true, repeat, (ctx, size) => {
    const grad = ctx.createLinearGradient(0, 0, size, size)
    grad.addColorStop(0, '#eef6ff')
    grad.addColorStop(0.5, '#f7fbff')
    grad.addColorStop(1, '#e3efff')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)

    const r = rng(101)
    // Soft wind-drift patches
    for (let i = 0; i < 42; i++) {
      const x = r() * size
      const y = r() * size
      const rx = 18 + r() * 42
      const ry = 8 + r() * 18
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(182,210,245,0.22)'
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, r() * 0.4, 0, Math.PI * 2)
      ctx.fill()
    }
    // Fine ice crystal flecks
    for (let i = 0; i < 1400; i++) {
      const x = r() * size
      const y = r() * size
      ctx.fillStyle = r() > 0.25 ? 'rgba(255,255,255,0.55)' : 'rgba(170,205,240,0.3)'
      ctx.fillRect(x, y, 1.5, 1.5)
    }
  })
}

export function snowBumpTexture(repeat = 4): THREE.CanvasTexture {
  return makeTexture('snow-bump', 256, false, repeat, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const r = rng(102)
    for (let i = 0; i < 70; i++) {
      const x = r() * size
      const y = r() * size
      const rad = 10 + r() * 28
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
      const v = r() > 0.5 ? 'rgba(210,210,210,0.25)' : 'rgba(70,70,70,0.22)'
      g.addColorStop(0, v)
      g.addColorStop(1, 'rgba(128,128,128,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(235,235,235,0.22)' : 'rgba(55,55,55,0.18)'
      ctx.fillRect(r() * size, r() * size, 2, 2)
    }
  })
}

/** Natural timber grain texture for trunks, fences, benches, and logs. */
export function woodTexture(baseHex = '#8a5a33', repeat = 1): THREE.CanvasTexture {
  return makeTexture(`wood-${baseHex}`, 256, true, repeat, (ctx, size) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, size, size)
    const r = rng(203)
    // Longitudinal wood fibers
    for (let i = 0; i < 160; i++) {
      const x = r() * size
      const w = 1 + r() * 3.5
      ctx.fillStyle = r() > 0.45 ? 'rgba(38,20,8,0.18)' : 'rgba(255,220,175,0.12)'
      ctx.fillRect(x, 0, w, size)
    }
    // Wavy growth rings / knots
    for (let k = 0; k < 5; k++) {
      const kx = r() * size
      const ky = r() * size
      for (let ring = 1; ring <= 4; ring++) {
        ctx.strokeStyle = 'rgba(34,18,6,0.22)'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.ellipse(kx, ky, ring * 4, ring * 11, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  })
}

export function woodBumpTexture(repeat = 1): THREE.CanvasTexture {
  return makeTexture('wood-bump', 256, false, repeat, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const r = rng(204)
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(215,215,215,0.22)' : 'rgba(45,45,45,0.24)'
      ctx.fillRect(r() * size, 0, 1 + r() * 2.5, size)
    }
  })
}

/** Layered pine needle / leaf foliage texture. */
export function foliageTexture(baseHex = '#1f8a4c', repeat = 2): THREE.CanvasTexture {
  return makeTexture(`foliage-${baseHex}`, 256, true, repeat, (ctx, size) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, size, size)
    const r = rng(305)
    for (let i = 0; i < 1900; i++) {
      const x = r() * size
      const y = r() * size
      const len = 5 + r() * 8
      const ang = r() * Math.PI * 2
      ctx.strokeStyle = r() > 0.42 ? 'rgba(180,255,190,0.18)' : 'rgba(6,38,16,0.28)'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
      ctx.stroke()
    }
  })
}

export function foliageBumpTexture(repeat = 2): THREE.CanvasTexture {
  return makeTexture('foliage-bump', 256, false, repeat, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const r = rng(306)
    for (let i = 0; i < 1600; i++) {
      const x = r() * size
      const y = r() * size
      ctx.fillStyle = r() > 0.5 ? 'rgba(220,220,220,0.28)' : 'rgba(45,45,45,0.28)'
      ctx.beginPath()
      ctx.arc(x, y, 1.5 + r() * 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

/** Festive wrapping paper with subtle diagonal foil stripes & paper grain. */
export function giftWrapTexture(baseHex: string): THREE.CanvasTexture {
  return makeTexture(`gift-${baseHex}`, 256, true, 1, (ctx, size) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, size, size)

    // Diagonal subtle sheen stripes
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = 10
    for (let i = -size; i < size * 2; i += 32) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + size, size)
      ctx.stroke()
    }
    // Fine gold-fleck dots
    const r = rng(407)
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,244,195,0.22)' : 'rgba(0,0,0,0.08)'
      ctx.fillRect(r() * size, r() * size, 2, 2)
    }
  })
}

/** Fine woven satin ribbon texture. */
export function ribbonTexture(baseHex = '#ffe999'): THREE.CanvasTexture {
  return makeTexture(`ribbon-${baseHex}`, 128, true, 1, (ctx, size) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, size, size)
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.06)'
      ctx.fillRect(0, y, size, 1.5)
    }
  })
}

/** Eggshell / brushed gold / rainbow swirl texture. */
export function eggShellTexture(variant: 'normal' | 'gold' | 'rainbow' | 'bomb'): THREE.CanvasTexture {
  return makeTexture(`egg-${variant}`, 256, true, 1, (ctx, size) => {
    const r = rng(508)
    if (variant === 'gold') {
      const g = ctx.createLinearGradient(0, 0, size, size)
      g.addColorStop(0, '#ffe885')
      g.addColorStop(0.5, '#f2b830')
      g.addColorStop(1, '#ffd452')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, size, size)
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,240,0.22)' : 'rgba(160,100,10,0.14)'
        ctx.fillRect(r() * size, r() * size, 6 + r() * 14, 1.5)
      }
      return
    }
    if (variant === 'rainbow') {
      const g = ctx.createLinearGradient(0, 0, size, size)
      g.addColorStop(0, '#ff6ec7')
      g.addColorStop(0.25, '#ffd447')
      g.addColorStop(0.5, '#5eead4')
      g.addColorStop(0.75, '#7aa7ff')
      g.addColorStop(1, '#ff7aa2')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, size, size)
      for (let i = 0; i < 180; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)'
        ctx.beginPath()
        ctx.arc(r() * size, r() * size, 2 + r() * 4, 0, Math.PI * 2)
        ctx.fill()
      }
      return
    }
    if (variant === 'bomb') {
      ctx.fillStyle = '#252131'
      ctx.fillRect(0, 0, size, size)
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)'
        ctx.fillRect(r() * size, r() * size, 3, 3)
      }
      return
    }
    // Natural speckled eggshell
    ctx.fillStyle = '#fff9ee'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = r() > 0.25 ? 'rgba(210,185,150,0.22)' : 'rgba(150,115,85,0.28)'
      ctx.beginPath()
      ctx.arc(r() * size, r() * size, 0.8 + r() * 2.1, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

export function eggBumpTexture(): THREE.CanvasTexture {
  return makeTexture('egg-bump', 128, false, 1, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const r = rng(509)
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(200,200,200,0.22)' : 'rgba(60,60,60,0.22)'
      ctx.fillRect(r() * size, r() * size, 1.5, 1.5)
    }
  })
}

/** Mineral stone/rock texture for coastal boulders and islands. */
export function stoneTexture(baseHex = '#7b8791', repeat = 1): THREE.CanvasTexture {
  return makeTexture(`stone-${baseHex}`, 256, true, repeat, (ctx, size) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, size, size)
    const r = rng(610)
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = r() > 0.45 ? 'rgba(255,255,255,0.12)' : 'rgba(20,25,30,0.2)'
      ctx.beginPath()
      ctx.arc(r() * size, r() * size, 1 + r() * 4.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

/** Wet organic mud pool texture. */
export function mudTexture(): THREE.CanvasTexture {
  return makeTexture('mud-albedo', 256, true, 1, (ctx, size) => {
    ctx.fillStyle = '#624024'
    ctx.fillRect(0, 0, size, size)
    const r = rng(711)
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(72,44,22,0.35)' : 'rgba(130,90,54,0.25)'
      ctx.beginPath()
      ctx.ellipse(r() * size, r() * size, 8 + r() * 24, 6 + r() * 18, r() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

/** Granular warm beach sand texture. */
export function sandTexture(repeat = 2): THREE.CanvasTexture {
  return makeTexture('sand-albedo', 256, true, repeat, (ctx, size) => {
    ctx.fillStyle = '#e8d4a2'
    ctx.fillRect(0, 0, size, size)
    const r = rng(812)
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = r() > 0.4 ? 'rgba(255,248,220,0.28)' : 'rgba(170,135,85,0.22)'
      ctx.fillRect(r() * size, r() * size, 1.5, 1.5)
    }
  })
}

export type FishScaleStyle =
  | 'tiny'
  | 'common'
  | 'clown'
  | 'silver'
  | 'koi'
  | 'treasure'
  | 'rainbow'
  | 'shark'

/** Overlapping realistic fish scales, dorsal-to-belly shading, and species markings. */
export function fishScaleTexture(style: FishScaleStyle): THREE.CanvasTexture {
  return makeTexture(`fish-scale-${style}`, 256, true, 1, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, 0, size)
    if (style === 'tiny') {
      g.addColorStop(0, '#123e7a')
      g.addColorStop(0.45, '#29b6f6')
      g.addColorStop(0.55, '#ef4444')
      g.addColorStop(1, '#e2f1ff')
    } else if (style === 'common') {
      g.addColorStop(0, '#3e5c3a')
      g.addColorStop(0.5, '#7c9a6d')
      g.addColorStop(1, '#e8eef2')
    } else if (style === 'clown') {
      g.addColorStop(0, '#f97316')
      g.addColorStop(0.55, '#fb923c')
      g.addColorStop(1, '#ffedd5')
    } else if (style === 'silver') {
      g.addColorStop(0, '#2c4c6e')
      g.addColorStop(0.42, '#9ec5e0')
      g.addColorStop(1, '#f1f7fc')
    } else if (style === 'koi') {
      g.addColorStop(0, '#f8fafc')
      g.addColorStop(0.5, '#fff7ed')
      g.addColorStop(1, '#fef3c7')
    } else if (style === 'treasure') {
      g.addColorStop(0, '#b91c1c')
      g.addColorStop(0.5, '#f59e0b')
      g.addColorStop(1, '#fef08a')
    } else if (style === 'rainbow') {
      g.addColorStop(0, '#ec4899')
      g.addColorStop(0.33, '#facc15')
      g.addColorStop(0.66, '#2dd4bf')
      g.addColorStop(1, '#60a5fa')
    } else {
      // shark
      g.addColorStop(0, '#334155')
      g.addColorStop(0.55, '#64748b')
      g.addColorStop(0.65, '#e2e8f0')
      g.addColorStop(1, '#f8fafc')
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)

    if (style === 'clown') {
      // Crisp white bands with black outlines
      for (const bx of [0.26, 0.54, 0.8]) {
        const x = bx * size
        const bw = size * 0.11
        ctx.fillStyle = '#1e1b18'
        ctx.fillRect(x - bw * 0.62, 0, bw * 1.24, size)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(x - bw * 0.5, 0, bw, size)
      }
    } else if (style === 'koi') {
      // Marbled vermilion & gold koi patches
      const r = rng(901)
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(234,64,32,0.86)' : 'rgba(245,175,25,0.82)'
        ctx.beginPath()
        ctx.ellipse(r() * size, r() * size * 0.75, 22 + r() * 28, 14 + r() * 20, r() * 1.5, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (style === 'common') {
      // Trout speckles
      const r = rng(902)
      for (let i = 0; i < 85; i++) {
        ctx.fillStyle = 'rgba(28,36,24,0.42)'
        ctx.beginPath()
        ctx.arc(r() * size, r() * size * 0.68, 1.5 + r() * 2.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Overlapping scale arcs (skip heavy scales on smooth shark skin)
    if (style !== 'shark') {
      const stepX = 18
      const stepY = 14
      ctx.lineWidth = 1.2
      for (let row = 0; row <= size / stepY + 1; row++) {
        const offsetX = (row % 2) * (stepX * 0.5)
        for (let col = -1; col <= size / stepX + 1; col++) {
          const cx = col * stepX + offsetX
          const cy = row * stepY
          ctx.strokeStyle = 'rgba(255,255,255,0.24)'
          ctx.beginPath()
          ctx.arc(cx, cy, 9, 0.15 * Math.PI, 0.85 * Math.PI)
          ctx.stroke()
          ctx.strokeStyle = 'rgba(0,0,0,0.14)'
          ctx.beginPath()
          ctx.arc(cx, cy + 1.5, 9, 0.15 * Math.PI, 0.85 * Math.PI)
          ctx.stroke()
        }
      }
    }
  })
}

export function fishScaleBumpTexture(): THREE.CanvasTexture {
  return makeTexture('fish-scale-bump', 256, false, 1, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const stepX = 18
    const stepY = 14
    ctx.lineWidth = 2.2
    for (let row = 0; row <= size / stepY + 1; row++) {
      const offsetX = (row % 2) * (stepX * 0.5)
      for (let col = -1; col <= size / stepX + 1; col++) {
        const cx = col * stepX + offsetX
        const cy = row * stepY
        ctx.strokeStyle = 'rgba(235,235,235,0.55)'
        ctx.beginPath()
        ctx.arc(cx, cy, 9, 0.15 * Math.PI, 0.85 * Math.PI)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(40,40,40,0.45)'
        ctx.beginPath()
        ctx.arc(cx, cy + 2, 9, 0.15 * Math.PI, 0.85 * Math.PI)
        ctx.stroke()
      }
    }
  })
}

let oceanNormalCache: THREE.DataTexture | null = null

/** Seamless tileable tangent-space normal map for realistic high-frequency ocean ripples. */
export function oceanNormalTexture(): THREE.DataTexture {
  if (oceanNormalCache) return oceanNormalCache
  const size = 256
  const heights = new Float32Array(size * size)
  const r = rng(1337)
  // Sum 24 periodic wave components (integer frequencies guarantee seamless 0..size wrapping)
  const comps: { fx: number; fy: number; amp: number; ph: number }[] = []
  for (let i = 0; i < 32; i++) {
    const fx = Math.round((r() - 0.5) * 32)
    const fy = Math.round((r() - 0.5) * 32)
    if (fx === 0 && fy === 0) continue
    const freqMag = Math.hypot(fx, fy)
    if (freqMag < 5) continue
    comps.push({ fx, fy, amp: 1 / (1 + freqMag * 0.35), ph: r() * Math.PI * 2 })
  }

  const tau = Math.PI * 2
  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      let h = 0
      for (const c of comps) {
        h += Math.sin(tau * (c.fx * u + c.fy * v) + c.ph) * c.amp
      }
      heights[y * size + x] = h
    }
  }

  const data = new Uint8Array(size * size * 4)
  const strength = 0.95
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size
    const yp = (y + 1) % size
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size
      const xp = (x + 1) % size
      const dx = (heights[y * size + xp]! - heights[y * size + xm]!) * strength
      const dy = (heights[yp * size + x]! - heights[ym * size + x]!) * strength
      const len = Math.hypot(dx, dy, 1)
      const idx = (y * size + x) * 4
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255)
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255)
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255)
      data[idx + 3] = 255
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.NoColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  oceanNormalCache = tex
  return tex
}
