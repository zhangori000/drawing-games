import type { WordPackData } from '../play/types'

/**
 * Curated `space-science` pack, shown as Space: a subcategory of Science. It
 * kept its id when science split into subcategories, so its ids still derive
 * from `space-science/<slug(term)>`; never rename a term in place —
 * deactivate it and add a new entry instead.
 */
export const SPACE_SCIENCE_PACK: WordPackData = {
  id: 'space-science',
  words: [
    // Easy
    {
      term: 'sun',
      difficulty: 'easy',
      definition:
        'The blazing yellow ball in the sky that gives us daylight and warmth.',
    },
    {
      term: 'moon',
      difficulty: 'easy',
      definition:
        'The rocky ball that circles Earth and glows in the night sky.',
    },
    {
      term: 'star',
      difficulty: 'easy',
      definition:
        'A tiny twinkling point of light in the night sky, often drawn with five points.',
    },
    {
      term: 'planet',
      difficulty: 'easy',
      definition:
        'A huge round world, like Saturn or Mars, that circles a star.',
    },
    {
      term: 'earth',
      difficulty: 'easy',
      definition:
        'The blue-and-green planet we live on, the third from the sun.',
      aliases: ['planet earth'],
    },
    {
      term: 'shooting star',
      difficulty: 'easy',
      definition:
        'A streak of light that zips across the night sky when a space rock burns up.',
      aliases: ['falling star'],
    },
    {
      term: 'rocket',
      difficulty: 'easy',
      definition: 'A tall vehicle that blasts off into space.',
    },
    {
      term: 'alien',
      difficulty: 'easy',
      definition:
        'A creature from another planet, often drawn green with big eyes.',
    },
    {
      term: 'flying saucer',
      difficulty: 'easy',
      definition:
        'A spinning disc-shaped spacecraft said to carry visitors from other worlds.',
      aliases: ['ufo'],
    },
    {
      term: 'spaceship',
      difficulty: 'easy',
      definition:
        'A sleek craft with fins and glowing windows that zooms between the planets.',
      aliases: ['spacecraft'],
    },
    {
      term: 'outer space',
      difficulty: 'easy',
      definition:
        'The endless black sky beyond Earth, sprinkled with stars, moons and planets.',
      aliases: ['space'],
    },
    {
      term: 'space helmet',
      difficulty: 'easy',
      definition:
        'The round see-through bubble an astronaut wears over the head, like a fishbowl.',
      aliases: ['astronaut helmet'],
    },
    {
      term: 'meteor',
      difficulty: 'easy',
      definition:
        'A flaming space rock streaking down through the sky toward the ground.',
    },
    {
      term: 'moon rock',
      difficulty: 'easy',
      definition:
        'A gray chunk of the lunar surface that astronauts carried home for a museum case.',
    },
    {
      term: 'space food',
      difficulty: 'easy',
      definition:
        'Squeezable pouches and tubes of dinner that astronauts eat while floating.',
    },
    {
      term: 'moon buggy',
      difficulty: 'easy',
      definition:
        'A little open car with big wire wheels that astronauts drive across the dusty lunar surface.',
      aliases: ['moon car', 'lunar rover', 'moon rover'],
    },
    {
      term: 'space toilet',
      difficulty: 'easy',
      definition:
        'A suction-powered bathroom seat with foot straps, built for astronauts who float.',
    },
    {
      term: 'oxygen tank',
      difficulty: 'easy',
      definition:
        'A metal cylinder of breathing air that a diver or astronaut wears on the back.',
      aliases: ['air tank'],
    },
    {
      term: 'saturn',
      difficulty: 'easy',
      definition:
        'The giant gas planet wearing a wide, flat ring around its middle like a hula skirt.',
    },
    // Medium
    {
      term: 'telescope',
      difficulty: 'medium',
      definition: 'A tube with lenses for seeing faraway things.',
    },
    {
      term: 'satellite',
      difficulty: 'medium',
      definition:
        'A machine that circles Earth in space, beaming signals back down.',
    },
    {
      term: 'space shuttle',
      difficulty: 'medium',
      definition:
        'A winged craft that blasted off like a rocket and glided home like a plane.',
    },
    {
      term: 'crater',
      difficulty: 'medium',
      definition:
        'A big bowl-shaped dent in the ground made by a crashing space rock.',
    },
    {
      term: 'asteroid',
      difficulty: 'medium',
      definition: 'A huge lumpy space rock that drifts around the sun.',
    },
    {
      term: 'galaxy',
      difficulty: 'medium',
      definition:
        'A gigantic swirl of billions of stars spinning together in space.',
    },
    {
      term: 'constellation',
      difficulty: 'medium',
      definition:
        'A group of stars that forms a picture when you connect the dots.',
    },
    {
      term: 'solar system',
      difficulty: 'medium',
      definition:
        'The sun and all the planets that travel in circles around it.',
    },
    {
      term: 'jetpack',
      difficulty: 'medium',
      definition: 'A rocket-powered backpack that lets a person fly.',
    },

    {
      term: 'comet',
      difficulty: 'medium',
      definition:
        'An icy space rock with a long glowing tail streaking across the sky.',
    },
    {
      term: 'spacesuit',
      difficulty: 'medium',
      definition:
        'The puffy white outfit and helmet an astronaut wears outside the ship.',
    },
    {
      term: 'launch pad',
      difficulty: 'medium',
      definition:
        'The concrete platform and tall tower where a rocket waits before takeoff.',
    },
    {
      term: 'blast off',
      difficulty: 'medium',
      definition: 'A rocket roaring upward on a huge column of fire and smoke.',
      aliases: ['liftoff', 'rocket launch'],
    },
    {
      term: 'orbit',
      difficulty: 'medium',
      definition:
        'The looping path a moon or satellite travels around and around a planet.',
    },
    {
      term: 'moon base',
      difficulty: 'medium',
      definition:
        'A cluster of domes and tunnels where people would live on the lunar surface.',
      aliases: ['lunar base'],
    },
    {
      term: 'space capsule',
      difficulty: 'medium',
      definition:
        'A small cone-shaped craft that carries astronauts up and floats home under parachutes.',
    },
    {
      term: 'astronaut ice cream',
      difficulty: 'medium',
      definition:
        'Crunchy freeze-dried dessert in a foil pouch, sold in every science museum gift shop.',
      aliases: ['space ice cream'],
    },
    {
      term: 'mothership',
      difficulty: 'medium',
      definition:
        'A gigantic alien craft that launches swarms of little flying saucers from its belly.',
    },
    {
      term: 'asteroid belt',
      difficulty: 'medium',
      definition:
        'A ring of tumbling space rocks circling the sun between two planets.',
    },
    {
      term: 'solar flare',
      difficulty: 'medium',
      definition:
        'A giant loop of fire bursting out from the surface of the sun.',
    },
    {
      term: 'spacewalk',
      difficulty: 'medium',
      definition:
        'An astronaut floating outside the station on a safety cord to fix things.',
    },
    {
      term: 'space garden',
      difficulty: 'medium',
      definition:
        'Tiny lettuce plants and flowers sprouting under purple lights aboard an orbiting lab.',
    },
    {
      term: 'lunar lander',
      difficulty: 'medium',
      definition:
        'A spidery craft on four skinny legs that sets astronauts down on the moon.',
      aliases: ['moon lander'],
    },
    {
      term: 'alien planet',
      difficulty: 'medium',
      definition:
        'A strange faraway world with purple trees, two moons and odd creatures.',
    },
    {
      term: 'eclipse glasses',
      difficulty: 'medium',
      definition:
        'Cardboard specs with super-dark lenses for safely staring up at the sun.',
    },
    {
      term: 'space telescope',
      difficulty: 'medium',
      definition:
        'A huge tube with solar wings floating high above Earth, snapping pictures of distant galaxies.',
    },
    {
      term: 'space probe',
      difficulty: 'medium',
      definition:
        'A robot craft with a big dish antenna that flies past faraway planets and radios home.',
    },
    {
      term: 'moon footprint',
      difficulty: 'medium',
      definition:
        'A bootprint pressed into gray lunar dust that will stay there for millions of years.',
      aliases: ['footprint on the moon'],
    },
    {
      term: 'mars rover',
      difficulty: 'medium',
      definition:
        'A six-wheeled robot car rolling over the dusty red planet, snapping photos and scooping rocks.',
    },
    // Hard
    {
      term: 'black hole',
      difficulty: 'hard',
      definition:
        'A place in space with gravity so strong light cannot escape.',
    },
    {
      term: 'solar eclipse',
      difficulty: 'hard',
      definition: 'When the moon blocks the sun during the day.',
      aliases: ['eclipse'],
    },
    {
      term: 'moon landing',
      difficulty: 'hard',
      definition:
        'Astronauts stepping onto the lunar surface and planting a flag.',
    },
    {
      term: 'space station',
      difficulty: 'hard',
      definition:
        'A huge orbiting lab where astronauts live and work for months.',
    },
    {
      term: 'zero gravity',
      difficulty: 'hard',
      definition:
        'Floating upside down in a spacecraft while water drops and crumbs drift around you.',
      aliases: ['weightlessness', 'zero g'],
    },
    {
      term: 'big bang',
      difficulty: 'hard',
      definition:
        'The enormous burst that kicked off the whole universe and flung out every star.',
    },
    {
      term: 'supernova',
      difficulty: 'hard',
      definition: 'A giant star blowing apart in a blinding burst of light.',
    },
    {
      term: 'wormhole',
      difficulty: 'hard',
      definition:
        'A twisty tunnel through space that is a shortcut to the far side of the galaxy.',
    },
    {
      term: 'light speed',
      difficulty: 'hard',
      definition:
        'Zooming so fast that the stars stretch into long streaks past the window.',
      aliases: ['warp speed'],
    },
    {
      term: 'mission control',
      difficulty: 'hard',
      definition:
        'A room of people in headsets watching big screens as they guide a rocket.',
    },
    {
      term: 'moon phases',
      difficulty: 'hard',
      definition:
        'The moon shrinking from full to a thin sliver and back again over a month.',
      aliases: ['phases of the moon'],
    },
    {
      term: 'alien abduction',
      difficulty: 'hard',
      definition:
        'A flying saucer beaming a startled cow up into its glowing belly.',
    },
    {
      term: 'UFO sighting',
      difficulty: 'hard',
      definition:
        'Someone on a dark hill pointing a camera at strange lights in the sky.',
    },
    {
      term: 'space junk',
      difficulty: 'hard',
      definition:
        'Broken satellites, old rocket parts and a lost glove whirling around Earth.',
      aliases: ['space debris'],
    },
    {
      term: 'space tourist',
      difficulty: 'hard',
      definition:
        'A vacationer in a spacesuit with a camera and a souvenir, floating past Earth.',
    },
    {
      term: 'dwarf planet',
      difficulty: 'hard',
      definition:
        'A tiny round world too small to count with the big eight, like a sad little sibling.',
    },
    {
      term: 'alien invasion',
      difficulty: 'hard',
      definition:
        'Fleets of flying saucers hovering over a city while everyone below runs.',
    },
    {
      term: 'escape pod',
      difficulty: 'hard',
      definition:
        'A tiny emergency capsule that shoots away from a spaceship in trouble.',
    },
    {
      term: 'countdown',
      difficulty: 'hard',
      definition:
        'Ten, nine, eight and on down to zero, then the rocket lifts off.',
    },
    {
      term: 'airlock',
      difficulty: 'hard',
      definition:
        'The sealed little room with two doors that astronauts pass through to get outside.',
    },
    {
      term: 'lunar eclipse',
      difficulty: 'hard',
      definition:
        "Earth's shadow sliding across the full moon and turning it a coppery red.",
    },
    {
      term: 'space race',
      difficulty: 'hard',
      definition:
        'Two rival rockets speeding toward the moon to see whose flag lands first.',
    },
    {
      term: 'crash landing',
      difficulty: 'hard',
      definition:
        'A spaceship nose-down in the dirt of a strange planet, smoking and dented.',
    },
    {
      term: 'asteroid mining',
      difficulty: 'hard',
      definition:
        'A miner with a pickaxe chipping gold and metal off a floating space rock.',
    },
    {
      term: 'astronaut training',
      difficulty: 'hard',
      definition:
        'A spinning chair or a deep pool that gets future space explorers ready for liftoff.',
    },
    {
      term: 'space hotel',
      difficulty: 'hard',
      definition:
        'A floating resort in orbit with a vacancy sign and a robot bellhop.',
    },
    {
      term: 'splashdown',
      difficulty: 'hard',
      definition:
        'A capsule drifting down under striped parachutes and plopping into the ocean.',
      aliases: ['splash landing'],
    },
    {
      term: 'nebula',
      difficulty: 'hard',
      definition:
        'A glowing, colorful cloud of gas and dust where baby stars are born.',
    },
    {
      term: 'sunspot',
      difficulty: 'hard',
      definition:
        'A dark freckle on the face of the sun where it is a little cooler.',
    },
    {
      term: 'space elevator',
      difficulty: 'hard',
      definition:
        'A cable stretching from the ground all the way to a station, with a lift car riding up.',
    },
    {
      term: 'meteor shower',
      difficulty: 'hard',
      definition:
        'Dozens of bright streaks raining across the night sky while people watch from a blanket.',
    },
    {
      term: 'sleep pod',
      difficulty: 'hard',
      definition:
        'A frosty glass capsule where a space traveler snoozes through a trip that takes years.',
      aliases: ['cryosleep'],
    },
  ],
}
