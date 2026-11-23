import type { WordPackData } from '../play/types'

/**
 * Curated `places` pack. Ids derive from `places/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const PLACES_PACK: WordPackData = {
  id: 'places',
  words: [
    {
      term: 'house',
      difficulty: 'easy',
      definition:
        'A building where a family lives, with a roof, a door, and windows.',
    },
    {
      term: 'castle',
      difficulty: 'easy',
      definition:
        'A huge stone fortress with towers, high walls, and a drawbridge.',
    },
    {
      term: 'school',
      difficulty: 'easy',
      definition:
        'A building where kids go every weekday to learn from teachers.',
    },
    {
      term: 'hospital',
      difficulty: 'easy',
      definition:
        'A big building where doctors and nurses care for sick people.',
    },
    {
      term: 'barn',
      difficulty: 'easy',
      definition: 'A big red farm building where animals and hay are kept.',
    },
    {
      term: 'igloo',
      difficulty: 'easy',
      definition: 'A dome-shaped shelter built from blocks of packed snow.',
    },
    {
      term: 'pyramid',
      difficulty: 'easy',
      definition:
        'A huge ancient stone tomb with four triangle sides that meet at a point.',
    },
    {
      term: 'skyscraper',
      difficulty: 'easy',
      definition: 'A very tall city building with many floors and windows.',
    },
    {
      term: 'doghouse',
      difficulty: 'easy',
      definition: 'A small wooden shelter in the yard for a pet pup.',
    },
    {
      term: 'jail',
      difficulty: 'easy',
      definition:
        'A building with barred cells where people who break the law are locked up.',
    },
    {
      term: 'bank',
      difficulty: 'easy',
      definition: 'A building where people keep their money safe in a vault.',
    },
    {
      term: 'zoo',
      difficulty: 'easy',
      definition:
        'A park where people visit lions, monkeys, and other wild animals.',
    },
    {
      term: 'factory',
      difficulty: 'easy',
      definition:
        'A big building with smokestacks where workers and machines make things.',
    },
    {
      term: 'playground',
      difficulty: 'easy',
      definition:
        'An outdoor area with slides, swings, and monkey bars for kids.',
    },
    {
      term: 'swimming pool',
      difficulty: 'easy',
      definition:
        'A big tank of water set into the ground for splashing and doing laps.',
    },
    {
      term: 'sandbox',
      difficulty: 'easy',
      definition: 'A low wooden frame full of sand where kids dig and build.',
    },
    {
      term: 'windmill',
      difficulty: 'easy',
      definition: 'A tall tower with big turning blades that the breeze spins.',
    },
    {
      term: 'bedroom',
      difficulty: 'easy',
      definition: 'The room in a home with your bed, where you sleep at night.',
    },
    {
      term: 'bathroom',
      difficulty: 'easy',
      definition: 'The room with a toilet, sink, and tub where you wash up.',
    },
    {
      term: 'kitchen',
      difficulty: 'easy',
      definition:
        'The room in a home with a stove and fridge where meals are cooked.',
    },
    {
      term: 'classroom',
      difficulty: 'easy',
      definition: 'A room at school with desks, a board, and a teacher.',
    },
    {
      term: 'living room',
      difficulty: 'easy',
      definition:
        'The cozy space in a home with a couch and TV where the family hangs out.',
    },
    {
      term: 'garage',
      difficulty: 'easy',
      definition:
        'A building or room where a car is parked, behind a big roll-up door.',
    },
    {
      term: 'fire station',
      difficulty: 'easy',
      definition:
        'A building with big garage doors where the crew that fights blazes waits with red trucks.',
      aliases: ['firehouse'],
    },
    {
      term: 'gas station',
      difficulty: 'easy',
      definition:
        'A stop along the road where drivers pump fuel into their cars.',
    },
    {
      term: 'tent',
      difficulty: 'easy',
      definition:
        'A fabric shelter held up by poles where campers sleep outdoors.',
    },
    {
      term: 'hut',
      difficulty: 'easy',
      definition:
        'A small, simple shelter with a straw roof and one tiny door.',
    },
    {
      term: 'farm',
      difficulty: 'easy',
      definition:
        'Land with a barn, crops, and animals like cows and chickens.',
    },
    {
      term: 'park',
      difficulty: 'easy',
      definition:
        'A grassy public space with trees, benches, and paths for strolling.',
    },
    {
      term: 'garden',
      difficulty: 'easy',
      definition:
        'A patch of soil where flowers and vegetables grow in tidy rows.',
    },
    {
      term: 'office',
      difficulty: 'easy',
      definition:
        'A workplace full of desks, computers, and people in meetings.',
    },
    {
      term: 'fountain',
      difficulty: 'easy',
      definition:
        'A stone basin in a town square that sprays water into the air.',
    },
    {
      term: 'gym',
      difficulty: 'easy',
      definition:
        'A room full of treadmills, weights, and people working up a sweat.',
      aliases: ['gymnasium'],
    },
    {
      term: 'police station',
      difficulty: 'easy',
      definition:
        'The building where officers work, with squad cars lined up out front.',
    },
    {
      term: 'chimney',
      difficulty: 'easy',
      definition:
        'A brick stack on a roof that lets smoke from the fireplace escape.',
    },
    {
      term: 'staircase',
      difficulty: 'easy',
      definition:
        'A set of steps climbing from one floor of a house to the next.',
      aliases: ['stairs'],
    },
    {
      term: 'shed',
      difficulty: 'easy',
      definition:
        'A small wooden backyard hut for storing tools and the lawn mower.',
      aliases: ['tool shed'],
    },
    {
      term: 'city',
      difficulty: 'easy',
      definition:
        'A busy place packed with tall buildings, traffic, and crowds of people.',
    },
    {
      term: 'apartment',
      difficulty: 'easy',
      definition:
        'A home that is one of many units stacked inside a big building.',
    },
    {
      term: 'roof',
      difficulty: 'easy',
      definition:
        'The slanted top of a house that keeps the rain off everyone inside.',
    },
    {
      term: 'fence',
      difficulty: 'easy',
      definition: 'A row of posts and boards that marks the edge of a yard.',
    },
    {
      term: 'circus',
      difficulty: 'easy',
      definition:
        'A big striped tent show with clowns, acrobats, and a ringmaster.',
    },
    {
      term: 'bus stop',
      difficulty: 'easy',
      definition:
        'A sign and a bench at the curb where riders wait for their ride.',
    },
    {
      term: 'dining room',
      difficulty: 'easy',
      definition:
        'The room with the big table where the family eats dinner together.',
    },
    {
      term: 'stage',
      difficulty: 'easy',
      definition: 'A raised platform where performers stand in the spotlight.',
    },
    {
      term: 'playroom',
      difficulty: 'easy',
      definition: 'A room filled with toys, blocks, and games just for kids.',
    },
    {
      term: 'porch',
      difficulty: 'easy',
      definition:
        'A covered spot outside the front door with a rocking chair or two.',
    },
    {
      term: 'ice rink',
      difficulty: 'easy',
      definition: 'A frozen oval where people glide around on skates.',
      aliases: ['skating rink'],
    },
    {
      term: 'lighthouse',
      difficulty: 'medium',
      definition:
        'A tall tower by the sea with a bright, spinning lamp that guides ships.',
    },
    {
      term: 'library',
      difficulty: 'medium',
      definition: 'A building full of books that you can borrow for free.',
    },
    {
      term: 'treehouse',
      difficulty: 'medium',
      definition:
        'A little hut built up among the branches, reached by a rope ladder.',
    },
    {
      term: 'post office',
      difficulty: 'medium',
      definition:
        'A building where you mail letters and packages and buy stamps.',
    },
    {
      term: 'grocery store',
      difficulty: 'medium',
      definition: 'A big shop with aisles and carts where you buy food.',
      aliases: ['supermarket'],
    },
    {
      term: 'bakery',
      difficulty: 'medium',
      definition: 'A shop where bread, cakes, and pastries are made and sold.',
    },
    {
      term: 'restaurant',
      difficulty: 'medium',
      definition:
        'A place where you sit at a table and order a meal from a menu.',
    },
    {
      term: 'barbershop',
      difficulty: 'medium',
      definition:
        'A shop with a red-and-white striped pole where people get haircuts.',
    },
    {
      term: 'airport',
      difficulty: 'medium',
      definition: 'A place with long runways where planes take off and land.',
    },
    {
      term: 'train station',
      difficulty: 'medium',
      definition:
        'A building with platforms where passengers wait to board railway cars.',
    },
    {
      term: 'movie theater',
      difficulty: 'medium',
      definition:
        'A dark room with a giant screen and rows of seats where films are shown.',
      aliases: ['cinema'],
    },
    {
      term: 'museum',
      difficulty: 'medium',
      definition:
        'A building where old, rare, or famous objects are displayed for visitors.',
    },
    {
      term: 'arcade',
      difficulty: 'medium',
      definition:
        'A noisy room full of coin-operated video games and prize machines.',
    },
    {
      term: 'log cabin',
      difficulty: 'medium',
      definition:
        'A small cozy house in the woods built from stacked tree trunks.',
    },
    {
      term: 'greenhouse',
      difficulty: 'medium',
      definition:
        'A glass building where plants are kept warm so they grow all year.',
    },
    {
      term: 'lemonade stand',
      difficulty: 'medium',
      definition:
        "A kid's table on the sidewalk selling cups of a sweet yellow drink.",
    },
    {
      term: 'wishing well',
      difficulty: 'medium',
      definition:
        'A round stone shaft with a tiny roof and bucket where people toss coins for luck.',
    },
    {
      term: 'closet',
      difficulty: 'medium',
      definition:
        'A small space with a door where you hang clothes and store shoes.',
    },
    {
      term: 'balcony',
      difficulty: 'medium',
      definition:
        'A small railed platform sticking out from an upper floor of a building.',
    },
    {
      term: 'cafeteria',
      difficulty: 'medium',
      definition:
        'A big school dining room where students line up with trays for lunch.',
    },
    {
      term: 'hotel',
      difficulty: 'medium',
      definition:
        'A building with many rooms where travelers pay to sleep for a night.',
    },
    {
      term: 'aquarium',
      difficulty: 'medium',
      definition:
        'A building with giant glass tanks where visitors watch fish and sharks.',
    },
    {
      term: 'ball pit',
      difficulty: 'medium',
      definition:
        'A play area filled with colorful plastic spheres that kids dive into.',
    },
    {
      term: 'stadium',
      difficulty: 'medium',
      definition:
        'A huge open arena with rows of seats around a field for big games.',
    },
    {
      term: 'clock tower',
      difficulty: 'medium',
      definition:
        'A tall building with a giant timepiece on its face that chimes the hour.',
    },
    {
      term: 'ice cream shop',
      difficulty: 'medium',
      definition: 'A store that scoops frozen treats into cones and cups.',
      aliases: ['ice cream parlor', 'ice cream store'],
    },
    {
      term: 'pet store',
      difficulty: 'medium',
      definition:
        'A shop that sells puppies, fish, birds, and supplies for animals.',
      aliases: ['pet shop'],
    },
    {
      term: 'backyard',
      difficulty: 'medium',
      definition:
        'The grassy space behind a home, often with a fence and a swing set.',
    },
    {
      term: 'bowling alley',
      difficulty: 'medium',
      definition:
        'A place with long shiny lanes where you roll heavy balls at pins.',
    },
    {
      term: 'toy store',
      difficulty: 'medium',
      definition: 'A shop stacked with dolls, games, and stuffed animals.',
      aliases: ['toy shop'],
    },
    {
      term: 'candy store',
      difficulty: 'medium',
      definition: 'A shop lined with jars of sweets, lollipops, and gummies.',
      aliases: ['candy shop', 'sweet shop'],
    },
    {
      term: 'bookstore',
      difficulty: 'medium',
      definition: 'A shop with shelves of new novels and comics for sale.',
      aliases: ['bookshop'],
    },
    {
      term: 'pizzeria',
      difficulty: 'medium',
      definition:
        'A restaurant with a hot brick oven where pies are tossed and sliced.',
      aliases: ['pizza place', 'pizza parlor', 'pizza shop'],
    },
    {
      term: 'hardware store',
      difficulty: 'medium',
      definition:
        'A shop with aisles of hammers, nails, paint cans, and garden hoses.',
    },
    {
      term: 'ticket booth',
      difficulty: 'medium',
      definition:
        'A tiny window stall where you buy admission before the show.',
      aliases: ['box office'],
    },
    {
      term: 'parking lot',
      difficulty: 'medium',
      definition:
        'A big paved area painted with lines where cars wait while people shop.',
    },
    {
      term: 'phone booth',
      difficulty: 'medium',
      definition:
        'A tall glass box on the sidewalk with a pay telephone inside.',
      aliases: ['telephone booth'],
    },
    {
      term: 'mansion',
      difficulty: 'medium',
      definition:
        'A huge fancy house with columns, a long driveway, and many rooms.',
    },
    {
      term: 'dungeon',
      difficulty: 'medium',
      definition:
        'A dark stone cellar under a castle with chains and barred cells.',
    },
    {
      term: 'water park',
      difficulty: 'medium',
      definition:
        'A splashy fun spot full of twisting slides, wave pools, and sprayers.',
    },
    {
      term: 'skate park',
      difficulty: 'medium',
      definition:
        'A concrete space with ramps and bowls for skateboard tricks.',
    },
    {
      term: 'dog park',
      difficulty: 'medium',
      definition:
        'A fenced field where pups run, sniff, and chase balls off leash.',
    },
    {
      term: 'harbor',
      difficulty: 'medium',
      definition:
        'A sheltered stretch of water where boats and ships tie up safely.',
      aliases: ['harbour', 'port'],
    },
    {
      term: 'lifeguard tower',
      difficulty: 'medium',
      definition:
        'A tall beach perch where a watcher keeps an eye on swimmers.',
      aliases: ['lifeguard stand', 'lifeguard chair'],
    },
    {
      term: 'food court',
      difficulty: 'medium',
      definition:
        'A mall hall ringed with fast food counters and shared tables.',
    },
    {
      term: 'locker room',
      difficulty: 'medium',
      definition:
        'The changing area by the gym with metal lockers and benches.',
    },
    {
      term: 'laboratory',
      difficulty: 'medium',
      definition:
        'A room of beakers, test tubes, and scientists in white coats.',
      aliases: ['lab', 'science lab'],
    },
    {
      term: 'pumpkin patch',
      difficulty: 'medium',
      definition:
        'A field of orange gourds on vines where families pick one for fall.',
    },
    {
      term: 'orchard',
      difficulty: 'medium',
      definition:
        'Rows of fruit trees where you pick apples straight off the branches.',
    },
    {
      term: 'moat',
      difficulty: 'medium',
      definition:
        'A water-filled ditch circling a castle to keep invaders out.',
    },
    {
      term: 'drawbridge',
      difficulty: 'medium',
      definition:
        'A wooden castle entrance that lowers on chains over the water.',
    },
    {
      term: 'coffee shop',
      difficulty: 'medium',
      definition: 'A cozy cafe where people sip lattes and type on laptops.',
      aliases: ['cafe', 'coffeehouse'],
    },
    {
      term: 'gift shop',
      difficulty: 'medium',
      definition:
        'A little store by the exit selling postcards, magnets, and tiny souvenirs.',
    },
    {
      term: 'clubhouse',
      difficulty: 'medium',
      definition: "A secret kids' hideout with a keep-out sign on the door.",
    },
    {
      term: 'snow fort',
      difficulty: 'medium',
      definition:
        'Walls of packed snow built for hiding during a winter battle.',
    },
    {
      term: 'kiddie pool',
      difficulty: 'medium',
      definition:
        'A small inflatable backyard tub filled with water for toddlers to splash in.',
      aliases: ['wading pool', 'paddling pool'],
    },
    {
      term: 'bleachers',
      difficulty: 'medium',
      definition:
        'Long rows of stepped benches where fans sit to watch a game.',
    },
    {
      term: 'spiral staircase',
      difficulty: 'medium',
      definition: 'Steps that corkscrew round and round up a narrow tower.',
    },
    {
      term: 'graveyard',
      difficulty: 'medium',
      definition:
        'A spooky field of tombstones, especially creepy on a foggy night.',
      aliases: ['cemetery'],
    },
    {
      term: 'petting zoo',
      difficulty: 'medium',
      definition:
        'A pen of friendly goats and lambs that kids can feed and pat.',
    },
    {
      term: 'cat cafe',
      difficulty: 'medium',
      definition:
        'A coffee spot where you sip drinks while kitties nap on every chair.',
    },
    {
      term: 'haunted house',
      difficulty: 'hard',
      definition: 'A spooky old home said to be full of ghosts.',
    },
    {
      term: 'laundromat',
      difficulty: 'hard',
      definition:
        'A shop full of coin-operated washers and dryers for cleaning clothes.',
    },
    {
      term: 'shopping mall',
      difficulty: 'hard',
      definition:
        'A huge indoor building packed with stores, escalators, and a food court.',
      aliases: ['mall'],
    },
    {
      term: 'amusement park',
      difficulty: 'hard',
      definition:
        'A place full of roller coasters, spinning rides, and carnival games.',
      aliases: ['theme park'],
    },
    {
      term: 'attic',
      difficulty: 'hard',
      definition:
        'The dusty space under the roof of a house, used for storing old stuff.',
    },
    {
      term: 'basement',
      difficulty: 'hard',
      definition:
        'The level of a house below the ground, often reached by stairs.',
    },
    {
      term: 'farmers market',
      difficulty: 'hard',
      definition:
        'Outdoor stalls where growers sell fresh fruit, vegetables, and honey.',
    },
    {
      term: 'pier',
      difficulty: 'hard',
      definition:
        'A long wooden walkway on posts that sticks out over the water.',
      aliases: ['dock'],
    },
    {
      term: 'ghost town',
      difficulty: 'hard',
      definition:
        'An abandoned old western village where nobody lives anymore.',
    },
    {
      term: 'neighborhood',
      difficulty: 'hard',
      definition:
        'A group of houses and streets where people live close to each other.',
    },
    {
      term: 'pillow fort',
      difficulty: 'hard',
      definition:
        'A hideout kids build indoors from couch cushions, blankets, and chairs.',
    },
    {
      term: 'water tower',
      difficulty: 'hard',
      definition:
        "A giant tank on tall legs that stores a town's drinking supply.",
    },
    {
      term: 'waiting room',
      difficulty: 'hard',
      definition:
        'A space with rows of chairs and old magazines where you sit until your name is called.',
    },
    {
      term: 'summer camp',
      difficulty: 'hard',
      definition:
        'A place where kids stay in cabins for weeks, canoeing and roasting marshmallows.',
    },
    {
      term: 'construction site',
      difficulty: 'hard',
      definition:
        'An area where workers in hard hats use cranes to put up a new building.',
    },
    {
      term: 'junkyard',
      difficulty: 'hard',
      definition:
        'A lot piled high with old cars, scrap metal, and broken stuff.',
      aliases: ['scrapyard'],
    },
    {
      term: 'hedge maze',
      difficulty: 'hard',
      definition:
        'A puzzle of tall green bushes with winding paths and dead ends.',
    },
    {
      term: 'escape room',
      difficulty: 'hard',
      definition:
        'A locked chamber full of puzzles and clues that a team must solve to get out.',
    },
    {
      term: 'animal shelter',
      difficulty: 'hard',
      definition:
        'A place that cares for stray pets until they find a new family.',
    },
    {
      term: 'drive-thru',
      difficulty: 'hard',
      definition:
        'A restaurant window where you order and get food without leaving your car.',
      aliases: ['drive-through'],
    },
    {
      term: "principal's office",
      difficulty: 'hard',
      definition:
        'The room where the head of a school works and where students get sent for trouble.',
    },
    {
      term: 'hall of mirrors',
      difficulty: 'hard',
      definition:
        'A carnival maze of wavy glass that makes you look tall, short, or squiggly.',
      aliases: ['house of mirrors', 'funhouse'],
    },
    {
      term: 'secret passage',
      difficulty: 'hard',
      definition:
        'A hidden tunnel behind a bookshelf that opens when you pull the right book.',
    },
    {
      term: 'trapdoor',
      difficulty: 'hard',
      definition:
        'A hidden hatch in the floor that drops open without warning.',
    },
    {
      term: 'fire escape',
      difficulty: 'hard',
      definition:
        'Metal stairs and landings zigzagging down the outside of a city building.',
    },
    {
      term: 'revolving door',
      difficulty: 'hard',
      definition:
        'A spinning glass entrance with four sections you push around in a circle.',
    },
    {
      term: 'lazy river',
      difficulty: 'hard',
      definition:
        'A slow, winding water park loop where you float along on an inner tube.',
    },
    {
      term: 'observatory',
      difficulty: 'hard',
      definition:
        'A domed building with a giant telescope poking out to study the stars.',
    },
    {
      term: 'garage sale',
      difficulty: 'hard',
      definition:
        'Old stuff spread on tables in a driveway with little price stickers.',
      aliases: ['yard sale'],
    },
    {
      term: 'lost and found',
      difficulty: 'hard',
      definition:
        'The school bin of forgotten jackets, lunch boxes, and single mittens.',
    },
    {
      term: "teachers' lounge",
      difficulty: 'hard',
      definition:
        'The staff-only room where grown-ups at school sip coffee and grade papers.',
      aliases: ['staff room'],
    },
    {
      term: 'ruins',
      difficulty: 'hard',
      definition:
        'Crumbling stone walls and broken columns left from an ancient city.',
    },
    {
      term: 'courtroom',
      difficulty: 'hard',
      definition: 'The room where a judge bangs a gavel and a jury listens.',
    },
    {
      term: 'city skyline',
      difficulty: 'hard',
      definition:
        'The jagged outline of skyscrapers against the sky at sunset.',
      aliases: ['skyline'],
    },
    {
      term: 'gold mine',
      difficulty: 'hard',
      definition:
        'A tunnel in a mountain where diggers with lanterns hunt for shiny nuggets.',
    },
    {
      term: 'ski lodge',
      difficulty: 'hard',
      definition:
        'A cozy mountain cabin where skiers warm up by the fire with cocoa.',
    },
    {
      term: 'sauna',
      difficulty: 'hard',
      definition: 'A hot wooden room where people sit in towels and sweat.',
    },
    {
      term: 'power plant',
      difficulty: 'hard',
      definition:
        'A huge building with smoking towers that makes electricity for a whole town.',
      aliases: ['power station'],
    },
    {
      term: 'control tower',
      difficulty: 'hard',
      definition:
        'The tall glass-topped airport building where staff guide planes in.',
    },
    {
      term: 'drive-in',
      difficulty: 'hard',
      definition:
        'An outdoor movie screen where people watch films from their parked cars.',
      aliases: ['drive-in theater'],
    },
    {
      term: 'cubicle',
      difficulty: 'hard',
      definition:
        'A tiny desk space boxed in by short fabric walls in a big office.',
    },
    {
      term: 'tiny house',
      difficulty: 'hard',
      definition:
        'A whole home squeezed into a space about the size of a shed.',
    },
    {
      term: 'airport security',
      difficulty: 'hard',
      definition:
        'The checkpoint where you take off your shoes and send bags through an X-ray.',
    },
    {
      term: "nurse's office",
      difficulty: 'hard',
      definition:
        'A small school room with a cot and ice packs for kids who feel sick.',
    },
    {
      term: 'zen garden',
      difficulty: 'hard',
      definition:
        'A calm patch of raked sand with a few smooth rocks set just so.',
    },
    {
      term: 'movie set',
      difficulty: 'hard',
      definition:
        'The fake street where a film is shot, with bright lights and rolling cameras.',
    },
    {
      term: 'art gallery',
      difficulty: 'hard',
      definition:
        'A quiet white room with framed paintings hanging on every wall.',
    },
    {
      term: 'boardwalk',
      difficulty: 'hard',
      definition:
        'A long wooden walkway along the beach lined with game booths and snacks.',
    },
    {
      term: 'bank vault',
      difficulty: 'hard',
      definition:
        'A huge steel safe behind a round door with a spinning wheel handle.',
      aliases: ['vault'],
    },
    {
      term: 'fish market',
      difficulty: 'hard',
      definition:
        'A smelly stall of fresh catch laid out on ice with a scale for weighing.',
    },
    {
      term: 'elevator',
      difficulty: 'easy',
      definition:
        'A box that carries people up and down between floors of a building.',
    },
    {
      term: 'escalator',
      difficulty: 'medium',
      definition: 'A moving staircase that carries people between floors.',
    },
  ],
}
