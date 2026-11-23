import type { WordPackData } from '../play/types'

/**
 * Curated `jobs` pack. Ids derive from `jobs/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const JOBS_PACK: WordPackData = {
  id: 'jobs',
  words: [
    // Easy
    {
      term: 'doctor',
      difficulty: 'easy',
      definition:
        'A person in a white coat with a stethoscope who helps sick people get better.',
    },
    {
      term: 'chef',
      difficulty: 'easy',
      definition:
        'A person in a tall white hat who cooks meals in a restaurant kitchen.',
      aliases: ['cook'],
    },
    {
      term: 'teacher',
      difficulty: 'easy',
      definition:
        'A person who stands at the chalkboard and helps students learn in a classroom.',
    },
    {
      term: 'farmer',
      difficulty: 'easy',
      definition:
        'A person in overalls who grows crops and raises animals in the countryside.',
    },
    {
      term: 'police officer',
      difficulty: 'easy',
      definition:
        'A person with a uniform and badge who enforces laws and keeps people safe.',
      aliases: ['cop', 'police', 'policeman', 'policewoman'],
    },
    {
      term: 'firefighter',
      difficulty: 'easy',
      definition:
        'A person in a helmet and heavy coat who sprays water from a hose to put out fires.',
      aliases: ['fireman'],
    },
    {
      term: 'astronaut',
      difficulty: 'easy',
      definition:
        'A person in a puffy suit and helmet who travels into space in a rocket.',
    },
    {
      term: 'cowboy',
      difficulty: 'easy',
      definition:
        'A ranch worker in a wide-brimmed hat and boots who rides horses and swings a lasso.',
      aliases: ['cowgirl'],
    },
    {
      term: 'dentist',
      difficulty: 'easy',
      definition: 'A person who checks and cleans teeth and fixes cavities.',
    },
    {
      term: 'pilot',
      difficulty: 'easy',
      definition: 'A person who flies an airplane from the cockpit.',
    },
    {
      term: 'nurse',
      difficulty: 'easy',
      definition:
        'A person in scrubs who cares for patients in a hospital alongside doctors.',
    },
    {
      term: 'scientist',
      difficulty: 'easy',
      definition:
        'A person in a lab coat and goggles who does experiments with bubbling test tubes.',
    },
    {
      term: 'artist',
      difficulty: 'easy',
      definition:
        'A person with a beret, a palette, and an easel who makes paintings.',
      aliases: ['painter'],
    },
    {
      term: 'fisherman',
      difficulty: 'easy',
      definition:
        'A person who catches fish with a rod or a net, often from a boat.',
    },
    {
      term: 'detective',
      difficulty: 'easy',
      definition:
        'A person with a magnifying glass who searches for clues to solve mysteries.',
    },
    {
      term: 'construction worker',
      difficulty: 'easy',
      definition:
        'A person in a hard hat and safety vest who builds roads and buildings.',
      aliases: ['builder'],
    },
    {
      term: 'mail carrier',
      difficulty: 'easy',
      definition:
        'A person who walks a route delivering letters and packages to every home.',
      aliases: ['mailman', 'postman', 'letter carrier'],
    },
    {
      term: 'bus driver',
      difficulty: 'easy',
      definition:
        'A person who steers a big bus full of passengers along a set route.',
    },
    {
      term: 'ninja',
      difficulty: 'easy',
      definition:
        'A stealthy figure dressed all in black with only the eyes showing, tiptoeing across rooftops at night.',
    },
    {
      term: 'spy',
      difficulty: 'easy',
      definition:
        'An undercover agent in dark glasses and a trench coat, peeking over a newspaper with eyeholes cut in it.',
      aliases: ['secret agent'],
    },
    {
      term: 'robber',
      difficulty: 'easy',
      definition:
        'A crook in a striped shirt and eye mask, sneaking away with a sack marked with a dollar sign.',
      aliases: ['thief', 'burglar'],
    },
    {
      term: 'caveman',
      difficulty: 'easy',
      definition:
        'A shaggy prehistoric person in animal-skin clothes, dragging a big wooden club outside a rocky den.',
      aliases: ['cavewoman'],
    },
    {
      term: 'cheerleader',
      difficulty: 'easy',
      definition:
        'A peppy performer waving pom-poms and doing high kicks on the sidelines of a game.',
    },
    {
      term: 'truck driver',
      difficulty: 'easy',
      definition:
        'A worker in a cap steering a huge eighteen-wheeler full of cargo down the highway.',
      aliases: ['trucker'],
    },
    {
      term: 'race car driver',
      difficulty: 'easy',
      definition:
        'A speedster in a helmet and fire suit zooming around a track in a car with a big number on the side.',
      aliases: ['racer'],
    },
    {
      term: 'ice cream man',
      difficulty: 'easy',
      definition:
        'The driver of a jingling truck who sells cones and frozen treats through a side window.',
    },
    {
      term: 'sea captain',
      difficulty: 'easy',
      definition:
        "A bearded sailor in a peaked hat and peacoat, steering a ship's big wooden wheel.",
      aliases: ['ship captain', 'captain'],
    },
    {
      term: 'prisoner',
      difficulty: 'easy',
      definition:
        'A person in a striped jumpsuit with a ball and chain locked around one ankle.',
      aliases: ['convict', 'inmate'],
    },
    {
      term: 'viking',
      difficulty: 'easy',
      definition:
        'A bearded Norse seafarer in a horned helmet, sailing a longboat with a dragon head on the front.',
    },
    {
      term: 'sheriff',
      difficulty: 'easy',
      definition:
        'A lawman in a cowboy hat with a shiny star-shaped badge pinned to the vest.',
    },
    {
      term: 'surgeon',
      difficulty: 'easy',
      definition:
        'A doctor in a mask, cap, and gloves operating on a patient under bright lights.',
    },
    {
      term: 'coach',
      difficulty: 'easy',
      definition:
        'A person in a cap with a whistle and a clipboard, shouting plays from the sidelines.',
    },
    {
      term: 'explorer',
      difficulty: 'easy',
      definition:
        'An adventurer in a pith helmet with binoculars and a map, trekking into the unknown.',
    },
    {
      term: 'mascot',
      difficulty: 'easy',
      definition:
        'A person in a giant fuzzy animal costume, cheering and dancing for the home team.',
    },
    {
      term: 'inventor',
      difficulty: 'easy',
      definition:
        'A tinkerer with wild hair and goggles, building a strange gadget as a light bulb glows overhead.',
    },
    {
      term: 'principal',
      difficulty: 'easy',
      definition:
        'The head of a school, who sits in an office and calls students in when they misbehave.',
    },
    {
      term: 'lunch lady',
      difficulty: 'easy',
      definition:
        'A cafeteria worker in a hairnet scooping mystery mush onto trays with a big ladle.',
    },
    {
      term: 'hairdresser',
      difficulty: 'easy',
      definition:
        'A stylist with scissors, a comb, and a blow-dryer, giving someone a new look in a salon chair.',
      aliases: ['hair stylist'],
    },

    // Medium
    {
      term: 'lifeguard',
      difficulty: 'medium',
      definition:
        'A person on a tall chair at the beach or pool who watches swimmers and rescues them.',
    },
    {
      term: 'mechanic',
      difficulty: 'medium',
      definition:
        'A person with a wrench and greasy hands who repairs cars in a garage.',
    },
    {
      term: 'plumber',
      difficulty: 'medium',
      definition: 'A person who fixes leaky pipes, sinks, and clogged toilets.',
    },
    {
      term: 'carpenter',
      difficulty: 'medium',
      definition:
        'A person who builds things out of wood using a hammer, a saw, and nails.',
    },
    {
      term: 'judge',
      difficulty: 'medium',
      definition:
        'A person in a black robe who bangs a gavel and makes decisions in a courtroom.',
    },
    {
      term: 'sailor',
      difficulty: 'medium',
      definition: 'A person in a white cap who works on a ship out at sea.',
    },
    {
      term: 'referee',
      difficulty: 'medium',
      definition:
        'A person in a striped shirt who blows a whistle and enforces the rules of a game.',
      aliases: ['ref'],
    },
    {
      term: 'lumberjack',
      difficulty: 'medium',
      definition:
        'A bearded worker in a plaid shirt who chops down trees with an axe.',
    },
    {
      term: 'gardener',
      difficulty: 'medium',
      definition:
        'A person who plants flowers, pulls weeds, and waters plants in a yard.',
    },
    {
      term: 'cashier',
      difficulty: 'medium',
      definition:
        'A person at a register who scans items and takes payment at a store.',
    },
    {
      term: 'waiter',
      difficulty: 'medium',
      definition:
        'A person who takes your order and carries plates of food to your table at a restaurant.',
      aliases: ['waitress', 'server'],
    },
    {
      term: 'janitor',
      difficulty: 'medium',
      definition:
        'A person who mops floors, empties trash, and keeps a school or building clean.',
      aliases: ['custodian'],
    },
    {
      term: 'miner',
      difficulty: 'medium',
      definition:
        'A worker with a helmet light and a pickaxe who digs for coal or gold underground.',
    },
    {
      term: 'veterinarian',
      difficulty: 'medium',
      definition: 'An animal doctor who treats sick pets like dogs and cats.',
      aliases: ['vet'],
    },
    {
      term: 'barber',
      difficulty: 'medium',
      definition:
        'A person who cuts hair and trims beards in a shop with a striped pole out front.',
    },
    {
      term: 'photographer',
      difficulty: 'medium',
      definition: 'A person who takes pictures with a camera for a living.',
    },
    {
      term: 'garbage collector',
      difficulty: 'medium',
      definition:
        'A worker who rides on a big truck and empties trash cans along the street.',
      aliases: ['garbage man', 'trash collector'],
    },
    {
      term: 'zookeeper',
      difficulty: 'medium',
      definition: 'A person who feeds and cares for the animals at a zoo.',
    },
    {
      term: 'librarian',
      difficulty: 'medium',
      definition:
        'A person who helps you find books and asks everyone to be quiet.',
    },
    {
      term: 'tourist',
      difficulty: 'medium',
      definition:
        'A traveler with a camera, a map, and sunglasses visiting famous sights on vacation.',
    },
    {
      term: 'baker',
      difficulty: 'medium',
      definition:
        'A person who makes bread, cakes, and pastries in an oven early every morning.',
    },
    {
      term: 'shepherd',
      difficulty: 'medium',
      definition:
        'A person with a hooked staff who watches over a flock of sheep.',
    },
    {
      term: 'barista',
      difficulty: 'medium',
      definition:
        'A person at a coffee shop who makes lattes and draws foam designs on top.',
    },
    {
      term: 'security guard',
      difficulty: 'medium',
      definition:
        'A person in a uniform who watches over a building to keep it safe from thieves.',
    },
    {
      term: 'beekeeper',
      difficulty: 'medium',
      definition:
        'A person in a protective suit and veil who tends hives and collects honey.',
    },
    {
      term: 'electrician',
      difficulty: 'medium',
      definition: 'A person who installs and fixes wires, outlets, and lights.',
    },
    {
      term: 'dog walker',
      difficulty: 'medium',
      definition:
        "A person paid to take other people's dogs out, often holding several leashes at once.",
    },
    {
      term: 'reporter',
      difficulty: 'medium',
      definition:
        'A person with a microphone who tells the news from the scene of a story.',
      aliases: ['journalist', 'news reporter'],
    },
    {
      term: 'astronomer',
      difficulty: 'medium',
      definition:
        'A scientist who studies stars and planets through a big telescope.',
    },
    {
      term: 'tour guide',
      difficulty: 'medium',
      definition:
        'A person who leads groups of visitors around a famous place and tells them about it.',
    },
    {
      term: 'eye doctor',
      difficulty: 'medium',
      definition:
        'A doctor who tests your vision with a letter chart and prescribes glasses.',
      aliases: ['optometrist'],
    },
    {
      term: 'paramedic',
      difficulty: 'medium',
      definition:
        'An emergency worker who jumps out of an ambulance with a kit to help an injured person.',
      aliases: ['EMT'],
    },
    {
      term: 'umpire',
      difficulty: 'medium',
      definition:
        'An official crouched behind home plate in a face mask, shouting strike and pointing.',
      aliases: ['ump'],
    },
    {
      term: 'delivery driver',
      difficulty: 'medium',
      definition:
        'A worker in a uniform hopping out of a van to drop a cardboard box on a doorstep.',
      aliases: ['delivery man', 'delivery person'],
    },
    {
      term: 'milkman',
      difficulty: 'medium',
      definition:
        'An old-fashioned delivery worker leaving glass bottles of milk on front steps at dawn.',
    },
    {
      term: 'paperboy',
      difficulty: 'medium',
      definition:
        'A kid on a bike tossing rolled-up newspapers onto front porches along the street.',
      aliases: ['papergirl'],
    },
    {
      term: 'hot dog vendor',
      difficulty: 'medium',
      definition:
        'A seller at a street cart with a big umbrella, handing out franks with a squirt of mustard.',
    },
    {
      term: 'ringmaster',
      difficulty: 'medium',
      definition:
        'The showman in a red coat and top hat who announces every act under the big top.',
    },
    {
      term: 'lion tamer',
      difficulty: 'medium',
      definition:
        'A brave circus performer holding up a chair while a big cat leaps through a hoop.',
    },
    {
      term: 'royal guard',
      difficulty: 'medium',
      definition:
        'A palace sentry in a tall furry black hat who stands perfectly still and never smiles.',
    },
    {
      term: 'court jester',
      difficulty: 'medium',
      definition:
        'A medieval joker in a floppy three-pointed hat with bells, juggling to amuse the king.',
      aliases: ['jester'],
    },
    {
      term: 'pharaoh',
      difficulty: 'medium',
      definition:
        'An ancient Egyptian ruler in a striped headdress, standing proudly beside a pyramid.',
    },
    {
      term: 'bodyguard',
      difficulty: 'medium',
      definition:
        'A big person in a dark suit, sunglasses, and an earpiece, shielding a celebrity from fans.',
    },
    {
      term: 'butcher',
      difficulty: 'medium',
      definition:
        'A shopkeeper in a white apron chopping steaks with a cleaver behind a glass meat counter.',
    },
    {
      term: 'gym teacher',
      difficulty: 'medium',
      definition:
        'A teacher in a tracksuit with a whistle who makes the class run laps and climb the rope.',
    },
    {
      term: 'professor',
      difficulty: 'medium',
      definition:
        'A college teacher in glasses and a tweed jacket, lecturing in front of a chalkboard full of formulas.',
    },
    {
      term: 'handyman',
      difficulty: 'medium',
      definition:
        'A fix-it person with a tool belt who patches walls, unclogs sinks, and oils squeaky doors.',
    },
    {
      term: 'banker',
      difficulty: 'medium',
      definition:
        'A person in a suit counting stacks of money behind a counter, next to a big round vault.',
    },
    {
      term: 'treasure hunter',
      difficulty: 'medium',
      definition:
        'An adventurer with a shovel, a metal detector, and a map marked with a big red X.',
    },
    {
      term: 'dog catcher',
      difficulty: 'medium',
      definition:
        'A worker chasing a runaway pooch down the street with a big net on a pole.',
    },
    {
      term: 'grill master',
      difficulty: 'medium',
      definition:
        'A backyard cook in an apron flipping burgers on a smoking barbecue with giant tongs.',
    },
    {
      term: 'movie director',
      difficulty: 'medium',
      definition:
        'A boss in a tall folding chair with a megaphone who shouts action at the actors.',
      aliases: ['film director', 'director'],
    },
    {
      term: 'movie star',
      difficulty: 'medium',
      definition:
        'A famous actor in sunglasses signing autographs on a red carpet as cameras flash.',
      aliases: ['film star'],
    },
    {
      term: 'deep sea diver',
      difficulty: 'medium',
      definition:
        'A diver in a heavy brass helmet with a round window, walking slowly across the ocean floor.',
    },
    {
      term: 'mad scientist',
      difficulty: 'medium',
      definition:
        'A wild-haired genius cackling over bubbling potions and sparking machines in a spooky lab.',
    },
    {
      term: 'shopkeeper',
      difficulty: 'medium',
      definition:
        'A person behind a counter with a cash register who runs a small corner store.',
      aliases: ['store owner', 'shop owner'],
    },
    {
      term: 'toy maker',
      difficulty: 'medium',
      definition:
        'A craftsperson at a workbench carving wooden trains and stitching up teddy bears.',
    },
    {
      term: 'jockey',
      difficulty: 'medium',
      definition:
        'A tiny rider in bright silks and a helmet, crouching low on a galloping racehorse.',
    },
    {
      term: 'bellhop',
      difficulty: 'medium',
      definition:
        'A hotel worker in a little round cap pushing a luggage cart piled high with suitcases.',
      aliases: ['bellboy'],
    },

    // Hard
    {
      term: 'crossing guard',
      difficulty: 'hard',
      definition:
        'A person in a bright vest who holds up a stop sign so kids can get across the street safely.',
    },
    {
      term: 'park ranger',
      difficulty: 'hard',
      definition:
        'A person in a wide-brimmed hat who looks after forests, trails, and wildlife for visitors.',
      aliases: ['ranger', 'forest ranger'],
    },
    {
      term: 'window washer',
      difficulty: 'hard',
      definition:
        'A worker dangling on a platform high up a skyscraper, scrubbing the glass with a squeegee.',
      aliases: ['window cleaner'],
    },
    {
      term: 'blacksmith',
      difficulty: 'hard',
      definition:
        'A worker who hammers red-hot metal on an anvil to make horseshoes and tools.',
    },
    {
      term: 'tailor',
      difficulty: 'hard',
      definition:
        'A person who measures, cuts, and sews clothes so they fit just right.',
    },
    {
      term: 'florist',
      difficulty: 'hard',
      definition:
        'A person who arranges flowers into bouquets and sells them in a shop.',
    },
    {
      term: 'babysitter',
      difficulty: 'hard',
      definition:
        "A person who watches someone else's kids for a few hours while the parents are out.",
    },
    {
      term: 'programmer',
      difficulty: 'hard',
      definition:
        'A person who writes computer code to build apps, websites, and games.',
      aliases: ['coder'],
    },
    {
      term: 'weather forecaster',
      difficulty: 'hard',
      definition:
        'A person on TV who points at a map of clouds and suns to tell what tomorrow will bring.',
      aliases: ['weatherman', 'meteorologist'],
    },
    {
      term: 'flight attendant',
      difficulty: 'hard',
      definition:
        'A person in uniform who serves snacks and keeps passengers safe on an airplane.',
    },
    {
      term: 'escape artist',
      difficulty: 'hard',
      definition:
        'A performer who wriggles free from chains, locks, or a straitjacket.',
    },
    {
      term: 'archaeologist',
      difficulty: 'hard',
      definition:
        'A scientist who carefully digs up and brushes off ancient bones and buried ruins.',
      aliases: ['archeologist'],
    },
    {
      term: 'pharmacist',
      difficulty: 'hard',
      definition:
        'A person behind a counter who fills prescriptions and counts out pills for patients.',
    },
    {
      term: 'locksmith',
      difficulty: 'hard',
      definition: 'A person who opens locked doors and makes new keys.',
    },
    {
      term: 'welder',
      difficulty: 'hard',
      definition:
        'A worker in a dark mask who joins metal together with a hot, sparking torch.',
    },
    {
      term: 'architect',
      difficulty: 'hard',
      definition: 'A person who designs buildings and draws their blueprints.',
    },
    {
      term: 'author',
      difficulty: 'hard',
      definition: 'A person who writes books for others to read.',
      aliases: ['writer'],
    },
    {
      term: 'butler',
      difficulty: 'hard',
      definition:
        'A servant in a fancy suit who answers the door and serves guests in a mansion.',
    },
    {
      term: 'food critic',
      difficulty: 'hard',
      definition:
        'A person who tastes dishes at restaurants and writes reviews about them.',
    },
    {
      term: 'personal trainer',
      difficulty: 'hard',
      definition:
        'A fitness coach who cheers people through tough workouts at the gym.',
    },
    {
      term: 'train conductor',
      difficulty: 'hard',
      definition:
        'A railroad worker in a cap who punches tickets and shouts all aboard.',
    },
    {
      term: 'lawyer',
      difficulty: 'hard',
      definition:
        'A person in a suit who argues a case in court to defend a client.',
      aliases: ['attorney'],
    },
    {
      term: 'dog groomer',
      difficulty: 'hard',
      definition:
        'A person who bathes, brushes, and trims the fur of pet dogs.',
      aliases: ['pet groomer'],
    },
    {
      term: 'chimney sweep',
      difficulty: 'hard',
      definition:
        'A worker covered in soot who cleans out chimneys with a long brush.',
    },
    {
      term: 'stunt double',
      difficulty: 'hard',
      definition:
        'A brave stand-in who leaps off buildings and crashes cars so the famous actor stays safe.',
      aliases: ['stuntman', 'stuntwoman'],
    },
    {
      term: 'game show host',
      difficulty: 'hard',
      definition:
        'A grinning presenter with a long skinny microphone who hands out prizes to contestants.',
    },
    {
      term: 'auctioneer',
      difficulty: 'hard',
      definition:
        'A fast talker at a podium who bangs a gavel and shouts sold to the highest bidder.',
    },
    {
      term: 'air traffic controller',
      difficulty: 'hard',
      definition:
        'A worker high in an airport tower with a headset, watching radar and telling planes when to land.',
    },
    {
      term: 'storm chaser',
      difficulty: 'hard',
      definition:
        'A daredevil driving a truck straight toward a tornado to film it up close.',
    },
    {
      term: 'marine biologist',
      difficulty: 'hard',
      definition:
        'A scientist in a wetsuit studying dolphins, sea turtles, and coral underwater with a clipboard.',
    },
    {
      term: 'town crier',
      difficulty: 'hard',
      definition:
        'A man in old-fashioned clothes ringing a hand bell and shouting the news to the village.',
    },
    {
      term: 'door-to-door salesman',
      difficulty: 'hard',
      definition:
        'A seller with a briefcase who rings every doorbell on the street to show off a vacuum.',
      aliases: ['salesman', 'salesperson'],
    },
    {
      term: 'intern',
      difficulty: 'hard',
      definition:
        'A newbie at an office balancing a wobbly tower of coffee cups for everyone else.',
    },
    {
      term: 'influencer',
      difficulty: 'hard',
      definition:
        'A person filming themselves with a phone and a ring light, showing off products to followers.',
    },
    {
      term: 'paparazzi',
      difficulty: 'hard',
      definition:
        'A swarm of photographers chasing a celebrity down the street with flashing cameras.',
    },
    {
      term: 'substitute teacher',
      difficulty: 'hard',
      definition:
        'A stand-in for the regular teacher who mispronounces every name on the attendance list.',
    },
    {
      term: 'hall monitor',
      difficulty: 'hard',
      definition:
        'A student with a sash and a whistle who patrols school corridors checking for passes.',
    },
    {
      term: 'pool cleaner',
      difficulty: 'hard',
      definition:
        'A worker skimming leaves and bugs out of a swimming pool with a net on a long pole.',
    },
    {
      term: 'exterminator',
      difficulty: 'hard',
      definition:
        'A worker in a mask with a spray tank, chasing bugs and mice out of a house.',
      aliases: ['pest control'],
    },
    {
      term: 'piano mover',
      difficulty: 'hard',
      definition:
        'One of a pair of sweaty workers hauling a grand piano up a narrow flight of stairs.',
    },
    {
      term: 'lighthouse keeper',
      difficulty: 'hard',
      definition:
        'A person living in a tall striped tower by the sea, keeping the big lamp lit for passing ships.',
    },
    {
      term: 'ice sculptor',
      difficulty: 'hard',
      definition:
        'An artist carving a swan out of a giant block of ice with a buzzing chainsaw.',
    },
    {
      term: 'gondolier',
      difficulty: 'hard',
      definition:
        'A boatman in a striped shirt and straw hat, pushing a long narrow boat along a canal with a pole.',
    },
    {
      term: 'sheep shearer',
      difficulty: 'hard',
      definition:
        'A farmhand buzzing the fluffy wool off a sheep, leaving it looking embarrassingly bald.',
    },
    {
      term: 'baggage handler',
      difficulty: 'hard',
      definition:
        'An airport worker tossing suitcases onto a conveyor belt beside the plane.',
      aliases: ['luggage handler'],
    },
    {
      term: 'chauffeur',
      difficulty: 'hard',
      definition:
        'A driver in a cap and gloves who opens the door of a long fancy car for a rich passenger.',
      aliases: ['limo driver'],
    },
    {
      term: 'hypnotist',
      difficulty: 'hard',
      definition:
        'A performer swinging a pocket watch and saying you are getting very, very sleepy.',
    },
    {
      term: 'sign spinner',
      difficulty: 'hard',
      definition:
        'A street-corner worker twirling and flipping a giant arrow sign to point drivers toward a sale.',
    },
    {
      term: 'toy tester',
      difficulty: 'hard',
      definition:
        'A lucky worker paid to play with brand-new games and gadgets to make sure they are fun.',
    },
    {
      term: 'water slide tester',
      difficulty: 'hard',
      definition:
        'A lucky worker paid to zoom down twisty tubes at water parks and rate the splash.',
    },
    {
      term: 'fortune cookie writer',
      difficulty: 'hard',
      definition:
        'A person dreaming up the tiny wise messages tucked inside crunchy folded cookies.',
    },
    {
      term: 'dolphin trainer',
      difficulty: 'hard',
      definition:
        'A person in a wetsuit at the edge of a big pool, blowing a whistle as a sea mammal leaps through a hoop.',
    },
    {
      term: 'driving instructor',
      difficulty: 'hard',
      definition:
        'A nervous teacher gripping the dashboard while a student behind the wheel takes a first lesson.',
    },
  ],
}
