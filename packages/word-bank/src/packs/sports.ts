import type { WordPackData } from '../play/types'

/**
 * Curated `sports` pack. Ids derive from `sports/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const SPORTS_PACK: WordPackData = {
  id: 'sports',
  words: [
    // Easy
    {
      term: 'soccer ball',
      difficulty: 'easy',
      definition: 'A round black-and-white sphere you kick toward a goal.',
    },
    {
      term: 'basketball',
      difficulty: 'easy',
      definition:
        'A team game where players dribble and shoot an orange sphere through a high hoop.',
    },
    {
      term: 'baseball',
      difficulty: 'easy',
      definition:
        'A bat-and-glove team game where hitters run around four bases.',
    },
    {
      term: 'football',
      difficulty: 'easy',
      definition:
        'A tackle game played with a brown, pointy-ended oval you throw and carry.',
    },
    {
      term: 'tennis',
      difficulty: 'easy',
      definition:
        'A game where players swing rackets to hit a fuzzy yellow ball over a net.',
    },
    {
      term: 'golf',
      difficulty: 'easy',
      definition:
        'A game of hitting a small white ball with clubs into faraway holes.',
    },
    {
      term: 'bowling',
      difficulty: 'easy',
      definition:
        'A game of rolling a heavy ball down a lane to knock over ten pins.',
    },
    {
      term: 'hockey',
      difficulty: 'easy',
      definition:
        'A game on ice where players with long sticks slap a puck into a net.',
      aliases: ['ice hockey'],
    },
    {
      term: 'swimming',
      difficulty: 'easy',
      definition:
        'Moving through water by kicking your legs and stroking with your arms.',
    },
    {
      term: 'surfing',
      difficulty: 'easy',
      definition:
        'Riding a breaking ocean wave while standing on a long board.',
    },
    {
      term: 'skiing',
      difficulty: 'easy',
      definition: 'Gliding down a snowy mountain on two long, narrow boards.',
    },
    {
      term: 'fishing',
      difficulty: 'easy',
      definition:
        'Trying to catch something from a lake with a rod, a line, and a baited hook.',
    },
    {
      term: 'skateboard',
      difficulty: 'easy',
      definition:
        'A short plank on four small wheels that you ride standing up.',
    },
    {
      term: 'roller skate',
      difficulty: 'easy',
      definition: 'A boot with four wheels on the bottom for rolling along.',
    },
    {
      term: 'ice skate',
      difficulty: 'easy',
      definition:
        'A boot with a thin metal blade underneath for gliding on a frozen rink.',
    },
    {
      term: 'jump rope',
      difficulty: 'easy',
      definition:
        'A long cord you swing over your head and hop over again and again.',
    },
    {
      term: 'dumbbell',
      difficulty: 'easy',
      definition:
        'A short bar with a heavy weight on each end, lifted for exercise.',
    },
    {
      term: 'whistle',
      difficulty: 'easy',
      definition:
        'A small tool you blow into to make a sharp, shrill sound, used by coaches.',
    },
    {
      term: 'trophy',
      difficulty: 'easy',
      definition: 'A shiny cup-shaped prize, often gold, given to a winner.',
    },
    {
      term: 'medal',
      difficulty: 'easy',
      definition:
        "A metal disk on a ribbon that is hung around a winner's neck.",
      aliases: ['gold medal'],
    },
    {
      term: 'dice',
      difficulty: 'easy',
      definition:
        'Small cubes with one to six dots on each side, rolled in board games.',
    },
    {
      term: 'playing card',
      difficulty: 'easy',
      definition:
        'One of a deck of fifty-two printed with hearts, spades, clubs, or diamonds.',
    },
    {
      term: 'jigsaw puzzle',
      difficulty: 'easy',
      definition:
        'A picture cut into many interlocking pieces that you fit back together.',
      aliases: ['puzzle'],
    },
    {
      term: 'tic-tac-toe',
      difficulty: 'easy',
      definition:
        'A pencil game of Xs and Os where you try to get three in a row.',
    },
    {
      term: 'seesaw',
      difficulty: 'easy',
      definition:
        'A long plank balanced in the middle that two kids ride up and down.',
      aliases: ['teeter-totter'],
    },
    {
      term: 'swing set',
      difficulty: 'easy',
      definition:
        'A playground frame with seats hanging from chains for swooping back and forth.',
      aliases: ['swing'],
    },
    {
      term: 'hopscotch',
      difficulty: 'easy',
      definition:
        'A playground game of hopping through chalk squares after tossing a stone.',
    },
    {
      term: 'beach ball',
      difficulty: 'easy',
      definition:
        'A big, light, blow-up toy with colorful stripes, tossed around at the shore.',
    },
    {
      term: 'push-up',
      difficulty: 'easy',
      definition:
        'An exercise of lowering and raising your body with your arms while facing the floor.',
    },
    {
      term: 'domino',
      difficulty: 'easy',
      definition:
        'A small black tile with white dots, often lined up to topple in a row.',
    },
    {
      term: 'trampoline',
      difficulty: 'easy',
      definition: 'A stretchy mat on a frame for bouncing.',
    },
    {
      term: 'baseball bat',
      difficulty: 'easy',
      definition:
        'A long wooden stick, thick at one end, that a hitter swings at the pitch.',
    },
    {
      term: 'baseball glove',
      difficulty: 'easy',
      definition: 'A big leather mitt worn on one hand for catching fly balls.',
      aliases: ['baseball mitt', 'mitt'],
    },
    {
      term: 'golf club',
      difficulty: 'easy',
      definition:
        'A long metal stick with a flat heavy head for whacking a little white ball down the fairway.',
    },
    {
      term: 'snowboard',
      difficulty: 'easy',
      definition:
        'A single wide board strapped to both boots for carving down snowy slopes sideways.',
    },
    {
      term: 'yo-yo',
      difficulty: 'easy',
      definition:
        'A spool on a string that zips down and climbs back up to your hand.',
    },
    {
      term: 'spinning top',
      difficulty: 'easy',
      definition:
        'A pointy toy you twist with your fingers so it whirls on its tip until it wobbles over.',
      aliases: ['top'],
    },
    {
      term: 'slide',
      difficulty: 'easy',
      definition:
        'A slippery slanted chute at the playground that kids whoosh down after climbing the ladder.',
    },
    {
      term: 'board game',
      difficulty: 'easy',
      definition:
        'A box of cards, dice, and little pieces moved around a printed path on the kitchen table.',
    },
    {
      term: 'checkers',
      difficulty: 'easy',
      definition:
        'A game of red and black discs that hop diagonally over each other across a checkered board.',
      aliases: ['draughts'],
    },
    {
      term: 'maze',
      difficulty: 'easy',
      definition:
        'A twisty puzzle of paths and dead ends that you trace with a pencil to find the way out.',
    },
    {
      term: 'stopwatch',
      difficulty: 'easy',
      definition:
        'A round handheld timer with a button on top that a coach clicks at the start of a race.',
    },
    {
      term: 'snorkel',
      difficulty: 'easy',
      definition:
        'A bendy tube clipped to a swim mask so you can breathe while floating face-down.',
    },
    {
      term: 'flippers',
      difficulty: 'easy',
      definition:
        'Long rubber fins worn on your feet that make you swim fast and walk like a duck.',
      aliases: ['swim fins'],
    },
    {
      term: 'sit-up',
      difficulty: 'easy',
      definition:
        'An exercise of lying on your back with bent knees and lifting your chest up toward them.',
    },
    {
      term: 'pull-up',
      difficulty: 'easy',
      definition:
        'An exercise of hanging from a bar and hauling your chin up over it with your arms.',
    },
    {
      term: 'goalie',
      difficulty: 'easy',
      definition:
        'The player guarding the net with big padded gloves, diving to block every shot.',
      aliases: ['goalkeeper'],
    },
    {
      term: 'punching bag',
      difficulty: 'easy',
      definition:
        'A heavy hanging sack that boxers hit again and again to train.',
    },
    {
      term: 'crossword',
      difficulty: 'easy',
      definition:
        'A grid of black and white squares that you fill in letter by letter from clues.',
    },
    {
      term: 'tire swing',
      difficulty: 'easy',
      definition:
        'An old rubber tire hanging from a tree branch on a rope for kids to sit in and twirl.',
    },
    {
      term: 'water wings',
      difficulty: 'easy',
      definition:
        'Little blow-up armbands that keep kids bobbing safely in the pool.',
      aliases: ['floaties'],
    },
    {
      term: 'bingo',
      difficulty: 'easy',
      definition:
        'A game of crossing off numbers on a card as they are called and shouting the winning word.',
    },
    {
      term: 'blue ribbon',
      difficulty: 'easy',
      definition:
        'A rosette prize with dangling tails pinned on the winner of a county fair contest.',
    },
    {
      term: 'handstand',
      difficulty: 'easy',
      definition:
        'Balancing upside down on your palms with your legs pointing straight at the sky.',
    },
    {
      term: 'tag',
      difficulty: 'easy',
      definition:
        'A chasing game where whoever is it must touch another player to pass the job on.',
    },
    {
      term: 'merry-go-round',
      difficulty: 'easy',
      definition:
        'A spinning playground platform with handlebars that kids push faster and faster, then jump on.',
    },
    {
      term: 'podium',
      difficulty: 'easy',
      definition:
        'Three stepped blocks where the first, second, and third place winners stand to get medals.',
    },
    {
      term: 'basketball hoop',
      difficulty: 'easy',
      definition:
        'A metal ring with a dangling net bolted to a backboard high above the court.',
    },
    {
      term: 'checkered flag',
      difficulty: 'easy',
      definition:
        'A black-and-white squared banner waved when the winning race car crosses the line.',
    },

    // Medium
    {
      term: 'volleyball',
      difficulty: 'medium',
      definition:
        'A team game of hitting a ball back and forth over a high net with your hands.',
    },
    {
      term: 'dodgeball',
      difficulty: 'medium',
      definition:
        'A gym-class game of throwing soft balls at the other team while they duck.',
    },
    {
      term: 'table tennis',
      difficulty: 'medium',
      definition:
        'A fast indoor game of bouncing a tiny ball over a low net with paddles.',
      aliases: ['ping pong'],
    },
    {
      term: 'badminton',
      difficulty: 'medium',
      definition:
        'A racket game of hitting a feathered shuttlecock high over a net.',
    },
    {
      term: 'archery',
      difficulty: 'medium',
      definition: 'The sport of shooting arrows from a bow at a round target.',
      aliases: ['bow and arrow'],
    },
    {
      term: 'karate',
      difficulty: 'medium',
      definition:
        'A martial art of fast kicks, chops, and blocks, often with a colored belt.',
    },
    {
      term: 'boxing glove',
      difficulty: 'medium',
      definition: 'A big padded mitt worn for punching in a ring.',
    },
    {
      term: 'scuba diving',
      difficulty: 'medium',
      definition: 'Swimming deep underwater with an air tank and a mask.',
      aliases: ['scuba'],
    },
    {
      term: 'rock climbing',
      difficulty: 'medium',
      definition:
        'Scaling a steep wall or cliff using your hands, feet, and ropes.',
    },
    {
      term: 'yoga',
      difficulty: 'medium',
      definition: 'Exercise of stretching into slow, balanced poses on a mat.',
    },
    {
      term: 'treadmill',
      difficulty: 'medium',
      definition:
        'An exercise machine with a moving belt you walk or run on in place.',
    },
    {
      term: 'jumping jack',
      difficulty: 'medium',
      definition:
        'An exercise of hopping while swinging your arms and legs out and in.',
    },
    {
      term: 'cartwheel',
      difficulty: 'medium',
      definition:
        'Rolling sideways over your hands with your legs swinging overhead.',
    },
    {
      term: 'balance beam',
      difficulty: 'medium',
      definition: 'A narrow raised rail that gymnasts walk, leap, and flip on.',
    },
    {
      term: 'hurdle',
      difficulty: 'medium',
      definition: 'A small fence that runners leap over in a track race.',
    },
    {
      term: 'finish line',
      difficulty: 'medium',
      definition:
        'The marked end of a race where runners break a ribbon of tape.',
    },
    {
      term: 'diving board',
      difficulty: 'medium',
      definition:
        'A springy plank above a pool that swimmers bounce off before plunging in.',
    },
    {
      term: 'scoreboard',
      difficulty: 'medium',
      definition: "A big lit-up sign showing each team's points during a game.",
    },
    {
      term: 'dartboard',
      difficulty: 'medium',
      definition:
        'A round, numbered wall target that players throw small feathered pins at.',
      aliases: ['darts'],
    },
    {
      term: 'pool table',
      difficulty: 'medium',
      definition:
        'A felt-topped game surface with six pockets where you sink balls with a cue stick.',
      aliases: ['billiard table'],
    },
    {
      term: 'mini golf',
      difficulty: 'medium',
      definition:
        'A putting game played on small, silly courses with ramps, tunnels, and windmills.',
      aliases: ['miniature golf'],
    },
    {
      term: 'chess',
      difficulty: 'medium',
      definition:
        'A board game where kings, queens, knights, and pawns try to trap the enemy king.',
    },
    {
      term: 'pogo stick',
      difficulty: 'medium',
      definition:
        'A spring-loaded pole with foot pegs that you bounce around on.',
    },
    {
      term: 'monkey bars',
      difficulty: 'medium',
      definition:
        'A playground ladder overhead that kids swing along hand over hand.',
    },
    {
      term: 'arm wrestling',
      difficulty: 'medium',
      definition:
        "Two people locking hands on a table, each trying to force the other's wrist down.",
    },
    {
      term: 'boomerang',
      difficulty: 'medium',
      definition:
        'A curved throwing stick that spins through the air and flies back to you.',
    },
    {
      term: 'air hockey',
      difficulty: 'medium',
      definition:
        'A table game of smacking a gliding puck toward a slot with round paddles.',
    },
    {
      term: 'marbles',
      difficulty: 'medium',
      definition:
        'A game of flicking small glass balls to knock others out of a circle.',
    },
    {
      term: 'kickball',
      difficulty: 'medium',
      definition:
        'A playground game like baseball where you boot a big rubber ball and run the bases.',
    },
    {
      term: 'tetherball',
      difficulty: 'medium',
      definition:
        'A ball tied to a tall pole by a rope that two players whack around in opposite directions.',
    },
    {
      term: 'four square',
      difficulty: 'medium',
      definition:
        'A playground game of bouncing a ball between players standing in a chalk grid of four boxes.',
    },
    {
      term: 'zip line',
      difficulty: 'medium',
      definition:
        'A cable stretched between two high points that you whiz down while hanging from a pulley.',
    },
    {
      term: 'pool noodle',
      difficulty: 'medium',
      definition:
        'A long, bendy foam tube that swimmers float on, wear like a necklace, or bonk each other with.',
    },
    {
      term: 'doggy paddle',
      difficulty: 'medium',
      definition:
        'A clumsy swimming stroke of churning all four limbs with your head held high like a puppy.',
      aliases: ['dog paddle'],
    },
    {
      term: 'cannonball',
      difficulty: 'medium',
      definition:
        'A jump into the pool hugging your knees to make the biggest splash possible.',
    },
    {
      term: 'somersault',
      difficulty: 'medium',
      definition:
        'Tucking your head and rolling forward heels over head across a gym mat.',
      aliases: ['forward roll'],
    },
    {
      term: 'backflip',
      difficulty: 'medium',
      definition:
        'A jump where you spin all the way over backward in the air and land on your feet.',
    },
    {
      term: 'splits',
      difficulty: 'medium',
      definition:
        'Sliding your legs apart in opposite directions until they lie flat on the floor.',
    },
    {
      term: 'weightlifting',
      difficulty: 'medium',
      definition:
        'Hoisting a long bar loaded with heavy round plates over your head while grunting.',
    },
    {
      term: 'kettlebell',
      difficulty: 'medium',
      definition:
        'A heavy iron ball with a handle on top, swung between your legs at the gym.',
    },
    {
      term: 'medicine ball',
      difficulty: 'medium',
      definition:
        'A heavy leather exercise ball that gym partners toss back and forth with a grunt.',
    },
    {
      term: 'foam finger',
      difficulty: 'medium',
      definition:
        'A giant pointing hand made of spongy material that a fan waves in the stands.',
    },
    {
      term: 'half-pipe',
      difficulty: 'medium',
      definition:
        'A U-shaped ramp where skaters roll back and forth and launch into the air off the edges.',
    },
    {
      term: 'bobsled',
      difficulty: 'medium',
      definition:
        'A sleek racing sled with a team of riders crammed inside, rocketing down an icy chute.',
      aliases: ['bobsleigh'],
    },
    {
      term: 'sumo wrestling',
      difficulty: 'medium',
      definition:
        'Two huge athletes in thick belts shoving each other out of a sandy ring.',
      aliases: ['sumo'],
    },
    {
      term: 'black belt',
      difficulty: 'medium',
      definition:
        "The dark strip tied around a karate expert's waist, showing the highest rank.",
    },
    {
      term: 'claw machine',
      difficulty: 'medium',
      definition:
        'An arcade box full of stuffed toys where a wobbly metal grabber always drops the prize.',
      aliases: ['claw game', 'crane game'],
    },
    {
      term: 'pinball',
      difficulty: 'medium',
      definition:
        'An arcade game of flipping a silver ball around bumpers and lights on a slanted table.',
    },
    {
      term: 'foosball',
      difficulty: 'medium',
      definition:
        'A table game of spinning rods lined with little plastic players that kick a tiny ball.',
      aliases: ['table football', 'table soccer'],
    },
    {
      term: 'ring toss',
      difficulty: 'medium',
      definition:
        'A fair game of throwing hoops to land them around the necks of glass bottles.',
    },
    {
      term: 'egg toss',
      difficulty: 'medium',
      definition:
        'A picnic game where partners lob a raw egg back and forth, stepping farther apart each time.',
    },
    {
      term: 'snakes and ladders',
      difficulty: 'medium',
      definition:
        'A board game where climbing rungs speeds you ahead and sliding down a serpent sends you back.',
    },
    {
      term: 'rodeo',
      difficulty: 'medium',
      definition:
        'A show where cowboys try to stay on a bucking bronco or rope a running calf.',
    },
    {
      term: 'red card',
      difficulty: 'medium',
      definition:
        'The colored card a soccer referee holds up high to send a player off the field.',
    },
    {
      term: 'high jump',
      difficulty: 'medium',
      definition:
        'Leaping backward over a raised bar and flopping onto a big cushy mat.',
    },
    {
      term: 'shoulder pads',
      difficulty: 'medium',
      definition:
        'Bulky padded armor worn under a football jersey that makes players look huge.',
    },

    // Hard
    {
      term: 'tug of war',
      difficulty: 'hard',
      definition: 'Two teams pulling opposite ends of a rope.',
    },
    {
      term: 'hole in one',
      difficulty: 'hard',
      definition: 'Sinking a golf ball in the cup with your very first stroke.',
    },
    {
      term: 'sack race',
      difficulty: 'hard',
      definition:
        'A contest where kids stand in cloth bags and hop toward the finish.',
    },
    {
      term: 'three-legged race',
      difficulty: 'hard',
      definition:
        'A contest where partners tie two of their legs together and run as a team.',
    },
    {
      term: 'relay race',
      difficulty: 'hard',
      definition:
        'A team contest where runners take turns, passing a baton to the next.',
    },
    {
      term: 'musical chairs',
      difficulty: 'hard',
      definition:
        'A party game of circling seats and grabbing one when the song stops.',
    },
    {
      term: 'duck duck goose',
      difficulty: 'hard',
      definition:
        'A circle game where one kid taps heads and the chosen one gives chase.',
    },
    {
      term: 'rock paper scissors',
      difficulty: 'hard',
      definition:
        'A hand game where a fist, a flat palm, or two fingers decides the winner.',
    },
    {
      term: 'thumb war',
      difficulty: 'hard',
      definition:
        "Two players clasp hands and try to pin down the other's short wiggling finger.",
      aliases: ['thumb wrestling'],
    },
    {
      term: 'limbo',
      difficulty: 'hard',
      definition:
        'A party game of bending backward to pass under a bar that keeps getting lower.',
    },
    {
      term: 'water skiing',
      difficulty: 'hard',
      definition:
        'Being towed behind a speedboat while standing on long boards over a lake.',
    },
    {
      term: 'bungee jumping',
      difficulty: 'hard',
      definition:
        'Leaping off a high bridge while tied to a long stretchy cord.',
    },
    {
      term: 'pole vault',
      difficulty: 'hard',
      definition:
        'Planting a long bendy rod to fling yourself over a very high bar.',
    },
    {
      term: 'slam dunk',
      difficulty: 'hard',
      definition: 'Leaping up and jamming a basketball down through the hoop.',
    },
    {
      term: 'home run',
      difficulty: 'hard',
      definition:
        'A hit that sends the baseball out of the park so the batter can circle every base.',
    },
    {
      term: 'touchdown',
      difficulty: 'hard',
      definition:
        'Carrying the football into the end zone to score six points.',
    },
    {
      term: 'hide and seek',
      difficulty: 'hard',
      definition:
        'A game where one player counts while everyone else finds secret spots.',
    },
    {
      term: 'leapfrog',
      difficulty: 'hard',
      definition:
        "A game of vaulting over a crouching friend's back with your legs spread.",
    },
    {
      term: 'snowball fight',
      difficulty: 'hard',
      definition:
        'A playful winter battle of packing and hurling icy white clumps at friends.',
    },
    {
      term: 'jousting',
      difficulty: 'hard',
      definition:
        'Two knights on horses charging at each other with long lances.',
    },
    {
      term: 'belly flop',
      difficulty: 'hard',
      definition:
        'A painful dive where you smack the water tummy-first with a giant slap.',
    },
    {
      term: 'photo finish',
      difficulty: 'hard',
      definition:
        'A race so close that judges need a snapshot to see whose nose crossed the line first.',
    },
    {
      term: 'victory lap',
      difficulty: 'hard',
      definition:
        'A winner jogging one more slow circle around the track, waving a flag to the cheering crowd.',
    },
    {
      term: 'chest bump',
      difficulty: 'hard',
      definition:
        'Two teammates leaping up and smashing their chests together to celebrate a big play.',
    },
    {
      term: 'trick shot',
      difficulty: 'hard',
      definition:
        'A wild throw that bounces off a wall, a chair, and a dog before dropping into the cup.',
    },
    {
      term: 'hat trick',
      difficulty: 'hard',
      definition:
        'Scoring three goals in one game, so happy fans toss their caps onto the ice.',
    },
    {
      term: 'own goal',
      difficulty: 'hard',
      definition:
        'Accidentally kicking the ball into your own net while the other team cheers.',
    },
    {
      term: 'gutter ball',
      difficulty: 'hard',
      definition:
        'A bowling roll that veers off into the side channel and knocks down zero pins.',
    },
    {
      term: 'participation trophy',
      difficulty: 'hard',
      definition:
        'A shiny prize every single player gets just for showing up, even the last-place team.',
    },
    {
      term: 'sore loser',
      difficulty: 'hard',
      definition:
        'A player who flips the game board and stomps off after coming in last.',
    },
    {
      term: 'floor is lava',
      difficulty: 'hard',
      definition:
        'A game where everyone leaps between couches and pillows so their feet never touch the ground.',
    },
    {
      term: 'dunk tank',
      difficulty: 'hard',
      definition:
        'A carnival seat over a pool of water that drops you in when someone hits the target.',
    },
    {
      term: 'scavenger hunt',
      difficulty: 'hard',
      definition:
        'A game of racing around with a checklist to find a rubber duck, a red leaf, and a lost mitten.',
    },
    {
      term: 'capture the flag',
      difficulty: 'hard',
      definition:
        'Two teams sneaking into enemy territory to grab a banner and race it back home without getting tagged.',
    },
    {
      term: 'pin the tail',
      difficulty: 'hard',
      definition:
        'A blindfolded party game of sticking a paper tail onto a donkey poster, usually in the wrong spot.',
    },
    {
      term: 'charades',
      difficulty: 'hard',
      definition:
        'A party game of acting out a word without talking while your team shouts guesses.',
    },
    {
      term: 'egg-and-spoon race',
      difficulty: 'hard',
      definition:
        'A race of running carefully with a wobbly egg balanced on a spoon held out in front.',
    },
    {
      term: 'wheelbarrow race',
      difficulty: 'hard',
      definition:
        'A race where one kid walks on their hands while a partner holds their ankles and steers.',
    },
    {
      term: 'obstacle course',
      difficulty: 'hard',
      definition:
        'A race through stacked tires, rope walls, mud pits, and crawl tunnels.',
    },
    {
      term: 'marathon',
      difficulty: 'hard',
      definition:
        'A grueling footrace of more than twenty-six miles, with runners grabbing water cups along the way.',
    },
    {
      term: 'curling',
      difficulty: 'hard',
      definition:
        'An ice sport of sliding a heavy granite stone toward a bullseye while teammates sweep like mad.',
    },
    {
      term: 'ski jump',
      difficulty: 'hard',
      definition:
        'Zooming down a steep ramp on skis and soaring through the air before landing far below.',
    },
    {
      term: 'huddle',
      difficulty: 'hard',
      definition:
        'A team bending into a tight circle, arms around shoulders, to whisper the next play.',
    },
    {
      term: 'staring contest',
      difficulty: 'hard',
      definition:
        'Two people locking eyes nose to nose, each trying not to blink or giggle first.',
    },
    {
      term: 'water balloon fight',
      difficulty: 'hard',
      definition:
        'A summer battle of lobbing squishy, wobbly blobs of rubber that burst and soak everyone.',
    },
  ],
}
