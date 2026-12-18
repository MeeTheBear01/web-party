export const PlayerId = {
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
} as const

export type PlayerId = (typeof PlayerId)[keyof typeof PlayerId]

export const PLAYER_COLORS: Record<PlayerId, string> = {
  [PlayerId.LEFT]: '#e23d3d',
  [PlayerId.RIGHT]: '#2e9e4f',
}