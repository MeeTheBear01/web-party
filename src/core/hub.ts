import type { PlayerId } from './player'
import { PrizeSession, type PrizeCatalog } from './prize'

export const GameId = {
  EGG: 'EGG',
  FISH: 'FISH',
  PET: 'PET',
} as const

export type GameId = (typeof GameId)[keyof typeof GameId]

export type Route =
  | { type: 'hub' }
  | { type: 'howTo'; game: GameId }
  | { type: 'play'; game: GameId }
  | { type: 'prize'; game: GameId; scores: Record<PlayerId, number> }
  | { type: 'pin' }
  | { type: 'settings' }

export const HUB_CARDS: Record<GameId, { title: string; body: string }> = {
  [GameId.EGG]: {
    title: 'ขโมยไข่ปีใหม่',
    body: 'เอียงจอยวิ่งเก็บไข่ · พุ่งชนขโมยไข่เพื่อน · จับลูกเจี๊ยบ & รังทอง 60 วินาที',
  },
  [GameId.FISH]: {
    title: 'เรือตกปลา',
    body: 'เอียงจอยขับเรือ · สะบัดจอดเรือ · เหวี่ยงเบ็ด · กระตุกขึ้นเมื่อปลากิน',
  },
  [GameId.PET]: {
    title: 'เลี้ยงสัตว์ปีใหม่',
    body: 'เอียงจอยรับขนมและดาวทอง · สะบัดข้อมือหรือกด A พุ่งรับ 40 วินาที',
  },
}

export const ADULT_PIN = '2580'

export class HubController {
  route: Route = { type: 'hub' }
  catalog: PrizeCatalog = { prizes: [] }
  session: PrizeSession | null = null
  pinBuffer = ''
  loadError: string | null = null
  private randInt: (max: number) => number

  constructor(randInt: (max: number) => number) {
    this.randInt = randInt
  }

  async loadCatalog() {
    try {
      const res = await fetch('/prizes.json')
      this.catalog = (await res.json()) as PrizeCatalog
      this.loadError = null
    } catch {
      this.loadError = 'อ่าน prizes.json ไม่ได้'
    }
  }

  setCatalog(catalog: PrizeCatalog) {
    this.catalog = catalog
  }

  openGame(game: GameId) {
    if (this.route.type !== 'hub') return
    this.route = { type: 'howTo', game }
  }

  backToHub() {
    if (this.route.type === 'howTo' || this.route.type === 'pin' || this.route.type === 'settings') {
      this.route = { type: 'hub' }
      this.pinBuffer = ''
      this.session = null
    }
  }

  abortPlay() {
    if (this.route.type !== 'play') return
    this.route = { type: 'hub' }
    this.session = null
  }

  tickHowTo(elapsedMs: number, aPressed: boolean) {
    if (this.route.type !== 'howTo') return
    if (elapsedMs >= 5000 || aPressed) this.route = { type: 'play', game: this.route.game }
  }

  finishPlay(scores: Record<PlayerId, number>) {
    if (this.route.type !== 'play') return
    const session = new PrizeSession(this.catalog, this.randInt)
    session.drawInitial()
    this.session = session
    this.route = { type: 'prize', game: this.route.game, scores }
  }

  reroll(player: PlayerId) {
    if (this.route.type !== 'prize') return
    this.session?.reroll(player)
  }

  confirmHandoff() {
    if (this.route.type !== 'prize' || !this.session) return
    this.catalog = this.session.confirm()
    this.session = null
    this.route = { type: 'hub' }
  }

  openPin() {
    this.route = { type: 'pin' }
    this.pinBuffer = ''
  }

  digitPin(d: string) {
    if (this.route.type !== 'pin') return
    if (this.pinBuffer.length >= 4) return
    this.pinBuffer += d
    if (this.pinBuffer === ADULT_PIN) {
      this.route = { type: 'settings' }
      this.pinBuffer = ''
    } else if (this.pinBuffer.length === 4) {
      this.pinBuffer = ''
    }
  }

  async reloadPrizesFromServer() {
    await this.loadCatalog()
  }
}