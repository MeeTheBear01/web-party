export const EGG_HALF_W = 9.4
export const EGG_HALF_D = 6.4

export type EggObstacle = {
  x: number
  z: number
  halfX: number
  halfZ: number
  /** `bench` = wooden bench with a blue bear banner, `barrier` = plank barrier with chevron arrows. */
  kind: 'bench' | 'barrier'
}

export type EggBush = {
  x: number
  z: number
  radius: number
}

export type EggBoostPad = {
  x: number
  z: number
  radius: number
  dirX: number
  dirZ: number
  /** `portal` = round glowing center portal, `arrow` = ">>" chevron pad. */
  style: 'portal' | 'arrow'
}

export type EggStarPlatform = {
  x: number
  z: number
  radius: number
}

export type EggNestSpot = {
  x: number
  z: number
  radius: number
}

/** Benches (with bear banners) around the center and plank barriers on the vertical path. */
export const EGG_OBSTACLES: readonly EggObstacle[] = [
  { x: -4.2, z: -1.8, halfX: 1.25, halfZ: 0.3, kind: 'bench' },
  { x: 4.2, z: -1.8, halfX: 1.25, halfZ: 0.3, kind: 'bench' },
  { x: -4.2, z: 1.8, halfX: 1.25, halfZ: 0.3, kind: 'bench' },
  { x: 4.2, z: 1.8, halfX: 1.25, halfZ: 0.3, kind: 'bench' },
  { x: 0, z: -3.9, halfX: 0.38, halfZ: 1.05, kind: 'barrier' },
  { x: 0, z: 3.9, halfX: 0.38, halfZ: 1.05, kind: 'barrier' },
]

/** Walk-through flower bushes where eggs and chicks like to hide. */
export const EGG_BUSHES: readonly EggBush[] = [
  { x: -7.0, z: -0.5, radius: 1.0 },
  { x: 7.0, z: -0.2, radius: 1.0 },
  { x: -2.6, z: -4.9, radius: 0.85 },
  { x: 4.6, z: -4.9, radius: 0.85 },
  { x: -3.4, z: 5.0, radius: 0.9 },
  { x: 4.4, z: 5.0, radius: 0.9 },
]

/** Speed boost pads: the glowing center portal and two ">>" arrow pads near the side fences. */
export const EGG_BOOST_PADS: readonly EggBoostPad[] = [
  { x: 0, z: 0, radius: 0.8, dirX: 0, dirZ: -1, style: 'portal' },
  { x: 8.1, z: 2.5, radius: 0.85, dirX: 1, dirZ: 0, style: 'arrow' },
  { x: -8.1, z: -2.5, radius: 0.85, dirX: -1, dirZ: 0, style: 'arrow' },
]

/** Dark stone star platforms with golden rims on either side of the center portal. */
export const EGG_STAR_PLATFORMS: readonly EggStarPlatform[] = [
  { x: -2.4, z: 0, radius: 1.35 },
  { x: 2.4, z: 0, radius: 1.35 },
]

/** Golden nest event spots — the star platforms light up when a bonus nest opens on them. */
export const EGG_NEST_SPOTS: readonly EggNestSpot[] = EGG_STAR_PLATFORMS.map((p) => ({
  x: p.x,
  z: p.z,
  radius: p.radius + 0.15,
}))

/**
 * Resolves circle-vs-AABB sliding collision against all map obstacles and outer bounds.
 */
export function resolveEggObstacles(
  x: number,
  z: number,
  radius = 0.42,
): { x: number; z: number } {
  let px = Math.min(EGG_HALF_W - radius, Math.max(-EGG_HALF_W + radius, x))
  let pz = Math.min(EGG_HALF_D - radius, Math.max(-EGG_HALF_D + radius, z))

  for (const ob of EGG_OBSTACLES) {
    const cx = Math.min(ob.x + ob.halfX, Math.max(ob.x - ob.halfX, px))
    const cz = Math.min(ob.z + ob.halfZ, Math.max(ob.z - ob.halfZ, pz))
    const dx = px - cx
    const dz = pz - cz
    const d2 = dx * dx + dz * dz
    if (d2 >= radius * radius) continue

    if (d2 > 1e-6) {
      const d = Math.sqrt(d2)
      const push = radius - d
      px += (dx / d) * push
      pz += (dz / d) * push
    } else {
      // Center is inside AABB; push out along shortest axis.
      const penX = ob.halfX + radius - Math.abs(px - ob.x)
      const penZ = ob.halfZ + radius - Math.abs(pz - ob.z)
      if (penX < penZ) {
        px += px >= ob.x ? penX : -penX
      } else {
        pz += pz >= ob.z ? penZ : -penZ
      }
    }
  }

  px = Math.min(EGG_HALF_W - radius, Math.max(-EGG_HALF_W + radius, px))
  pz = Math.min(EGG_HALF_D - radius, Math.max(-EGG_HALF_D + radius, pz))
  return { x: px, z: pz }
}

/** Returns true if a point is inside any obstacle AABB (with optional padding). */
export function insideEggObstacle(x: number, z: number, pad = 0.35): boolean {
  for (const ob of EGG_OBSTACLES) {
    if (Math.abs(x - ob.x) <= ob.halfX + pad && Math.abs(z - ob.z) <= ob.halfZ + pad) {
      return true
    }
  }
  return false
}
