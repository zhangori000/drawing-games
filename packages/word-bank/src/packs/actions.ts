import type { WordPackData } from '../play/types'

/**
 * Curated `actions` pack. Ids derive from `actions/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const ACTIONS_PACK: WordPackData = {
  id: 'actions',
  words: [
    // Easy
    {
      term: 'sleeping',
      difficulty: 'easy',
      definition: 'Resting in bed with your eyes closed for the night.',
    },
    {
      term: 'jumping',
      difficulty: 'easy',
      definition: 'Pushing off the ground into the air.',
    },
    {
      term: 'crying',
      difficulty: 'easy',
      definition: 'Shedding tears because you are sad or hurt.',
    },
    {
      term: 'laughing',
      difficulty: 'easy',
      definition: 'Making happy ha-ha sounds because something is funny.',
    },
    {
      term: 'eating',
      difficulty: 'easy',
      definition: 'Putting food in your mouth, chewing, and swallowing.',
    },
    {
      term: 'running',
      difficulty: 'easy',
      definition: 'Moving fast on foot with long, quick strides.',
    },
    {
      term: 'waving',
      difficulty: 'easy',
      definition:
        'Moving your raised hand side to side to say hello or goodbye.',
    },
    {
      term: 'reading',
      difficulty: 'easy',
      definition: 'Looking at the words in a book and understanding them.',
    },
    {
      term: 'writing',
      difficulty: 'easy',
      definition: 'Putting words on paper with a pen or pencil.',
    },
    {
      term: 'cooking',
      difficulty: 'easy',
      definition: 'Making a meal by heating food on a stove or in an oven.',
    },
    {
      term: 'clapping',
      difficulty: 'easy',
      definition:
        'Smacking your palms together again and again to show you liked something.',
    },
    {
      term: 'hugging',
      difficulty: 'easy',
      definition: 'Wrapping your arms around someone to show you care.',
    },
    {
      term: 'winking',
      difficulty: 'easy',
      definition: 'Quickly closing one eye as a playful signal.',
    },
    {
      term: 'pointing',
      difficulty: 'easy',
      definition: 'Aiming your finger at something to show where it is.',
    },
    {
      term: 'yawning',
      difficulty: 'easy',
      definition:
        'Opening your mouth wide and breathing in deeply because you are sleepy.',
    },
    {
      term: 'yelling',
      difficulty: 'easy',
      definition:
        'Using your loudest voice, often with your hands cupped around your mouth.',
      aliases: ['shouting'],
    },
    {
      term: 'crawling',
      difficulty: 'easy',
      definition: 'Moving on your hands and knees, like a baby does.',
    },
    {
      term: 'driving',
      difficulty: 'easy',
      definition: 'Steering a car down the road from behind the wheel.',
    },
    {
      term: 'digging',
      difficulty: 'easy',
      definition:
        'Scooping dirt out of the ground with a shovel to make a hole.',
    },
    {
      term: 'sweeping',
      difficulty: 'easy',
      definition: 'Brushing dust and dirt off the floor with a broom.',
    },
    {
      term: 'knocking',
      difficulty: 'easy',
      definition: 'Rapping your knuckles on a door so someone will open it.',
    },
    {
      term: 'camping',
      difficulty: 'easy',
      definition:
        'Staying outdoors overnight in a tent, often beside a crackling fire.',
    },
    {
      term: 'climbing a tree',
      difficulty: 'easy',
      definition: 'Pulling yourself up from branch to branch on a big trunk.',
    },
    {
      term: 'brushing teeth',
      difficulty: 'easy',
      definition:
        'Scrubbing the inside of your mouth with a bristly stick and minty paste.',
      aliases: ['brushing your teeth'],
    },
    {
      term: 'flying a kite',
      difficulty: 'easy',
      definition:
        'Holding a string while a paper or fabric toy soars on the wind.',
    },
    {
      term: 'blowing bubbles',
      difficulty: 'easy',
      definition:
        'Puffing through a soapy wand to send floating soap spheres into the air.',
    },
    {
      term: 'taking a bath',
      difficulty: 'easy',
      definition: 'Soaking and washing yourself in a tub full of water.',
    },
    {
      term: 'washing hands',
      difficulty: 'easy',
      definition: 'Scrubbing your palms with soap and water at a sink.',
      aliases: ['washing your hands'],
    },
    {
      term: 'watching TV',
      difficulty: 'easy',
      definition: 'Sitting on the couch staring at shows on a screen.',
      aliases: ['watching television'],
    },
    {
      term: 'smiling',
      difficulty: 'easy',
      definition:
        'Curving the corners of your mouth upward because you feel happy.',
    },
    {
      term: 'singing',
      difficulty: 'easy',
      definition:
        'Belting out a tune with your voice, maybe into a hairbrush as a pretend microphone.',
    },
    {
      term: 'playing the piano',
      difficulty: 'easy',
      definition:
        'Sitting on a bench and pressing black and white keys to make music.',
      aliases: ['playing piano'],
    },
    {
      term: 'walking the dog',
      difficulty: 'easy',
      definition:
        'Strolling down the sidewalk while a furry pet tugs on its leash.',
    },
    {
      term: 'painting',
      difficulty: 'easy',
      definition: 'Brushing colors onto a canvas propped up on an easel.',
    },
    {
      term: 'drawing',
      difficulty: 'easy',
      definition:
        'Sketching a picture on paper with a pencil, just like in this game.',
    },
    {
      term: 'kicking',
      difficulty: 'easy',
      definition:
        'Swinging your leg forward to boot a ball as far as it will go.',
    },
    {
      term: 'brushing hair',
      difficulty: 'easy',
      definition: 'Pulling bristles through your locks to get the tangles out.',
      aliases: ['combing hair'],
    },
    {
      term: 'snoring',
      difficulty: 'easy',
      definition:
        'Making loud rumbly sounds through your nose while fast asleep, zzz.',
    },
    {
      term: 'riding a bike',
      difficulty: 'easy',
      definition:
        'Pedaling a two-wheeler down the street while gripping the handlebars.',
      aliases: ['riding a bicycle'],
    },
    {
      term: 'baking a cake',
      difficulty: 'easy',
      definition:
        'Pulling a fluffy layered dessert out of a hot oven with mitts on.',
    },
    {
      term: 'blowing out candles',
      difficulty: 'easy',
      definition:
        'Puffing hard at the little flames on top of a birthday treat.',
    },
    {
      term: 'taking a shower',
      difficulty: 'easy',
      definition: 'Standing under a spray of water and scrubbing up with soap.',
    },
    {
      term: 'building a snowman',
      difficulty: 'easy',
      definition:
        'Rolling three big balls of snow, stacking them, and adding a carrot nose.',
    },
    {
      term: 'jumping in puddles',
      difficulty: 'easy',
      definition: 'Splashing down into rainwater pools in your rubber boots.',
    },
    {
      term: 'watering plants',
      difficulty: 'easy',
      definition:
        'Tipping a can with a spout over leafy pots so they can drink.',
    },
    {
      term: 'planting a tree',
      difficulty: 'easy',
      definition:
        'Digging a hole, setting in a little sapling, and patting the dirt around it.',
    },
    {
      term: 'petting a cat',
      difficulty: 'easy',
      definition: "Stroking a purring kitty's soft fur from head to tail.",
    },
    {
      term: 'listening to music',
      difficulty: 'easy',
      definition:
        'Bobbing your head along to songs playing through headphones.',
    },
    {
      term: 'waking up',
      difficulty: 'easy',
      definition:
        'Stretching and opening your eyes in bed as the alarm clock rings.',
    },
    {
      term: 'blowing your nose',
      difficulty: 'easy',
      definition: 'Honking into a tissue to clear out a stuffy, runny nose.',
    },
    {
      term: 'coughing',
      difficulty: 'easy',
      definition: 'Hacking out sudden bursts of air from a scratchy throat.',
    },
    {
      term: 'peeling a banana',
      difficulty: 'easy',
      definition:
        'Pulling the yellow skin down in strips to get to the fruit inside.',
    },
    {
      term: 'pushing a swing',
      difficulty: 'easy',
      definition:
        'Giving a kid on the playground a shove from behind so they soar higher.',
    },
    {
      term: 'sweating',
      difficulty: 'easy',
      definition:
        'Dripping beads of moisture down your face on a scorching day.',
    },

    // Medium
    {
      term: 'sneezing',
      difficulty: 'medium',
      definition: 'A sudden, noisy burst of air from your nose, like ah-choo.',
    },
    {
      term: 'juggling',
      difficulty: 'medium',
      definition: 'Keeping several objects tossed in the air at once.',
    },
    {
      term: 'whistling',
      difficulty: 'medium',
      definition: 'Making a high tune by blowing air through puckered lips.',
    },
    {
      term: 'shivering',
      difficulty: 'medium',
      definition: 'Shaking all over because you are very cold.',
    },
    {
      term: 'tickling',
      difficulty: 'medium',
      definition: 'Wiggling your fingers on someone to make them giggle.',
    },
    {
      term: 'stretching',
      difficulty: 'medium',
      definition:
        'Reaching your arms and legs out long to loosen up your muscles.',
    },
    {
      term: 'smelling',
      difficulty: 'medium',
      definition:
        'Breathing in through your nose to catch a scent, like from a flower.',
      aliases: ['sniffing'],
    },
    {
      term: 'shaking hands',
      difficulty: 'medium',
      definition:
        "Gripping someone's palm and pumping it up and down as a greeting.",
      aliases: ['handshake'],
    },
    {
      term: 'raising your hand',
      difficulty: 'medium',
      definition:
        'Lifting your arm up high in class so the teacher will call on you.',
      aliases: ['raising a hand'],
    },
    {
      term: 'shopping',
      difficulty: 'medium',
      definition:
        'Browsing a store and filling a cart or bags with things to buy.',
    },
    {
      term: 'raking leaves',
      difficulty: 'medium',
      definition:
        'Pulling fallen foliage into a pile with a long-toothed garden tool.',
    },
    {
      term: 'mowing the lawn',
      difficulty: 'medium',
      definition:
        'Pushing a noisy machine across a yard to cut the grass short.',
    },
    {
      term: 'washing dishes',
      difficulty: 'medium',
      definition:
        'Scrubbing dirty plates and cups with soapy water at the sink.',
    },
    {
      term: 'making the bed',
      difficulty: 'medium',
      definition:
        'Smoothing out the sheets and blanket and fluffing the pillow after waking up.',
      aliases: ['making a bed'],
    },
    {
      term: 'ironing',
      difficulty: 'medium',
      definition:
        'Pressing wrinkles out of clothes with a hot, flat appliance.',
    },
    {
      term: 'shaving',
      difficulty: 'medium',
      definition: 'Scraping off facial hair with a razor after spreading foam.',
    },
    {
      term: 'texting',
      difficulty: 'medium',
      definition: 'Tapping out quick messages with your thumbs on a phone.',
    },
    {
      term: 'hiking',
      difficulty: 'medium',
      definition: 'Taking a long walk on a trail through hills or mountains.',
    },
    {
      term: 'sunbathing',
      difficulty: 'medium',
      definition: 'Lying on a towel outside to soak up warm rays.',
    },
    {
      term: 'building a sandcastle',
      difficulty: 'medium',
      definition:
        'Packing a bucket at the beach to make towers, walls, and a moat.',
    },
    {
      term: 'bird watching',
      difficulty: 'medium',
      definition:
        'Peering through binoculars to spot and name feathered wildlife.',
    },
    {
      term: 'picking flowers',
      difficulty: 'medium',
      definition: 'Plucking blooms from a garden or meadow to make a bouquet.',
    },
    {
      term: 'milking a cow',
      difficulty: 'medium',
      definition: "Squeezing a farm animal's udder to fill a pail.",
    },
    {
      term: 'roasting marshmallows',
      difficulty: 'medium',
      definition:
        'Holding fluffy white treats on a stick over a campfire until golden.',
    },
    {
      term: 'cheering',
      difficulty: 'medium',
      definition:
        'Shouting and waving your arms to support a team or performer.',
    },
    {
      term: 'flipping a coin',
      difficulty: 'medium',
      definition:
        'Tossing a small metal disk up with your thumb to call heads or tails.',
      aliases: ['tossing a coin', 'coin toss'],
    },
    {
      term: 'peeking',
      difficulty: 'medium',
      definition:
        'Sneaking a quick look through a gap or between your fingers.',
    },
    {
      term: 'spilling milk',
      difficulty: 'medium',
      definition:
        'Knocking over a full glass so a white puddle runs across the table.',
    },
    {
      term: 'feeding a baby',
      difficulty: 'medium',
      definition:
        "Spooning food into an infant's mouth, sometimes making airplane noises.",
    },
    {
      term: 'recycling',
      difficulty: 'medium',
      definition:
        'Sorting used bottles, cans, and paper into special bins so they can be reused.',
    },
    {
      term: 'sneaking a cookie',
      difficulty: 'medium',
      definition:
        'Reaching into the jar on tiptoe when nobody is looking, crumbs and all.',
      aliases: ['stealing a cookie'],
    },
    {
      term: 'slurping noodles',
      difficulty: 'medium',
      definition:
        'Sucking up long strands of spaghetti so loudly that sauce splatters everywhere.',
    },
    {
      term: 'dunking a cookie',
      difficulty: 'medium',
      definition:
        'Dipping a crunchy treat into a glass of milk until it gets soggy.',
    },
    {
      term: 'chasing your tail',
      difficulty: 'medium',
      definition:
        'Spinning in circles trying to catch your own rear end, like a silly puppy.',
    },
    {
      term: 'walking on stilts',
      difficulty: 'medium',
      definition:
        'Clomping along high above the crowd on two long wooden poles strapped to your feet.',
    },
    {
      term: 'sipping tea',
      difficulty: 'medium',
      definition:
        'Taking tiny dainty slurps from a fancy cup with your pinky raised high.',
    },
    {
      term: 'changing a diaper',
      difficulty: 'medium',
      definition:
        'Swapping a fresh nappy onto a wiggly baby while it kicks and giggles.',
    },
    {
      term: 'flexing',
      difficulty: 'medium',
      definition: 'Curling your arm up to show off a bulging bicep.',
      aliases: ['flexing muscles'],
    },
    {
      term: 'scratching your head',
      difficulty: 'medium',
      definition:
        'Rubbing the top of your skull with a puzzled look while trying to figure something out.',
    },
    {
      term: 'biting your nails',
      difficulty: 'medium',
      definition:
        'Nibbling on your fingertips nervously while watching something scary.',
      aliases: ['nail biting'],
    },
    {
      term: 'sucking your thumb',
      difficulty: 'medium',
      definition:
        'A little kid soothing themselves with a digit tucked in their mouth.',
      aliases: ['thumb sucking'],
    },
    {
      term: 'taking a selfie',
      difficulty: 'medium',
      definition:
        "Holding a phone out at arm's length and grinning at its front camera.",
    },
    {
      term: 'getting dressed',
      difficulty: 'medium',
      definition:
        'Pulling on a shirt, pants, and socks to get ready for the day.',
    },
    {
      term: 'getting a haircut',
      difficulty: 'medium',
      definition:
        'Sitting in a big chair while snipping scissors trim your locks.',
    },
    {
      term: 'folding laundry',
      difficulty: 'medium',
      definition: 'Turning a heap of clean clothes into neat, tidy stacks.',
    },
    {
      term: 'vacuuming',
      difficulty: 'medium',
      definition:
        'Pushing a roaring machine over the carpet to suck up dust and crumbs.',
    },
    {
      term: 'shoveling snow',
      difficulty: 'medium',
      definition:
        'Scooping heavy white piles off the driveway after a winter storm.',
    },
    {
      term: 'hammering a nail',
      difficulty: 'medium',
      definition:
        'Banging a pointy metal pin into a board, hopefully missing your thumb.',
    },
    {
      term: 'chopping onions',
      difficulty: 'medium',
      definition:
        'Slicing a bulb on a cutting board while tears stream down your face.',
    },
    {
      term: 'flipping pancakes',
      difficulty: 'medium',
      definition:
        'Tossing flat golden breakfast cakes into the air with a frying pan.',
    },
    {
      term: 'cracking an egg',
      difficulty: 'medium',
      definition:
        'Tapping a shell on the edge of a bowl so the yolk plops out.',
    },
    {
      term: 'setting the table',
      difficulty: 'medium',
      definition: 'Laying out plates, forks, cups, and napkins before dinner.',
    },
    {
      term: 'feeding the ducks',
      difficulty: 'medium',
      definition:
        'Tossing bread crumbs to quacking birds at the edge of a pond.',
    },
    {
      term: 'pulling weeds',
      difficulty: 'medium',
      definition: 'Yanking unwanted plants out of a garden by their roots.',
      aliases: ['weeding'],
    },
    {
      term: 'sewing',
      difficulty: 'medium',
      definition:
        'Pushing a needle and thread in and out of fabric to stitch it together.',
    },
    {
      term: 'knitting',
      difficulty: 'medium',
      definition:
        'Clicking two long needles together to turn yarn into a cozy scarf.',
    },
    {
      term: 'sharpening a pencil',
      difficulty: 'medium',
      definition:
        'Twisting a writing stick in a little grinder until its tip is pointy again.',
    },
    {
      term: 'popping bubble wrap',
      difficulty: 'medium',
      definition:
        'Squeezing the little air pockets of packing plastic just to hear them snap.',
    },
    {
      term: 'hanging upside down',
      difficulty: 'medium',
      definition:
        'Dangling by your knees from a bar so your hair points at the ground.',
    },
    {
      term: 'packing a suitcase',
      difficulty: 'medium',
      definition:
        'Stuffing clothes into travel luggage, then sitting on it to zip it shut.',
    },
    {
      term: 'hailing a taxi',
      difficulty: 'medium',
      definition:
        'Stepping to the curb and waving an arm high to stop a yellow cab.',
      aliases: ['hailing a cab'],
    },
    {
      term: 'playing fetch',
      difficulty: 'medium',
      definition:
        'Throwing a stick or ball again and again for an eager dog to bring back.',
    },
    {
      term: 'tripping',
      difficulty: 'medium',
      definition:
        'Catching your foot on something and stumbling forward with arms flailing.',
    },
    {
      term: 'humming',
      difficulty: 'medium',
      definition: 'Making a tune with your lips closed, like mm-hmm-hmm.',
    },
    {
      term: 'meditating',
      difficulty: 'medium',
      definition:
        'Sitting cross-legged with eyes closed and hands on knees, calm and quiet.',
    },
    {
      term: 'blowing a kiss',
      difficulty: 'medium',
      definition:
        'Kissing your palm and puffing the pretend smooch toward someone far away.',
    },
    {
      term: 'stargazing',
      difficulty: 'medium',
      definition:
        'Lying on a blanket at night and looking up at the twinkling sky.',
    },
    {
      term: 'catching snowflakes',
      difficulty: 'medium',
      definition: 'Sticking out your tongue to grab falling winter flakes.',
    },

    // Hard
    {
      term: 'sleepwalking',
      difficulty: 'hard',
      definition:
        'Wandering around with your arms out while you are still asleep.',
    },
    {
      term: 'tightrope walking',
      difficulty: 'hard',
      definition:
        'Balancing step by step along a thin wire stretched high above the ground.',
    },
    {
      term: 'daydreaming',
      difficulty: 'hard',
      definition:
        'Staring off into space while your mind drifts to pleasant thoughts.',
    },
    {
      term: 'eavesdropping',
      difficulty: 'hard',
      definition:
        "Secretly listening to someone else's conversation, maybe with a glass on the wall.",
    },
    {
      term: 'multitasking',
      difficulty: 'hard',
      definition: 'Doing many different jobs at the same time.',
    },
    {
      term: 'waiting in line',
      difficulty: 'hard',
      definition: 'Standing behind other people until it is finally your turn.',
      aliases: ['standing in line'],
    },
    {
      term: 'counting sheep',
      difficulty: 'hard',
      definition:
        'Picturing fluffy animals hopping a fence one by one to fall asleep.',
    },
    {
      term: 'skipping stones',
      difficulty: 'hard',
      definition:
        'Flicking flat rocks across a pond so they bounce off the water.',
      aliases: ['skipping rocks'],
    },
    {
      term: 'blushing',
      difficulty: 'hard',
      definition:
        'Turning red in the cheeks because you feel shy or embarrassed.',
    },
    {
      term: 'shrugging',
      difficulty: 'hard',
      definition:
        "Lifting your shoulders and turning up your palms to say I don't know.",
    },
    {
      term: 'getting lost',
      difficulty: 'hard',
      definition:
        'Not knowing where you are or how to get back, maybe while holding a map.',
    },
    {
      term: 'photobombing',
      difficulty: 'hard',
      definition:
        "Sneaking into the background of someone else's picture to be silly.",
    },
    {
      term: 'gargling',
      difficulty: 'hard',
      definition:
        'Bubbling water in the back of your throat with your head tipped back.',
    },
    {
      term: 'throwing a tantrum',
      difficulty: 'hard',
      definition:
        'A child screaming, kicking, and flailing on the floor in a fit.',
      aliases: ['temper tantrum'],
    },
    {
      term: 'whispering',
      difficulty: 'hard',
      definition:
        "Talking very softly into someone's ear so others can't hear.",
    },
    {
      term: 'tiptoeing',
      difficulty: 'hard',
      definition:
        'Walking quietly on the very fronts of your feet so no one hears you.',
    },
    {
      term: 'slipping',
      difficulty: 'hard',
      definition:
        'Losing your footing on something slick, like a banana peel or ice.',
    },
    {
      term: 'rolling your eyes',
      difficulty: 'hard',
      definition:
        'Turning your gaze up and around to show you are annoyed or bored.',
      aliases: ['eye rolling'],
    },
    {
      term: 'getting dizzy',
      difficulty: 'hard',
      definition:
        "Spinning until the world seems to whirl and you can't stand up straight.",
    },
    {
      term: 'holding your breath',
      difficulty: 'hard',
      definition:
        'Puffing out your cheeks and keeping air in, like when going underwater.',
    },
    {
      term: 'passing a note',
      difficulty: 'hard',
      definition:
        'Secretly handing a folded message to a classmate during a lesson.',
    },
    {
      term: 'doing the worm',
      difficulty: 'hard',
      definition:
        'Flopping onto your belly and rippling your whole body across the dance floor like a wiggly bug.',
    },
    {
      term: 'doing the robot',
      difficulty: 'hard',
      definition:
        'Dancing in stiff, jerky moves with bent elbows like a clunky machine.',
    },
    {
      term: 'moonwalking',
      difficulty: 'hard',
      definition:
        'Gliding backward across the floor while your feet look like they are stepping forward.',
    },
    {
      term: 'playing dead',
      difficulty: 'hard',
      definition:
        'Flopping onto your back with your tongue out and eyes shut, like a possum.',
    },
    {
      term: 'hitchhiking',
      difficulty: 'hard',
      definition:
        'Standing by the road with your thumb stuck out, hoping a driver will give you a lift.',
    },
    {
      term: 'sneaking out',
      difficulty: 'hard',
      definition:
        'Climbing down a rope of knotted bedsheets from a bedroom window at night.',
    },
    {
      term: 'dozing off',
      difficulty: 'hard',
      definition:
        'Nodding your head slowly as you drift to sleep in a chair or at your desk.',
      aliases: ['falling asleep'],
    },
    {
      term: 'pouting',
      difficulty: 'hard',
      definition:
        'Pushing your bottom lip out and crossing your arms in a grumpy sulk.',
    },
    {
      term: 'twiddling your thumbs',
      difficulty: 'hard',
      definition:
        'Spinning your thumbs around each other because you have nothing to do.',
      aliases: ['twiddling thumbs'],
    },
    {
      term: 'window shopping',
      difficulty: 'hard',
      definition:
        'Strolling past store displays and gazing at things without buying anything.',
    },
    {
      term: 'making a wish',
      difficulty: 'hard',
      definition:
        'Squeezing your eyes shut and blowing a dandelion or tossing a coin into a well.',
    },
    {
      term: 'arguing',
      difficulty: 'hard',
      definition:
        'Two people pointing and shouting at each other with steam puffing from their ears.',
    },
    {
      term: 'pulling a tooth',
      difficulty: 'hard',
      definition:
        'Tying a string from a wobbly baby tooth to a doorknob and slamming the door.',
    },
    {
      term: 'showing off',
      difficulty: 'hard',
      definition:
        'Posing and bragging so everybody notices how great you think you are.',
    },
    {
      term: 'procrastinating',
      difficulty: 'hard',
      definition:
        'Playing on your phone while a huge pile of homework waits and the clock ticks.',
    },
    {
      term: 'rescuing a cat',
      difficulty: 'hard',
      definition:
        'Climbing a tall ladder to bring a stuck, meowing kitty down from a tree.',
    },
    {
      term: 'lip syncing',
      difficulty: 'hard',
      definition:
        'Mouthing the words to a song without making a sound while the music plays.',
      aliases: ['lip sync'],
    },
    {
      term: 'crowd surfing',
      difficulty: 'hard',
      definition:
        'Being passed along over the raised hands of a cheering concert audience.',
    },
    {
      term: 'jaywalking',
      difficulty: 'hard',
      definition:
        'Dashing across the middle of a busy street instead of using the crosswalk.',
    },
    {
      term: 'cloud watching',
      difficulty: 'hard',
      definition:
        'Lying in the grass spotting shapes like bunnies and dragons in the fluffy sky.',
    },
    {
      term: 'running late',
      difficulty: 'hard',
      definition:
        'Racing out the door with toast in your mouth while glancing at the clock.',
    },
    {
      term: 'hitting snooze',
      difficulty: 'hard',
      definition:
        'Slapping the alarm clock button to steal a few more minutes of sleep.',
    },
    {
      term: 'speed walking',
      difficulty: 'hard',
      definition:
        'Hurrying along with elbows pumping and hips wiggling, but never quite breaking into a jog.',
      aliases: ['power walking'],
    },
    {
      term: 'licking a stamp',
      difficulty: 'hard',
      definition:
        'Wetting the back of a little postage square with your tongue to mail a letter.',
    },
    {
      term: 'fainting',
      difficulty: 'hard',
      definition:
        'Pressing the back of your hand to your forehead and dramatically collapsing.',
      aliases: ['passing out'],
    },
    {
      term: 'singing off-key',
      difficulty: 'hard',
      definition:
        'Belting out a tune so badly that the notes come out wobbly and the dog howls.',
    },
    {
      term: 'yodeling',
      difficulty: 'hard',
      definition:
        'Warbling a high, flipping up-and-down song from the top of a snowy mountain.',
    },
    {
      term: 'shushing',
      difficulty: 'hard',
      definition:
        'Holding a finger to your lips and hissing at someone to be quiet.',
    },
    {
      term: 'mind reading',
      difficulty: 'hard',
      definition:
        'Pressing fingers to your temples and claiming to know what someone is thinking.',
      aliases: ['reading minds'],
    },
  ],
}
