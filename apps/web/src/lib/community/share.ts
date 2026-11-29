import {
  COMMUNITY_LIMITS,
  type CommunityPack,
  type CommunityPackDraft,
  type CommunityTopic,
} from '@drawing-games/protocol'

import type { WordPack } from '../word-packs'

export interface ShareForm {
  readonly title: string
  readonly description: string
  readonly topics: readonly CommunityTopic[]
  readonly kidFriendly: boolean
  readonly showName: boolean
}

export function startingShareForm(pack: WordPack): ShareForm {
  return {
    title: pack.name === 'New pack' ? '' : pack.name,
    description: '',
    topics: [],
    kidFriendly: false,
    showName: false,
  }
}

export function shareFormOf(shared: CommunityPack): ShareForm {
  return {
    title: shared.title,
    description: shared.description,
    topics: shared.topics,
    kidFriendly: shared.kidFriendly,
    showName: shared.maker !== null,
  }
}

export function toggleTopic(
  topics: readonly CommunityTopic[],
  topic: CommunityTopic,
): readonly CommunityTopic[] {
  if (topics.includes(topic)) return topics.filter((entry) => entry !== topic)
  return topics.length >= COMMUNITY_LIMITS.maxTopics
    ? topics
    : [...topics, topic]
}

/** Why a pack cannot be shared yet, in the words shown under the button. */
export function shareProblem(form: ShareForm, pack: WordPack): string | null {
  if (pack.words.length < COMMUNITY_LIMITS.minWords) {
    return `Add at least ${COMMUNITY_LIMITS.minWords} words before you share this pack.`
  }
  if (Array.from(form.title.trim()).length < COMMUNITY_LIMITS.minTitleLength) {
    return 'Give it a title so people can find it.'
  }
  return null
}

export function shareDraft(
  form: ShareForm,
  pack: WordPack,
): CommunityPackDraft {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    topics: [...form.topics],
    kidFriendly: form.kidFriendly,
    showName: form.showName,
    words: pack.words.map((word) => ({
      term: word.term,
      definition: word.definition,
    })),
  }
}

/** True when the pack on this device no longer matches what is shared. */
export function wordsChangedSinceShared(
  pack: WordPack,
  shared: CommunityPack,
): boolean {
  if (pack.words.length !== shared.words.length) return true
  return pack.words.some((word, index) => {
    const other = shared.words[index]
    return (
      other === undefined ||
      other.term !== word.term ||
      (other.definition ?? null) !== (word.definition ?? null)
    )
  })
}
