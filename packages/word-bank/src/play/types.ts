import type { WordDifficulty } from '../types'

export interface PlayableWord {
  readonly id: string
  readonly term: string
  readonly difficulty: WordDifficulty
  readonly packId: string
  readonly definition: string | null
  readonly aliases: readonly string[]
  readonly unrated?: true
}

export interface WordPackEntry {
  readonly term: string
  readonly difficulty: WordDifficulty
  readonly definition: string
  readonly aliases?: readonly string[]
}

export interface WordPackData {
  readonly id: string
  readonly words: readonly WordPackEntry[]
}

export interface WordPackInfo {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly defaultEnabled: boolean
  readonly kidFriendly: boolean
  readonly categoryId?: string
}

export interface WordPackCategory {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly isNew?: boolean
}

export interface WordPoolOptions {
  readonly packIds: readonly string[]
  readonly customWords: readonly string[]
  readonly customWordsMode: 'mix' | 'only'
}

export interface DraftSelectionInput {
  readonly pool: readonly PlayableWord[]
  readonly slots: readonly WordDifficulty[]
  readonly hardExclude: ReadonlySet<string>
  readonly penalties: ReadonlyMap<string, number>
  readonly packPenalties?: ReadonlyMap<string, number>
  readonly avoidStems: ReadonlySet<string>
  readonly random: () => number
}

export type GuessMatchVerdict = 'correct' | 'close' | 'partial' | 'wrong'

export interface GuessMatchWord {
  readonly term: string
  readonly aliases?: readonly string[]
}

export interface GuessMatchTarget extends GuessMatchWord {
  readonly otherWords?: readonly GuessMatchWord[]
}
