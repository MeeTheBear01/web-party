export type StickIntent = { x: number; y: number }

export const emptyStick = (): StickIntent => ({ x: 0, y: 0 })

export function applyDeadzone(value: number, deadzone = 0.2): number {
  return Math.abs(value) < deadzone ? 0 : value
}

export function primaryStick(x: number, y: number, z: number, rz: number): StickIntent {
  const xy = Math.abs(x) + Math.abs(y)
  const zrz = Math.abs(z) + Math.abs(rz)
  return xy >= zrz ? { x, y } : { x: z, y: rz }
}