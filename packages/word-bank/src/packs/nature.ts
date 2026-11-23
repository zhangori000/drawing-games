import type { WordPackData } from '../play/types'

/**
 * Curated `nature` pack. Ids derive from `nature/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const NATURE_PACK: WordPackData = {
  id: 'nature',
  words: [
    // Easy
    {
      term: 'tree',
      difficulty: 'easy',
      definition: 'A tall plant with a woody trunk, branches, and leaves.',
    },
    {
      term: 'rainbow',
      difficulty: 'easy',
      definition: 'A colorful striped arc that appears in the sky after rain.',
    },
    {
      term: 'cloud',
      difficulty: 'easy',
      definition: 'A white, fluffy puff of water droplets floating in the sky.',
    },
    {
      term: 'lightning',
      difficulty: 'easy',
      definition:
        'A bright zigzag flash of electricity that shoots down from a storm.',
      aliases: ['lightning bolt'],
    },
    {
      term: 'snowflake',
      difficulty: 'easy',
      definition:
        'A tiny six-sided ice crystal that drifts down from the sky in winter.',
    },
    {
      term: 'rain',
      difficulty: 'easy',
      definition: 'Drops of water falling from gray clouds in the sky.',
    },
    {
      term: 'puddle',
      difficulty: 'easy',
      definition: 'A small pool of water on the ground left after a rainstorm.',
    },
    {
      term: 'mountain',
      difficulty: 'easy',
      definition:
        'A very tall, rocky landform with steep sides and a pointed peak, often topped with snow.',
    },
    {
      term: 'beach',
      difficulty: 'easy',
      definition:
        'A sandy shore beside the ocean where people swim and build sandcastles.',
    },
    {
      term: 'island',
      difficulty: 'easy',
      definition: 'A piece of land with water all around it.',
    },
    {
      term: 'wave',
      difficulty: 'easy',
      definition:
        'A curling wall of ocean water that rolls in and crashes on the shore.',
    },
    {
      term: 'volcano',
      difficulty: 'easy',
      definition: 'A mountain that can erupt with hot lava and smoke.',
    },
    {
      term: 'tornado',
      difficulty: 'easy',
      definition: 'A spinning funnel of wind reaching down from a storm.',
    },
    {
      term: 'flower',
      difficulty: 'easy',
      definition:
        'The colorful, sweet-smelling part of a plant with petals around its center.',
    },
    {
      term: 'rose',
      difficulty: 'easy',
      definition: 'A red flower with tightly layered petals and a thorny stem.',
    },
    {
      term: 'sunflower',
      difficulty: 'easy',
      definition:
        'A very tall plant with a giant yellow bloom and a dark, seed-filled center.',
    },
    {
      term: 'cactus',
      difficulty: 'easy',
      definition:
        'A spiky green desert plant that stores water inside its thick stems.',
    },
    {
      term: 'palm tree',
      difficulty: 'easy',
      definition:
        'A tall tropical tree with a bare trunk and big fan-shaped leaves on top.',
    },
    {
      term: 'pine tree',
      difficulty: 'easy',
      definition:
        'A tall evergreen tree shaped like a triangle, with needles instead of leaves.',
    },
    {
      term: 'leaf',
      difficulty: 'easy',
      definition:
        'A flat green part of a plant that grows on a stem and changes color in fall.',
    },
    {
      term: 'acorn',
      difficulty: 'easy',
      definition: 'A small brown nut with a little cap that falls from an oak.',
    },
    {
      term: 'seashell',
      difficulty: 'easy',
      definition:
        'A hard, often spiral covering left by a sea creature and found on the beach.',
      aliases: ['shell'],
    },
    {
      term: 'icicle',
      difficulty: 'easy',
      definition:
        'A pointed spike of ice that hangs from a roof edge in freezing weather.',
    },
    {
      term: "bird's nest",
      difficulty: 'easy',
      definition:
        'A cup-shaped bed of twigs and grass that a bird builds to hold its eggs.',
      aliases: ['nest', 'bird nest'],
    },
    {
      term: 'spider web',
      difficulty: 'easy',
      definition:
        'A sticky net of silky threads spun by an eight-legged bug to catch flies.',
      aliases: ['cobweb', 'web'],
    },
    {
      term: 'feather',
      difficulty: 'easy',
      definition:
        "One of the light, soft pieces that cover a bird's body and wings.",
    },
    {
      term: 'fire',
      difficulty: 'easy',
      definition:
        'Hot, flickering orange flames that burn wood and give off light and smoke.',
    },
    {
      term: 'grass',
      difficulty: 'easy',
      definition:
        'Thin green blades that cover lawns and fields and need a mow every week.',
    },
    {
      term: 'rock',
      difficulty: 'easy',
      definition:
        'A hard, gray lump of stone you might trip over on a trail or toss into a pond.',
    },
    {
      term: 'mud',
      difficulty: 'easy',
      definition:
        'Wet, sticky, squishy brown dirt that pigs love to roll around in.',
    },
    {
      term: 'snow',
      difficulty: 'easy',
      definition:
        'Soft, cold, white flakes that fall from the sky and pile up on the ground.',
    },
    {
      term: 'hill',
      difficulty: 'easy',
      definition:
        'A rounded bump of land, smaller than a mountain, perfect for rolling down.',
    },
    {
      term: 'lake',
      difficulty: 'easy',
      definition:
        'A big body of fresh water, much bigger than a pond, with a dock and a rowboat.',
    },
    {
      term: 'ocean',
      difficulty: 'easy',
      definition:
        'The huge, salty, blue water that covers most of the planet, full of waves and whales.',
    },
    {
      term: 'daisy',
      difficulty: 'easy',
      definition:
        'A small flower with white petals all around a sunny yellow middle.',
    },
    {
      term: 'stick',
      difficulty: 'easy',
      definition:
        'A thin, dry piece of a branch that fell from a tree, perfect for playing fetch.',
    },
    {
      term: 'log',
      difficulty: 'easy',
      definition:
        'A thick, round chunk of a fallen tree trunk lying on the forest floor.',
    },
    {
      term: 'seed',
      difficulty: 'easy',
      definition:
        'A tiny speck you plant in the dirt that grows into a whole new plant.',
    },
    {
      term: 'bush',
      difficulty: 'easy',
      definition: 'A short, round, leafy plant that grows close to the ground.',
    },
    {
      term: 'sprout',
      difficulty: 'easy',
      definition:
        'A tiny new plant poking its first two leaves up out of the soil.',
    },
    {
      term: 'vine',
      difficulty: 'easy',
      definition:
        'A long, twisting plant that climbs up walls and dangles from jungle trees.',
    },
    {
      term: 'snowball',
      difficulty: 'easy',
      definition:
        'A round lump of packed snow squeezed between mittens and ready to throw.',
    },
    {
      term: 'diamond',
      difficulty: 'easy',
      definition:
        'A sparkling clear gem cut with many flat sides, the hardest stone on Earth.',
    },

    // Medium
    {
      term: 'waterfall',
      difficulty: 'medium',
      definition: 'A river pouring over the edge of a cliff into a pool below.',
    },
    {
      term: 'river',
      difficulty: 'medium',
      definition:
        'A long stream of flowing water that winds across the land to the sea.',
    },
    {
      term: 'pond',
      difficulty: 'medium',
      definition:
        'A small, still body of water where frogs, ducks, and lily pads live.',
    },
    {
      term: 'cave',
      difficulty: 'medium',
      definition:
        'A big, dark hollow inside a hill or cliff that you can walk into.',
    },
    {
      term: 'cliff',
      difficulty: 'medium',
      definition: 'A steep, high wall of rock with a big drop at the edge.',
    },
    {
      term: 'desert',
      difficulty: 'medium',
      definition: 'A hot, dry, sandy land with cactuses and very little rain.',
    },
    {
      term: 'jungle',
      difficulty: 'medium',
      definition:
        'A thick, steamy tropical forest full of vines, huge leaves, and wild animals.',
      aliases: ['rainforest'],
    },
    {
      term: 'sand dune',
      difficulty: 'medium',
      definition:
        'A big hill of sand shaped by the wind in a desert or near a beach.',
      aliases: ['dune'],
    },
    {
      term: 'iceberg',
      difficulty: 'medium',
      definition:
        'A giant chunk of floating ice with most of it hidden under the water.',
    },
    {
      term: 'sunset',
      difficulty: 'medium',
      definition:
        'The sun sinking below the horizon and turning the evening sky orange and pink.',
    },
    {
      term: 'swamp',
      difficulty: 'medium',
      definition:
        'A muddy, wet land with murky water, tall grass, and twisted trees.',
    },
    {
      term: 'geyser',
      difficulty: 'medium',
      definition:
        'A hole in the ground that shoots a tall blast of hot water and steam into the air.',
    },
    {
      term: 'tulip',
      difficulty: 'medium',
      definition:
        'A cup-shaped spring flower with smooth petals on a tall green stem.',
    },
    {
      term: 'dandelion',
      difficulty: 'medium',
      definition:
        'A yellow weed that turns into a fluffy white puffball you can blow away.',
    },
    {
      term: 'four-leaf clover',
      difficulty: 'medium',
      definition:
        'A rare little green plant with four heart-shaped leaves that is said to bring good luck.',
    },
    {
      term: 'lily pad',
      difficulty: 'medium',
      definition: 'A big round floating leaf in a pond where a frog might sit.',
    },
    {
      term: 'bamboo',
      difficulty: 'medium',
      definition: 'A tall, hollow, jointed grass that pandas love to munch on.',
    },
    {
      term: 'seaweed',
      difficulty: 'medium',
      definition:
        'A slimy green or brown plant that grows in the ocean and washes up on beaches.',
    },
    {
      term: 'pine cone',
      difficulty: 'medium',
      definition:
        'A brown, woody, scaly seed holder that falls from evergreen trees.',
    },
    {
      term: 'tree stump',
      difficulty: 'medium',
      definition:
        'The short bottom of a trunk left in the ground after a tree is cut down.',
      aliases: ['stump'],
    },
    {
      term: 'beehive',
      difficulty: 'medium',
      definition:
        'A busy home where bees make honey, often hanging from a branch.',
      aliases: ['hive'],
    },
    {
      term: 'anthill',
      difficulty: 'medium',
      definition:
        'A small mound of dirt with tunnels where a colony of ants lives.',
    },
    {
      term: 'fern',
      difficulty: 'medium',
      definition: 'A leafy green forest plant with long, feathery fronds.',
    },
    {
      term: 'forest',
      difficulty: 'medium',
      definition:
        'A large area of land covered with many trees growing close together.',
    },
    {
      term: 'lava',
      difficulty: 'medium',
      definition: 'Glowing, melted rock that flows out of an erupting volcano.',
    },
    {
      term: 'moss',
      difficulty: 'medium',
      definition:
        'A soft, green, fuzzy carpet that grows on rocks and shady tree trunks.',
    },
    {
      term: 'daffodil',
      difficulty: 'medium',
      definition:
        'A yellow spring flower with a trumpet-shaped cup in the middle of its petals.',
    },
    {
      term: 'poppy',
      difficulty: 'medium',
      definition:
        'A bright red flower with paper-thin petals and a black center.',
    },
    {
      term: 'cattail',
      difficulty: 'medium',
      definition:
        'A tall marsh plant with a brown, fuzzy top like a hot dog on a stick.',
    },
    {
      term: 'haystack',
      difficulty: 'medium',
      definition:
        'A big golden pile of dried grass on a farm, where a needle could easily get lost.',
    },
    {
      term: 'wheat',
      difficulty: 'medium',
      definition:
        'Tall golden stalks of grain waving in a field, later ground into flour.',
    },
    {
      term: 'frost',
      difficulty: 'medium',
      definition:
        'Thin, sparkly white ice that coats grass and car windows on cold mornings.',
    },
    {
      term: 'flood',
      difficulty: 'medium',
      definition:
        'So much water that rivers spill over their banks and streets turn into lakes.',
    },
    {
      term: 'whirlpool',
      difficulty: 'medium',
      definition:
        'A spinning swirl of water that sucks floating things down into its middle.',
    },
    {
      term: 'sandstorm',
      difficulty: 'medium',
      definition:
        'A howling desert wind that whips sand up into a thick, blinding cloud.',
    },
    {
      term: 'glacier',
      difficulty: 'medium',
      definition:
        'A giant, slow river of ice that creeps down between the mountains.',
    },
    {
      term: 'valley',
      difficulty: 'medium',
      definition: 'The low land that dips down between two hills or mountains.',
    },
    {
      term: 'rapids',
      difficulty: 'medium',
      definition:
        'A fast, rocky, foamy stretch of river that rafts go bouncing through.',
      aliases: ['white water'],
    },
    {
      term: 'crystal',
      difficulty: 'medium',
      definition: 'A see-through rock that grows in pointy, many-sided shapes.',
    },
    {
      term: 'gold nugget',
      difficulty: 'medium',
      definition:
        'A shiny yellow lump of metal found by digging or by sifting a river with a pan.',
    },
    {
      term: 'coal',
      difficulty: 'medium',
      definition:
        "A black, sooty rock that burns hot and ends up in naughty kids' stockings.",
    },
    {
      term: 'stepping stones',
      difficulty: 'medium',
      definition:
        'Flat rocks laid in a row so you can hop across a stream without getting wet.',
    },
    {
      term: 'pearl',
      difficulty: 'medium',
      definition:
        'A smooth, shiny white ball that slowly forms inside an oyster.',
    },
    {
      term: 'cocoon',
      difficulty: 'medium',
      definition:
        'A silky wrapping a caterpillar spins around itself before it turns into a moth.',
    },
    {
      term: 'mud pie',
      difficulty: 'medium',
      definition:
        'A pretend dessert that kids pat together out of wet dirt and decorate with pebbles.',
    },
    {
      term: 'bonsai',
      difficulty: 'medium',
      definition:
        'A tiny tree carefully trimmed to stay small in a shallow pot.',
      aliases: ['bonsai tree'],
    },
    {
      term: 'wind',
      difficulty: 'medium',
      definition:
        'Moving air you cannot see that blows hats off heads and makes kites dance.',
    },
    {
      term: 'smoke',
      difficulty: 'medium',
      definition:
        'Gray puffs and swirls that drift up from a fire or out of a chimney.',
    },
    {
      term: 'tree sap',
      difficulty: 'medium',
      definition:
        'Sticky golden goo that oozes slowly out of a cut in the bark of a trunk.',
      aliases: ['sap'],
    },
    {
      term: 'lily',
      difficulty: 'medium',
      definition:
        'A tall flower with big, trumpet-shaped white petals and a sweet smell.',
    },
    {
      term: 'snow angel',
      difficulty: 'medium',
      definition:
        'The wing-shaped print you make by lying in the snow and flapping your arms and legs.',
    },
    {
      term: 'beaver dam',
      difficulty: 'medium',
      definition:
        'A pile of sticks and mud built across a stream to make a cozy pond home.',
    },
    {
      term: 'meadow',
      difficulty: 'medium',
      definition:
        'An open, sunny field of tall grass and wildflowers buzzing with bees.',
    },
    {
      term: 'roots',
      difficulty: 'medium',
      definition:
        'The tangled underground legs of a tree that drink water from the soil.',
    },
    {
      term: 'burrow',
      difficulty: 'medium',
      definition:
        'A cozy underground tunnel dug as a home by a rabbit, a fox, or a gopher.',
    },
    {
      term: 'campfire',
      difficulty: 'medium',
      definition:
        'A crackling ring of stones and logs where campers toast marshmallows and tell stories.',
    },
    {
      term: 'thorn',
      difficulty: 'medium',
      definition:
        'A sharp little spike on a rose stem that pricks your finger.',
    },
    {
      term: 'dewdrop',
      difficulty: 'medium',
      definition:
        'A tiny bead of water sparkling on a blade of grass early in the morning.',
      aliases: ['dew'],
    },

    // Hard
    {
      term: 'quicksand',
      difficulty: 'hard',
      definition:
        'Wet, soupy sand that you slowly sink into if you step in it.',
    },
    {
      term: 'fog',
      difficulty: 'hard',
      definition:
        'A thick, low cloud near the ground that makes it hard to see far.',
    },
    {
      term: 'blizzard',
      difficulty: 'hard',
      definition:
        'A fierce winter storm with howling wind and heavy, blowing snow.',
    },
    {
      term: 'hailstorm',
      difficulty: 'hard',
      definition:
        'A storm that pelts the ground with hard little balls of ice.',
    },
    {
      term: 'heat wave',
      difficulty: 'hard',
      definition:
        'A stretch of extremely hot days when everyone sweats and looks for shade.',
    },
    {
      term: 'earthquake',
      difficulty: 'hard',
      definition:
        'A sudden shaking of the ground that can crack roads and topple buildings.',
    },
    {
      term: 'avalanche',
      difficulty: 'hard',
      definition: 'A huge mass of snow suddenly sliding down a mountainside.',
    },
    {
      term: 'northern lights',
      difficulty: 'hard',
      definition:
        'Glowing ribbons of green and purple light that ripple across the night sky near the poles.',
      aliases: ['aurora', 'aurora borealis'],
    },
    {
      term: 'hot spring',
      difficulty: 'hard',
      definition:
        'A natural pool of warm, steaming water heated deep underground.',
    },
    {
      term: 'oasis',
      difficulty: 'hard',
      definition: 'A green spot in the desert with water and palm trees.',
    },
    {
      term: 'coral reef',
      difficulty: 'hard',
      definition:
        'A colorful underwater ridge built by tiny sea creatures where lots of fish live.',
    },
    {
      term: 'tide pool',
      difficulty: 'hard',
      definition:
        'A rocky puddle of seawater, full of tiny sea life, left behind when the tide goes out.',
    },
    {
      term: 'canyon',
      difficulty: 'hard',
      definition:
        'A deep, narrow valley with steep rocky walls carved by a river.',
    },
    {
      term: 'stalactite',
      difficulty: 'hard',
      definition:
        'A pointy, icicle-shaped rock that hangs from the ceiling of a cave.',
    },
    {
      term: 'sinkhole',
      difficulty: 'hard',
      definition:
        'A big hole that suddenly opens in the ground when the earth underneath collapses.',
    },
    {
      term: 'venus flytrap',
      difficulty: 'hard',
      definition: 'A plant with jaw-like leaves that snap shut to trap bugs.',
      aliases: ['flytrap'],
    },
    {
      term: 'weeping willow',
      difficulty: 'hard',
      definition:
        'A tree with long, drooping branches that hang all the way down to the ground.',
      aliases: ['willow'],
    },
    {
      term: 'tumbleweed',
      difficulty: 'hard',
      definition:
        'A dry, tangled ball of dead plant that rolls across the desert in the wind.',
    },
    {
      term: 'autumn',
      difficulty: 'hard',
      definition:
        'The season when leaves turn orange and red and drift down from the trees.',
      aliases: ['fall'],
    },
    {
      term: 'shadow',
      difficulty: 'hard',
      definition:
        'The dark shape that appears on the ground when something blocks the light.',
    },
    {
      term: 'cherry blossom',
      difficulty: 'hard',
      definition:
        'A pink flower that covers certain trees in spring, with petals drifting in the breeze.',
    },
    {
      term: 'hurricane',
      difficulty: 'hard',
      definition:
        'A giant spinning storm from the ocean with heavy rain and fierce winds.',
    },
    {
      term: 'poison ivy',
      difficulty: 'hard',
      definition:
        'A three-leaved climbing plant that gives you an itchy rash if you touch it.',
    },
    {
      term: 'forest fire',
      difficulty: 'hard',
      definition: 'A huge, out-of-control blaze racing through a dry woodland.',
      aliases: ['wildfire'],
    },
    {
      term: 'drought',
      difficulty: 'hard',
      definition:
        'A long stretch without rain that leaves the ground dry and cracked.',
    },
    {
      term: 'tsunami',
      difficulty: 'hard',
      definition:
        'A gigantic wall of ocean water rushing toward the shore after an undersea quake.',
      aliases: ['tidal wave'],
    },
    {
      term: 'peninsula',
      difficulty: 'hard',
      definition:
        'A strip of land poking out into the sea with water on three sides.',
    },
    {
      term: 'geode',
      difficulty: 'hard',
      definition:
        'A plain, round rock that cracks open to show sparkly crystals hidden inside.',
    },
    {
      term: 'aloe vera',
      difficulty: 'hard',
      definition: 'A spiky, juicy plant whose gooey insides soothe a sunburn.',
      aliases: ['aloe'],
    },
    {
      term: 'partly cloudy',
      difficulty: 'hard',
      definition:
        'A sun peeking out from behind a puffy cloud, like on a weather map.',
    },
    {
      term: 'snow day',
      difficulty: 'hard',
      definition:
        'A morning when school is canceled because of deep snow, so kids go sledding instead.',
    },
    {
      term: 'echo',
      difficulty: 'hard',
      definition:
        'A shout that bounces back to you again and again across a canyon.',
    },
    {
      term: 'mirage',
      difficulty: 'hard',
      definition:
        'A shimmering pool of water that a thirsty desert traveler sees but is not really there.',
    },
    {
      term: 'water cycle',
      difficulty: 'hard',
      definition:
        'Water rising as vapor, forming clouds, raining down, and flowing back to the sea.',
    },
    {
      term: 'pollen',
      difficulty: 'hard',
      definition:
        'Yellow dust on flowers that bees carry around and that makes people sneeze.',
    },
    {
      term: 'thunder',
      difficulty: 'hard',
      definition:
        'The loud, booming rumble you hear right after lightning flashes.',
    },
    {
      term: 'topiary',
      difficulty: 'hard',
      definition:
        'A bush trimmed into a fun shape like an elephant, a swan, or a giant ball.',
    },
    {
      term: 'horizon',
      difficulty: 'hard',
      definition:
        'The faraway line where the sky seems to meet the land or the sea.',
    },
    {
      term: 'ripple',
      difficulty: 'hard',
      definition:
        'Little rings of waves spreading out after a pebble plops into still water.',
    },
    {
      term: 'global warming',
      difficulty: 'hard',
      definition:
        'The whole planet slowly heating up, melting the ice and making the seas rise.',
    },
    {
      term: 'migration',
      difficulty: 'hard',
      definition:
        'Birds flying south together in a V shape when the weather turns cold.',
    },
    {
      term: 'winter',
      difficulty: 'hard',
      definition:
        'The coldest season, with snowmen, bare trees, and frosty breath.',
    },
    {
      term: 'summer',
      difficulty: 'hard',
      definition:
        'The hot, sunny season of beach trips, sunscreen, and no school.',
    },
    {
      term: 'spring',
      difficulty: 'hard',
      definition:
        'The season when flowers bloom, baby birds hatch, and everything turns green again.',
    },
    {
      term: 'landslide',
      difficulty: 'hard',
      definition: 'Rocks and dirt tumbling down a steep hillside all at once.',
    },
    {
      term: 'driftwood',
      difficulty: 'hard',
      definition:
        'A smooth, sun-bleached piece of wood that the waves washed up onto the beach.',
    },
    {
      term: 'pressed flower',
      difficulty: 'hard',
      definition:
        'A flat, dried bloom squished between the pages of a heavy book.',
    },
    {
      term: 'plateau',
      difficulty: 'hard',
      definition:
        'A big mountain with a flat top and steep sides, like a giant table.',
      aliases: ['mesa'],
    },
    {
      term: 'amber',
      difficulty: 'hard',
      definition:
        'Golden, see-through hardened tree sap with an ancient bug trapped inside.',
    },
    {
      term: 'day and night',
      difficulty: 'hard',
      definition:
        'One half of the picture sunny with a sun, the other half dark with a moon and stars.',
    },
    {
      term: 'midnight sun',
      difficulty: 'hard',
      definition:
        'A sun that never sets, still shining at midnight in the summer near the poles.',
    },
    {
      term: 'redwood',
      difficulty: 'hard',
      definition:
        'A towering, reddish-barked tree so huge that a car could drive through its trunk.',
    },
    {
      term: 'maple seed',
      difficulty: 'hard',
      definition:
        'A winged seed that spins like a tiny helicopter as it falls from a tree.',
      aliases: ['helicopter seed'],
    },
    {
      term: 'reflection',
      difficulty: 'hard',
      definition:
        'Mountains and trees shown upside down in the mirror-still surface of a lake.',
    },
  ],
}
