import type { WordPackData } from '../play/types'
import { EVERYDAY_PACK } from './everyday'
import { ANIMALS_PACK } from './animals'
import { FOOD_PACK } from './food'
import { NATURE_PACK } from './nature'
import { PLACES_PACK } from './places'
import { JOBS_PACK } from './jobs'
import { SPORTS_PACK } from './sports'
import { FANTASY_PACK } from './fantasy'
import { VEHICLES_PACK } from './vehicles'
import { SPACE_SCIENCE_PACK } from './space-science'
import { BIOLOGY_PACK } from './biology'
import { CHEMISTRY_PACK } from './chemistry'
import { PHYSICS_PACK } from './physics'
import { EARTH_SCIENCE_PACK } from './earth-science'
import { TECHNOLOGY_PACK } from './technology'
import { BODY_HEALTH_PACK } from './body-health'
import { SILLY_PACK } from './silly'
import { MISHAPS_PACK } from './mishaps'
import { LAW_PACK } from './law'
import { HISTORY_PACK } from './history'
import { MONEY_PACK } from './money'
import { ACTIONS_PACK } from './actions'
import { MUSIC_ARTS_PACK } from './music-arts'
import { HOLIDAYS_PACK } from './holidays'
import { PHRASES_PACK } from './phrases'

/** Every curated pack, in display order (matches WORD_PACKS). */
export const CURATED_PACKS: readonly WordPackData[] = Object.freeze([
  EVERYDAY_PACK,
  ANIMALS_PACK,
  FOOD_PACK,
  NATURE_PACK,
  PLACES_PACK,
  JOBS_PACK,
  SPORTS_PACK,
  FANTASY_PACK,
  VEHICLES_PACK,
  SPACE_SCIENCE_PACK,
  BIOLOGY_PACK,
  CHEMISTRY_PACK,
  PHYSICS_PACK,
  EARTH_SCIENCE_PACK,
  TECHNOLOGY_PACK,
  BODY_HEALTH_PACK,
  SILLY_PACK,
  MISHAPS_PACK,
  LAW_PACK,
  HISTORY_PACK,
  MONEY_PACK,
  ACTIONS_PACK,
  MUSIC_ARTS_PACK,
  HOLIDAYS_PACK,
  PHRASES_PACK,
])

export * from './meta'
