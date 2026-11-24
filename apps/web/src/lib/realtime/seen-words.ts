import {
  TEAM_IDS,
  type RoomView,
  type RoundResultTeamView,
} from '@drawing-games/game-core'

export interface SeenWordIds {
  readonly avoid: string[]
  readonly soft: string[]
}

const nothing = (): SeenWordIds => ({ avoid: [], soft: [] })

export class SeenWordsTracker {
  private roundKey: string | null = null
  private draftIds: string[] = []
  private chosenId: string | null = null
  private recordedKey: string | null = null

  observe(view: RoomView): SeenWordIds {
    const matchNumber = view.match?.number ?? 0
    const round = view.round
    if (round && (view.phase === 'word-draft' || view.phase === 'drawing')) {
      this.enterRound(`${matchNumber}:${round.number}`)
      const mine = round.mine
      const dealt: string[] = []
      for (const option of mine?.options ?? []) {
        if (!this.draftIds.includes(option.wordId)) {
          this.draftIds.push(option.wordId)
          dealt.push(option.wordId)
        }
      }
      const word = mine?.word?.wordId
      if (word && word !== this.chosenId) {
        this.chosenId = word
        if (!this.draftIds.includes(word)) {
          this.draftIds.push(word)
          dealt.push(word)
        }
      }
      return { avoid: [], soft: dealt }
    }

    const results = view.results
    if (view.phase !== 'round-results' || !results) return nothing()
    const key = `${matchNumber}:${results.roundNumber}`
    if (key === this.recordedKey) return nothing()
    this.recordedKey = key

    const team = view.me?.team
    const own = team ? results.teams[team] : undefined
    const ownWordId = resultWordId(own)
    const sameRound = this.roundKey === key
    const chosenId = sameRound ? this.chosenId : null
    const resultDrawer: unknown = own?.drawerId
    const drew =
      typeof resultDrawer === 'string'
        ? resultDrawer === view.me?.memberId
        : chosenId !== null
    const drawnId = drew ? (ownWordId ?? chosenId) : null

    const soft: string[] = []
    if (ownWordId) soft.push(ownWordId)
    if (chosenId) soft.push(chosenId)
    if (sameRound) soft.push(...this.draftIds)
    for (const other of TEAM_IDS) {
      if (other === team) continue
      const otherWordId = resultWordId(results.teams[other])
      if (otherWordId) soft.push(otherWordId)
    }
    return {
      avoid: drawnId === null ? [] : [drawnId],
      soft: [...new Set(soft)].filter((id) => id !== drawnId),
    }
  }

  private enterRound(key: string): void {
    if (this.roundKey === key) return
    this.roundKey = key
    this.draftIds = []
    this.chosenId = null
  }
}

function resultWordId(team: RoundResultTeamView | undefined): string | null {
  const wordId: unknown = team?.wordId
  return typeof wordId === 'string' && wordId.length > 0 ? wordId : null
}
