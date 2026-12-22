import { ContactShadows, Sparkles } from '@react-three/drei'
import type { EggState } from '../core/games/egg'
import type { FishState } from '../core/games/fish'
import type { PetState } from '../core/games/pet'
import { GameId } from '../core/hub'
import { PLAYER_COLORS, PlayerId } from '../core/player'
import { wx, wz } from './coords'

function Kid({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.42, 0.5, 0.32]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <sphereGeometry args={[0.28, 16, 16]} />
        <meshStandardMaterial color="#ffd8b0" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.45, 0]} castShadow>
        <boxGeometry args={[0.38, 0.1, 0.38]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  )
}

function EggPlay({ state }: { state: EggState }) {
  return (
    <>
      {[PlayerId.LEFT, PlayerId.RIGHT].map((id) => {
        const p = state.players[id]
        return <Kid key={id} x={wx(p.x)} z={wz(p.y)} color={PLAYER_COLORS[id]} />
      })}
      {state.eggs.map((egg) => (
        <mesh key={egg.id} position={[wx(egg.x), egg.points === 3 ? 0.55 : 0.42, wz(egg.y)]} castShadow>
          <sphereGeometry args={[egg.points === 3 ? 0.28 : 0.22, 20, 20]} />
          <meshStandardMaterial
            color={egg.points === 3 ? '#f2c14e' : '#9fdbff'}
            emissive={egg.points === 3 ? '#f2c14e' : '#4488ff'}
            emissiveIntensity={egg.points === 3 ? 0.35 : 0.12}
            roughness={0.25}
          />
        </mesh>
      ))}
    </>
  )
}

function FishPlay({ state }: { state: FishState }) {
  return (
    <>
      {[PlayerId.LEFT, PlayerId.RIGHT].map((id) => {
        const lane = state.lanes[id]
        const x = id === PlayerId.LEFT ? -2.4 : 2.4
        return (
          <group key={id}>
            <mesh position={[x, 0.04, 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1.8, 1.8]} />
              <meshStandardMaterial color="#3d8fcc" roughness={0.3} metalness={0.2} transparent opacity={0.85} />
            </mesh>
            {lane.bite && (
              <mesh position={[x, 0.5, -0.1]} castShadow>
                <sphereGeometry args={[0.3, 16, 16]} />
                <meshStandardMaterial color="#ffaa44" emissive="#ff8800" emissiveIntensity={0.4} />
              </mesh>
            )}
            <Kid x={x} z={1.6} color={PLAYER_COLORS[id]} />
          </group>
        )
      })}
    </>
  )
}

function PetPlay({ state }: { state: PetState }) {
  return (
    <>
      {([PlayerId.LEFT, PlayerId.RIGHT] as const).map((id) => {
        const lane = state.lanes[id]
        const x = wx(lane.x)
        const z = wz(lane.y)
        const lift = lane.happiness * 0.35
        return (
          <group key={id} position={[x, lift, z]}>
            <mesh position={[0, 0.35, 0]} castShadow>
              <boxGeometry args={[0.7, 0.45, 0.95]} />
              <meshStandardMaterial color={PLAYER_COLORS[id]} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.78, -0.25]} castShadow>
              <sphereGeometry args={[0.22, 12, 12]} />
              <meshStandardMaterial color={PLAYER_COLORS[id]} />
            </mesh>
          </group>
        )
      })}
      {state.treats.map((t) => (
        <mesh key={t.id} position={[wx(t.x), 0.25, wz(t.y)]} castShadow>
          <boxGeometry args={[0.22, 0.22, 0.22]} />
          <meshStandardMaterial color="#ff8844" emissive="#ff5500" emissiveIntensity={0.2} />
        </mesh>
      ))}
    </>
  )
}

export type PlayVisual =
  | { game: typeof GameId.EGG; egg: EggState }
  | { game: typeof GameId.FISH; fish: FishState }
  | { game: typeof GameId.PET; pet: PetState }

export function PlayArena({ play }: { play: PlayVisual }) {
  return (
    <>
      <color attach="background" args={['#070f1f']} />
      <fog attach="fog" args={['#070f1f', 10, 26]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[5, 12, 3]} intensity={1.1} castShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[11, 7.5]} />
        <meshStandardMaterial color="#eef6ff" roughness={0.9} />
      </mesh>
      <mesh position={[-5.35, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.35, 7.2]} />
        <meshStandardMaterial color="#e23d3d" transparent opacity={0.35} />
      </mesh>
      <mesh position={[5.35, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.35, 7.2]} />
        <meshStandardMaterial color="#2e9e4f" transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.06, 7.2]} />
        <meshStandardMaterial color="#9fdbff" transparent opacity={0.5} />
      </mesh>
      <ContactShadows position={[0, 0.01, 0]} opacity={0.45} scale={12} blur={2.5} />
      <Sparkles count={60} scale={[10, 2, 6]} size={1.5} speed={0.15} opacity={0.2} />
      {play.game === GameId.EGG ? (
        <EggPlay state={play.egg} />
      ) : play.game === GameId.FISH ? (
        <FishPlay state={play.fish} />
      ) : (
        <PetPlay state={play.pet} />
      )}
    </>
  )
}