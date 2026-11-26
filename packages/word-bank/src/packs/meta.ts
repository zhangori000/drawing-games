import type { WordPackCategory, WordPackInfo } from '../play/types'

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
  {
    id: 'computer-science',
    name: 'Computer Science',
    description: 'Code, data structures, algorithms, and programmer life.',
    defaultEnabled: false,
    kidFriendly: false,
    categoryId: 'study',
  },
  {
    id: 'med-school',
    name: 'Med School',
    description:
      'Anatomy, diseases, tests, and hospital life for medical students.',
    defaultEnabled: false,
    kidFriendly: false,
    categoryId: 'study',
  },
  {
    id: 'law-school',
    name: 'Law School',
    description: 'Legal terms and courtroom ideas for law students.',
    defaultEnabled: false,
    kidFriendly: false,
    categoryId: 'study',
  },
  {
    id: 'soda-snacks',
    name: 'Soda & Snacks',
    description: 'Sodas, chips, candy, and gum from the big snack makers.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
  {
    id: 'grocery-brands',
    name: 'Grocery & Milk',
    description: 'Milk, cereal, sauces, and other supermarket brands.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
  {
    id: 'fast-food',
    name: 'Fast Food',
    description:
      'Burger, pizza, taco, and coffee chains and their famous orders.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
  {
    id: 'tech-brands',
    name: 'Tech & Gadgets',
    description:
      'Phones, laptops, consoles, and gadgets from big tech companies.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
  {
    id: 'apps',
    name: 'Apps & Internet',
    description: 'Apps, websites, social networks, and streaming services.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
  {
    id: 'ai',
    name: 'AI',
    description: 'AI assistants, AI labs, and the ideas behind them.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
  {
    id: 'big-companies',
    name: 'Big Companies',
    description:
      'Household-name companies from the S&P 500, from stores to car makers.',
    defaultEnabled: false,
    kidFriendly: true,
    categoryId: 'brands',
  },
])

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
  {
    id: 'study',
    name: 'Study',
    description: 'Class vocabulary to draw and guess with your study group.',
    isNew: true,
  },
  {
    id: 'brands',
    name: 'Brands',
    description:
      'Famous companies and their products, from soda to smartphones.',
    isNew: true,
  },
])

export function getWordPackCategory(
  categoryId: string,
): WordPackCategory | undefined {
  return WORD_PACK_CATEGORIES.find((category) => category.id === categoryId)
}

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
