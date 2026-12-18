import { PlayerId } from '../player'
import { applyDeadzone, primaryStick, type StickIntent } from './stick'

/** Chrome on Windows: Switch Joy-Con often uses standard gamepad mapping; A≈0 B≈1. */
export type PadSnapshot = {
  index: number
  id: string
  stick: StickIntent
  aDown: boolean
  bDown: boolean
}

function readPad(gp: Gamepad): PadSnapshot {
  const stick = primaryStick(
    gp.axes[0] ?? 0,
    gp.axes[1] ?? 0,
    gp.axes[2] ?? 0,
    gp.axes[3] ?? 0,
  )
  return {
    index: gp.index,
    id: gp.id,
    stick: {
      x: applyDeadzone(stick.x),
      y: applyDeadzone(stick.y),
    },
    aDown: gp.buttons[0]?.pressed ?? false,
    bDown: gp.buttons[1]?.pressed ?? false,
  }
}

export function pollPads(): PadSnapshot[] {
  const pads = navigator.getGamepads?.() ?? []
  const out: PadSnapshot[] = []
  for (const gp of pads) {
    if (gp?.connected) out.push(readPad(gp))
  }
  return out
}

export function assignPlayers(devices: PadSnapshot[]): Map<PlayerId, number> {
  const left = devices.find((d) => /Joy-Con \(L\)/i.test(d.id))
  const right = devices.find((d) => /Joy-Con \(R\)/i.test(d.id))
  const map = new Map<PlayerId, number>()
  if (left || right) {
    if (left) map.set(PlayerId.LEFT, left.index)
    if (right) map.set(PlayerId.RIGHT, right.index)
    return map
  }
  const ordered = [...devices].sort((a, b) => a.index - b.index)
  if (ordered[0]) map.set(PlayerId.LEFT, ordered[0].index)
  if (ordered[1]) map.set(PlayerId.RIGHT, ordered[1].index)
  return map
}

type EdgeTracker = { wasDown: boolean }

export class ActionEdges {
  private last = new Map<PlayerId, EdgeTracker>()

  edges(nowDown: Map<PlayerId, boolean>): Set<PlayerId> {
    const fired = new Set<PlayerId>()
    for (const player of [PlayerId.LEFT, PlayerId.RIGHT]) {
      const down = nowDown.get(player) ?? false
      const prev = this.last.get(player)?.wasDown ?? false
      if (down && !prev) fired.add(player)
      this.last.set(player, { wasDown: down })
    }
    return fired
  }
}

export type FrameInput = {
  move: Map<PlayerId, StickIntent>
  aEdges: Set<PlayerId>
  bEdges: Set<PlayerId>
}

export function buildFrame(
  pads: PadSnapshot[],
  assigned: Map<PlayerId, number>,
  aEdges: ActionEdges,
  bEdges: ActionEdges,
): FrameInput {
  const byIndex = new Map(pads.map((p) => [p.index, p]))
  const move = new Map<PlayerId, StickIntent>()
  const aDown = new Map<PlayerId, boolean>()
  const bDown = new Map<PlayerId, boolean>()
  for (const [player, index] of assigned) {
    const pad = byIndex.get(index)
    if (!pad) continue
    move.set(player, pad.stick)
    aDown.set(player, pad.aDown)
    bDown.set(player, pad.bDown)
  }
  return {
    move,
    aEdges: aEdges.edges(aDown),
    bEdges: bEdges.edges(bDown),
  }
}