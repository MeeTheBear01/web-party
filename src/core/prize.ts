import { PlayerId } from './player'

export type Prize = {
  id: string
  name: string
  image: string
  stock: number
  weight: number
}

export type PrizeCatalog = { prizes: Prize[] }

export function pickWeighted(catalog: PrizeCatalog, randInt: (max: number) => number): Prize | null {
  const pool = catalog.prizes.filter((p) => p.stock > 0 && p.weight > 0)
  const total = pool.reduce((s, p) => s + p.weight, 0)
  if (total <= 0) return null
  let roll = randInt(total)
  for (const prize of pool) {
    roll -= prize.weight
    if (roll < 0) return prize
  }
  return pool[pool.length - 1] ?? null
}

export class PrizeSession {
  private catalog: PrizeCatalog
  private showing = new Map<PlayerId, Prize | null>()
  private randInt: (max: number) => number

  constructor(initial: PrizeCatalog, randInt: (max: number) => number) {
    this.catalog = structuredClone(initial)
    this.randInt = randInt
  }

  shown(player: PlayerId) {
    return this.showing.get(player) ?? null
  }

  drawInitial() {
    this.showing.set(PlayerId.LEFT, this.takeOne())
    this.showing.set(PlayerId.RIGHT, this.takeOne())
  }

  reroll(player: PlayerId) {
    const old = this.showing.get(player)
    if (old) this.giveBack(old)
    const next = this.takeOne()
    this.showing.set(player, next)
    return next
  }

  confirm(): PrizeCatalog {
    return this.catalog
  }

  private takeOne(): Prize | null {
    const prize = pickWeighted(this.catalog, this.randInt)
    if (!prize) return null
    this.catalog = {
      prizes: this.catalog.prizes.map((item) =>
        item.id === prize.id ? { ...item, stock: item.stock - 1 } : item,
      ),
    }
    return prize
  }

  private giveBack(prize: Prize) {
    this.catalog = {
      prizes: this.catalog.prizes.map((item) =>
        item.id === prize.id ? { ...item, stock: item.stock + 1 } : item,
      ),
    }
  }
}