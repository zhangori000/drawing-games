import type { WordPackData } from '../play/types'

/**
 * Curated `mishaps` pack: funny everyday mishaps, awkward moments, and small
 * disasters. Ids derive from `mishaps/<slug(term)>`; never rename a term in
 * place — deactivate it and add a new entry instead.
 */
export const MISHAPS_PACK: WordPackData = {
  id: 'mishaps',
  words: [
    // Easy
    {
      term: 'stubbed toe',
      difficulty: 'easy',
      definition:
        'A bare foot with one throbbing red toe after bumping the leg of the bed.',
    },
    {
      term: 'lost sock',
      difficulty: 'easy',
      definition:
        'One lonely sock with no partner, its twin vanished somewhere in the laundry.',
      aliases: ['missing sock'],
    },
    {
      term: 'wet paint',
      difficulty: 'easy',
      definition:
        'A freshly painted bench with a warning sign and a sticky handprint on it.',
    },
    {
      term: 'spilled coffee',
      difficulty: 'easy',
      definition:
        'A tipped-over mug with a brown puddle spreading across the desk.',
    },
    {
      term: 'cracked screen',
      difficulty: 'easy',
      definition:
        'A phone with a spiderweb of broken glass across its display.',
      aliases: ['broken screen'],
    },
    {
      term: 'kite in tree',
      difficulty: 'easy',
      definition:
        'A colorful flying toy tangled in the high branches, its string dangling.',
      aliases: ['kite in a tree', 'kite stuck in tree'],
    },
    {
      term: 'dropped ice cream',
      difficulty: 'easy',
      definition:
        'A cone on the sidewalk with its scoop splattered upside down beside it.',
    },
    {
      term: 'popped balloon',
      difficulty: 'easy',
      definition:
        'A burst party balloon with a big bang and floppy rubber scraps.',
    },
    {
      term: 'melted snowman',
      difficulty: 'easy',
      definition:
        'A puddle with a carrot, two coal eyes, a scarf and a hat floating in it.',
    },
    {
      term: 'untied shoelace',
      difficulty: 'easy',
      definition:
        'A sneaker with its laces flopping loose, just waiting to trip someone.',
      aliases: ['untied shoe'],
    },
    {
      term: 'sock with hole',
      difficulty: 'easy',
      definition: 'A sock with a big toe poking right out through the end.',
      aliases: ['hole in sock', 'holey sock'],
    },
    {
      term: 'broken window',
      difficulty: 'easy',
      definition:
        'A shattered pane of glass with a baseball lying on the floor inside.',
    },
    {
      term: 'dead battery',
      difficulty: 'easy',
      definition:
        'A phone or battery showing an empty red bar with no power left.',
      aliases: ['low battery'],
    },
    {
      term: 'leaky faucet',
      difficulty: 'easy',
      definition: 'A kitchen tap dripping one drop at a time into the sink.',
      aliases: ['dripping faucet', 'leaky tap'],
    },
    {
      term: 'gum on shoe',
      difficulty: 'easy',
      definition:
        'A sneaker with a long pink sticky string stretching from the sole to the sidewalk.',
      aliases: ['gum on a shoe'],
    },
    {
      term: 'cat on keyboard',
      difficulty: 'easy',
      definition:
        'A kitty sprawled across the computer keys, typing gibberish on the screen.',
    },
    {
      term: 'fly in soup',
      difficulty: 'easy',
      definition:
        'A buzzing insect doing the backstroke in a bowl of hot soup.',
      aliases: ['fly in my soup'],
    },
    {
      term: 'cat in tree',
      difficulty: 'easy',
      definition:
        'A kitty clinging to a high branch, too scared to climb back down.',
      aliases: ['cat stuck in tree', 'cat in a tree'],
    },
    {
      term: 'ball on roof',
      difficulty: 'easy',
      definition:
        'A kid staring up at a soccer ball stuck on top of the house.',
      aliases: ['ball on the roof', 'ball stuck on roof'],
    },
    {
      term: 'burnt marshmallow',
      difficulty: 'easy',
      definition: 'A blackened, flaming sweet on a stick over a campfire.',
      aliases: ['burned marshmallow'],
    },
    {
      term: 'pie in face',
      difficulty: 'easy',
      definition:
        'A cream-covered face after someone gets hit with a pie plate.',
      aliases: ['pie in the face'],
    },
    {
      term: 'bump on head',
      difficulty: 'easy',
      definition:
        "A big round lump rising on top of someone's head, with stars circling.",
      aliases: ['bump on the head'],
    },
    {
      term: 'chewed shoe',
      difficulty: 'easy',
      definition: 'A soggy, bitten-up sneaker next to a guilty-looking puppy.',
    },
    {
      term: 'muddy dog',
      difficulty: 'easy',
      definition:
        'A pup covered in brown mud, about to shake it all over the clean couch.',
    },
    {
      term: 'wilted plant',
      difficulty: 'easy',
      definition:
        'A droopy potted flower with sad brown leaves that nobody watered.',
      aliases: ['dead plant'],
    },
    {
      term: 'lost balloon',
      difficulty: 'easy',
      definition:
        'A party balloon floating away into the sky while a kid reaches up for it.',
    },
    {
      term: 'dripping ice pop',
      difficulty: 'easy',
      definition:
        "A frozen fruit treat on a stick melting down someone's hand in the sun.",
      aliases: ['melting ice pop'],
    },
    {
      term: 'spilled paint',
      difficulty: 'easy',
      definition:
        'A knocked-over can with a big colorful puddle spreading across the floor.',
    },
    {
      term: 'broken glasses',
      difficulty: 'easy',
      definition:
        'A pair of eyeglasses snapped in the middle and held together with tape.',
    },
    {
      term: 'broken pencil',
      difficulty: 'easy',
      definition:
        'A writing stick with its pointy tip snapped off mid-homework.',
    },
    {
      term: 'spider in bathtub',
      difficulty: 'easy',
      definition:
        'A little eight-legged crawler in the tub while someone screams on a stool.',
      aliases: ['spider in the bathtub'],
    },
    {
      term: 'spilled popcorn',
      difficulty: 'easy',
      definition:
        'A tipped-over tub of fluffy movie snack scattered all over the floor.',
    },
    {
      term: 'ants at picnic',
      difficulty: 'easy',
      definition:
        'A line of tiny insects marching off with food from a checkered blanket.',
      aliases: ['ants at the picnic', 'ants on picnic'],
    },
    {
      term: 'muddy footprints',
      difficulty: 'easy',
      definition:
        'A trail of brown boot prints across a freshly cleaned floor.',
    },
    {
      term: 'ketchup stain',
      difficulty: 'easy',
      definition: 'A white shirt with a big red splat right in the middle.',
    },
    {
      term: 'overflowing bathtub',
      difficulty: 'easy',
      definition:
        'A tub with water spilling over the sides and flooding the bathroom floor.',
    },
    {
      term: 'leaky roof',
      difficulty: 'easy',
      definition:
        'A bucket on the living room floor catching drips from the ceiling.',
    },
    {
      term: 'moldy bread',
      difficulty: 'easy',
      definition:
        'A slice of toast covered in fuzzy green spots, way past its date.',
    },
    {
      term: 'deflated ball',
      difficulty: 'easy',
      definition:
        'A soccer ball gone soft and saggy with all its air leaked out.',
      aliases: ['flat ball'],
    },
    {
      term: 'crooked picture',
      difficulty: 'easy',
      definition:
        'A framed painting hanging on the wall tilted way off to one side.',
      aliases: ['crooked painting'],
    },
    {
      term: 'cracked mirror',
      difficulty: 'easy',
      definition:
        'A bathroom looking glass with a big crack running across the reflection.',
      aliases: ['broken mirror'],
    },
    {
      term: 'dog on table',
      difficulty: 'easy',
      definition:
        'A pup standing on the dinner table gobbling up the family meal.',
      aliases: ['dog on the table'],
    },
    {
      term: 'crayon on wall',
      difficulty: 'easy',
      definition:
        'Colorful scribbles drawn all over the living room wall by a toddler.',
      aliases: ['crayon on the wall'],
    },
    {
      term: 'egg on floor',
      difficulty: 'easy',
      definition:
        'A cracked yolk splattered on the kitchen tiles next to its carton.',
    },
    {
      term: 'squished sandwich',
      difficulty: 'easy',
      definition:
        'A lunch flattened like a pancake at the bottom of a backpack.',
      aliases: ['squashed sandwich'],
    },
    {
      term: 'dropped books',
      difficulty: 'easy',
      definition:
        "A stack of school books tumbling out of someone's arms in the hallway.",
    },
    {
      term: 'pot boiling over',
      difficulty: 'easy',
      definition:
        'A cooking pot on the stove with foam bubbling over the edge.',
      aliases: ['boiling over'],
    },
    {
      term: 'sour milk',
      difficulty: 'easy',
      definition:
        'A carton with stinky wavy lines and a person making a yucky face.',
      aliases: ['spoiled milk'],
    },
    // Medium
    {
      term: 'spinach in teeth',
      difficulty: 'medium',
      definition:
        'A big grin with a green leafy bit stuck right between the front teeth.',
      aliases: ['spinach in your teeth', 'spinach in my teeth'],
    },
    {
      term: 'shrunken sweater',
      difficulty: 'medium',
      definition:
        'A wool pullover that came out of the dryer small enough for a doll.',
      aliases: ['shrunk sweater'],
    },
    {
      term: 'inside-out umbrella',
      difficulty: 'medium',
      definition: 'A rain shield flipped the wrong way by a big gust of wind.',
      aliases: ['broken umbrella'],
    },
    {
      term: 'ripped pants',
      difficulty: 'medium',
      definition: 'Trousers split wide open at the seam after a deep squat.',
      aliases: ['split pants', 'torn pants'],
    },
    {
      term: 'burst pipe',
      difficulty: 'medium',
      definition:
        'A cracked water line spraying a fountain all over the basement.',
      aliases: ['broken pipe'],
    },
    {
      term: 'soggy cereal',
      difficulty: 'medium',
      definition:
        'A bowl of flakes left too long in milk until they turn to mush.',
    },
    {
      term: 'stuck zipper',
      difficulty: 'medium',
      definition:
        'Someone yanking and yanking on a jacket fastener that will not budge.',
    },
    {
      term: 'lost keys',
      difficulty: 'medium',
      definition:
        'Someone digging through couch cushions and bags for a missing key ring.',
      aliases: ['lost key ring'],
    },
    {
      term: 'grass stain',
      difficulty: 'medium',
      definition:
        'Green smudges on the knees of white pants after a game outside.',
    },
    {
      term: 'gum in hair',
      difficulty: 'medium',
      definition: "A sticky pink wad tangled in someone's hair.",
      aliases: ['gum in your hair'],
    },
    {
      term: 'seagull stealing fries',
      difficulty: 'medium',
      definition: "A beach bird swooping off with a chip from someone's lunch.",
      aliases: ['seagull stealing a fry'],
    },
    {
      term: 'tangled headphones',
      difficulty: 'medium',
      definition: 'Earbud wires twisted into one giant hopeless knot.',
      aliases: ['tangled earphones'],
    },
    {
      term: 'mismatched shoes',
      difficulty: 'medium',
      definition:
        'Someone wearing one sneaker and one fancy shoe without noticing.',
    },
    {
      term: 'inside-out shirt',
      difficulty: 'medium',
      definition:
        'A top worn the wrong way with its seams and tag showing on the outside.',
      aliases: ['shirt inside out'],
    },
    {
      term: 'overflowing trash can',
      difficulty: 'medium',
      definition:
        'A garbage bin stuffed so full that bags spill out onto the ground.',
      aliases: ['overflowing trash'],
    },
    {
      term: 'lopsided cake',
      difficulty: 'medium',
      definition: 'A tall layered birthday treat leaning way over to one side.',
    },
    {
      term: 'soda explosion',
      difficulty: 'medium',
      definition:
        "A shaken fizzy drink can spraying foam all over someone's face.",
      aliases: ['exploding soda'],
    },
    {
      term: 'glitter spill',
      difficulty: 'medium',
      definition:
        'Shiny sparkles dumped all over a table, a dog and the carpet.',
      aliases: ['spilled glitter'],
    },
    {
      term: 'foggy glasses',
      difficulty: 'medium',
      definition:
        'Eyeglasses fogged up completely after leaning over a bowl of hot soup.',
      aliases: ['fogged-up glasses'],
    },
    {
      term: 'puddle splash',
      difficulty: 'medium',
      definition:
        'A car driving through a big puddle and soaking someone on the sidewalk.',
    },
    {
      term: 'missed bus',
      difficulty: 'medium',
      definition:
        'Someone running and waving as their ride pulls away from the stop.',
      aliases: ['missed the bus', 'missing the bus'],
    },
    {
      term: 'collapsed tent',
      difficulty: 'medium',
      definition:
        'A camping shelter fallen flat on top of the campers inside it.',
      aliases: ['fallen tent'],
    },
    {
      term: 'tipped canoe',
      difficulty: 'medium',
      definition:
        'A small boat flipped upside down with two paddlers splashing in the lake.',
      aliases: ['capsized canoe'],
    },
    {
      term: 'boot on hook',
      difficulty: 'medium',
      definition:
        'An angler proudly reeling in an old soggy shoe instead of a fish.',
      aliases: ['boot on a hook', 'caught a boot'],
    },
    {
      term: 'crab pinch',
      difficulty: 'medium',
      definition:
        "A little red shore critter clamped onto someone's big toe at the beach.",
      aliases: ['pinching crab'],
    },
    {
      term: 'snowed-in car',
      difficulty: 'medium',
      definition:
        'A vehicle buried under a mountain of snow with only the antenna showing.',
      aliases: ['car stuck in snow'],
    },
    {
      term: 'flooded basement',
      difficulty: 'medium',
      definition:
        'A downstairs room with water up to the stairs and toys floating around.',
    },
    {
      term: 'tangled leash',
      difficulty: 'medium',
      definition: 'A dog walker wrapped up head to toe by five excited dogs.',
    },
    {
      term: 'escaped hamster',
      difficulty: 'medium',
      definition:
        'An empty cage with its door open and a tiny pet running across the floor.',
      aliases: ['runaway hamster'],
    },
    {
      term: 'runaway shopping cart',
      difficulty: 'medium',
      definition:
        'A grocery cart rolling downhill across the parking lot all by itself.',
      aliases: ['runaway cart'],
    },
    {
      term: 'ripped grocery bag',
      difficulty: 'medium',
      definition:
        'A paper sack tearing open at the bottom with apples rolling everywhere.',
      aliases: ['broken grocery bag'],
    },
    {
      term: 'hat blowing away',
      difficulty: 'medium',
      definition:
        'A gust of wind whisking a hat off someone who is chasing after it.',
      aliases: ['hat blown away'],
    },
    {
      term: 'static hair',
      difficulty: 'medium',
      definition:
        "Hair standing straight up after rubbing a balloon on someone's head.",
      aliases: ['staticky hair'],
    },
    {
      term: 'stepped on rake',
      difficulty: 'medium',
      definition:
        'Someone stepping on a garden tool so the handle flips up and smacks their face.',
      aliases: ['stepping on a rake'],
    },
    {
      term: 'too spicy',
      difficulty: 'medium',
      definition:
        'A red face with flames shooting out of the mouth after one bite of chili.',
    },
    {
      term: 'popped button',
      difficulty: 'medium',
      definition: 'A shirt button flying off a full belly after a huge dinner.',
    },
    {
      term: 'hole in pocket',
      difficulty: 'medium',
      definition:
        "Coins and keys falling out the bottom of someone's pants as they walk.",
      aliases: ['hole in your pocket'],
    },
    {
      term: 'dropped tray',
      difficulty: 'medium',
      definition:
        'A server tripping and sending plates and drinks flying through the air.',
      aliases: ['dropped lunch tray'],
    },
    {
      term: 'smoky kitchen',
      difficulty: 'medium',
      definition:
        'Someone fanning a beeping smoke alarm while a pan smokes on the stove.',
    },
    {
      term: 'flour explosion',
      difficulty: 'medium',
      definition:
        'A baker covered head to toe in white powder after opening the bag too fast.',
    },
    {
      term: 'leaky pen',
      difficulty: 'medium',
      definition:
        'A shirt pocket with a big blue ink blot spreading out from it.',
    },
    {
      term: 'stuck jar lid',
      difficulty: 'medium',
      definition:
        'Someone red-faced, straining with all their might to open a pickle jar.',
      aliases: ['stuck jar'],
    },
    {
      term: 'paper jam',
      difficulty: 'medium',
      definition:
        'An office printer blinking red with a crumpled sheet stuck inside.',
      aliases: ['printer jam'],
    },
    {
      term: 'no signal',
      difficulty: 'medium',
      definition:
        'A phone held high in the air showing zero bars on the screen.',
      aliases: ['no service'],
    },
    {
      term: 'skunk spray',
      difficulty: 'medium',
      definition:
        'A pup with stink lines after a black-and-white critter sprayed it.',
      aliases: ['sprayed by skunk'],
    },
    {
      term: 'cold shower',
      difficulty: 'medium',
      definition:
        'Someone shivering and yelping under icy water with no hot water left.',
    },
    {
      term: 'shampoo in eyes',
      difficulty: 'medium',
      definition:
        'Someone squeezing their eyes shut in the bath with bubbly suds dripping down.',
      aliases: ['soap in eyes', 'shampoo in your eyes'],
    },
    {
      term: 'caught in rain',
      difficulty: 'medium',
      definition:
        'Someone soaked from head to toe in a sudden downpour without an umbrella.',
      aliases: ['caught in the rain'],
    },
    {
      term: 'sand in shoes',
      difficulty: 'medium',
      definition:
        'Someone pouring a little beach out of their sneaker after a day at the shore.',
      aliases: ['sand in your shoes'],
    },
    {
      term: 'raccoon in trash',
      difficulty: 'medium',
      definition:
        'A masked bandit animal digging through a tipped-over garbage can at night.',
      aliases: ['raccoon in the trash'],
    },
    // Hard
    {
      term: 'butter side down',
      difficulty: 'hard',
      definition:
        'A slice of toast landing on the kitchen floor with its buttery face flat on the tiles.',
      aliases: ['buttered side down'],
    },
    {
      term: 'pink laundry',
      difficulty: 'hard',
      definition:
        'A load of white clothes turned pink because one red sock snuck into the wash.',
    },
    {
      term: 'glasses on head',
      difficulty: 'hard',
      definition:
        'Someone frantically searching for their specs while they sit on top of their hair.',
      aliases: ['glasses on your head'],
    },
    {
      term: 'matching outfits',
      difficulty: 'hard',
      definition:
        'Two guests at a party pointing at each other in the exact same dress.',
      aliases: ['same outfit'],
    },
    {
      term: 'awkward wave',
      difficulty: 'hard',
      definition:
        'Someone waving back at a stranger who was really waving at the person behind them.',
    },
    {
      term: 'missed high five',
      difficulty: 'hard',
      definition:
        'Two hands swinging right past each other in the air without touching.',
    },
    {
      term: 'slept through alarm',
      difficulty: 'hard',
      definition:
        'Someone snoring in bed while the clock beside them rings and shows noon.',
      aliases: ['overslept'],
    },
    {
      term: 'thumb in photo',
      difficulty: 'hard',
      definition:
        'A vacation picture with a big blurry fingertip covering one corner.',
      aliases: ['finger in photo', 'thumb in the photo'],
    },
    {
      term: 'stuck snack',
      difficulty: 'hard',
      definition:
        'A bag of chips dangling from the vending machine coil, refusing to drop.',
      aliases: ['snack stuck in machine'],
    },
    {
      term: 'kinked hose',
      difficulty: 'hard',
      definition:
        'A gardener peering into a dry nozzle while a bend in the line holds back the water.',
      aliases: ['kinked garden hose'],
    },
    {
      term: 'sneezing in photo',
      difficulty: 'hard',
      definition:
        'A group picture where everyone smiles except one person caught mid-achoo.',
    },
    {
      term: 'missing puzzle piece',
      difficulty: 'hard',
      definition:
        'A finished jigsaw picture with one empty hole right in the middle.',
      aliases: ['missing piece'],
    },
    {
      term: 'toppled christmas tree',
      difficulty: 'hard',
      definition:
        'A decorated holiday pine lying on its side with ornaments scattered on the floor.',
      aliases: ['fallen christmas tree'],
    },
    {
      term: 'stuck in sweater',
      difficulty: 'hard',
      definition:
        'Someone with their head and arms trapped inside a pullover they cannot get on.',
      aliases: ['head stuck in sweater'],
    },
    {
      term: 'asleep in class',
      difficulty: 'hard',
      definition:
        'A student snoozing on their desk while the teacher writes on the board.',
      aliases: ['sleeping in class', 'falling asleep in class'],
    },
    {
      term: 'dog ate homework',
      difficulty: 'hard',
      definition:
        'A pup chewing on school papers while a kid holds up the torn scraps.',
      aliases: ['dog ate my homework'],
    },
    {
      term: 'too many candles',
      difficulty: 'hard',
      definition:
        'A birthday cake so covered in lit wicks that it looks like a bonfire.',
    },
    {
      term: 'bug in mouth',
      difficulty: 'hard',
      definition:
        'A bike rider gagging after a gnat flew straight into their open grin.',
      aliases: ['swallowed a bug'],
    },
    {
      term: 'slow internet',
      difficulty: 'hard',
      definition:
        'A laptop showing a spinning loading circle while someone waits forever.',
      aliases: ['buffering'],
    },
    {
      term: 'squeaky floorboard',
      difficulty: 'hard',
      definition:
        'Someone tiptoeing at night freezing as a plank under their foot creaks loudly.',
      aliases: ['creaky floorboard', 'squeaky floor'],
    },
    {
      term: 'phone on face',
      difficulty: 'hard',
      definition:
        'Someone lying in bed scrolling when the screen slips and lands right on their nose.',
      aliases: ['phone fell on face', 'dropped phone on face'],
    },
    {
      term: 'foot asleep',
      difficulty: 'hard',
      definition:
        'A pins-and-needles foot with little zzz marks while its owner tries to stand.',
      aliases: ['foot fell asleep'],
    },
    {
      term: 'last slice',
      difficulty: 'hard',
      definition:
        'Two friends reaching for the final piece of pizza in the box at the same time.',
      aliases: ['last pizza slice'],
    },
    {
      term: 'walking into glass',
      difficulty: 'hard',
      definition:
        'Someone bonking their nose on a clean glass door they did not see.',
      aliases: ['walking into a glass door', 'walked into glass'],
    },
    {
      term: 'power outage',
      difficulty: 'hard',
      definition:
        'A dark house where the family huddles around candles and flashlights.',
      aliases: ['blackout'],
    },
    {
      term: 'locked out',
      difficulty: 'hard',
      definition:
        'Someone outside their front door in pajamas while the keys sit inside.',
      aliases: ['locked out of house'],
    },
    {
      term: 'out of gas',
      difficulty: 'hard',
      definition:
        'A car stopped at the side of the road with its fuel needle on empty.',
      aliases: ['empty gas tank'],
    },
    {
      term: 'sprinkler surprise',
      difficulty: 'hard',
      definition:
        'Lawn sprinklers popping on and soaking everyone at a backyard party.',
    },
    {
      term: 'lost luggage',
      difficulty: 'hard',
      definition:
        'A traveler waiting alone at an empty baggage belt with no suitcase coming.',
      aliases: ['lost suitcase'],
    },
    {
      term: 'stuck elevator',
      difficulty: 'hard',
      definition:
        'People squeezed in a lift stopped between floors, pressing every button.',
      aliases: ['stuck in elevator'],
    },
    {
      term: 'washed-away sandcastle',
      difficulty: 'hard',
      definition:
        'A big wave crashing over a beach fortress while a kid watches in shock.',
    },
    {
      term: 'rained-out picnic',
      difficulty: 'hard',
      definition:
        'A family grabbing their basket and blanket as a storm pours down on the park.',
    },
    {
      term: 'wobbly table',
      difficulty: 'hard',
      definition:
        'A café table rocking so hard the drinks slosh, with a napkin folded under one leg.',
    },
    {
      term: 'crumbs in bed',
      difficulty: 'hard',
      definition:
        'Someone itchy and grumpy under the covers, surrounded by cookie bits.',
    },
    {
      term: 'jammed locker',
      difficulty: 'hard',
      definition:
        'A student yanking on a school storage door that will not open before class.',
      aliases: ['stuck locker'],
    },
    {
      term: 'rain on laundry',
      difficulty: 'hard',
      definition:
        'Clean clothes on an outdoor line getting soaked by a sudden storm.',
      aliases: ['rain on the laundry'],
    },
    {
      term: 'empty cookie jar',
      difficulty: 'hard',
      definition:
        'A kid opening the treat jar and finding nothing inside but crumbs.',
    },
    {
      term: 'lost remote',
      difficulty: 'hard',
      definition:
        'Someone digging deep in the couch cushions for the TV clicker.',
      aliases: ['lost remote control'],
    },
    {
      term: 'upside-down map',
      difficulty: 'hard',
      definition:
        'A confused hiker holding their paper guide the wrong way up.',
    },
    {
      term: 'out of milk',
      difficulty: 'hard',
      definition:
        'A bowl of dry cereal next to an empty carton held upside down.',
      aliases: ['no milk'],
    },
    {
      term: 'phone in rice',
      difficulty: 'hard',
      definition:
        'A soggy cell phone buried in a bowl of uncooked grains to dry it out.',
    },
    {
      term: 'shredded pillow',
      difficulty: 'hard',
      definition:
        'Feathers everywhere in the living room and a dog with fluff on its nose.',
      aliases: ['torn pillow'],
    },
  ],
}
