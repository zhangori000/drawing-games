import type { WordPackData } from '../play/types'

/**
 * Curated `physics` pack, a subcategory of Science. Ids derive from
 * `physics/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead. Words that came from `space-science` keep their old ids
 * through `LEGACY_WORD_IDS`.
 */
export const PHYSICS_PACK: WordPackData = {
  id: 'physics',
  words: [
    // Easy
    {
      term: 'magnet',
      difficulty: 'easy',
      definition: 'A metal object that pulls iron toward it.',
    },
    {
      term: 'battery',
      difficulty: 'easy',
      definition:
        'A small power pack with plus and minus ends that runs toys and remotes.',
    },
    {
      term: 'gear',
      difficulty: 'easy',
      definition:
        'A wheel with teeth around its edge that turns other wheels in a machine.',
      aliases: ['cog'],
    },
    {
      term: 'thermometer',
      difficulty: 'easy',
      definition: 'A tool that measures how hot or cold something is.',
    },
    {
      term: 'ramp',
      difficulty: 'easy',
      definition:
        'A sloped board that makes it easier to roll something heavy up high.',
      aliases: ['inclined plane'],
    },
    {
      term: 'screw',
      difficulty: 'easy',
      definition:
        'A pointy metal pin with a spiral groove that twists into wood.',
    },
    {
      term: 'lever',
      difficulty: 'easy',
      definition:
        'A long bar resting on a pivot that lets you lift a heavy rock by pushing down.',
    },
    {
      term: 'bouncy ball',
      difficulty: 'easy',
      definition:
        'A small rubber ball that springs back up almost as high as you dropped it.',
    },
    {
      term: 'rubber band',
      difficulty: 'easy',
      definition:
        'A stretchy loop that you can pull back and snap across the room.',
      aliases: ['elastic band'],
    },
    {
      term: 'spark',
      difficulty: 'easy',
      definition:
        'A tiny flash of crackling electricity that jumps through the air.',
    },
    {
      term: 'plug',
      difficulty: 'easy',
      definition:
        'The two-pronged end of a power cord that you push into the wall.',
    },
    {
      term: 'electricity',
      difficulty: 'easy',
      definition:
        'Invisible power that zips through wires to light lamps and run machines.',
    },
    {
      term: 'megaphone',
      difficulty: 'easy',
      definition:
        'A cone you shout into to make your voice boom across a crowd.',
      aliases: ['bullhorn'],
    },
    {
      term: 'binoculars',
      difficulty: 'easy',
      definition:
        'A pair of joined tubes you hold to your eyes to see faraway birds up close.',
    },
    {
      term: 'suction cup',
      difficulty: 'easy',
      definition:
        'A little rubber dome that sticks fast to smooth glass when pressed flat.',
    },
    {
      term: 'light switch',
      difficulty: 'easy',
      definition:
        "A small flip on the wall that turns the room's lamps on and off.",
    },
    {
      term: 'wrecking ball',
      difficulty: 'easy',
      definition:
        'A giant iron ball swung from a crane to knock down old buildings.',
    },
    {
      term: 'tin can phone',
      difficulty: 'easy',
      definition:
        'Two cans joined by a tight string so friends can talk across the yard.',
      aliases: ['string telephone'],
    },
    // Medium
    {
      term: 'pulley',
      difficulty: 'medium',
      definition:
        'A wheel with a rope over it that makes lifting heavy loads easier.',
    },
    {
      term: 'wedge',
      difficulty: 'medium',
      definition:
        'A triangle-shaped block that splits wood apart or holds a door open.',
    },
    {
      term: 'wheel and axle',
      difficulty: 'medium',
      definition:
        'A wheel fixed to a rod that turns along with it, like on a wagon.',
    },
    {
      term: 'pendulum',
      difficulty: 'medium',
      definition: 'A weight on a string swinging steadily back and forth.',
    },
    {
      term: 'balance scale',
      difficulty: 'medium',
      definition:
        'A beam with a pan hanging from each end that tips toward the heavier side.',
    },
    {
      term: 'sound wave',
      difficulty: 'medium',
      definition:
        'Wiggly lines spreading out from a speaker as noise travels through the air.',
    },
    {
      term: 'tuning fork',
      difficulty: 'medium',
      definition:
        'A metal U on a handle that hums one perfect note when struck.',
    },
    {
      term: 'kaleidoscope',
      difficulty: 'medium',
      definition:
        'A tube toy you turn to see colorful patterns made by mirrors inside.',
    },
    {
      term: 'periscope',
      difficulty: 'medium',
      definition:
        'A bent tube with mirrors inside for peeking over a wall or out of a submarine.',
    },
    {
      term: 'lightning rod',
      difficulty: 'medium',
      definition:
        'A metal spike on a rooftop that catches lightning and sends it safely to the ground.',
    },
    {
      term: 'plasma ball',
      difficulty: 'medium',
      definition:
        'A glass globe full of purple lightning fingers that follow your hand.',
    },
    {
      term: 'water wheel',
      difficulty: 'medium',
      definition:
        'A big paddle wheel turned by a flowing stream to power an old mill.',
    },
    {
      term: 'potato battery',
      difficulty: 'medium',
      definition:
        'A spud with metal strips stuck in it that powers a tiny light.',
    },
    {
      term: 'balloon rocket',
      difficulty: 'medium',
      definition:
        'A balloon taped to a straw on a string that zooms along as the air rushes out.',
    },
    {
      term: 'egg drop',
      difficulty: 'medium',
      definition:
        'A class challenge to pad a raw egg so it survives a fall from the roof.',
    },
    {
      term: 'sink or float',
      difficulty: 'medium',
      definition:
        'Guessing which toys will bob on top of a tub of water and which will hit the bottom.',
    },
    {
      term: 'marble run',
      difficulty: 'medium',
      definition:
        'A twisty track of chutes and loops that little glass balls roll down.',
    },
    {
      term: 'wind-up toy',
      difficulty: 'medium',
      definition:
        'A little tin toy that waddles across the table after you twist the key in its back.',
    },
    {
      term: 'magnet fishing',
      difficulty: 'medium',
      definition:
        'Dangling a magnet on a rope to hook metal treasures out of a river.',
    },
    {
      term: 'electric shock',
      difficulty: 'medium',
      definition:
        'A sudden zap that makes your hair stand on end and your skeleton flash.',
    },
    {
      term: 'dog whistle',
      difficulty: 'medium',
      definition:
        'A whistle so high-pitched that people hear nothing but dogs come running.',
    },
    {
      term: 'static cling',
      difficulty: 'medium',
      definition:
        'Socks stuck to a sweater fresh out of the dryer, crackling when pulled apart.',
    },
    {
      term: 'lens',
      difficulty: 'medium',
      definition:
        'A curved piece of clear glass that bends light to make things look bigger.',
    },
    {
      term: 'black light',
      difficulty: 'medium',
      definition:
        'A purple lamp that makes white shirts and glow paint shine in a dark room.',
    },
    {
      term: 'radio wave',
      difficulty: 'medium',
      definition:
        'Invisible ripples beamed from a tall tower to the antenna on a car.',
    },
    {
      term: 'water rocket',
      difficulty: 'medium',
      definition:
        'A plastic bottle pumped full of air that blasts off spraying water from its tail.',
    },
    {
      term: 'solar oven',
      difficulty: 'medium',
      definition:
        "A foil-lined box that bakes s'mores using nothing but sunshine.",
    },
    {
      term: 'rubber band guitar',
      difficulty: 'medium',
      definition:
        'A shoebox strummed with stretched loops that twang at different notes.',
    },
    {
      term: 'funhouse mirror',
      difficulty: 'medium',
      definition:
        'A wavy looking glass at a fair that makes you look super tall or squished.',
    },
    {
      term: 'high voltage',
      difficulty: 'medium',
      definition:
        'A yellow danger sign with a zigzag bolt on a buzzing power box.',
    },
    {
      term: 'electric motor',
      difficulty: 'medium',
      definition:
        "A coil of wire spinning between magnets to turn a toy car's wheels.",
    },
    // Hard
    {
      term: 'gravity',
      difficulty: 'hard',
      definition:
        'The invisible pull that makes a dropped apple fall to the ground.',
    },
    {
      term: 'circuit',
      difficulty: 'hard',
      definition:
        'A loop of wire that lets electricity flow from a battery to a bulb.',
    },
    {
      term: 'static electricity',
      difficulty: 'hard',
      definition:
        'The crackly charge that makes hair stand up when rubbed with a balloon.',
    },
    {
      term: 'optical illusion',
      difficulty: 'hard',
      definition:
        'A picture that tricks your eyes into seeing something that is not there.',
    },
    {
      term: 'prism',
      difficulty: 'hard',
      definition:
        'A clear glass triangle that splits sunlight into a rainbow of colors.',
    },
    {
      term: 'friction',
      difficulty: 'hard',
      definition:
        'The rubbing force that slows a sliding box and warms your hands when you rub them.',
    },
    {
      term: 'tablecloth trick',
      difficulty: 'hard',
      definition:
        'Yanking a cloth off a set table so fast that the dishes stay put.',
    },
    {
      term: 'chain reaction',
      difficulty: 'hard',
      definition:
        'One falling domino knocking over the next, and the next, all down the line.',
    },
    {
      term: 'air resistance',
      difficulty: 'hard',
      definition:
        'The push of air that makes a feather float down slower than a rock.',
    },
    {
      term: 'kinetic energy',
      difficulty: 'hard',
      definition:
        'The power of anything in motion, like a ball racing down a hill.',
    },
    {
      term: 'magnetic field',
      difficulty: 'hard',
      definition:
        'The invisible pattern of curving lines around a magnet, shown by iron filings.',
    },
    {
      term: 'electromagnet',
      difficulty: 'hard',
      definition:
        'A coil of wire around a nail that turns magnetic when a battery is hooked up.',
    },
    {
      term: 'short circuit',
      difficulty: 'hard',
      definition:
        'Wires crossing the wrong way so an appliance sparks, smokes and goes dead.',
    },
    {
      term: 'refraction',
      difficulty: 'hard',
      definition:
        'Light bending in water so a straw in a glass looks snapped in two.',
    },
    {
      term: 'surface tension',
      difficulty: 'hard',
      definition:
        'The skin-like top of water that lets a paper clip float and bugs skate across.',
    },
    {
      term: 'sonic boom',
      difficulty: 'hard',
      definition:
        'The thunder-like bang a jet makes when it flies faster than sound.',
    },
    {
      term: 'eureka',
      difficulty: 'hard',
      definition:
        'The shout of a thinker who leaps from an overflowing bathtub with a big idea.',
    },
    {
      term: 'bed of nails',
      difficulty: 'hard',
      definition:
        'A board of sharp spikes that a performer lies on without getting hurt.',
    },
    {
      term: 'pedal power',
      difficulty: 'hard',
      definition:
        'Riding a bike that is hooked up to light a lamp or run a TV.',
    },
    {
      term: 'hydraulic press',
      difficulty: 'hard',
      definition:
        'A huge machine that squashes things flat with liquid-powered pressure.',
    },
    {
      term: 'gyroscope',
      difficulty: 'hard',
      definition:
        'A spinning wheel inside rings that stays upright even when tilted.',
    },
    {
      term: 'G-force',
      difficulty: 'hard',
      definition:
        'The push that flattens your cheeks and pins you to your seat on a fast ride.',
    },
    {
      term: 'sonar',
      difficulty: 'hard',
      definition:
        'Sound pings sent from a submarine that bounce back to find what hides underwater.',
    },
    {
      term: 'wind tunnel',
      difficulty: 'hard',
      definition:
        'A giant tube where fans blast air over a model car to test its shape.',
    },
    {
      term: 'free fall',
      difficulty: 'hard',
      definition:
        'Plunging straight down from a plane before the parachute opens.',
    },
    {
      term: 'center of gravity',
      difficulty: 'hard',
      definition:
        'The balance point that lets a toy bird perch on your fingertip by its beak.',
    },
    {
      term: 'centrifugal force',
      difficulty: 'hard',
      definition:
        'The outward fling that pins riders against the wall of a spinning carnival ride.',
    },
    {
      term: 'drinking bird',
      difficulty: 'hard',
      definition:
        'A glass toy bird in a top hat that bobs forever, dipping its beak into water.',
    },
    {
      term: 'potential energy',
      difficulty: 'hard',
      definition:
        'The stored-up power of a boulder perched on a cliff edge, just waiting to fall.',
    },
    {
      term: 'speed of light',
      difficulty: 'hard',
      definition:
        'How fast a flashlight beam zips along, quick enough to circle the planet in a blink.',
    },
    {
      term: 'horsepower',
      difficulty: 'hard',
      definition:
        'The pulling strength of an engine, drawn as a team of ponies galloping under the hood.',
    },
    {
      term: 'inertia',
      difficulty: 'hard',
      definition:
        'Why bus riders lurch forward when the driver slams on the brakes.',
    },
  ],
}
