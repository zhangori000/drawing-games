import { CURATED_PACKS } from '../packs'
import { CUSTOM_PACK_ID } from '../packs/meta'
import type { WordDifficulty } from '../types'
import { parseCustomWordEntry } from './custom-entry'
import { createSameWordSet } from './same-word'
import { foldText, normalizeAnswer } from './text'
import type { PlayableWord, WordPackData, WordPoolOptions } from './types'

/** URL/id-safe slug: lowercase ascii letters, digits, and single hyphens. */
export function slugifyTerm(term: string): string {
  return foldText(term)
    .replace(/&/g, ' and ')
    .replace(/['’‘`ʼ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** FNV-1a, base36: a short stable suffix for slugs that lose letters. */
function stableHash(text: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

/**
 * Marks a hashed custom slug. `slugifyTerm` never emits a double hyphen, so
 * hashed slugs cannot collide with plain ones.
 */
const HASHED_SLUG_SEPARATOR = '--'

/**
 * Slug for a host word. When the ascii slug drops letters (non-Latin
 * scripts), a hash of the full answer key keeps distinct words distinct.
 */
function customSlug(term: string, answerKey: string): string {
  const slug = slugifyTerm(term)
  if (slug.length > 0 && normalizeAnswer(slug) === answerKey) return slug
  const base = slug.length > 0 ? slug : 'u'
  return `${base}${HASHED_SLUG_SEPARATOR}${stableHash(answerKey)}`
}

export function playableWordsForPack(pack: WordPackData): PlayableWord[] {
  return pack.words.map((entry) => ({
    id: `${pack.id}/${slugifyTerm(entry.term)}`,
    term: entry.term,
    difficulty: entry.difficulty,
    packId: pack.id,
    definition: entry.definition,
    aliases: entry.aliases ?? [],
  }))
}

/**
 * Curated words that moved to another pack, by their old id. Ids are
 * stable forever, so memories and histories that still hold an old id (an
 * account's never-again list, a guest's seen words, a room's drawn words)
 * keep naming the same word: `answerKeyForWordId`, `getPlayableWordById`,
 * and `canonicalWordId` resolve them.
 */
export const LEGACY_WORD_IDS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries([
    ...[
      'brain',
      'skeleton',
      'muscle',
      'eye',
      'ear',
      'nose',
      'tooth',
      'tongue',
      'bone',
      'hand',
      'foot',
      'lungs',
      'fingerprint',
      'belly-button',
      'sunburn',
      'freckles',
      'brain-freeze',
      'goosebumps',
      'heartbeat',
    ].map((slug) => [`space-science/${slug}`, `body-health/${slug}`]),
    ['space-science/elevator', 'places/elevator'],
    ['space-science/escalator', 'places/escalator'],
    // Science split into subcategories; Space kept the `space-science` id.
    ...(
      [
        [
          'biology',
          [
            'germ',
            'dna',
            'microscope',
            'food-chain',
            'hibernation',
            'camouflage',
          ],
        ],
        [
          'chemistry',
          [
            'test-tube',
            'beaker',
            'atom',
            'molecule',
            'periodic-table',
            'lab-coat',
            'safety-goggles',
            'science-fair',
          ],
        ],
        [
          'physics',
          [
            'magnet',
            'gear',
            'pulley',
            'gravity',
            'static-electricity',
            'prism',
            'optical-illusion',
            'circuit',
            'battery',
            'thermometer',
          ],
        ],
        [
          'technology',
          [
            'robot',
            'computer-chip',
            'typewriter',
            'laser',
            'metal-detector',
            'solar-panel',
            'wind-turbine',
            'conveyor-belt',
            'virtual-reality',
            'time-machine',
            'light-bulb',
            'sundial',
          ],
        ],
        ['earth-science', ['fossil']],
        ['body-health', ['stethoscope', 'x-ray']],
      ] as const
    ).flatMap(([pack, slugs]) =>
      slugs.map(
        (slug) => [`space-science/${slug}`, `${pack}/${slug}`] as const,
      ),
    ),
  ] as const),
)

/** The current id of a word id (itself unless the word moved packs). */
export function canonicalWordId(id: string): string {
  return LEGACY_WORD_IDS[id] ?? id
}

interface CuratedIndex {
  readonly words: readonly PlayableWord[]
  readonly byId: ReadonlyMap<string, PlayableWord>
  readonly answerKeyById: ReadonlyMap<string, string>
  readonly countByPack: ReadonlyMap<string, number>
}

let curatedIndex: CuratedIndex | null = null

function getCuratedIndex(): CuratedIndex {
  if (curatedIndex === null) {
    const words = Object.freeze(CURATED_PACKS.flatMap(playableWordsForPack))
    const countByPack = new Map<string, number>()
    for (const word of words) {
      countByPack.set(word.packId, (countByPack.get(word.packId) ?? 0) + 1)
    }
    curatedIndex = {
      words,
      byId: new Map(words.map((word) => [word.id, word])),
      answerKeyById: new Map(
        words.map((word) => [word.id, normalizeAnswer(word.term)]),
      ),
      countByPack,
    }
  }
  return curatedIndex
}

/** Every curated word across every pack, in pack display order. */
export function getAllPlayableWords(): readonly PlayableWord[] {
  return getCuratedIndex().words
}

export function getPlayableWordById(id: string): PlayableWord | undefined {
  return getCuratedIndex().byId.get(canonicalWordId(id))
}

export function getPackWordCount(packId: string): number {
  return getCuratedIndex().countByPack.get(packId) ?? 0
}

/**
 * The answer key a word id stands for, even when the word is not in the
 * current pool: curated ids via the catalog, custom ids via their slug.
 * Lets room memory recognize `custom/cat` and `animals/cat` as one word.
 */
export function answerKeyForWordId(id: string): string | null {
  const curated = getCuratedIndex().answerKeyById.get(canonicalWordId(id))
  if (curated !== undefined) return curated
  const prefix = `${CUSTOM_PACK_ID}/`
  if (!id.startsWith(prefix)) return null
  const slug = id.slice(prefix.length)
  if (slug.length === 0 || slug.includes(HASHED_SLUG_SEPARATOR)) return null
  return normalizeAnswer(slug)
}

/**
 * The term a word id stands for, even when the word is not in the current
 * pool: curated ids via the catalog, custom ids via their slug (`custom/mr-
 * whiskers` → `mr whiskers`, same answer key as the original). Null for an
 * unknown pack's id and for hashed custom slugs, which cannot be read back.
 */
export function termForWordId(id: string): string | null {
  const curated = getPlayableWordById(id)
  if (curated !== undefined) return curated.term
  const prefix = `${CUSTOM_PACK_ID}/`
  if (!id.startsWith(prefix)) return null
  const slug = id.slice(prefix.length)
  if (slug.length === 0 || slug.includes(HASHED_SLUG_SEPARATOR)) return null
  return slug.replace(/-/g, ' ')
}

/** Trimmed, control-free, whitespace-collapsed display form. */
function cleanCustomTerm(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * Host custom words become playable words in the `custom` pack with ids
 * `custom/<slug>`, so room memory recognizes repeats. Words that share a slug
 * or an answer key (`ice cream`, `Ice-Cream`, `icecream`), or are the same
 * word by inflection (`cat`, `cats`; see `isSameWord`), are kept once, in
 * first-seen order; words with no letters or digits, and entries with a
 * malformed difficulty tag, are dropped. A tagged entry (`kite|hard`, see
 * `parseCustomWordEntry`) gets that difficulty; an untagged one gets
 * `untaggedDifficulty` and is marked `unrated`. The id comes from the term
 * alone, so re-tagging a word never makes it look new. Custom words have no
 * definition.
 */
export function customPlayableWords(
  customWords: readonly string[],
  untaggedDifficulty: WordDifficulty = 'medium',
): PlayableWord[] {
  const seenSlugs = new Set<string>()
  const seenWords = createSameWordSet()
  const words: PlayableWord[] = []
  for (const raw of customWords) {
    const entry = parseCustomWordEntry(raw)
    if (entry === null) continue
    const term = cleanCustomTerm(entry.term)
    const answerKey = normalizeAnswer(term)
    if (answerKey.length === 0 || seenWords.has(term)) continue
    const slug = customSlug(term, answerKey)
    if (seenSlugs.has(slug)) continue
    seenSlugs.add(slug)
    seenWords.add(term)
    words.push({
      id: `${CUSTOM_PACK_ID}/${slug}`,
      term,
      difficulty: entry.difficulty ?? untaggedDifficulty,
      packId: CUSTOM_PACK_ID,
      definition: null,
      aliases: [],
      ...(entry.difficulty === null ? { unrated: true as const } : {}),
    })
  }
  return words
}

/**
 * Keeps the first word of each same word (one answer key, or one word by
 * inflection, see `isSameWord`), curated before custom.
 */
function dedupeSameWords(words: readonly PlayableWord[]): PlayableWord[] {
  const seenIds = new Set<string>()
  const seenWords = createSameWordSet()
  return words.filter((word) => {
    if (seenIds.has(word.id) || seenWords.has(word.term)) return false
    seenIds.add(word.id)
    seenWords.add(word.term)
    return true
  })
}

/**
 * The playable pool for a room's settings: enabled curated packs (unknown ids
 * ignored) plus custom words, or only custom words in `only` mode. A custom
 * word that repeats a curated term, or is the same word by inflection
 * (`dolphins` beside the curated `dolphin`), is dropped in favor of the
 * curated entry, which has a real definition and difficulty. Never empty
 * while any curated pack exists: an empty selection falls back to every
 * curated word.
 */
export function buildWordPool(options: WordPoolOptions): PlayableWord[] {
  const custom = customPlayableWords(options.customWords)
  if (options.customWordsMode === 'only' && custom.length > 0) return custom

  const enabled = new Set(options.packIds)
  const curated = getAllPlayableWords().filter((word) =>
    enabled.has(word.packId),
  )
  const pool = dedupeSameWords([...curated, ...custom])
  return pool.length > 0 ? pool : [...getAllPlayableWords()]
}
