import type { WordPackData } from '../play/types'

/**
 * Curated `earth-science` pack, a subcategory of Science. Ids derive from
 * `earth-science/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead. Words that came from `space-science` keep their old ids
 * through `LEGACY_WORD_IDS`.
 */
export const EARTH_SCIENCE_PACK: WordPackData = {
  id: 'earth-science',
  words: [
    // Easy
    {
      term: 'dinosaur egg',
      difficulty: 'easy',
      definition:
        'A huge stony egg laid by a giant reptile millions of years ago, found in a dig.',
    },
    {
      term: 'dinosaur skeleton',
      difficulty: 'easy',
      definition:
        'Giant ancient bones wired together in a museum hall, from long neck to spiky tail.',
      aliases: ['dinosaur bones'],
    },
    {
      term: 'dinosaur footprint',
      difficulty: 'easy',
      definition:
        'A giant three-toed print pressed into stone where a huge reptile once stomped.',
      aliases: ['fossil footprint'],
    },
    {
      term: 'rock collection',
      difficulty: 'easy',
      definition:
        'An egg carton full of labeled pebbles, crystals and shiny stones you found.',
    },
    {
      term: 'soil',
      difficulty: 'easy',
      definition:
        'The dark crumbly ground where roots spread out and worms wiggle.',
      aliases: ['dirt'],
    },
    {
      term: 'sand',
      difficulty: 'easy',
      definition:
        'Tiny grains of crushed rock and shell that pile up on beaches and in sandboxes.',
    },
    {
      term: 'weather vane',
      difficulty: 'easy',
      definition:
        'A metal rooster on an arrow atop a barn that spins to show which way the wind blows.',
      aliases: ['wind vane'],
    },
    {
      term: 'windsock',
      difficulty: 'easy',
      definition:
        'A striped fabric tube on a pole that puffs up and points the way the wind is going.',
    },
    {
      term: 'pollution',
      difficulty: 'easy',
      definition:
        'Smoky chimneys, trash in rivers and dirty air making the planet sick.',
    },
    {
      term: 'oil spill',
      difficulty: 'easy',
      definition:
        'A tanker leaking black goo into the sea, coating seabirds and beaches.',
    },
    {
      term: "earth's core",
      difficulty: 'easy',
      definition:
        'The super-hot metal ball at the very center of the planet, deep under all the rock.',
    },
    {
      term: 'equator',
      difficulty: 'easy',
      definition:
        'The imaginary belt around the middle of the planet, where it is hot all year.',
    },
    {
      term: 'landfill',
      difficulty: 'easy',
      definition:
        'A giant hill of buried garbage with seagulls circling and bulldozers pushing trash.',
      aliases: ['dump', 'garbage dump'],
    },
    {
      term: 'ruby',
      difficulty: 'easy',
      definition:
        'A deep red gemstone that sparkles in a royal crown or a ring.',
    },
    {
      term: 'balancing rock',
      difficulty: 'easy',
      definition:
        'A huge boulder perched on a tiny point of stone as if it could tip over any second.',
    },
    {
      term: 'rock hammer',
      difficulty: 'easy',
      definition:
        "A geologist's hammer with a pointy end for cracking open stones to peek inside.",
    },
    {
      term: 'weather balloon',
      difficulty: 'easy',
      definition:
        'A giant white balloon carrying a little box of instruments high into the sky.',
    },
    {
      term: 'fire tornado',
      difficulty: 'easy',
      definition:
        'A spinning whirlwind of flames twisting up out of a wildfire.',
    },
    {
      term: 'raining frogs',
      difficulty: 'easy',
      definition:
        'A storm that sucks up a pond and drops a shower of little green hoppers from the clouds.',
    },
    // Medium
    {
      term: 'fossil',
      difficulty: 'medium',
      definition:
        'The stony print or bones of a plant or animal from long ago.',
    },
    {
      term: 'evaporation',
      difficulty: 'medium',
      definition:
        'A puddle shrinking in the sun as its water rises into the air as vapor.',
    },
    {
      term: 'condensation',
      difficulty: 'medium',
      definition:
        'Little water droplets beading up on the outside of an ice-cold glass.',
    },
    {
      term: 'erosion',
      difficulty: 'medium',
      definition:
        'Wind, waves and rain slowly wearing away rock and washing a cliff into the sea.',
    },
    {
      term: 'dinosaur dig',
      difficulty: 'medium',
      definition:
        'A roped-off patch of dirt where scientists gently brush sand off giant ancient bones.',
      aliases: ['fossil dig', 'dig site'],
    },
    {
      term: 'rock layers',
      difficulty: 'medium',
      definition:
        'A cliff striped like a layer cake, with the oldest stone at the bottom.',
      aliases: ['strata'],
    },
    {
      term: 'earthquake drill',
      difficulty: 'medium',
      definition:
        'Kids ducking under their desks and holding on while pretending the ground shakes.',
    },
    {
      term: 'rain gauge',
      difficulty: 'medium',
      definition:
        'A skinny tube with marked lines that catches raindrops to show how much fell.',
    },
    {
      term: 'high tide',
      difficulty: 'medium',
      definition:
        'The sea creeping far up the beach until waves lap at the sandcastles.',
    },
    {
      term: 'low tide',
      difficulty: 'medium',
      definition:
        'The sea pulled way back, leaving boats sitting on wet mud and crabs in puddles.',
    },
    {
      term: 'ocean floor',
      difficulty: 'medium',
      definition:
        'The sandy bottom of the deep sea, dotted with shipwrecks, crabs and strange fish.',
      aliases: ['seafloor', 'seabed'],
    },
    {
      term: 'ice cap',
      difficulty: 'medium',
      definition:
        'The thick frozen white lid on top of the planet, fun to draw as a knitted hat on a globe.',
    },
    {
      term: 'sea glass',
      difficulty: 'medium',
      definition:
        'Smooth frosted pebbles of old bottle glass that waves tumbled and washed ashore.',
    },
    {
      term: 'smog',
      difficulty: 'medium',
      definition:
        'A thick brown haze of dirty air hanging over a city full of cars.',
    },
    {
      term: 'stalagmite',
      difficulty: 'medium',
      definition:
        'A rocky spike rising up from a cave floor, built drip by drip over thousands of years.',
    },
    {
      term: 'river delta',
      difficulty: 'medium',
      definition:
        'A river fanning out into many little streams as it meets the sea, like tree branches.',
    },
    {
      term: 'oil rig',
      difficulty: 'medium',
      definition:
        'A tall steel platform standing in the sea and drilling deep for oil.',
    },
    {
      term: 'atlas',
      difficulty: 'medium',
      definition:
        'A big book full of maps of every country, ocean and mountain range in the world.',
    },
    {
      term: 'pumice',
      difficulty: 'medium',
      definition:
        'A light holey gray rock blasted out of a volcano, so airy it floats on water.',
    },
    {
      term: 'tar pit',
      difficulty: 'medium',
      definition:
        'A bubbling pool of sticky black goo where ancient animals got stuck.',
    },
    {
      term: 'fault line',
      difficulty: 'medium',
      definition:
        'A long crack in the ground where two giant slabs of rock grind past each other.',
    },
    {
      term: 'rock tumbler',
      difficulty: 'medium',
      definition:
        'A rattling little barrel that spins rough stones for weeks until they come out shiny.',
    },
    {
      term: 'rock arch',
      difficulty: 'medium',
      definition:
        'A natural stone bridge carved by wind and water, with sky showing through the hole.',
      aliases: ['natural arch'],
    },
    {
      term: 'frozen mammoth',
      difficulty: 'medium',
      definition:
        'A shaggy ancient elephant found frozen solid in a block of ice.',
    },
    {
      term: 'dormant volcano',
      difficulty: 'medium',
      definition:
        'A sleepy cone-shaped mountain that has not erupted in ages, snoring until it wakes.',
      aliases: ['sleeping volcano'],
    },
    {
      term: 'acid rain',
      difficulty: 'medium',
      definition:
        'Polluted rain falling from smoky clouds that eats away at statues and trees.',
    },
    {
      term: 'carbon footprint',
      difficulty: 'medium',
      definition:
        'The pollution each person leaves behind, drawn as a giant smoky black print.',
    },
    {
      term: 'deforestation',
      difficulty: 'medium',
      definition:
        'Whole forests chopped down, leaving rows of stumps where trees once stood.',
    },
    {
      term: 'quarry',
      difficulty: 'medium',
      definition:
        'A huge stepped pit where workers cut giant blocks of stone out of the ground.',
    },
    {
      term: 'rip current',
      difficulty: 'medium',
      definition:
        'A strong hidden stream pulling swimmers away from the beach and out to sea.',
    },
    // Hard
    {
      term: 'precipitation',
      difficulty: 'hard',
      definition:
        'Anything wet falling from the clouds, like rain, snow, sleet or hail.',
    },
    {
      term: 'tectonic plates',
      difficulty: 'hard',
      definition:
        "The giant puzzle pieces of the planet's shell that slowly drift and bump into each other.",
      aliases: ['plate tectonics', 'continental drift'],
    },
    {
      term: 'seismograph',
      difficulty: 'hard',
      definition:
        'A machine whose pen scribbles a wild zigzag line on paper when the ground shakes.',
      aliases: ['seismometer'],
    },
    {
      term: 'aftershock',
      difficulty: 'hard',
      definition:
        'A smaller second rumble that rattles a town again after the big quake.',
    },
    {
      term: 'cold front',
      difficulty: 'hard',
      definition:
        'A blue line with little triangles on a weather map where chilly air pushes in.',
    },
    {
      term: 'barometer',
      difficulty: 'hard',
      definition:
        'A dial with a needle that measures air pressure to warn when a storm is coming.',
    },
    {
      term: 'humidity',
      difficulty: 'hard',
      definition:
        'Muggy, wet air that makes you sweaty and puffs your hair up into frizz.',
    },
    {
      term: 'jet stream',
      difficulty: 'hard',
      definition:
        'A fast river of wind high in the sky that planes ride to get home quicker.',
    },
    {
      term: 'wind chill',
      difficulty: 'hard',
      definition:
        'When a freezing wind makes the cold feel even colder, chattering teeth and all.',
    },
    {
      term: 'ozone layer',
      difficulty: 'hard',
      definition:
        'The invisible shield high above the planet that blocks harmful rays from the sun.',
      aliases: ['ozone hole'],
    },
    {
      term: 'fossil fuel',
      difficulty: 'hard',
      definition:
        'Coal, oil and gas made from plants and animals buried for millions of years.',
    },
    {
      term: 'sea level rise',
      difficulty: 'hard',
      definition:
        'Oceans creeping higher as polar ice melts, slowly flooding beach towns.',
      aliases: ['rising sea level'],
    },
    {
      term: "earth's axis",
      difficulty: 'hard',
      definition:
        'The invisible tilted pole the planet spins around, like a skewer through a globe.',
    },
    {
      term: 'time zone',
      difficulty: 'hard',
      definition:
        'A strip of the globe where everyone sets clocks to the same hour, so it is noon here and midnight there.',
    },
    {
      term: 'ocean current',
      difficulty: 'hard',
      definition:
        'A giant river flowing inside the sea that can carry a floating bottle across the world.',
    },
    {
      term: 'ocean trench',
      difficulty: 'hard',
      definition:
        'A deep dark crack in the sea floor, the deepest place on the whole planet.',
    },
    {
      term: 'rock cycle',
      difficulty: 'hard',
      definition:
        'Stone melting, cooling, crumbling and squishing into new stone, around and around forever.',
    },
    {
      term: "fool's gold",
      difficulty: 'hard',
      definition:
        'A shiny brassy mineral that tricked miners into thinking they had struck it rich.',
    },
    {
      term: 'petrified wood',
      difficulty: 'hard',
      definition:
        'An ancient tree trunk that slowly turned to solid stone, bark and rings and all.',
    },
    {
      term: 'atmosphere',
      difficulty: 'hard',
      definition:
        'The blanket of air wrapped around the planet, from the clouds up to the edge of space.',
    },
    {
      term: 'magma',
      difficulty: 'hard',
      definition:
        'Melted rock still hiding deep underground, before it bursts out of a volcano.',
    },
    {
      term: 'light pollution',
      difficulty: 'hard',
      definition:
        'City lights glowing so bright at night that nobody can see the stars.',
    },
    {
      term: 'groundwater',
      difficulty: 'hard',
      definition:
        'Water soaked deep into the soil and rock underground, pumped back up by wells.',
    },
    {
      term: 'obsidian',
      difficulty: 'hard',
      definition:
        'Shiny black volcanic glass with razor-sharp edges, made when lava cools super fast.',
    },
    {
      term: 'epicenter',
      difficulty: 'hard',
      definition:
        'The spot on a map right above where an earthquake starts, with shaking rings around it.',
    },
    {
      term: 'trilobite',
      difficulty: 'hard',
      definition:
        'An ancient sea bug with a segmented oval shell, one of the most common fossils.',
    },
    {
      term: 'anemometer',
      difficulty: 'hard',
      definition:
        'Little cups spinning on a pole to measure how fast the wind is blowing.',
      aliases: ['wind gauge'],
    },
    {
      term: 'ball lightning',
      difficulty: 'hard',
      definition:
        'A rare glowing orb of electricity that floats through the air during a thunderstorm.',
    },
    {
      term: 'hurricane hunter',
      difficulty: 'hard',
      definition:
        'A brave airplane crew that flies straight into a giant storm to measure it.',
    },
  ],
}
