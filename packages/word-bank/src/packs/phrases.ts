import type { WordPackData } from '../play/types'

/**
 * Curated `phrases` pack. Ids derive from `phrases/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const PHRASES_PACK: WordPackData = {
  id: 'phrases',
  words: [
    // Easy
    {
      term: 'thumbs up',
      difficulty: 'easy',
      definition:
        'A closed fist with one short digit sticking up, a sign that means yes or good job.',
    },
    {
      term: 'high five',
      difficulty: 'easy',
      definition:
        'Two people slapping their raised palms together to celebrate.',
    },
    {
      term: 'top dog',
      difficulty: 'easy',
      definition:
        'The boss or winner of a group, the one everybody else looks up to.',
    },
    {
      term: 'big cheese',
      difficulty: 'easy',
      definition:
        'The most important person in charge, like the boss of a whole company.',
    },
    {
      term: 'hot potato',
      difficulty: 'easy',
      definition:
        'A touchy problem that everybody wants to pass along to someone else fast.',
    },
    {
      term: 'heart of gold',
      difficulty: 'easy',
      definition:
        'A very kind and generous nature, like a friend who always helps others.',
    },
    {
      term: 'cash cow',
      difficulty: 'easy',
      definition:
        'Something that keeps bringing in lots of money, like a bestselling product.',
    },
    {
      term: 'pig out',
      difficulty: 'easy',
      definition:
        'To eat a huge amount of food all at once, like at an all-you-can-eat buffet.',
    },
    {
      term: 'sweet dreams',
      difficulty: 'easy',
      definition:
        'A cozy goodnight wish for someone who is about to fall asleep.',
    },
    {
      term: 'big mouth',
      difficulty: 'easy',
      definition: 'Someone who talks too much and can never keep a secret.',
    },
    {
      term: 'egghead',
      difficulty: 'easy',
      definition: 'A very brainy person who loves books, facts, and big ideas.',
    },
    {
      term: 'cool cat',
      difficulty: 'easy',
      definition: 'A calm, stylish person who never seems to get nervous.',
    },
    {
      term: 'crybaby',
      difficulty: 'easy',
      definition:
        'Someone who whines or sobs over every little thing that goes wrong.',
    },
    {
      term: 'bad apple',
      difficulty: 'easy',
      definition: 'One troublemaker who gives a whole group a bad name.',
    },
    {
      term: 'zip it',
      difficulty: 'easy',
      definition: 'A playful way to tell someone to stop talking right now.',
    },
    {
      term: 'love bug',
      difficulty: 'easy',
      definition:
        'A sweet, cuddly person, or the giddy feeling of falling for someone.',
    },
    {
      term: 'eagle eye',
      difficulty: 'easy',
      definition:
        'Super sharp eyesight that spots the tiniest detail from far away.',
    },
    {
      term: 'cat nap',
      difficulty: 'easy',
      definition: 'A short, light snooze in the middle of the day.',
    },
    {
      term: 'lucky duck',
      difficulty: 'easy',
      definition:
        'Someone who keeps getting good luck, like winning every raffle they enter.',
    },
    {
      term: 'hothead',
      difficulty: 'easy',
      definition:
        'Someone who loses their temper fast, drawn with flames shooting out of their scalp.',
    },
    {
      term: 'airhead',
      difficulty: 'easy',
      definition:
        'A scatterbrained person drawn with nothing but wind and clouds inside their skull.',
    },
    {
      term: 'scaredy-cat',
      difficulty: 'easy',
      definition:
        'A timid kitty shaking and hiding from something that is not scary at all.',
      aliases: ['fraidy-cat'],
    },
    {
      term: 'broken heart',
      difficulty: 'easy',
      definition:
        'A red love symbol cracked down the middle after a sad goodbye.',
    },
    {
      term: 'sleep tight',
      difficulty: 'easy',
      definition:
        'A bedtime wish, drawn literally as someone snoozing while squeezed by a belt.',
    },
    {
      term: 'beauty sleep',
      difficulty: 'easy',
      definition:
        'A snooze in curlers with cucumber slices on your eyes so you wake up looking fresh.',
    },
    {
      term: 'bright idea',
      difficulty: 'easy',
      definition:
        'A clever thought, shown as a glowing light bulb popping on above a head.',
    },
    {
      term: 'go bananas',
      difficulty: 'easy',
      definition:
        'To go wild with excitement, like a monkey flinging yellow fruit everywhere.',
    },
    {
      term: 'bird brain',
      difficulty: 'easy',
      definition:
        'A forgetful person drawn with a tiny chirping sparrow where their thoughts should be.',
    },
    {
      term: 'cherry on top',
      difficulty: 'easy',
      definition:
        'The little extra that makes something perfect, like the red fruit on a sundae.',
    },
    {
      term: 'pinky promise',
      difficulty: 'easy',
      definition:
        'Two people hooking their littlest fingers together to seal a vow.',
      aliases: ['pinky swear'],
    },
    {
      term: 'chatterbox',
      difficulty: 'easy',
      definition:
        'Someone who never stops talking, drawn as a box with a giant yapping mouth.',
    },
    {
      term: 'drama queen',
      difficulty: 'easy',
      definition:
        'A person who overreacts, drawn as a crowned royal swooning onto a couch.',
    },
    {
      term: "teacher's pet",
      difficulty: 'easy',
      definition:
        'The favorite student, drawn as a puppy sitting on the desk beside an apple.',
    },
    {
      term: 'class clown',
      difficulty: 'easy',
      definition:
        'The kid who cracks jokes during lessons, maybe wearing a red nose at a school desk.',
    },
    {
      term: 'silly goose',
      difficulty: 'easy',
      definition:
        'A playful nickname for a goofball, drawn as a honking bird in a party hat.',
    },
    {
      term: 'sleepyhead',
      difficulty: 'easy',
      definition:
        'A drowsy person yawning in pajamas and a nightcap, barely awake.',
    },
    {
      term: 'blockhead',
      difficulty: 'easy',
      definition:
        'A not-so-clever person drawn with a square wooden cube for a head.',
    },
    {
      term: 'lights out',
      difficulty: 'easy',
      definition:
        'Bedtime, when someone flips the switch and the room goes dark.',
    },
    {
      term: 'feeling blue',
      difficulty: 'easy',
      definition:
        'Being sad, drawn as a gloomy person colored in with a rain cloud overhead.',
    },
    {
      term: 'hot seat',
      difficulty: 'easy',
      definition:
        'A tough spot where everyone grills you with questions, drawn as a chair on fire.',
    },
    {
      term: 'happy camper',
      difficulty: 'easy',
      definition:
        'A cheerful, satisfied person grinning outside a tent by the campfire.',
    },
    {
      term: 'dog pile',
      difficulty: 'easy',
      definition:
        'A heap of people, or puppies, all jumping on top of one another.',
    },
    {
      term: 'cutie pie',
      difficulty: 'easy',
      definition:
        'A sweet nickname for someone adorable, drawn as a pastry with a big smile.',
    },
    {
      term: 'facepalm',
      difficulty: 'easy',
      definition:
        'Smacking your hand against your forehead when something is really silly.',
    },
    {
      term: 'fist bump',
      difficulty: 'easy',
      definition:
        'Two people tapping their knuckles together as a friendly greeting.',
    },
    {
      term: 'peace sign',
      difficulty: 'easy',
      definition: 'A hand holding up two fingers spread apart in a V shape.',
    },
    {
      term: 'tree hugger',
      difficulty: 'easy',
      definition:
        'Someone who loves nature, drawn wrapping their arms around a big trunk.',
    },
    {
      term: 'top banana',
      difficulty: 'easy',
      definition:
        'The boss of the bunch, drawn as a yellow fruit wearing a crown.',
    },
    {
      term: 'tough cookie',
      difficulty: 'easy',
      definition:
        'A strong, determined person, drawn as a baked treat flexing big muscles.',
    },

    // Medium
    {
      term: 'piece of cake',
      difficulty: 'medium',
      definition:
        'Something super easy to do, like a test you barely had to study for.',
    },
    {
      term: 'couch potato',
      difficulty: 'medium',
      definition:
        'A lazy person who spends hours lounging on the sofa watching shows.',
    },
    {
      term: 'time flies',
      difficulty: 'medium',
      definition:
        'The hours seem to zoom by, especially when you are having fun.',
    },
    {
      term: 'cold feet',
      difficulty: 'medium',
      definition:
        'Getting suddenly nervous and wanting to back out right before something big.',
    },
    {
      term: 'night owl',
      difficulty: 'medium',
      definition:
        'Someone who loves staying up very late and is most awake after dark.',
    },
    {
      term: 'early bird',
      difficulty: 'medium',
      definition: 'Someone who wakes up or shows up before everyone else.',
    },
    {
      term: 'bookworm',
      difficulty: 'medium',
      definition:
        'A person who loves reading and always has their nose in a novel.',
    },
    {
      term: 'busy bee',
      difficulty: 'medium',
      definition:
        'A person who is always hard at work, buzzing from one task to the next.',
    },
    {
      term: 'eager beaver',
      difficulty: 'medium',
      definition: 'Someone who is extremely excited and willing to work hard.',
    },
    {
      term: 'party animal',
      difficulty: 'medium',
      definition:
        'Someone who loves celebrations and is always the last to leave the dance floor.',
    },
    {
      term: 'copycat',
      difficulty: 'medium',
      definition:
        'Someone who imitates exactly what another person says or does.',
    },
    {
      term: 'smart cookie',
      difficulty: 'medium',
      definition: 'A clever person who figures things out quickly.',
    },
    {
      term: 'snail mail',
      difficulty: 'medium',
      definition:
        'Letters sent the slow way through the post office instead of by email.',
    },
    {
      term: 'bear hug',
      difficulty: 'medium',
      definition: 'A big, tight, squeezing embrace with both arms.',
    },
    {
      term: 'when pigs fly',
      difficulty: 'medium',
      definition: 'A joking way to say something will never, ever happen.',
    },
    {
      term: 'puppy dog eyes',
      difficulty: 'medium',
      definition:
        'A sad, pleading, wide-eyed look someone gives to get what they want.',
      aliases: ['puppy eyes'],
    },
    {
      term: 'butterfingers',
      difficulty: 'medium',
      definition: 'A clumsy person who keeps dropping things.',
    },
    {
      term: 'green thumb',
      difficulty: 'medium',
      definition:
        'A special talent for growing plants and keeping a garden healthy.',
    },
    {
      term: 'sweet tooth',
      difficulty: 'medium',
      definition: 'A strong love of candy, cake, and other sugary treats.',
    },
    {
      term: 'bad hair day',
      difficulty: 'medium',
      definition:
        'When everything goes wrong from the moment you wake up with a wild, messy mop on your head.',
    },
    {
      term: 'brainstorm',
      difficulty: 'medium',
      definition:
        'A burst of quick ideas, often shared by a group trying to solve a problem.',
    },
    {
      term: 'cliffhanger',
      difficulty: 'medium',
      definition:
        'A story that stops at the most exciting moment so you have to wait to find out what happens.',
    },
    {
      term: 'say cheese',
      difficulty: 'medium',
      definition:
        'What a photographer tells you so that you smile for the picture.',
    },
    {
      term: 'fingers crossed',
      difficulty: 'medium',
      definition: 'Hoping really hard that something will turn out well.',
      aliases: ['cross your fingers'],
    },
    {
      term: 'home sweet home',
      difficulty: 'medium',
      definition:
        'A happy saying about the comfort of being back in your own house.',
    },
    {
      term: 'tongue twister',
      difficulty: 'medium',
      definition:
        'A phrase that is very hard to say quickly, like she sells seashells.',
    },
    {
      term: 'glass half full',
      difficulty: 'medium',
      definition: 'Seeing the bright side of things instead of the bad side.',
    },
    {
      term: 'house of cards',
      difficulty: 'medium',
      definition:
        'A plan or setup so shaky that one small push could make it all collapse.',
    },
    {
      term: 'in a pickle',
      difficulty: 'medium',
      definition: 'Stuck in a tricky or awkward situation.',
    },
    {
      term: 'on cloud nine',
      difficulty: 'medium',
      definition: 'Feeling extremely happy, as if floating in the sky.',
      aliases: ['cloud nine'],
    },
    {
      term: 'black sheep',
      difficulty: 'medium',
      definition:
        'The one family member who is very different from all the others.',
    },
    {
      term: 'crocodile tears',
      difficulty: 'medium',
      definition: 'Fake crying that someone puts on to get sympathy.',
    },
    {
      term: 'bigwig',
      difficulty: 'medium',
      definition:
        'An important big shot, drawn wearing a ridiculously huge curly hairpiece.',
    },
    {
      term: 'sitting duck',
      difficulty: 'medium',
      definition:
        'An easy target, drawn as a quacking bird plopped in an armchair, just waiting.',
    },
    {
      term: 'hit the books',
      difficulty: 'medium',
      definition:
        'To study hard, drawn literally as someone boxing a stack of textbooks.',
    },
    {
      term: 'hit the road',
      difficulty: 'medium',
      definition:
        'To leave on a trip, drawn as someone punching the pavement with a suitcase nearby.',
    },
    {
      term: 'all thumbs',
      difficulty: 'medium',
      definition:
        'So clumsy that every finger on your hand seems to be a thumb.',
    },
    {
      term: 'tongue-tied',
      difficulty: 'medium',
      definition:
        'Too nervous to speak, drawn as a tongue twisted into a knot.',
    },
    {
      term: 'power nap',
      difficulty: 'medium',
      definition:
        'A quick recharge snooze, drawn as a sleeper plugged in like a battery.',
    },
    {
      term: 'cool beans',
      difficulty: 'medium',
      definition:
        'A way of saying awesome, drawn as legumes wearing sunglasses.',
    },
    {
      term: 'in hot water',
      difficulty: 'medium',
      definition:
        'In big trouble, drawn as someone sweating inside a boiling cooking pot.',
    },
    {
      term: 'in the doghouse',
      difficulty: 'medium',
      definition:
        "In trouble at home, drawn as a grown-up squeezed into a pet's backyard hut.",
    },
    {
      term: 'road hog',
      difficulty: 'medium',
      definition:
        'A rude driver taking up every lane, drawn as a pig behind the wheel of a car.',
    },
    {
      term: 'chicken out',
      difficulty: 'medium',
      definition:
        'To back down at the last second, like a clucking bird frozen on a diving board.',
    },
    {
      term: 'duck face',
      difficulty: 'medium',
      definition:
        'Pushing your lips out into a pout for a selfie, like a flat bill.',
    },
    {
      term: "bee's knees",
      difficulty: 'medium',
      definition:
        'Something excellent, drawn as a buzzing insect showing off fancy kneepads.',
    },
    {
      term: "cat's pajamas",
      difficulty: 'medium',
      definition:
        'Something wonderful, drawn as a kitty dressed in striped sleepwear.',
    },
    {
      term: 'cakewalk',
      difficulty: 'medium',
      definition:
        'Something super easy, drawn as a frosted dessert strolling along on little legs.',
    },
    {
      term: 'on the fence',
      difficulty: 'medium',
      definition:
        'Unable to pick a side, drawn as someone perched on top of a picket fence.',
    },
    {
      term: 'in a jam',
      difficulty: 'medium',
      definition:
        'Stuck in trouble, drawn as a person trapped in a jar of fruit spread.',
    },
    {
      term: 'seeing stars',
      difficulty: 'medium',
      definition:
        'Feeling dazed after a bonk on the head, with little twinkles circling around.',
    },
    {
      term: 'tickled pink',
      difficulty: 'medium',
      definition:
        'Very pleased, drawn as a rosy-cheeked person giggling under a feather.',
    },
    {
      term: 'hold your tongue',
      difficulty: 'medium',
      definition:
        'To stay quiet, drawn literally as someone pinching the tip of their tongue.',
    },
    {
      term: 'lend a hand',
      difficulty: 'medium',
      definition:
        'To help out, drawn as a person offering a spare hand from their pocket.',
    },
    {
      term: 'foot in mouth',
      difficulty: 'medium',
      definition:
        'Saying something embarrassing, drawn as someone chewing on their own shoe.',
    },
    {
      term: 'neck and neck',
      difficulty: 'medium',
      definition:
        'Tied in a close race, drawn as two giraffes crossing the finish line together.',
    },
    {
      term: 'pulling your leg',
      difficulty: 'medium',
      definition:
        "Joking with someone, drawn as a person literally tugging on a friend's ankle.",
      aliases: ['pulling my leg'],
    },
    {
      term: 'small talk',
      difficulty: 'medium',
      definition:
        'Chitchat about the weather, drawn as two tiny people with speech bubbles.',
    },
    {
      term: 'smarty-pants',
      difficulty: 'medium',
      definition:
        'A know-it-all, drawn as a pair of trousers wearing glasses and a graduation cap.',
    },
    {
      term: 'wet blanket',
      difficulty: 'medium',
      definition:
        'A party spoiler, drawn as a soggy, dripping quilt sulking at a celebration.',
    },
    {
      term: 'rock the boat',
      difficulty: 'medium',
      definition:
        'To stir up trouble, drawn as someone wobbling a rowboat while the others hang on.',
    },
    {
      term: 'raise the roof',
      difficulty: 'medium',
      definition:
        'To celebrate loudly, drawn as partygoers pushing the top of a house up into the air.',
    },
    {
      term: 'pack rat',
      difficulty: 'medium',
      definition:
        'Someone who keeps everything, drawn as a rodent buried under heaps of junk.',
    },
    {
      term: 'rat race',
      difficulty: 'medium',
      definition:
        'The busy daily grind, drawn as rodents in neckties sprinting with briefcases.',
    },
    {
      term: "snail's pace",
      difficulty: 'medium',
      definition:
        'Moving super slowly, drawn as a shelled critter inching past a speedometer.',
    },
    {
      term: 'bucket list',
      difficulty: 'medium',
      definition:
        'Big dreams to do someday, drawn as a pail with a long checklist inside.',
    },
    {
      term: 'money tree',
      difficulty: 'medium',
      definition:
        'Easy riches, drawn as a plant growing dollar bills instead of leaves.',
    },
    {
      term: 'penny pincher',
      difficulty: 'medium',
      definition:
        'Someone very stingy, drawn squeezing a tiny copper coin between two fingers.',
    },
    {
      term: 'rolling in dough',
      difficulty: 'medium',
      definition:
        'Very rich, drawn as someone tumbling happily on a heap of floury bread dough.',
    },
    {
      term: 'drop the ball',
      difficulty: 'medium',
      definition:
        'To mess up a task, drawn as a juggler watching one ball bounce away.',
    },
    {
      term: 'chill pill',
      difficulty: 'medium',
      definition:
        'A pretend medicine for calming down, drawn as a capsule wearing sunglasses.',
    },
    {
      term: 'no-brainer',
      difficulty: 'medium',
      definition:
        'A super easy choice, drawn as an empty skull with nothing rattling inside.',
    },
    {
      term: 'mind blown',
      difficulty: 'medium',
      definition:
        'Utterly amazed, drawn as a head with fireworks bursting out the top.',
    },
    {
      term: 'jaw-dropping',
      difficulty: 'medium',
      definition:
        'So amazing that your mouth falls open and your chin hits the floor.',
    },
    {
      term: 'air quotes',
      difficulty: 'medium',
      definition:
        'Wiggling two fingers on each hand beside your face to sound sarcastic.',
    },
    {
      term: 'off the hook',
      difficulty: 'medium',
      definition:
        'Free from trouble, drawn as a happy fish wriggling loose from a fishing line.',
    },
    {
      term: 'clam up',
      difficulty: 'medium',
      definition:
        'To suddenly go quiet, drawn as a person snapping shut inside a seashell.',
    },
    {
      term: 'bear with me',
      difficulty: 'medium',
      definition:
        'Please be patient, drawn as a big furry grizzly holding hands with a person.',
    },
    {
      term: 'mic drop',
      difficulty: 'medium',
      definition:
        'Letting the microphone fall to the stage after a perfect final line.',
    },
    {
      term: 'draw the line',
      difficulty: 'medium',
      definition:
        'To set a limit, drawn as someone chalking a stripe on the ground and saying no further.',
    },

    // Hard
    {
      term: 'break the ice',
      difficulty: 'hard',
      definition: 'Do or say something to make strangers feel less awkward.',
    },
    {
      term: 'spill the beans',
      difficulty: 'hard',
      definition: 'Accidentally tell a secret or give away a surprise.',
    },
    {
      term: 'hit the hay',
      difficulty: 'hard',
      definition: 'Go to bed for the night.',
    },
    {
      term: 'under the weather',
      difficulty: 'hard',
      definition: 'Feeling a little sick or not quite well.',
    },
    {
      term: 'over the moon',
      difficulty: 'hard',
      definition: 'Extremely happy and delighted about something.',
    },
    {
      term: 'on thin ice',
      difficulty: 'hard',
      definition:
        'In a risky spot where one more mistake will get you in trouble.',
    },
    {
      term: 'silver lining',
      difficulty: 'hard',
      definition: 'Something good hidden inside a bad situation.',
    },
    {
      term: 'rain check',
      difficulty: 'hard',
      definition:
        'A promise to do something another time when you cannot do it now.',
    },
    {
      term: 'snowball effect',
      difficulty: 'hard',
      definition:
        'When something small keeps growing bigger and faster on its own.',
    },
    {
      term: 'walking on eggshells',
      difficulty: 'hard',
      definition: 'Being extremely careful not to upset someone.',
      aliases: ['walk on eggshells'],
    },
    {
      term: 'wild goose chase',
      difficulty: 'hard',
      definition: 'A long, pointless search for something you will never find.',
    },
    {
      term: 'hold your horses',
      difficulty: 'hard',
      definition: 'Slow down and be patient for a moment.',
    },
    {
      term: 'monkey business',
      difficulty: 'hard',
      definition: 'Silly or sneaky behavior that causes mischief.',
    },
    {
      term: 'lone wolf',
      difficulty: 'hard',
      definition:
        'A person who prefers to do things by themselves rather than with a group.',
    },
    {
      term: 'social butterfly',
      difficulty: 'hard',
      definition:
        'A friendly person who loves chatting with everyone at a gathering.',
    },
    {
      term: 'underdog',
      difficulty: 'hard',
      definition: 'The player or team that everyone expects to lose.',
    },
    {
      term: "lion's share",
      difficulty: 'hard',
      definition: 'The biggest part of something, like most of the pizza.',
    },
    {
      term: 'herding cats',
      difficulty: 'hard',
      definition: 'Trying to organize a group that refuses to cooperate.',
    },
    {
      term: 'can of worms',
      difficulty: 'hard',
      definition:
        'A situation that creates lots of new problems once you start dealing with it.',
    },
    {
      term: 'third wheel',
      difficulty: 'hard',
      definition: 'The extra person tagging along with a couple on a date.',
    },
    {
      term: 'odd one out',
      difficulty: 'hard',
      definition: 'The single thing in a group that does not match the rest.',
      aliases: ['odd man out'],
    },
    {
      term: 'wallflower',
      difficulty: 'hard',
      definition:
        'A shy person who stands quietly by the side at a party or dance.',
    },
    {
      term: 'late bloomer',
      difficulty: 'hard',
      definition:
        'Someone who discovers their talent or grows up later than others.',
    },
    {
      term: 'all ears',
      difficulty: 'hard',
      definition: 'Listening very closely and eagerly.',
    },
    {
      term: 'two left feet',
      difficulty: 'hard',
      definition: 'Being very clumsy, especially when trying to dance.',
    },
    {
      term: 'head over heels',
      difficulty: 'hard',
      definition: 'Completely and happily in love with someone.',
    },
    {
      term: 'break a leg',
      difficulty: 'hard',
      definition: 'A way to wish a performer good luck before a show.',
    },
    {
      term: 'cold shoulder',
      difficulty: 'hard',
      definition:
        'Ignoring someone on purpose to show you are upset with them.',
    },
    {
      term: 'elbow grease',
      difficulty: 'hard',
      definition:
        'Hard physical effort, like scrubbing really hard to clean something.',
    },
    {
      term: 'food for thought',
      difficulty: 'hard',
      definition: 'An idea worth thinking about carefully.',
    },
    {
      term: 'train of thought',
      difficulty: 'hard',
      definition: 'The chain of ideas going through your mind at the moment.',
    },
    {
      term: 'tunnel vision',
      difficulty: 'hard',
      definition:
        'Focusing on one thing so much that you ignore everything around it.',
    },
    {
      term: "bird's-eye view",
      difficulty: 'hard',
      definition: 'Seeing something from high above, looking straight down.',
    },
    {
      term: 'outside the box',
      difficulty: 'hard',
      definition: 'Thinking in a new, creative way instead of the usual way.',
      aliases: ['think outside the box'],
    },
    {
      term: 'in a nutshell',
      difficulty: 'hard',
      definition: 'Said in just a few words, as a short summary.',
    },
    {
      term: 'burst your bubble',
      difficulty: 'hard',
      definition:
        "Ruin someone's happy belief by telling them a disappointing truth.",
    },
    {
      term: 'miss the boat',
      difficulty: 'hard',
      definition: 'Lose a chance because you waited too long.',
      aliases: ['missed the boat'],
    },
    {
      term: 'sink or swim',
      difficulty: 'hard',
      definition: 'Succeed or fail on your own with no help.',
    },
    {
      term: 'tie the knot',
      difficulty: 'hard',
      definition: 'Get married to the person you love.',
    },
    {
      term: 'cutting corners',
      difficulty: 'hard',
      definition:
        'Doing a job the quick, cheap, or lazy way instead of doing it right.',
      aliases: ['cut corners'],
    },
    {
      term: 'rock bottom',
      difficulty: 'hard',
      definition: 'The lowest, worst point that things can possibly reach.',
    },
    {
      term: 'rags to riches',
      difficulty: 'hard',
      definition: 'Going from being very poor to being very wealthy.',
    },
    {
      term: 'break the bank',
      difficulty: 'hard',
      definition: 'Cost so much that it uses up all your money.',
    },
    {
      term: 'packed like sardines',
      difficulty: 'hard',
      definition:
        'Squeezed tightly together with no room to move, as in a crowded elevator.',
    },
    {
      term: 'apples and oranges',
      difficulty: 'hard',
      definition: 'Two things so different that comparing them makes no sense.',
    },
    {
      term: 'sour grapes',
      difficulty: 'hard',
      definition:
        'Pretending you never wanted something after you failed to get it.',
    },
    {
      term: 'drawing a blank',
      difficulty: 'hard',
      definition:
        'Being unable to remember something, no matter how hard you try.',
      aliases: ['draw a blank'],
    },
    {
      term: 'knock on wood',
      difficulty: 'hard',
      definition:
        'Something people say, tapping a table, to keep their good luck going.',
    },
    {
      term: 'let off steam',
      difficulty: 'hard',
      definition:
        'Do something active or loud to release built-up anger or energy.',
      aliases: ['blow off steam'],
    },
    {
      term: 'green with envy',
      difficulty: 'hard',
      definition: 'Very jealous of what someone else has.',
    },
    {
      term: 'caught red-handed',
      difficulty: 'hard',
      definition: 'Spotted in the very act of doing something you should not.',
      aliases: ['red-handed'],
    },
    {
      term: 'backseat driver',
      difficulty: 'hard',
      definition:
        'A passenger who keeps bossing whoever is at the wheel about how to steer.',
    },
    {
      term: 'hang in there',
      difficulty: 'hard',
      definition: 'Keep going and do not give up when things get hard.',
    },
    {
      term: 'rise and shine',
      difficulty: 'hard',
      definition:
        'A cheerful way to tell someone to wake up and get out of bed.',
    },
    {
      term: 'dark horse',
      difficulty: 'hard',
      definition:
        'A surprise winner nobody expected, drawn as a black stallion pulling ahead in a race.',
    },
    {
      term: 'red herring',
      difficulty: 'hard',
      definition:
        'A false clue that sends you the wrong way, drawn as a red fish with an arrow.',
    },
    {
      term: 'chicken scratch',
      difficulty: 'hard',
      definition:
        'Messy, unreadable handwriting, as if a hen scribbled across the page.',
    },
    {
      term: 'breadwinner',
      difficulty: 'hard',
      definition:
        'The person who earns the money, drawn holding up a loaf like a trophy.',
    },
    {
      term: "you're toast",
      difficulty: 'hard',
      definition:
        'You are in big trouble, drawn as a terrified slice of bread popping out burnt.',
    },
    {
      term: 'hand-me-down',
      difficulty: 'hard',
      definition:
        'Old clothes passed from a big kid to a younger sibling, often way too baggy.',
    },
    {
      term: 'last straw',
      difficulty: 'hard',
      definition:
        'The final annoyance, drawn as one tiny stick landing on an overloaded camel.',
    },
    {
      term: 'carrot and stick',
      difficulty: 'hard',
      definition:
        'Rewards and pushes, drawn as a donkey chasing a veggie dangling from a pole.',
    },
    {
      term: 'bean counter',
      difficulty: 'hard',
      definition:
        'A fussy accountant, drawn as someone tallying tiny legumes one by one.',
    },
    {
      term: 'steal the show',
      difficulty: 'hard',
      definition:
        'To outshine everyone, drawn as someone running off with the whole stage.',
    },
    {
      term: 'second fiddle',
      difficulty: 'hard',
      definition:
        'Playing a lesser role, drawn as a violinist sitting behind the star player.',
    },
    {
      term: 'face the music',
      difficulty: 'hard',
      definition:
        'To accept the consequences, drawn as someone nervously standing before a blaring brass band.',
    },
    {
      term: 'bells and whistles',
      difficulty: 'hard',
      definition:
        'Fancy extras, drawn as a bike covered in dinging, honking, tooting gadgets.',
    },
    {
      term: 'swan song',
      difficulty: 'hard',
      definition:
        'A final performance, drawn as a graceful white bird singing on a stage.',
    },
    {
      term: 'pulling strings',
      difficulty: 'hard',
      definition:
        'Secretly controlling things, drawn as giant hands working a person like a puppet.',
    },
    {
      term: 'cry wolf',
      difficulty: 'hard',
      definition:
        'To raise a false alarm, like the shepherd boy who kept yelling about a beast.',
    },
    {
      term: 'word of mouth',
      difficulty: 'hard',
      definition:
        'News spreading as people whisper from one ear to the next down a line.',
    },
    {
      term: 'tongue in cheek',
      difficulty: 'hard',
      definition:
        'Joking while acting serious, drawn as a face with the tongue poking out one side.',
    },
    {
      term: 'middle of nowhere',
      difficulty: 'hard',
      definition:
        'A spot so remote there is nothing around, like one tiny house in an empty desert.',
    },
    {
      term: 'plot twist',
      difficulty: 'hard',
      definition:
        'A shocking surprise in a story, like the villain turning out to be the hero.',
    },
    {
      term: 'happy ending',
      difficulty: 'hard',
      definition:
        'When a story wraps up with everyone smiling, maybe riding off into the sunset.',
    },
  ],
}
