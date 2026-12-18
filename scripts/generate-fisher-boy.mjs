/**
 * Sculpted & rigged (Skeleton + SkinnedMesh) chibi fisher GLB for web-party.
 * Matches the reference character: blue/white fish-logo cap, messy brown hair,
 * white tee under a hooded blue fishing vest with pockets, dark cargo shorts,
 * yellow hip tackle pouch, fingerless gloves, and chunky blue/white/yellow sneakers.
 *
 * Run: node scripts/generate-fisher-boy.mjs
 */
import { Blob } from 'node:buffer'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

globalThis.Blob ??= Blob
globalThis.FileReader ??= class FileReader {
  readAsArrayBuffer(blob) {
    setTimeout(() => {
      void blob.arrayBuffer().then((result) => {
        this.result = result
        if (typeof this.onloadend === 'function') this.onloadend()
        if (typeof this.onload === 'function') this.onload({ target: { result } })
      })
    }, 0)
  }
}

const __dir = dirname(fileURLToPath(import.meta.url))
const outPath = join(__dir, '../public/models/fisher-boy.glb')

const C = {
  skin: 0xffd0ad,
  skinShadow: 0xf4b28a,
  blush: 0xff8c9c,
  hair: 0x4e2d1b,
  hairDark: 0x381e10,
  eyeDark: 0x221410,
  eyeAmber: 0x9e5822,
  mouthDark: 0x6b1d24,
  tongue: 0xe86b78,
  white: 0xf4f6fa,
  vestBlue: 0x2563c4,
  vestDark: 0x19448f,
  shorts: 0x2b3442,
  shortsDark: 0x1e2530,
  belt: 0x1a1d24,
  buckle: 0xc2cad6,
  pouchYellow: 0xf2b729,
  pouchDark: 0xc98d14,
  glove: 0x232732,
  shoeSole: 0x232936,
  rod: 0x2a1810,
}

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.58,
    metalness: opts.metalness ?? 0,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  })
}

/** Transform a geometry in-place and ensure it is non-indexed/compatible for merging. */
function prepGeo(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  g.deleteAttribute('uv')
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  )
  g.applyMatrix4(m)
  g.computeVertexNormals()
  return g
}

/** Merge an array of BufferGeometries safely. */
function mergeParts(parts) {
  const valid = parts.filter(Boolean)
  const merged = mergeGeometries(valid, false)
  merged.computeVertexNormals()
  return merged
}

/**
 * Deform a sphere into a cute chibi head: fuller cheeks, softly tapered chin.
 */
function makeSculptedHeadGeo() {
  const geo = new THREE.SphereGeometry(0.29, 32, 24)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    // Slightly wider horizontally, slightly squashed vertically
    x *= 1.05
    y *= 0.94
    z *= 0.98
    // Plump cheeks in lower front hemisphere
    if (y < 0.04 && y > -0.22 && z > 0) {
      const cheekFactor = Math.sin(Math.min(1, (0.04 - y) / 0.26) * Math.PI)
      x *= 1 + 0.065 * cheekFactor
      z += 0.018 * cheekFactor * Math.max(0, 1 - Math.abs(x) / 0.28)
    }
    // Gentle chin taper at bottom
    if (y < -0.18) {
      const t = Math.min(1, (-0.18 - y) / 0.12)
      x *= 1 - 0.12 * t
      z *= 1 - 0.08 * t
    }
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return prepGeo(geo)
}

/**
 * Create a curved, tapered hair lock (bangs / sideburns / back spikes).
 */
function makeHairTuft(radius, length, bendX = 0.25, bendZ = 0.15) {
  const geo = new THREE.ConeGeometry(radius, length, 10, 6)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    // t = 0 at base (-length/2), 1 at tip (+length/2)
    const t = (y + length * 0.5) / length
    z += Math.sin(t * Math.PI * 0.5) * bendZ * length
    x += t * t * bendX * length
    // Flatten slightly into a ribbon-like lock
    z *= 0.65
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return geo
}

/**
 * Create a curved baseball cap visor/brim.
 */
function makeCapBrimGeo() {
  const geo = new THREE.CylinderGeometry(0.32, 0.34, 0.024, 24, 2, false, -Math.PI * 0.42, Math.PI * 0.84)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    // Extend forward in +Z and curve slightly downward at the edges
    const forward = Math.max(0, z)
    z += forward * 0.42
    y -= (x * x) * 0.28
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return prepGeo(geo)
}

// ============================================================================
// 1. SKELETON / BONE HIERARCHY
// ============================================================================
const bob = new THREE.Group()
bob.name = 'bob'

const hips = new THREE.Bone()
hips.name = 'hips'
hips.position.set(0, 0.46, 0)
bob.add(hips)

const torso = new THREE.Bone()
torso.name = 'torso'
torso.position.set(0, 0.12, 0) // world y = 0.58
hips.add(torso)

const neck = new THREE.Bone()
neck.name = 'neck'
neck.position.set(0, 0.28, 0) // world y = 0.86
torso.add(neck)

const head = new THREE.Bone()
head.name = 'head'
head.position.set(0, 0.24, 0) // world y = 1.10
neck.add(head)

// Arms
const armL = new THREE.Bone()
armL.name = 'armL'
armL.position.set(-0.225, 0.21, 0) // world (-0.225, 0.79, 0)
torso.add(armL)

const forearmL = new THREE.Bone()
forearmL.name = 'forearmL'
forearmL.position.set(0, -0.14, 0) // world (-0.225, 0.65, 0)
armL.add(forearmL)

const handL = new THREE.Bone()
handL.name = 'handL'
handL.position.set(0, -0.13, 0) // world (-0.225, 0.52, 0)
forearmL.add(handL)

const armR = new THREE.Bone()
armR.name = 'armR'
armR.position.set(0.225, 0.21, 0) // world (0.225, 0.79, 0)
torso.add(armR)

const forearmR = new THREE.Bone()
forearmR.name = 'forearmR'
forearmR.position.set(0, -0.14, 0) // world (0.225, 0.65, 0)
armR.add(forearmR)

const handR = new THREE.Bone()
handR.name = 'handR'
handR.position.set(0, -0.13, 0) // world (0.225, 0.52, 0)
forearmR.add(handR)

// Reel mount — procedural reel handle attaches here in Kid.tsx
const reelMount = new THREE.Object3D()
reelMount.name = 'reelMount'
reelMount.position.set(0.02, -0.02, -0.11)
reelMount.rotation.set(0.55, 0.02, -0.06)
handR.add(reelMount)

// Legs
const legL = new THREE.Bone()
legL.name = 'legL'
legL.position.set(-0.105, -0.06, 0) // world (-0.105, 0.40, 0)
hips.add(legL)

const shinL = new THREE.Bone()
shinL.name = 'shinL'
shinL.position.set(0, -0.16, 0) // world (-0.105, 0.24, 0)
legL.add(shinL)

const footL = new THREE.Bone()
footL.name = 'footL'
footL.position.set(0, -0.15, 0) // world (-0.105, 0.09, 0)
shinL.add(footL)

const legR = new THREE.Bone()
legR.name = 'legR'
legR.position.set(0.105, -0.06, 0) // world (0.105, 0.40, 0)
hips.add(legR)

const shinR = new THREE.Bone()
shinR.name = 'shinR'
shinR.position.set(0, -0.16, 0) // world (0.105, 0.24, 0)
legR.add(shinR)

const footR = new THREE.Bone()
footR.name = 'footR'
footR.position.set(0, -0.15, 0) // world (0.105, 0.09, 0)
shinR.add(footR)

bob.updateMatrixWorld(true)

const ALL_BONES = [
  hips, torso, neck, head,
  armL, forearmL, handL,
  armR, forearmR, handR,
  legL, shinL, footL,
  legR, shinR, footR,
]
const BONE_INDEX = Object.fromEntries(ALL_BONES.map((b, i) => [b.name, i]))
const skeleton = new THREE.Skeleton(ALL_BONES)

/**
 * Bind a world-space BufferGeometry into a SkinnedMesh using a custom weight function
 * `(x, y, z) => Array<[boneName, weight]>`.
 */
function createSkinnedMesh(name, geo, mat, weightFn) {
  const pos = geo.attributes.position
  const count = pos.count
  const skinIndices = new Uint16Array(count * 4)
  const skinWeights = new Float32Array(count * 4)

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const pairs = weightFn(x, y, z)
    let sum = 0
    for (let k = 0; k < Math.min(4, pairs.length); k++) sum += pairs[k][1]
    const norm = sum > 0 ? 1 / sum : 1
    for (let k = 0; k < 4; k++) {
      if (k < pairs.length && pairs[k][1] > 0) {
        skinIndices[i * 4 + k] = BONE_INDEX[pairs[k][0]]
        skinWeights[i * 4 + k] = pairs[k][1] * norm
      } else {
        skinIndices[i * 4 + k] = 0
        skinWeights[i * 4 + k] = 0
      }
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4))

  const sm = new THREE.SkinnedMesh(geo, mat)
  sm.name = name
  sm.castShadow = true
  sm.receiveShadow = true
  sm.bind(skeleton)
  return sm
}

// Smooth linear blend helper
const clamp01 = (v) => Math.max(0, Math.min(1, v))
const smoothstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

// Weight functions for each region (vertices are in world/bob space)
function torsoWeight(_x, y) {
  const t = smoothstep(0.47, 0.62, y)
  return [['hips', 1 - t], ['torso', t]]
}

function headWeight() {
  return [['head', 1]]
}

function armWeight(side) {
  const upper = side < 0 ? 'armL' : 'armR'
  const fore = side < 0 ? 'forearmL' : 'forearmR'
  const hand = side < 0 ? 'handL' : 'handR'
  return (x, y) => {
    // Shoulder blend into torso near inner edge
    const shoulderBlend = smoothstep(0.16, 0.24, Math.abs(x))
    const elbowT = smoothstep(0.69, 0.61, y) // 0 above elbow, 1 below
    const wristT = smoothstep(0.56, 0.50, y) // 0 above wrist, 1 at hand
    const wTorso = 1 - shoulderBlend
    const wUpper = shoulderBlend * (1 - elbowT)
    const wFore = shoulderBlend * elbowT * (1 - wristT)
    const wHand = shoulderBlend * wristT
    return [['torso', wTorso], [upper, wUpper], [fore, wFore], [hand, wHand]]
  }
}

function legWeight(side) {
  const thigh = side < 0 ? 'legL' : 'legR'
  const shin = side < 0 ? 'shinL' : 'shinR'
  const foot = side < 0 ? 'footL' : 'footR'
  return (_x, y) => {
    const hipT = smoothstep(0.45, 0.37, y)
    const kneeT = smoothstep(0.28, 0.20, y)
    const ankleT = smoothstep(0.14, 0.09, y)
    return [
      ['hips', 1 - hipT],
      [thigh, hipT * (1 - kneeT)],
      [shin, kneeT * (1 - ankleT)],
      [foot, ankleT],
    ]
  }
}

// ============================================================================
// 2. SCULPTED GEOMETRY BY MATERIAL GROUP
// ============================================================================

// --- SKIN (Head, Ears, Neck, Forearms, Calves, Fingertips) ---
const skinHeadParts = [
  // Sculpted chibi head at y = 1.10
  prepGeo(makeSculptedHeadGeo(), 0, 1.10, 0),
  // Ears
  prepGeo(new THREE.SphereGeometry(0.056, 12, 10), -0.295, 1.07, -0.01, 0, 0, 0.15, 0.52, 0.95, 0.8),
  prepGeo(new THREE.SphereGeometry(0.056, 12, 10), 0.295, 1.07, -0.01, 0, 0, -0.15, 0.52, 0.95, 0.8),
  // Cute small nose
  prepGeo(new THREE.SphereGeometry(0.023, 10, 8), 0, 1.06, 0.295, 0, 0, 0, 1.1, 0.85, 0.9),
]
bob.add(createSkinnedMesh('HeadSkin', mergeParts(skinHeadParts), std(C.skin, { roughness: 0.55 }), headWeight))

// Neck skin
bob.add(
  createSkinnedMesh(
    'NeckSkin',
    prepGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.16, 14), 0, 0.86, 0),
    std(C.skin, { roughness: 0.55 }),
    (_x, y) => {
      const t = smoothstep(0.80, 0.92, y)
      return [['torso', 1 - t], ['neck', t * 0.6], ['head', t * 0.4]]
    },
  ),
)

// Forearms & fingertips (Left & Right)
for (const side of [-1, 1]) {
  const ax = side * 0.225
  const armSkin = mergeParts([
    // Forearm
    prepGeo(new THREE.CapsuleGeometry(0.044, 0.11, 6, 12), ax, 0.61, 0),
    // Exposed fingertips peeking out of fingerless gloves
    prepGeo(new THREE.SphereGeometry(0.022, 8, 8), ax - side * 0.01, 0.465, 0.02),
    prepGeo(new THREE.SphereGeometry(0.020, 8, 8), ax + side * 0.015, 0.468, 0.022),
  ])
  bob.add(createSkinnedMesh(side < 0 ? 'ArmSkinL' : 'ArmSkinR', armSkin, std(C.skin, { roughness: 0.55 }), armWeight(side)))
}

// Lower legs / calves (Left & Right)
for (const side of [-1, 1]) {
  const lx = side * 0.105
  const legSkin = mergeParts([
    prepGeo(new THREE.CapsuleGeometry(0.056, 0.13, 6, 12), lx, 0.20, 0),
  ])
  bob.add(createSkinnedMesh(side < 0 ? 'LegSkinL' : 'LegSkinR', legSkin, std(C.skin, { roughness: 0.55 }), legWeight(side)))
}

// --- FACIAL FEATURES (Blush, Eyes, Brows, Mouth) ---
const blushParts = [
  prepGeo(new THREE.SphereGeometry(0.046, 10, 8), -0.175, 1.025, 0.235, 0, -0.35, 0, 1.15, 0.62, 0.35),
  prepGeo(new THREE.SphereGeometry(0.046, 10, 8), 0.175, 1.025, 0.235, 0, 0.35, 0, 1.15, 0.62, 0.35),
]
bob.add(createSkinnedMesh('Blush', mergeParts(blushParts), std(C.blush, { roughness: 0.85 }), headWeight))

// Eyes (Sclera + Dark Iris + Amber Iris + Highlights + Upper Eyelash)
const scleraParts = []
const eyeDarkParts = []
const eyeAmberParts = []
const eyeHighlightParts = []

for (const s of [-1, 1]) {
  const ex = s * 0.108
  const ey = 1.095
  const ez = 0.252
  const yaw = s * 0.18
  // White sclera
  scleraParts.push(prepGeo(new THREE.SphereGeometry(0.056, 14, 12), ex, ey, ez, 0, yaw, 0, 1.02, 1.18, 0.5))
  // Dark outer iris + upper lash
  eyeDarkParts.push(prepGeo(new THREE.SphereGeometry(0.044, 14, 12), ex, ey, ez + 0.012, 0, yaw, 0, 0.96, 1.18, 0.45))
  // Upper eyelash arch
  eyeDarkParts.push(
    prepGeo(new THREE.TorusGeometry(0.046, 0.008, 6, 14, Math.PI * 0.85), ex, ey + 0.01, ez + 0.016, 0.1, yaw, Math.PI * 0.075),
  )
  // Warm amber lower iris glow
  eyeAmberParts.push(prepGeo(new THREE.SphereGeometry(0.032, 12, 10), ex, ey - 0.012, ez + 0.018, 0, yaw, 0, 0.95, 0.85, 0.4))
  // Large specular highlight + small secondary highlight
  eyeHighlightParts.push(prepGeo(new THREE.SphereGeometry(0.014, 8, 8), ex + 0.015, ey + 0.02, ez + 0.028, 0, 0, 0, 1, 1, 0.5))
  eyeHighlightParts.push(prepGeo(new THREE.SphereGeometry(0.007, 6, 6), ex - 0.013, ey - 0.016, ez + 0.028, 0, 0, 0, 1, 1, 0.5))
}

bob.add(createSkinnedMesh('EyeSclera', mergeParts(scleraParts), std(C.white, { roughness: 0.2 }), headWeight))
bob.add(createSkinnedMesh('EyeDark', mergeParts(eyeDarkParts), std(C.eyeDark, { roughness: 0.15 }), headWeight))
bob.add(createSkinnedMesh('EyeAmber', mergeParts(eyeAmberParts), std(C.eyeAmber, { roughness: 0.2 }), headWeight))
bob.add(
  createSkinnedMesh(
    'EyeHighlights',
    mergeParts(eyeHighlightParts),
    std(0xffffff, { roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.2 }),
    headWeight,
  ),
)

// Cheerful open smile (dark mouth + teeth + pink tongue)
bob.add(
  createSkinnedMesh(
    'MouthDark',
    prepGeo(new THREE.SphereGeometry(0.054, 14, 10), 0, 0.985, 0.258, 0.15, 0, 0, 1.22, 0.72, 0.45),
    std(C.mouthDark, { roughness: 0.45 }),
    headWeight,
  ),
)
bob.add(
  createSkinnedMesh(
    'MouthTeeth',
    prepGeo(new THREE.BoxGeometry(0.072, 0.018, 0.02), 0, 1.005, 0.274, 0.15, 0, 0),
    std(0xffffff, { roughness: 0.25 }),
    headWeight,
  ),
)
bob.add(
  createSkinnedMesh(
    'MouthTongue',
    prepGeo(new THREE.SphereGeometry(0.032, 10, 8), 0, 0.968, 0.272, 0, 0, 0, 1.15, 0.55, 0.5),
    std(C.tongue, { roughness: 0.5 }),
    headWeight,
  ),
)

// --- HAIR & EYEBROWS ---
const hairParts = [
  // Eyebrows
  prepGeo(new THREE.CapsuleGeometry(0.012, 0.044, 4, 8), -0.108, 1.185, 0.268, 0, 0.18, Math.PI * 0.5 + 0.15),
  prepGeo(new THREE.CapsuleGeometry(0.012, 0.044, 4, 8), 0.108, 1.185, 0.268, 0, -0.18, Math.PI * 0.5 - 0.15),
  // Back & top hair base under cap
  prepGeo(new THREE.SphereGeometry(0.305, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 1.12, -0.02, -0.58, 0, 0),
  // Front messy bangs (5 distinct tufts sweeping across forehead)
  prepGeo(makeHairTuft(0.068, 0.19, -0.25, 0.22), -0.15, 1.24, 0.21, 0.85, -0.3, 2.75),
  prepGeo(makeHairTuft(0.074, 0.21, -0.12, 0.25), -0.055, 1.255, 0.23, 0.92, -0.1, 2.95),
  prepGeo(makeHairTuft(0.072, 0.20, 0.15, 0.25), 0.055, 1.255, 0.23, 0.92, 0.1, -2.95),
  prepGeo(makeHairTuft(0.066, 0.18, 0.28, 0.20), 0.155, 1.24, 0.21, 0.85, 0.3, -2.75),
  // Sideburns in front of ears
  prepGeo(makeHairTuft(0.052, 0.16, 0.05, 0.05), -0.265, 1.11, 0.10, 0.2, 0, 2.95),
  prepGeo(makeHairTuft(0.052, 0.16, -0.05, 0.05), 0.265, 1.11, 0.10, 0.2, 0, -2.95),
  // Back spiky tufts below cap
  prepGeo(makeHairTuft(0.075, 0.18, -0.2, -0.25), -0.16, 0.99, -0.24, -0.5, 0.2, 2.7),
  prepGeo(makeHairTuft(0.085, 0.19, 0, -0.28), 0, 0.97, -0.26, -0.55, 0, Math.PI),
  prepGeo(makeHairTuft(0.075, 0.18, 0.2, -0.25), 0.16, 0.99, -0.24, -0.5, -0.2, -2.7),
]
bob.add(createSkinnedMesh('Hair', mergeParts(hairParts), std(C.hair, { roughness: 0.72 }), headWeight))

// --- BASEBALL CAP (White front panel + Blue back/brim + Blue fish logo) ---
// Cap sits tilted slightly back on the head
const capWhiteParts = [
  // Front crown panel (white)
  prepGeo(
    new THREE.SphereGeometry(0.288, 18, 12, Math.PI * 0.22, Math.PI * 0.56, 0, Math.PI * 0.48),
    0, 1.215, 0.01, -0.14, 0, 0, 1.04, 0.95, 1.06,
  ),
]
bob.add(createSkinnedMesh('CapWhite', mergeParts(capWhiteParts), std(C.white, { roughness: 0.55 }), headWeight))

const capBlueParts = [
  // Back & side crown panels (blue)
  prepGeo(
    new THREE.SphereGeometry(0.290, 20, 12, Math.PI * 0.76, Math.PI * 1.48, 0, Math.PI * 0.50),
    0, 1.215, 0.01, -0.14, 0, 0, 1.04, 0.95, 1.06,
  ),
  // Top button
  prepGeo(new THREE.SphereGeometry(0.026, 10, 8), 0, 1.485, -0.03, 0, 0, 0, 1, 0.6, 1),
  // Curved visor / brim
  prepGeo(makeCapBrimGeo(), 0, 1.235, 0.04, 0.08, 0, 0),
  // Fish logo on white front panel (body + tail)
  prepGeo(new THREE.SphereGeometry(0.048, 12, 10), -0.008, 1.355, 0.295, -0.25, 0, 0, 1.35, 0.8, 0.25),
  prepGeo(new THREE.ConeGeometry(0.036, 0.05, 4), 0.056, 1.355, 0.288, -0.25, 0, Math.PI * 0.5, 0.9, 1, 0.25),
]
bob.add(createSkinnedMesh('CapBlue', mergeParts(capBlueParts), std(C.vestBlue, { roughness: 0.52 }), headWeight))

// --- TORSO: WHITE T-SHIRT + BLUE HOODED VEST + POCKETS ---
const shirtParts = [
  // Main white t-shirt torso
  prepGeo(new THREE.CapsuleGeometry(0.165, 0.22, 8, 16), 0, 0.65, 0, 0, 0, 0, 1.05, 1, 0.88),
  // Short sleeves on left & right shoulders
  prepGeo(new THREE.CylinderGeometry(0.068, 0.074, 0.11, 14), -0.225, 0.755, 0, 0, 0, 0.18),
  prepGeo(new THREE.CylinderGeometry(0.068, 0.074, 0.11, 14), 0.225, 0.755, 0, 0, 0, -0.18),
]
bob.add(
  createSkinnedMesh('ShirtWhite', mergeParts(shirtParts), std(C.white, { roughness: 0.65 }), (x, y) => {
    if (Math.abs(x) > 0.185 && y > 0.68) return armWeight(x < 0 ? -1 : 1)(x, y)
    return torsoWeight(x, y)
  }),
)

// Blue Fishing Vest (open front panels, back panel, hood)
const vestParts = [
  // Left & Right front vest panels
  prepGeo(new THREE.BoxGeometry(0.125, 0.29, 0.17), -0.105, 0.64, 0.035, 0, 0.08, 0),
  prepGeo(new THREE.BoxGeometry(0.125, 0.29, 0.17), 0.105, 0.64, 0.035, 0, -0.08, 0),
  // Back vest panel
  prepGeo(new THREE.BoxGeometry(0.34, 0.30, 0.14), 0, 0.645, -0.085),
  // Shoulder straps
  prepGeo(new THREE.BoxGeometry(0.10, 0.06, 0.18), -0.13, 0.80, 0, 0, 0, 0.12),
  prepGeo(new THREE.BoxGeometry(0.10, 0.06, 0.18), 0.13, 0.80, 0, 0, 0, -0.12),
  // Draped hood on back of neck/shoulders
  prepGeo(new THREE.TorusGeometry(0.125, 0.045, 8, 16, Math.PI * 1.3), 0, 0.82, -0.04, Math.PI * 0.42, 0, -Math.PI * 0.15),
  prepGeo(new THREE.SphereGeometry(0.135, 14, 10), 0, 0.77, -0.155, 0.3, 0, 0, 1.1, 0.75, 0.75),
]
bob.add(createSkinnedMesh('VestBlue', mergeParts(vestParts), std(C.vestBlue, { roughness: 0.56 }), torsoWeight))

// Darker Blue Vest Pockets (4 utility pockets)
const vestPocketParts = [
  // Upper chest pockets
  prepGeo(new THREE.BoxGeometry(0.08, 0.075, 0.036), -0.105, 0.70, 0.125),
  prepGeo(new THREE.BoxGeometry(0.08, 0.075, 0.036), 0.105, 0.70, 0.125),
  // Lower cargo vest pockets
  prepGeo(new THREE.BoxGeometry(0.09, 0.085, 0.044), -0.105, 0.565, 0.128),
  prepGeo(new THREE.BoxGeometry(0.09, 0.085, 0.044), 0.105, 0.565, 0.128),
]
bob.add(createSkinnedMesh('VestPockets', mergeParts(vestPocketParts), std(C.vestDark, { roughness: 0.6 }), torsoWeight))

// --- CARGO SHORTS + BELT + BUCKLE + YELLOW TACKLE POUCH ---
const shortsParts = [
  // Pelvis / hip wrap
  prepGeo(new THREE.CylinderGeometry(0.175, 0.185, 0.14, 16), 0, 0.46, 0, 0, 0, 0, 1.05, 1, 0.9),
  // Left & right short legs
  prepGeo(new THREE.CylinderGeometry(0.088, 0.098, 0.16, 14), -0.105, 0.35, 0),
  prepGeo(new THREE.CylinderGeometry(0.088, 0.098, 0.16, 14), 0.105, 0.35, 0),
  // Side cargo pockets on shorts
  prepGeo(new THREE.BoxGeometry(0.03, 0.08, 0.09), -0.195, 0.35, 0),
  prepGeo(new THREE.BoxGeometry(0.03, 0.08, 0.09), 0.195, 0.35, 0),
]
bob.add(
  createSkinnedMesh('Shorts', mergeParts(shortsParts), std(C.shorts, { roughness: 0.72 }), (x, y) => {
    if (y > 0.42) return [['hips', 1]]
    const t = smoothstep(0.42, 0.30, y)
    const leg = x < 0 ? 'legL' : 'legR'
    return [['hips', 1 - t], [leg, t]]
  }),
)

// Belt
bob.add(
  createSkinnedMesh(
    'Belt',
    prepGeo(new THREE.TorusGeometry(0.18, 0.022, 8, 22), 0, 0.505, 0, Math.PI * 0.5, 0, 0, 1.04, 0.9, 1),
    std(C.belt, { roughness: 0.5 }),
    torsoWeight,
  ),
)

// Metallic Buckle
bob.add(
  createSkinnedMesh(
    'BeltBuckle',
    prepGeo(new THREE.BoxGeometry(0.068, 0.048, 0.025), 0, 0.505, 0.175),
    std(C.buckle, { metalness: 0.65, roughness: 0.25 }),
    torsoWeight,
  ),
)

// Yellow Tackle Pouch on Left Hip + Chest Badge
const pouchParts = [
  prepGeo(new THREE.BoxGeometry(0.085, 0.095, 0.075), -0.20, 0.455, 0.04, 0, 0.15, -0.08),
  // Small chest badge on right vest pocket
  prepGeo(new THREE.BoxGeometry(0.04, 0.025, 0.015), 0.105, 0.72, 0.145),
]
bob.add(createSkinnedMesh('TacklePouch', mergeParts(pouchParts), std(C.pouchYellow, { roughness: 0.45 }), torsoWeight))

// --- FINGERLESS GLOVES ---
for (const side of [-1, 1]) {
  const ax = side * 0.225
  const gloveParts = [
    prepGeo(new THREE.CylinderGeometry(0.048, 0.045, 0.045, 12), ax, 0.53, 0),
    prepGeo(new THREE.SphereGeometry(0.052, 12, 10), ax, 0.495, 0.005, 0, 0, 0, 0.95, 1.05, 1.05),
    // Thumb wrap
    prepGeo(new THREE.CapsuleGeometry(0.018, 0.025, 4, 8), ax - side * 0.04, 0.495, 0.03, 0.4, 0, -side * 0.5),
  ]
  bob.add(createSkinnedMesh(side < 0 ? 'GloveL' : 'GloveR', mergeParts(gloveParts), std(C.glove, { roughness: 0.65 }), armWeight(side)))
}

// --- CHUNKY SNEAKERS (White base + Blue panels + Yellow accent + Dark sole) ---
for (const side of [-1, 1]) {
  const lx = side * 0.105
  const wf = legWeight(side)

  const shoeWhite = mergeParts([
    // Rounded toe box & main upper
    prepGeo(new THREE.SphereGeometry(0.078, 14, 10), lx, 0.068, 0.045, 0, 0, 0, 0.96, 0.62, 1.45),
    // Midsole rim
    prepGeo(new THREE.BoxGeometry(0.148, 0.026, 0.23), lx, 0.036, 0.042),
    // Laces (3 bars)
    prepGeo(new THREE.BoxGeometry(0.07, 0.014, 0.018), lx, 0.102, 0.065),
    prepGeo(new THREE.BoxGeometry(0.07, 0.014, 0.018), lx, 0.095, 0.092),
  ])
  bob.add(createSkinnedMesh(side < 0 ? 'ShoeWhiteL' : 'ShoeWhiteR', shoeWhite, std(C.white, { roughness: 0.5 }), wf))

  const shoeBlue = mergeParts([
    // Ankle collar & tongue
    prepGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.065, 14), lx, 0.105, 0.01),
    // Side panels
    prepGeo(new THREE.BoxGeometry(0.152, 0.048, 0.12), lx, 0.065, 0.01),
  ])
  bob.add(createSkinnedMesh(side < 0 ? 'ShoeBlueL' : 'ShoeBlueR', shoeBlue, std(C.vestBlue, { roughness: 0.52 }), wf))

  const shoeYellow = mergeParts([
    // Outer side chevron accent
    prepGeo(new THREE.BoxGeometry(0.018, 0.034, 0.055), lx + side * 0.074, 0.065, 0.03, 0, 0, 0),
  ])
  bob.add(createSkinnedMesh(side < 0 ? 'ShoeYellowL' : 'ShoeYellowR', shoeYellow, std(C.pouchYellow, { roughness: 0.45 }), wf))

  const shoeSole = mergeParts([
    prepGeo(new THREE.BoxGeometry(0.154, 0.024, 0.238), lx, 0.012, 0.042),
  ])
  bob.add(createSkinnedMesh(side < 0 ? 'ShoeSoleL' : 'ShoeSoleR', shoeSole, std(C.shoeSole, { roughness: 0.78 }), wf))
}

// ============================================================================
// 3. EXPORT GLB
// ============================================================================
const exporter = new GLTFExporter()
exporter
  .parseAsync(bob, { binary: true })
  .then((data) => {
    const buf = data instanceof ArrayBuffer ? Buffer.from(data) : Buffer.from(data)
    writeFileSync(outPath, buf)
    console.log(`Wrote ${outPath} (${(buf.length / 1024).toFixed(1)} KiB) with ${ALL_BONES.length} bones`)
  })
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
