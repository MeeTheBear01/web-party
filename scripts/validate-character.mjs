import { readFileSync } from 'node:fs'

globalThis.self = globalThis
globalThis.window = globalThis
if (typeof globalThis.URL.createObjectURL !== 'function') {
  globalThis.URL.createObjectURL = () => 'blob:character'
  globalThis.URL.revokeObjectURL = () => {}
}

const THREE = await import('three')
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
const { clone: cloneSkeleton } = await import('three/examples/jsm/utils/SkeletonUtils.js')

const file = readFileSync(new URL('../public/models/character/character.glb', import.meta.url))
const jsonLength = file.readUInt32LE(12)
const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8'))

const clipNames = (json.animations ?? []).map((clip) => clip.name).sort()
const expectedClips = [
  'Celebrate',
  'Fish_Aim',
  'Fish_Bite',
  'Fish_Cast',
  'Fish_Catch',
  'Fish_Idle',
  'Fish_Reel',
  'Idle',
  'Jump',
  'Look_Around',
  'Run',
  'Turn_Left',
  'Turn_Right',
  'Walk',
  'Wave',
]
const expectedMorphs = ['Angry', 'Blink_Left', 'Blink_Right', 'Happy', 'Mouth_Open', 'Sad', 'Smile', 'Surprised']

const failures = []
const check = (ok, message) => {
  if (!ok) failures.push(message)
  console.log(`${ok ? 'ok' : 'FAIL'} ${message}`)
}

check(json.asset?.version === '2.0', 'glTF 2.0')
check(!json.cameras?.length, 'no cameras')
check((json.skins ?? []).length >= 1, 'skin exists')
check((json.images ?? []).length >= 1, 'textures embedded')
check((json.materials ?? []).length >= 1, 'materials exist')
check(JSON.stringify(clipNames) === JSON.stringify(expectedClips), `clips ${clipNames.join(', ')}`)

const jointNames = new Set()
for (const skin of json.skins ?? []) {
  for (const index of skin.joints ?? []) jointNames.add(json.nodes[index]?.name)
}
for (const name of ['Root', 'Hips', 'Spine', 'Chest', 'Head', 'LeftHand', 'RightFoot', 'LeftHandIndex2', 'RightToes']) {
  check(jointNames.has(name), `bone ${name}`)
}

const loader = new GLTFLoader()
const gltf = await new Promise((resolve, reject) => {
  loader.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '', resolve, reject)
})

const driverRoot = gltf.scene
const mixer = new THREE.AnimationMixer(driverRoot)
const idle = mixer.clipAction(gltf.animations.find((clip) => clip.name === 'Idle'))
const walk = mixer.clipAction(gltf.animations.find((clip) => clip.name === 'Walk'))
idle.play()
mixer.update(1 / 30)
walk.reset().fadeIn(0.2).play()
idle.fadeOut(0.2)
mixer.update(0.1)
check(walk.isRunning() && walk.getEffectiveWeight() > 0, 'crossfade Walk is running')

const head = driverRoot.getObjectByName('Head')
const before = head.quaternion.clone()
const look = mixer.clipAction(gltf.animations.find((clip) => clip.name === 'Look_Around'))
idle.fadeOut(0.05)
walk.fadeOut(0.05)
look.reset().play()
mixer.update(0.6)
check(head.quaternion.angleTo(before) > 0.01, 'Look_Around moves the head')

const morphs = new Set()
let blinkIndex
driverRoot.traverse((obj) => {
  if (!obj.morphTargetDictionary) return
  for (const name of Object.keys(obj.morphTargetDictionary)) morphs.add(name)
  if (blinkIndex === undefined) blinkIndex = obj.morphTargetDictionary.Blink_Left
})
for (const name of expectedMorphs) check(morphs.has(name), `morph ${name}`)
check(typeof blinkIndex === 'number', 'Blink_Left is addressable')

const a = cloneSkeleton(gltf.scene)
const b = cloneSkeleton(gltf.scene)
const ma = new THREE.AnimationMixer(a)
const mb = new THREE.AnimationMixer(b)
ma.stopAllAction()
mb.stopAllAction()
ma.uncacheRoot(a)
mb.uncacheRoot(b)
check(a !== b, 'skeleton clone makes a second instance')
mixer.stopAllAction()

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('character glb validated')
