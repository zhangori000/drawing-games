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
import { COMPUTER_SCIENCE_PACK } from './computer-science'
import { MED_SCHOOL_PACK } from './med-school'
import { LAW_SCHOOL_PACK } from './law-school'
import { SODA_SNACKS_PACK } from './soda-snacks'
import { GROCERY_BRANDS_PACK } from './grocery-brands'
import { FAST_FOOD_PACK } from './fast-food'
import { TECH_BRANDS_PACK } from './tech-brands'
import { APPS_PACK } from './apps'
import { AI_PACK } from './ai'
import { BIG_COMPANIES_PACK } from './big-companies'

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
  COMPUTER_SCIENCE_PACK,
  MED_SCHOOL_PACK,
  LAW_SCHOOL_PACK,
  SODA_SNACKS_PACK,
  GROCERY_BRANDS_PACK,
  FAST_FOOD_PACK,
  TECH_BRANDS_PACK,
  APPS_PACK,
  AI_PACK,
  BIG_COMPANIES_PACK,
])

export * from './meta'
