import type { WordPackCategory, WordPackInfo } from '../play/types'

/**
 * Static pack metadata. Kept free of word data so browsers can import it
 * without bundling the catalog. `defaultEnabled` must match
 * `DEFAULT_ROOM_PACK_IDS` in game-core (a test asserts this).
 */
export const WORD_PACKS: readonly WordPackInfo[] = Object.freeze([
  {
    id: 'everyday',
    name: 'Everyday Objects',
    description: 'Things you can find around a house, school, or office.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'animals',
    name: 'Animals',
    description: 'Pets, wildlife, sea creatures, birds, and bugs.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'food',
    name: 'Food & Drink',
    description: 'Meals, snacks, fruit, desserts, and kitchen favorites.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'nature',
    name: 'Nature & Weather',
    description: 'Landscapes, plants, seasons, and wild weather.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'places',
    name: 'Places & Buildings',
    description: 'Rooms, buildings, landmark types, and destinations.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'jobs',
    name: 'People & Jobs',
    description: 'Occupations, roles, and characters you would recognize.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'sports',
    name: 'Sports & Games',
    description: 'Sports, equipment, board games, and playground games.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'fantasy',
    name: 'Fantasy & Myth',
    description: 'Dragons, wizards, fairy tales, and legendary creatures.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'vehicles',
    name: 'Vehicles & Travel',
    description: 'Things that roll, fly, float, and the trips they take.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    // Kept its id when science split into subcategories.
    id: 'space-science',
    name: 'Space',
    description: 'Planets, stars, rockets, astronauts, and aliens.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'science',
  },
  {
    id: 'biology',
    name: 'Biology',
    description: 'Cells, germs, life cycles, and how living things work.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'science',
  },
  {
    id: 'chemistry',
    name: 'Chemistry',
    description: 'Lab glassware, atoms, and things that fizz, bubble, or pop.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'science',
  },
  {
    id: 'physics',
    name: 'Physics',
    description: 'Forces, magnets, light, sound, and electricity.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'science',
  },
  {
    id: 'earth-science',
    name: 'Earth Science',
    description:
      'Rocks, fossils, weather science, oceans, and the planet inside.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'science',
  },
  {
    id: 'technology',
    name: 'Technology',
    description: 'Computers, gadgets, robots, and inventions.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'science',
  },
  {
    id: 'body-health',
    name: 'Body & Health',
    description: 'Body parts, bumps and bruises, and getting better.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'silly',
    name: 'Silly Mashups',
    description: 'Absurd mashups: ordinary things doing what they never would.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'mishaps',
    name: 'Oops & Mishaps',
    description: 'Everyday oopsies, awkward moments, and tiny disasters.',
    defaultEnabled: true,
    kidFriendly: true,
  },
  {
    id: 'law',
    name: 'Law & Justice',
    description: 'Courtrooms, detectives, rules, and getting caught.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'society',
  },
  {
    id: 'history',
    name: 'History',
    description: 'Cave people, ancient worlds, explorers, and old inventions.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'society',
  },
  {
    id: 'money',
    name: 'Money & Business',
    description: 'Cash, banks, shops, deals, and going broke.',
    defaultEnabled: true,
    kidFriendly: true,
    categoryId: 'society',
  },
  {
    id: 'actions',
    name: 'Actions',
    description: 'Verbs and activities — draw someone doing it.',
    defaultEnabled: false,
    kidFriendly: true,
  },
  {
    id: 'music-arts',
    name: 'Music & Arts',
    description: 'Instruments, performances, crafts, and art supplies.',
    defaultEnabled: false,
    kidFriendly: true,
  },
  {
    id: 'holidays',
    name: 'Holidays & Parties',
    description: 'Celebrations, traditions, costumes, and party things.',
    defaultEnabled: false,
    kidFriendly: true,
  },
  {
    id: 'phrases',
    name: 'Phrases & Idioms',
    description: 'Common sayings and compound ideas. Hard but hilarious.',
    defaultEnabled: false,
    kidFriendly: false,
  },
])

/**
 * Lobby groupings of packs. Each pack with a `categoryId` is one of that
 * category's subcategories, switched on and off by its own pack id; a
 * category's packs sit next to each other in `WORD_PACKS`.
 */
export const WORD_PACK_CATEGORIES: readonly WordPackCategory[] = Object.freeze([
  {
    id: 'science',
    name: 'Science',
    description: 'Space, living things, labs, forces, Earth, and technology.',
  },
  {
    id: 'society',
    name: 'Society',
    description: 'Law, history, and money: how people live together.',
  },
])

export function getWordPackCategory(
  categoryId: string,
): WordPackCategory | undefined {
  return WORD_PACK_CATEGORIES.find((category) => category.id === categoryId)
}

/** The packs that are subcategories of `categoryId`, in display order. */
export function packsInCategory(categoryId: string): readonly WordPackInfo[] {
  return WORD_PACKS.filter((pack) => pack.categoryId === categoryId)
}

export const CUSTOM_PACK_ID = 'custom'
export const CUSTOM_PACK_NAME = 'Custom'

export function getWordPackInfo(packId: string): WordPackInfo | undefined {
  return WORD_PACKS.find((pack) => pack.id === packId)
}

export function getWordPackName(packId: string): string {
  if (packId === CUSTOM_PACK_ID) return CUSTOM_PACK_NAME
  return getWordPackInfo(packId)?.name ?? packId
}
