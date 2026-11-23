import type { WordPackData } from '../play/types'

/**
 * Curated `technology` pack, a subcategory of Science. Ids derive from
 * `technology/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead. Words that came from `space-science` keep their old ids
 * through `LEGACY_WORD_IDS`.
 */
export const TECHNOLOGY_PACK: WordPackData = {
  id: 'technology',
  words: [
    // Easy
    {
      term: 'robot',
      difficulty: 'easy',
      definition:
        'A machine built to move and do jobs on its own, sometimes shaped like a person.',
    },
    {
      term: 'light bulb',
      difficulty: 'easy',
      definition: 'A glass globe that glows when electricity runs through it.',
    },
    {
      term: 'computer',
      difficulty: 'easy',
      definition:
        'A screen, keyboard and mouse on a desk, ready for typing, browsing and games.',
    },
    {
      term: 'keyboard',
      difficulty: 'easy',
      definition:
        'The flat tray of letter and number keys you tap to type onto a screen.',
    },
    {
      term: 'printer',
      difficulty: 'easy',
      definition:
        'A desktop machine that whirs and slowly spits out paper copies of what is on your screen.',
    },
    {
      term: 'speaker',
      difficulty: 'easy',
      definition:
        'A box with round cones on the front that booms out music and sound.',
    },
    {
      term: 'mouse pad',
      difficulty: 'easy',
      definition:
        'The squishy flat mat on a desk that a computer mouse slides around on.',
    },
    {
      term: 'video game',
      difficulty: 'easy',
      definition:
        'Steering a little hero across a screen with a controller, jumping for coins and dodging monsters.',
    },
    {
      term: 'joystick',
      difficulty: 'easy',
      definition:
        'A stick on a little base that you wiggle to steer a game or a plane.',
    },
    {
      term: 'tablet',
      difficulty: 'easy',
      definition:
        'A thin, flat touchscreen bigger than a phone, made for drawing, reading and watching shows.',
    },
    {
      term: 'earbuds',
      difficulty: 'easy',
      definition:
        'Tiny speakers that tuck inside your ears so only you can hear the music.',
      aliases: ['earphones'],
    },
    {
      term: 'power button',
      difficulty: 'easy',
      definition:
        'The circle with a little line poking out the top that switches a gadget on and off.',
    },
    {
      term: 'antenna',
      difficulty: 'easy',
      definition:
        'A metal rod or wire sticking up from a roof or radio to catch signals from the air.',
    },
    {
      term: 'CD',
      difficulty: 'easy',
      definition:
        'A shiny rainbow-silver disc with a hole in the middle that stores music or movies.',
      aliases: ['compact disc', 'DVD'],
    },
    {
      term: 'play button',
      difficulty: 'easy',
      definition: 'The sideways triangle you tap to start a song or a video.',
    },
    {
      term: 'hashtag',
      difficulty: 'easy',
      definition:
        'The tic-tac-toe-shaped symbol people stick in front of a word in an online post.',
    },
    {
      term: 'barcode',
      difficulty: 'easy',
      definition:
        'A row of black stripes of different widths that beeps when a store scanner reads it.',
    },
    {
      term: 'robot dog',
      difficulty: 'easy',
      definition:
        'A metal pup with glowing eyes and a wagging antenna tail that fetches on command.',
    },
    {
      term: 'webcam',
      difficulty: 'easy',
      definition:
        'A tiny camera clipped to the top of a screen so friends can see you during a chat.',
    },
    {
      term: 'satellite dish',
      difficulty: 'easy',
      definition:
        'A big bowl-shaped antenna on a roof that catches TV signals beamed from space.',
    },
    {
      term: 'smartwatch',
      difficulty: 'easy',
      definition:
        'A wristwatch with a tiny touchscreen that shows messages, step counts and your heartbeat.',
    },
    {
      term: 'phone charger',
      difficulty: 'easy',
      definition:
        'The cord and plug that fill a phone back up when its power runs low.',
      aliases: ['charger'],
    },
    {
      term: 'emoji',
      difficulty: 'easy',
      definition:
        'A tiny cartoon face, heart or thumbs-up that people tuck into text messages.',
    },
    {
      term: 'laser pointer',
      difficulty: 'easy',
      definition:
        'A pen-sized gadget that shines a little red dot, perfect for making a cat pounce.',
    },
    {
      term: 'USB stick',
      difficulty: 'easy',
      definition:
        'A thumb-sized gadget you plug into a laptop to carry files from place to place.',
      aliases: ['flash drive', 'thumb drive', 'USB'],
    },
    // Medium
    {
      term: 'solar panel',
      difficulty: 'medium',
      definition: 'A flat dark sheet that turns sunlight into electricity.',
    },
    {
      term: 'laser',
      difficulty: 'medium',
      definition: 'A thin, super-bright beam of light that can cut or point.',
    },
    {
      term: 'metal detector',
      difficulty: 'medium',
      definition:
        'A beeping wand you sweep over sand to find buried coins and treasure.',
    },
    {
      term: 'typewriter',
      difficulty: 'medium',
      definition:
        'An old-fashioned machine with keys that stamps letters onto paper.',
    },
    {
      term: 'computer chip',
      difficulty: 'medium',
      definition:
        'A tiny square packed with circuits that acts as the brain of a gadget.',
      aliases: ['microchip'],
    },
    {
      term: 'wind turbine',
      difficulty: 'medium',
      definition:
        'A tall white tower with giant spinning blades that makes electricity.',
    },
    {
      term: 'robot arm',
      difficulty: 'medium',
      definition:
        'A giant bendy metal limb with a gripping claw that builds cars in a factory.',
    },
    {
      term: 'cyborg',
      difficulty: 'medium',
      definition:
        'A person who is part human and part machine, with metal limbs and one glowing eye.',
    },
    {
      term: 'floppy disk',
      difficulty: 'medium',
      definition:
        'A square plastic disk from long ago, still shown as the save button on many screens.',
    },
    {
      term: 'email',
      difficulty: 'medium',
      definition:
        'A message typed on a screen that zips into an inbox instead of a mailbox.',
    },
    {
      term: 'password',
      difficulty: 'medium',
      definition:
        'The secret word you type, hidden behind little dots, to unlock an account.',
    },
    {
      term: 'cursor',
      difficulty: 'medium',
      definition:
        'The little arrow that glides around a screen whenever you move the mouse.',
      aliases: ['mouse pointer'],
    },
    {
      term: 'circuit board',
      difficulty: 'medium',
      definition:
        'A flat green board covered in tiny chips and silver lines, hidden inside every gadget.',
    },
    {
      term: 'router',
      difficulty: 'medium',
      definition:
        'A little box with antennas and blinking lights that beams the internet around a house.',
    },
    {
      term: 'video camera',
      difficulty: 'medium',
      definition:
        'A boxy camera with a red recording light that you hold up to film moving pictures.',
      aliases: ['camcorder'],
    },
    {
      term: 'blueprint',
      difficulty: 'medium',
      definition:
        'A big blue sheet covered in white lines that shows an inventor or builder exactly what to make.',
    },
    {
      term: 'smart fridge',
      difficulty: 'medium',
      definition:
        'A refrigerator with a touchscreen on the door that orders more milk all by itself.',
    },
    {
      term: 'night vision goggles',
      difficulty: 'medium',
      definition:
        'Chunky goggles that make the dark glow green so spies can spot things after sunset.',
      aliases: ['night vision'],
    },
    {
      term: 'mute button',
      difficulty: 'medium',
      definition:
        'The crossed-out speaker icon you click so nobody on the call can hear you.',
    },
    {
      term: 'space bar',
      difficulty: 'medium',
      definition:
        'The extra-long key along the bottom of a keyboard that your thumb taps between words.',
    },
    {
      term: 'big red button',
      difficulty: 'medium',
      definition:
        'A huge shiny button under a flip-up lid with a sign that begs you not to press it.',
    },
    {
      term: 'control panel',
      difficulty: 'medium',
      definition:
        'A wall of switches, dials and blinking buttons for running a big machine.',
    },
    {
      term: 'GPS',
      difficulty: 'medium',
      definition:
        'The talking map in a car or phone that tells you exactly where to turn.',
    },
    {
      term: 'website',
      difficulty: 'medium',
      definition:
        'A page on the internet with a title, pictures and links you can click.',
      aliases: ['web page'],
    },
    {
      term: 'projector',
      difficulty: 'medium',
      definition:
        'A humming machine that shines a giant picture onto a wall or pull-down screen.',
    },
    {
      term: 'download',
      difficulty: 'medium',
      definition:
        'Grabbing a file from the internet, drawn as an arrow pointing down into a tray.',
    },
    {
      term: 'flip phone',
      difficulty: 'medium',
      definition:
        'An old-school cell phone that snaps open and shut like a clam.',
    },
    {
      term: 'shrink ray',
      difficulty: 'medium',
      definition:
        'A sci-fi gadget whose zap makes anything it hits teeny-tiny.',
    },
    {
      term: 'loading screen',
      difficulty: 'medium',
      definition:
        'A screen with a spinning circle or a slowly filling bar while you wait for something to start.',
    },
    {
      term: 'cat video',
      difficulty: 'medium',
      definition:
        'A clip of a cat doing something silly that everyone online keeps sharing.',
    },
    {
      term: 'drone delivery',
      difficulty: 'medium',
      definition:
        'A buzzing flying gadget with propellers dropping a package on your doorstep.',
    },
    {
      term: 'ring light',
      difficulty: 'medium',
      definition:
        'A glowing circle lamp that streamers set right in front of their faces.',
    },
    {
      term: 'green screen',
      difficulty: 'medium',
      definition:
        'A bright green wall that movie magic swaps for a beach, a jungle or outer space.',
    },
    {
      term: 'virtual pet',
      difficulty: 'medium',
      definition:
        'A pocket gadget with a pixel creature you must feed and play with so it stays happy.',
    },
    {
      term: 'notification',
      difficulty: 'medium',
      definition:
        'A little red bubble with a number popping up on a phone app to say something new arrived.',
    },
    {
      term: 'podcast',
      difficulty: 'medium',
      definition:
        'Two people in headphones talking into big microphones for listeners to stream later.',
    },
    // Hard
    {
      term: 'time machine',
      difficulty: 'hard',
      definition:
        'An imaginary invention that carries you into the past or future.',
    },
    {
      term: 'conveyor belt',
      difficulty: 'hard',
      definition:
        'A moving strip that carries items along in a factory or at checkout.',
    },
    {
      term: 'sundial',
      difficulty: 'hard',
      definition: 'An ancient clock that tells time by where a shadow falls.',
    },
    {
      term: 'virtual reality',
      difficulty: 'hard',
      definition:
        'Wearing a headset that makes you feel like you are inside a computer world.',
      aliases: ['vr'],
    },
    {
      term: 'hologram',
      difficulty: 'hard',
      definition:
        'A glowing, see-through picture of a person beamed into the air by a gadget.',
    },
    {
      term: 'teleporter',
      difficulty: 'hard',
      definition:
        'A sci-fi booth that makes you vanish in one spot and pop up in another.',
    },
    {
      term: 'force field',
      difficulty: 'hard',
      definition:
        'An invisible bubble shield that makes everything bounce right off.',
    },
    {
      term: 'cloning machine',
      difficulty: 'hard',
      definition:
        'A sci-fi chamber where one person walks in and two identical people walk out.',
    },
    {
      term: 'artificial intelligence',
      difficulty: 'hard',
      definition:
        'A computer brain that learns, chats and makes pictures almost as if it were thinking.',
      aliases: ['AI'],
    },
    {
      term: 'chatbot',
      difficulty: 'hard',
      definition:
        'A robot face in a speech bubble that answers whatever you type.',
    },
    {
      term: 'robot takeover',
      difficulty: 'hard',
      definition:
        'Robots marching in to rule the world while the humans scramble.',
      aliases: ['robot uprising'],
    },
    {
      term: 'coding',
      difficulty: 'hard',
      definition:
        'Typing lines of instructions full of brackets and symbols that tell a computer what to do.',
      aliases: ['programming'],
    },
    {
      term: 'binary code',
      difficulty: 'hard',
      definition:
        'Long rows of zeros and ones that make up the secret language of computers.',
      aliases: ['binary'],
    },
    {
      term: 'computer virus',
      difficulty: 'hard',
      definition:
        'A germ-like bad program that creeps into a laptop and makes it act sick.',
    },
    {
      term: 'firewall',
      difficulty: 'hard',
      definition:
        'A blazing wall that guards a computer by keeping hackers and bad programs out.',
    },
    {
      term: 'cloud storage',
      difficulty: 'hard',
      definition:
        'Saving your photos and files up in a fluffy online cloud instead of on your device.',
    },
    {
      term: 'error message',
      difficulty: 'hard',
      definition: 'A pop-up box with a red X saying something went wrong.',
    },
    {
      term: 'pop-up ad',
      difficulty: 'hard',
      definition:
        'An annoying box that jumps onto your screen selling stuff, with a tiny X to close it.',
    },
    {
      term: 'video call',
      difficulty: 'hard',
      definition:
        'Talking face to face through screens, with everyone squeezed into little boxes.',
      aliases: ['video chat'],
    },
    {
      term: 'screen time',
      difficulty: 'hard',
      definition:
        'Hours of staring at a glowing phone while a grown-up taps the clock.',
    },
    {
      term: 'airplane mode',
      difficulty: 'hard',
      definition:
        'The phone setting with a little plane icon that switches off calls and internet.',
    },
    {
      term: 'internet',
      difficulty: 'hard',
      definition:
        'A giant web of wires and signals that links every computer on the planet.',
      aliases: ['world wide web'],
    },
    {
      term: 'group chat',
      difficulty: 'hard',
      definition:
        'A phone thread where a bunch of friends all send messages, jokes and emojis at once.',
    },
    {
      term: 'copy and paste',
      difficulty: 'hard',
      definition:
        'Grabbing words or pictures from one place and dropping an exact twin somewhere else.',
    },
    {
      term: 'tech support',
      difficulty: 'hard',
      definition:
        'The helper on the phone who asks if you tried turning it off and on again.',
    },
    {
      term: 'meme',
      difficulty: 'hard',
      definition:
        'A funny picture with a big caption on top that spreads all over the internet.',
    },
    {
      term: 'game over',
      difficulty: 'hard',
      definition:
        'The sad screen at the end of a video game when you run out of lives.',
    },
    {
      term: 'phishing',
      difficulty: 'hard',
      definition:
        'A sneaky hook dangling from a computer screen, trying to reel in your password.',
    },
  ],
}
