import type { WordPackData } from '../play/types'

/**
 * Curated `vehicles` pack. Ids derive from `vehicles/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const VEHICLES_PACK: WordPackData = {
  id: 'vehicles',
  words: [
    // Easy
    {
      term: 'car',
      difficulty: 'easy',
      definition: 'A road vehicle with four wheels and an engine.',
    },
    {
      term: 'bicycle',
      difficulty: 'easy',
      definition: 'A two-wheeled ride you pedal.',
      aliases: ['bike'],
    },
    {
      term: 'bus',
      difficulty: 'easy',
      definition:
        'A long vehicle that carries lots of passengers along a set route.',
    },
    {
      term: 'train',
      difficulty: 'easy',
      definition: 'A line of linked cars that rolls along a railroad track.',
    },
    {
      term: 'airplane',
      difficulty: 'easy',
      definition:
        'A winged flying machine with jet engines that carries passengers.',
      aliases: ['plane'],
    },
    {
      term: 'helicopter',
      difficulty: 'easy',
      definition: 'An aircraft with spinning blades on top.',
    },
    {
      term: 'sailboat',
      difficulty: 'easy',
      definition:
        'A small vessel moved by wind filling a tall triangle of cloth.',
    },
    {
      term: 'submarine',
      difficulty: 'easy',
      definition: 'A ship that travels underwater.',
    },
    {
      term: 'motorcycle',
      difficulty: 'easy',
      definition: 'A two-wheeled road vehicle with an engine and handlebars.',
      aliases: ['motorbike'],
    },
    {
      term: 'scooter',
      difficulty: 'easy',
      definition:
        'A narrow board with handlebars and small wheels that you push with one foot.',
    },
    {
      term: 'tractor',
      difficulty: 'easy',
      definition:
        'A sturdy farm vehicle with huge back wheels for pulling plows.',
    },
    {
      term: 'taxi',
      difficulty: 'easy',
      definition: 'A car, often yellow, that you pay to drive you somewhere.',
      aliases: ['taxicab', 'cab'],
    },
    {
      term: 'police car',
      difficulty: 'easy',
      definition:
        'A patrol vehicle with flashing red and blue lights on its roof.',
      aliases: ['cop car', 'squad car'],
    },
    {
      term: 'ambulance',
      difficulty: 'easy',
      definition:
        'An emergency vehicle that rushes sick or hurt people to the hospital.',
    },
    {
      term: 'fire truck',
      difficulty: 'easy',
      definition: 'A big red emergency vehicle with ladders and hoses.',
      aliases: ['fire engine'],
    },
    {
      term: 'tricycle',
      difficulty: 'easy',
      definition: 'A three-wheeled ride with pedals, made for small kids.',
      aliases: ['trike'],
    },
    {
      term: 'sled',
      difficulty: 'easy',
      definition:
        'A flat board or seat with runners for sliding down snowy hills.',
    },
    {
      term: 'wagon',
      difficulty: 'easy',
      definition:
        'A small four-wheeled cart with a long handle that kids pull.',
    },
    {
      term: 'raft',
      difficulty: 'easy',
      definition:
        'A flat floating platform, often logs tied together, used to cross water.',
    },
    {
      term: 'anchor',
      difficulty: 'easy',
      definition:
        'A heavy hooked weight dropped on a chain to keep a ship in place.',
    },
    {
      term: 'suitcase',
      difficulty: 'easy',
      definition:
        'A box-shaped travel bag with a handle, often on wheels, for packing clothes.',
      aliases: ['luggage'],
    },
    {
      term: 'traffic light',
      difficulty: 'easy',
      definition:
        'A post with red, yellow, and green signals that tell cars when to go.',
      aliases: ['stoplight', 'traffic signal'],
    },
    {
      term: 'stop sign',
      difficulty: 'easy',
      definition: 'A red eight-sided road marker telling drivers to halt.',
    },
    {
      term: 'traffic cone',
      difficulty: 'easy',
      definition:
        'An orange pointed plastic marker set on roads to guide cars around work.',
    },
    {
      term: 'bridge',
      difficulty: 'easy',
      definition:
        'A structure that carries a road or path over a river or gap.',
    },
    {
      term: 'map',
      difficulty: 'easy',
      definition:
        'A flat drawing of an area showing roads, places, and directions.',
    },
    {
      term: 'tire',
      difficulty: 'easy',
      definition: "The thick rubber ring around a car's wheel.",
    },
    {
      term: 'race car',
      difficulty: 'easy',
      definition:
        'A low, speedy vehicle with a number on its side, built to win on a track.',
    },
    {
      term: 'parachute',
      difficulty: 'easy',
      definition:
        'A big fabric canopy on strings that lets a skydiver float down safely.',
    },
    {
      term: 'tow truck',
      difficulty: 'easy',
      definition:
        'A truck with a hook and chain on the back that drags broken-down cars away.',
    },
    {
      term: 'garbage truck',
      difficulty: 'easy',
      definition:
        'A big smelly truck with a lifting arm that empties trash bins along the street.',
    },
    {
      term: 'pickup truck',
      difficulty: 'easy',
      definition:
        'A truck with a small cab up front and an open bed in back for hauling stuff.',
    },
    {
      term: 'minivan',
      difficulty: 'easy',
      definition:
        'A boxy family car with sliding side doors and three rows of seats.',
    },
    {
      term: 'speedboat',
      difficulty: 'easy',
      definition:
        'A small zippy motorboat that bounces over the waves, leaving a white trail of foam.',
    },
    {
      term: 'rowboat',
      difficulty: 'easy',
      definition:
        'A little wooden boat you move by pulling two long paddles through the water.',
    },
    {
      term: 'oar',
      difficulty: 'easy',
      definition:
        'A long wooden pole with a flat blade that you pull through the water to row.',
    },
    {
      term: 'propeller',
      difficulty: 'easy',
      definition:
        'A set of twisted spinning blades that pushes a plane or boat forward.',
    },
    {
      term: 'stroller',
      difficulty: 'easy',
      definition:
        'A little seat on wheels that a grown-up pushes a baby around in.',
      aliases: ['pram', 'pushchair'],
    },
    {
      term: 'paper airplane',
      difficulty: 'easy',
      definition:
        'A folded sheet of notebook paper with pointy wings, tossed across the classroom.',
      aliases: ['paper plane'],
    },
    {
      term: 'life ring',
      difficulty: 'easy',
      definition:
        'A round orange-and-white float thrown to someone splashing in the water.',
      aliases: ['life buoy', 'life preserver'],
    },
    {
      term: 'headlight',
      difficulty: 'easy',
      definition:
        'One of the two bright lamps on the front of a car that light up the road at night.',
    },
    {
      term: 'bike bell',
      difficulty: 'easy',
      definition:
        'A shiny little dome on the handlebars that goes ring-ring to warn walkers.',
      aliases: ['bicycle bell'],
    },
    {
      term: 'postcard',
      difficulty: 'easy',
      definition:
        'A picture card of a sunny beach with a stamp, mailed home from a trip.',
    },
    {
      term: 'streetlight',
      difficulty: 'easy',
      definition:
        'A tall lamp on a pole that glows over the sidewalk when it gets dark.',
      aliases: ['lamp post', 'streetlamp'],
    },
    {
      term: 'train tracks',
      difficulty: 'easy',
      definition:
        'Two long steel rails laid across wooden planks that stretch for miles.',
      aliases: ['railroad tracks'],
    },
    {
      term: 'cargo ship',
      difficulty: 'easy',
      definition:
        'A giant flat boat stacked high with colorful metal boxes crossing the ocean.',
      aliases: ['container ship'],
    },
    {
      term: 'car horn',
      difficulty: 'easy',
      definition:
        'The button in the middle of the steering wheel that blasts a loud honk.',
    },
    {
      term: 'double-decker bus',
      difficulty: 'easy',
      definition:
        'A tall bus with two floors of seats, one stacked right on top of the other.',
    },
    {
      term: 'ice cream truck',
      difficulty: 'easy',
      definition:
        'A jingling van with a giant cone on its roof that sells frozen treats to kids.',
      aliases: ['ice cream van'],
    },
    {
      term: 'training wheels',
      difficulty: 'easy',
      definition:
        "Two small extra wheels bolted beside the back wheel of a kid's first bike.",
    },
    {
      term: 'sleigh',
      difficulty: 'easy',
      definition:
        'A fancy curly-fronted sled pulled over the snow by reindeer or horses.',
    },
    {
      term: 'excavator',
      difficulty: 'easy',
      definition:
        'A big digging machine with a long bendy arm and a toothy scoop.',
      aliases: ['digger'],
    },
    {
      term: "ship's wheel",
      difficulty: 'easy',
      definition:
        'A round wooden wheel with handle spokes all around, turned to steer a sailing vessel.',
      aliases: ['helm'],
    },
    {
      term: 'highway',
      difficulty: 'easy',
      definition:
        'A wide road with several lanes where cars zoom between cities.',
      aliases: ['freeway', 'motorway'],
    },
    {
      term: 'signpost',
      difficulty: 'easy',
      definition:
        'A wooden pole with arrow-shaped boards pointing travelers different ways.',
    },

    // Medium
    {
      term: 'hot air balloon',
      difficulty: 'medium',
      definition:
        "A giant fabric envelope lifted by a burner's heat, carrying people in a basket.",
    },
    {
      term: 'canoe',
      difficulty: 'medium',
      definition: 'A narrow, open boat you paddle with a single-bladed oar.',
    },
    {
      term: 'cruise ship',
      difficulty: 'medium',
      definition:
        'A huge passenger vessel like a floating hotel for vacations at sea.',
    },
    {
      term: 'tugboat',
      difficulty: 'medium',
      definition:
        'A small, powerful vessel that pushes or pulls big ships into harbor.',
    },
    {
      term: 'pirate ship',
      difficulty: 'medium',
      definition: 'A wooden sailing vessel flying a skull-and-crossbones flag.',
    },
    {
      term: 'houseboat',
      difficulty: 'medium',
      definition:
        'A floating home with walls and a roof, tied up on a lake or river.',
    },
    {
      term: 'limousine',
      difficulty: 'medium',
      definition:
        'A very long, fancy car with a hired driver for special occasions.',
      aliases: ['limo'],
    },
    {
      term: 'dump truck',
      difficulty: 'medium',
      definition:
        'A big construction vehicle whose back tilts up to pour out dirt or rocks.',
    },
    {
      term: 'monster truck',
      difficulty: 'medium',
      definition:
        'A pickup on gigantic wheels that rolls over cars at stunt shows.',
    },
    {
      term: 'cement mixer',
      difficulty: 'medium',
      definition: 'A truck with a big spinning drum that churns wet concrete.',
      aliases: ['cement truck', 'concrete mixer'],
    },
    {
      term: 'bulldozer',
      difficulty: 'medium',
      definition: 'A heavy machine with a wide front blade for pushing dirt.',
    },
    {
      term: 'forklift',
      difficulty: 'medium',
      definition:
        'A small vehicle with two flat prongs in front for lifting heavy crates.',
    },
    {
      term: 'snowplow',
      difficulty: 'medium',
      definition:
        'A vehicle with a big angled front blade that clears winter roads.',
    },
    {
      term: 'unicycle',
      difficulty: 'medium',
      definition:
        'A one-wheeled ride with pedals, often used by circus performers.',
    },
    {
      term: 'golf cart',
      difficulty: 'medium',
      definition:
        'A small open buggy with a roof for riding between holes on a course.',
    },
    {
      term: 'go-kart',
      difficulty: 'medium',
      definition:
        'A tiny open racing buggy that sits just inches off the ground.',
      aliases: ['go-cart'],
    },
    {
      term: 'camper',
      difficulty: 'medium',
      definition:
        'A vehicle with beds and a little kitchen for living in while traveling.',
      aliases: ['rv', 'motor home'],
    },
    {
      term: 'shopping cart',
      difficulty: 'medium',
      definition:
        'A wire basket on wheels that you push through a grocery store.',
      aliases: ['grocery cart'],
    },
    {
      term: 'roller coaster',
      difficulty: 'medium',
      definition:
        'An amusement park ride whose cars race along twisting, looping tracks.',
    },
    {
      term: 'bumper car',
      difficulty: 'medium',
      definition:
        'A little electric ride at a fair that you steer into other riders for fun.',
    },
    {
      term: 'blimp',
      difficulty: 'medium',
      definition:
        'A huge, slow, gas-filled aircraft shaped like a giant floating capsule.',
      aliases: ['airship'],
    },
    {
      term: 'drone',
      difficulty: 'medium',
      definition:
        'A small flying machine with spinning propellers, flown by remote control.',
    },
    {
      term: 'ski lift',
      difficulty: 'medium',
      definition:
        'A row of chairs hanging from a moving cable that carries people up a snowy mountain.',
      aliases: ['chairlift'],
    },
    {
      term: 'steering wheel',
      difficulty: 'medium',
      definition:
        'The round handle a driver turns to point a car left or right.',
    },
    {
      term: 'license plate',
      difficulty: 'medium',
      definition:
        "The metal tag on a car's front and back that shows its registration letters and numbers.",
    },
    {
      term: 'parking meter',
      difficulty: 'medium',
      definition:
        'A coin-taking post where drivers pay to leave their car at the curb.',
    },
    {
      term: 'fire hydrant',
      difficulty: 'medium',
      definition:
        'A short red street pipe that firefighters hook their hoses to.',
      aliases: ['hydrant'],
    },
    {
      term: 'tunnel',
      difficulty: 'medium',
      definition:
        'A long underground passage dug through a mountain or under a river.',
    },
    {
      term: 'crosswalk',
      difficulty: 'medium',
      definition:
        'Painted white stripes on a street that mark a safe place for pedestrians.',
    },
    {
      term: 'compass',
      difficulty: 'medium',
      definition:
        'A navigation tool with a magnetic needle that always points north.',
    },
    {
      term: 'flying car',
      difficulty: 'medium',
      definition:
        'A futuristic automobile with wings or jets that lifts off the road and soars.',
    },
    {
      term: 'snowmobile',
      difficulty: 'medium',
      definition:
        'A motorized sled with handlebars that zooms over snowy hills.',
    },
    {
      term: 'steamroller',
      difficulty: 'medium',
      definition:
        'A heavy road machine with a giant metal drum that flattens fresh pavement.',
      aliases: ['road roller'],
    },
    {
      term: 'caboose',
      difficulty: 'medium',
      definition:
        'The little red car hooked onto the very end of an old freight train.',
    },
    {
      term: 'chariot',
      difficulty: 'medium',
      definition:
        'An ancient two-wheeled cart pulled by galloping horses in a race.',
    },
    {
      term: 'dog sled',
      difficulty: 'medium',
      definition: 'A sled pulled across the snow by a team of fluffy huskies.',
    },
    {
      term: 'monorail',
      difficulty: 'medium',
      definition:
        'A sleek train that glides along a single raised beam above the city.',
    },
    {
      term: 'bullet train',
      difficulty: 'medium',
      definition:
        'A super-fast train with a long pointy nose that zips between cities.',
    },
    {
      term: 'subway',
      difficulty: 'medium',
      definition:
        'An underground train that rushes through dark tunnels beneath a city.',
      aliases: ['metro'],
    },
    {
      term: 'biplane',
      difficulty: 'medium',
      definition:
        'An old-timey plane with two sets of wings stacked one above the other.',
    },
    {
      term: 'hovercraft',
      difficulty: 'medium',
      definition:
        'A boat that floats on a puffy skirt of air and glides over water and land.',
    },
    {
      term: 'viking ship',
      difficulty: 'medium',
      definition:
        'A long wooden boat with a dragon-head prow, round shields and a striped sail.',
    },
    {
      term: 'swan boat',
      difficulty: 'medium',
      definition:
        'A pedal boat shaped like a giant white bird, gliding around a park pond.',
    },
    {
      term: 'banana boat',
      difficulty: 'medium',
      definition:
        'A long yellow inflatable tube towed behind a speedboat while riders hang on.',
    },
    {
      term: 'speed limit',
      difficulty: 'medium',
      definition:
        'A road sign with a big number telling drivers how fast they may go.',
    },
    {
      term: 'runway',
      difficulty: 'medium',
      definition:
        'A long striped strip of pavement where planes take off and land.',
    },
    {
      term: 'cockpit',
      difficulty: 'medium',
      definition:
        "The tiny front room of a plane, packed with buttons, dials and the pilot's seat.",
    },
    {
      term: 'porthole',
      difficulty: 'medium',
      definition:
        'A small round window on the side of a ship, sometimes with a fish peeking in.',
    },
    {
      term: "crow's nest",
      difficulty: 'medium',
      definition:
        "A lookout basket high up a ship's mast where a sailor spies for land.",
    },
    {
      term: 'sunroof',
      difficulty: 'medium',
      definition:
        'A window in the roof of a car that a happy dog can pop its head out of.',
    },
    {
      term: 'fuzzy dice',
      difficulty: 'medium',
      definition:
        "A pair of big soft dotted cubes dangling from a car's rearview mirror.",
    },
    {
      term: 'bumper sticker',
      difficulty: 'medium',
      definition:
        'A funny little sign stuck on the back of a car for everyone behind to read.',
    },
    {
      term: 'roof rack',
      difficulty: 'medium',
      definition:
        'Metal bars on top of a car piled high with bikes, a canoe and too many bags.',
    },
    {
      term: 'gondola',
      difficulty: 'medium',
      definition:
        'A long skinny black boat steered with one pole by a singing boatman along a canal.',
    },
    {
      term: 'rope bridge',
      difficulty: 'medium',
      definition:
        'A wobbly walkway of wooden planks and ropes swinging high over a canyon.',
    },
    {
      term: 'convertible',
      difficulty: 'medium',
      definition:
        'A car whose roof folds down so the wind can whip through your hair.',
    },
    {
      term: 'sidecar',
      difficulty: 'medium',
      definition:
        'A one-wheeled seat bolted beside a motorcycle, often carrying a dog in goggles.',
    },
    {
      term: 'hot rod',
      difficulty: 'medium',
      definition:
        'A souped-up old car with a huge shiny engine and flames painted on its side.',
    },
    {
      term: 'semi truck',
      difficulty: 'medium',
      definition:
        'A huge truck cab hauling a long trailer on eighteen wheels down the highway.',
      aliases: ['big rig', 'eighteen-wheeler'],
    },
    {
      term: 'lifeboat',
      difficulty: 'medium',
      definition:
        'A small emergency boat hanging off the side of a big ship, ready to drop.',
    },
    {
      term: 'stagecoach',
      difficulty: 'medium',
      definition:
        'An old Wild West carriage pulled by horses, with luggage strapped on top.',
    },
    {
      term: 'parking ticket',
      difficulty: 'medium',
      definition:
        'A slip of paper tucked under a windshield wiper telling the driver to pay up.',
    },

    // Hard
    {
      term: 'traffic jam',
      difficulty: 'hard',
      definition: 'A long line of cars stuck and barely moving.',
    },
    {
      term: 'road trip',
      difficulty: 'hard',
      definition: 'A long vacation spent driving from place to place in a car.',
    },
    {
      term: 'flat tire',
      difficulty: 'hard',
      definition:
        "A wheel's rubber ring that has leaked its air and sagged against the road.",
    },
    {
      term: 'speed bump',
      difficulty: 'hard',
      definition: 'A raised strip across a road that makes drivers slow down.',
    },
    {
      term: 'roundabout',
      difficulty: 'hard',
      definition:
        'A circular intersection where cars drive around a center island.',
      aliases: ['traffic circle'],
    },
    {
      term: 'toll booth',
      difficulty: 'hard',
      definition:
        'A little roadside hut where drivers stop to pay to use a highway.',
    },
    {
      term: 'pothole',
      difficulty: 'hard',
      definition:
        "A deep pit worn into a road's surface that jolts passing cars.",
    },
    {
      term: 'railroad crossing',
      difficulty: 'hard',
      definition:
        'A spot where a road meets train tracks, marked by an X sign and gates.',
      aliases: ['railway crossing', 'train crossing'],
    },
    {
      term: 'car wash',
      difficulty: 'hard',
      definition:
        'A place where giant brushes and soapy sprays scrub vehicles clean.',
    },
    {
      term: 'shipwreck',
      difficulty: 'hard',
      definition: 'The broken remains of a vessel that sank or ran aground.',
    },
    {
      term: 'windshield wiper',
      difficulty: 'hard',
      definition: "A rubber blade that sweeps rain off a car's front window.",
    },
    {
      term: 'tandem bicycle',
      difficulty: 'hard',
      definition:
        'A bike built for two riders who sit one behind the other and pedal.',
      aliases: ['tandem bike'],
    },
    {
      term: 'hang glider',
      difficulty: 'hard',
      definition:
        'A huge kite-shaped wing that a person dangles from to soar off hilltops.',
    },
    {
      term: 'life jacket',
      difficulty: 'hard',
      definition:
        'A puffy vest that keeps you floating if you fall into water.',
      aliases: ['life vest'],
    },
    {
      term: 'travel pillow',
      difficulty: 'hard',
      definition:
        'A U-shaped cushion worn around the neck for napping on trips.',
      aliases: ['neck pillow'],
    },
    {
      term: 'passport',
      difficulty: 'hard',
      definition:
        'A small booklet with your photo that lets you visit other countries.',
    },
    {
      term: 'seat belt',
      difficulty: 'hard',
      definition:
        'A strap that buckles across you to keep you safe in a moving car.',
    },
    {
      term: 'parallel parking',
      difficulty: 'hard',
      definition:
        'Squeezing a car into a tight space between two others along a curb.',
    },
    {
      term: 'rearview mirror',
      difficulty: 'hard',
      definition:
        'The small reflective glass near the top of a windshield for seeing what is behind.',
    },
    {
      term: 'jumper cables',
      difficulty: 'hard',
      definition:
        "A pair of clamped wires used to restart one car's dead battery from another's.",
    },
    {
      term: 'U-turn',
      difficulty: 'hard',
      definition:
        'Turning a vehicle completely around to head back the way you came.',
    },
    {
      term: 'scenic route',
      difficulty: 'hard',
      definition:
        'The slow winding road past mountains and lakes that a driver picks over the fast one.',
    },
    {
      term: 'turbulence',
      difficulty: 'hard',
      definition:
        'A bumpy patch of sky that makes a plane shake and drinks slosh in their cups.',
    },
    {
      term: 'middle seat',
      difficulty: 'hard',
      definition:
        'The squished plane spot between two snoring strangers who hog both armrests.',
    },
    {
      term: 'window seat',
      difficulty: 'hard',
      definition:
        'The plane spot by the little oval window, perfect for watching clouds roll by.',
    },
    {
      term: 'skywriting',
      difficulty: 'hard',
      definition:
        'A small plane puffing white smoke to spell giant letters high above a crowd.',
    },
    {
      term: 'pit stop',
      difficulty: 'hard',
      definition:
        'A race car zooming off the track while a crew swaps all four tires in seconds.',
    },
    {
      term: 'carpool',
      difficulty: 'hard',
      definition:
        'A bunch of neighbors squeezed into one car to share the ride to work or school.',
    },
    {
      term: 'rush hour',
      difficulty: 'hard',
      definition:
        'The busy time of day when everyone is crammed onto trains and roads going to work.',
    },
    {
      term: 'car chase',
      difficulty: 'hard',
      definition:
        'A movie scene where cars race through city streets, one trying to catch the other.',
    },
    {
      term: 'dead end',
      difficulty: 'hard',
      definition:
        'A road that just stops at a wall or fence, so you have to turn back.',
    },
    {
      term: 'hairpin turn',
      difficulty: 'hard',
      definition:
        'A road that bends sharply back on itself as it zigzags up a steep mountain.',
    },
    {
      term: 'crash test dummy',
      difficulty: 'hard',
      definition:
        'A life-size doll buckled into a car that slams into a wall to check safety.',
    },
    {
      term: 'penny-farthing',
      difficulty: 'hard',
      definition:
        'An old-fashioned bicycle with a giant front wheel and a teeny back wheel.',
    },
    {
      term: 'autopilot',
      difficulty: 'hard',
      definition:
        'A plane flying itself while the pilot leans back and sips coffee.',
    },
    {
      term: 'driving test',
      difficulty: 'hard',
      definition:
        'A nervous teen behind the wheel while an examiner with a clipboard takes notes.',
    },
    {
      term: 'first class',
      difficulty: 'hard',
      definition:
        'The fancy front of a plane with big comfy seats, warm towels and real plates.',
    },
    {
      term: 'detour',
      difficulty: 'hard',
      definition:
        'An orange sign and arrow sending cars the long way around a closed road.',
    },
    {
      term: 'baggage claim',
      difficulty: 'hard',
      definition:
        'The airport carousel where travelers wait for their suitcases to tumble out.',
    },
    {
      term: 'overpacked suitcase',
      difficulty: 'hard',
      definition:
        'A bulging travel bag so full that someone must sit on it to zip it shut.',
    },
    {
      term: 'moving walkway',
      difficulty: 'hard',
      definition:
        'A flat conveyor floor at the airport that carries you along while you stand still.',
    },
    {
      term: 'sleeper train',
      difficulty: 'hard',
      definition:
        'A train with tiny bunk beds where passengers snooze through the night ride.',
    },
    {
      term: 'rest stop',
      difficulty: 'hard',
      definition:
        'A roadside break where drivers stretch their legs and everyone races to the bathroom.',
    },
  ],
}
