import type { WordPackData } from '../play/types'

/**
 * Curated `body-health` pack. Ids derive from `body-health/<slug(term)>`;
 * never rename a term in place — deactivate it and add a new entry instead.
 * Body words that used to live in `space-science` keep resolving through
 * `LEGACY_WORD_IDS` (play/pool.ts).
 */
export const BODY_HEALTH_PACK: WordPackData = {
  id: 'body-health',
  words: [
    // Easy
    {
      term: 'brain',
      difficulty: 'easy',
      definition:
        'The wrinkly organ inside your skull that does your thinking.',
    },
    {
      term: 'skeleton',
      difficulty: 'easy',
      definition: 'The full frame of bones that holds up a body.',
    },
    {
      term: 'muscle',
      difficulty: 'easy',
      definition:
        'Body tissue that tightens to move you, like a bulging flexed arm.',
      aliases: ['bicep'],
    },
    {
      term: 'eye',
      difficulty: 'easy',
      definition:
        'The round body part you see through, with a colored iris and a dark pupil.',
      aliases: ['eyeball'],
    },
    {
      term: 'ear',
      difficulty: 'easy',
      definition: 'The body part on each side of your head that you hear with.',
    },
    {
      term: 'nose',
      difficulty: 'easy',
      definition:
        'The body part in the middle of your face that you smell and breathe with.',
    },
    {
      term: 'tooth',
      difficulty: 'easy',
      definition:
        'One of the hard white points in your mouth that you chew with.',
    },
    {
      term: 'tongue',
      difficulty: 'easy',
      definition: 'The soft pink muscle in your mouth that tastes food.',
    },
    {
      term: 'bone',
      difficulty: 'easy',
      definition:
        'A hard white piece of a skeleton, the kind a dog loves to chew.',
    },
    {
      term: 'hand',
      difficulty: 'easy',
      definition:
        'The body part at the end of your arm with four fingers and a thumb.',
    },
    {
      term: 'foot',
      difficulty: 'easy',
      definition:
        'The body part at the end of your leg that you stand and walk on.',
    },
    {
      term: 'mouth',
      difficulty: 'easy',
      definition:
        'The opening in your face that you talk, eat, and smile with.',
    },
    {
      term: 'lips',
      difficulty: 'easy',
      definition:
        'The soft pink edges around your mouth that you pucker for a kiss.',
    },
    {
      term: 'finger',
      difficulty: 'easy',
      definition: 'One of the five long bendy parts at the end of your hand.',
    },
    {
      term: 'knee',
      difficulty: 'easy',
      definition: 'The bendy joint halfway down your leg that you kneel on.',
    },
    {
      term: 'beard',
      difficulty: 'easy',
      definition:
        "Hair that grows on a man's chin and cheeks, sometimes long and bushy.",
    },
    {
      term: 'heart',
      difficulty: 'easy',
      definition:
        'The organ in your chest that pumps blood, often drawn as a love symbol.',
    },
    {
      term: 'skull',
      difficulty: 'easy',
      definition:
        'The hard bony dome inside your head that protects your brain.',
    },
    {
      term: 'leg',
      difficulty: 'easy',
      definition:
        'The long body part from your hip down to your foot that you walk on.',
    },
    {
      term: 'arm',
      difficulty: 'easy',
      definition: 'The long body part from your shoulder down to your hand.',
    },
    {
      term: 'thumb',
      difficulty: 'easy',
      definition:
        'The short, chunky digit set apart on the side of your hand, handy for hitchhiking.',
    },
    {
      term: 'toe',
      difficulty: 'easy',
      definition:
        'One of the five little wiggly digits at the end of your foot.',
    },
    {
      term: 'elbow',
      difficulty: 'easy',
      definition: 'The pointy bendy joint in the middle of your arm.',
    },
    {
      term: 'neck',
      difficulty: 'easy',
      definition:
        "The part of your body that holds up your head, like a giraffe's very long one.",
    },
    {
      term: 'face',
      difficulty: 'easy',
      definition: 'The front of your head with two eyes, a nose, and a mouth.',
    },
    {
      term: 'handprint',
      difficulty: 'easy',
      definition:
        'A colorful outline of fingers and a palm pressed in paint on paper or in wet cement.',
    },
    {
      term: 'fingernail',
      difficulty: 'easy',
      definition:
        'The hard, smooth shell on the tip of each finger that you clip or paint.',
    },
    {
      term: 'mustache',
      difficulty: 'easy',
      definition:
        'A strip of hair growing on the upper lip, sometimes curled up at the ends.',
      aliases: ['moustache'],
    },
    {
      term: 'ponytail',
      difficulty: 'easy',
      definition:
        'Hair pulled back and tied with a band so it swishes behind your head.',
    },
    {
      term: 'pigtails',
      difficulty: 'easy',
      definition:
        'Two bunches of hair tied on each side of the head, one over each ear.',
    },
    {
      term: 'braid',
      difficulty: 'easy',
      definition:
        'Three strands of hair woven over and under each other into one long rope.',
      aliases: ['plait'],
    },
    {
      term: 'bald head',
      difficulty: 'easy',
      definition:
        'A shiny, totally hairless scalp that gleams under the lights.',
      aliases: ['bald'],
    },
    {
      term: 'pill',
      difficulty: 'easy',
      definition:
        'A small capsule of medicine you swallow with a glass of water.',
    },
    {
      term: 'cane',
      difficulty: 'easy',
      definition:
        'A curved-handle stick that helps an older person stay steady while walking.',
      aliases: ['walking stick'],
    },
    {
      term: 'eye patch',
      difficulty: 'easy',
      definition:
        'A little black cover strapped over one eye, worn by pirates and people with a hurt eye.',
    },
    {
      term: 'cast',
      difficulty: 'easy',
      definition:
        'A hard plaster wrap around a broken arm that friends sign with markers.',
    },
    {
      term: 'wrist',
      difficulty: 'easy',
      definition:
        'The bendy joint between your hand and your arm where a watch goes.',
    },
    {
      term: 'armpit',
      difficulty: 'easy',
      definition:
        'The hollow under your arm where it meets your shoulder, often a bit sweaty.',
    },
    {
      term: 'pimple',
      difficulty: 'easy',
      definition:
        'A small red bump with a white top that pops up on your face right before picture day.',
      aliases: ['zit'],
    },
    {
      term: 'black eye',
      difficulty: 'easy',
      definition:
        'A purple, puffy ring around one eye after getting bonked by a ball.',
    },
    {
      term: 'ice pack',
      difficulty: 'easy',
      definition:
        'A cold squishy pouch you hold on a bump or bruise to make the swelling go down.',
    },
    {
      term: 'face mask',
      difficulty: 'easy',
      definition:
        'A paper cover with ear loops worn over the nose and mouth to keep germs from spreading.',
      aliases: ['surgical mask'],
    },
    // Medium
    {
      term: 'lungs',
      difficulty: 'medium',
      definition:
        'The two spongy organs in your chest that fill with air when you breathe.',
    },
    {
      term: 'fingerprint',
      difficulty: 'medium',
      definition:
        'The unique swirly pattern of ridges on each fingertip, used to catch crooks.',
    },
    {
      term: 'belly button',
      difficulty: 'medium',
      definition: 'The little dent or knot in the middle of your tummy.',
      aliases: ['navel'],
    },
    {
      term: 'sunburn',
      difficulty: 'medium',
      definition:
        'Red, sore skin from staying out in strong sunshine too long.',
    },
    {
      term: 'freckles',
      difficulty: 'medium',
      definition:
        "Small brown dots sprinkled across someone's nose and cheeks.",
    },
    {
      term: 'eyebrow',
      difficulty: 'medium',
      definition:
        'The strip of hair above each eye that you raise when surprised.',
    },
    {
      term: 'eyelash',
      difficulty: 'medium',
      definition: 'One of the tiny curved hairs along the edge of your eyelid.',
    },
    {
      term: 'chin',
      difficulty: 'medium',
      definition: 'The bottom point of your face, just below your mouth.',
    },
    {
      term: 'cheek',
      difficulty: 'medium',
      definition:
        'The soft round side of your face below each eye, often rosy.',
    },
    {
      term: 'shoulder',
      difficulty: 'medium',
      definition:
        'The rounded joint where your arm meets the top of your body.',
    },
    {
      term: 'ankle',
      difficulty: 'medium',
      definition: 'The bony joint that connects your foot to your leg.',
    },
    {
      term: 'fist',
      difficulty: 'medium',
      definition: 'A hand squeezed shut with all the fingers curled in tight.',
    },
    {
      term: 'stomach',
      difficulty: 'medium',
      definition:
        'The stretchy bag inside your belly where swallowed food goes.',
    },
    {
      term: 'footprint',
      difficulty: 'medium',
      definition: 'The shape a foot leaves pressed into sand, mud, or snow.',
    },
    {
      term: 'bandage',
      difficulty: 'medium',
      definition:
        'A strip of cloth or sticky tape wrapped over a cut to keep it clean.',
    },
    {
      term: 'wheelchair',
      difficulty: 'medium',
      definition: "A chair with two big wheels for someone who can't walk.",
    },
    {
      term: 'crutches',
      difficulty: 'medium',
      definition:
        'Two tall props tucked under your arms to help you walk on a hurt leg.',
    },
    {
      term: 'bruise',
      difficulty: 'medium',
      definition: 'A purple-blue mark that shows up on skin after a hard bump.',
    },
    {
      term: 'blister',
      difficulty: 'medium',
      definition:
        'A little bubble of fluid on your skin, often from rubbing new shoes.',
    },
    {
      term: 'splinter',
      difficulty: 'medium',
      definition: 'A tiny sliver of wood stuck under your skin.',
    },
    {
      term: 'headache',
      difficulty: 'medium',
      definition:
        'A pounding pain in your head that makes you want to lie down.',
    },
    {
      term: 'braces',
      difficulty: 'medium',
      definition:
        'Metal wires and brackets glued onto teeth to straighten them.',
    },
    {
      term: 'burp',
      difficulty: 'medium',
      definition: 'A loud gulp of air that pops out after a fizzy drink.',
    },
    {
      term: 'toothache',
      difficulty: 'medium',
      definition:
        'A throbbing pain in one of your teeth: time to see the dentist.',
    },
    {
      term: 'knuckles',
      difficulty: 'medium',
      definition:
        'The bumpy joints on top of your hand that stick out when you make a fist.',
    },
    {
      term: 'nostril',
      difficulty: 'medium',
      definition:
        'One of the two little holes at the bottom of your nose that you breathe through.',
    },
    {
      term: 'forehead',
      difficulty: 'medium',
      definition:
        'The wide flat part of your face above your eyebrows, where a parent checks for a fever.',
    },
    {
      term: 'dimple',
      difficulty: 'medium',
      definition:
        'A small dent that shows up in your cheek when you smile big.',
    },
    {
      term: 'wart',
      difficulty: 'medium',
      definition:
        "A rough little bump on the skin, like the one on a cartoon witch's nose.",
    },
    {
      term: 'scab',
      difficulty: 'medium',
      definition:
        'The crusty brown patch that forms over a scraped knee while it heals.',
    },
    {
      term: 'scar',
      difficulty: 'medium',
      definition:
        'A pale, shiny mark left on the skin long after a cut or scrape heals.',
    },
    {
      term: 'sling',
      difficulty: 'medium',
      definition:
        'A cloth hammock tied around your neck that cradles a hurt arm.',
    },
    {
      term: 'hot water bottle',
      difficulty: 'medium',
      definition:
        'A squishy rubber pouch filled with warm water and tucked into bed on a cold night.',
    },
    {
      term: 'cough syrup',
      difficulty: 'medium',
      definition:
        'Thick, sticky medicine poured onto a spoon that tastes like sour cherries.',
      aliases: ['cough medicine'],
    },
    {
      term: 'eye chart',
      difficulty: 'medium',
      definition:
        'A poster of big and small letters that you read from across the room at a vision test.',
    },
    {
      term: 'retainer',
      difficulty: 'medium',
      definition:
        'A plastic and wire mouthpiece worn after braces to keep teeth in place.',
    },
    {
      term: 'false teeth',
      difficulty: 'medium',
      definition:
        'A set of pretend chompers that grandpa takes out and leaves in a glass by the bed.',
      aliases: ['dentures'],
    },
    {
      term: 'cavity',
      difficulty: 'medium',
      definition:
        'A dark little hole in a tooth caused by too much candy and too little brushing.',
    },
    {
      term: 'runny nose',
      difficulty: 'medium',
      definition:
        'A drippy nostril that needs tissue after tissue during a cold.',
    },
    {
      term: 'loose tooth',
      difficulty: 'medium',
      definition:
        'A wobbly baby tooth tied with string to a doorknob, ready to be yanked out.',
    },
    {
      term: 'unibrow',
      difficulty: 'medium',
      definition:
        'One long, bushy eyebrow stretching all the way across the forehead.',
      aliases: ['monobrow'],
    },
    {
      term: 'mullet',
      difficulty: 'medium',
      definition:
        'A hairdo that is short and neat in the front but long and wild in the back.',
    },
    {
      term: 'mohawk',
      difficulty: 'medium',
      definition:
        'A tall stripe of spiky hair running down the middle of an otherwise shaved head.',
    },
    {
      term: 'bed head',
      difficulty: 'medium',
      definition:
        'Hair sticking up in every crazy direction right after you roll out of bed.',
    },
    {
      term: 'sideburns',
      difficulty: 'medium',
      definition:
        'Strips of hair growing down the sides of a face in front of the ears.',
    },
    {
      term: 'stinky feet',
      difficulty: 'medium',
      definition:
        'Toes so smelly that wavy green stink lines rise up and make the dog faint.',
      aliases: ['smelly feet'],
    },
    {
      term: 'drool',
      difficulty: 'medium',
      definition:
        "A long drip of spit sliding out of the corner of a sleeping person's mouth.",
    },
    {
      term: 'bee sting',
      difficulty: 'medium',
      definition:
        'A red, swollen spot on the skin where a buzzing insect poked its stinger.',
    },
    {
      term: 'mosquito bite',
      difficulty: 'medium',
      definition:
        'An itchy pink bump left by a tiny buzzing bloodsucker on a summer night.',
      aliases: ['bug bite'],
    },
    {
      term: 'neck brace',
      difficulty: 'medium',
      definition:
        'A stiff padded collar wrapped around the neck to keep the head from moving.',
    },
    {
      term: 'inhaler',
      difficulty: 'medium',
      definition:
        'A small puffer you press and breathe in from to open up your lungs.',
    },
    {
      term: 'X-ray',
      difficulty: 'medium',
      definition: 'A see-through picture of the bones inside your body.',
    },
    {
      term: 'stethoscope',
      difficulty: 'medium',
      definition:
        "A doctor's listening tool with earpieces and a round chest piece.",
    },
    // Hard
    {
      term: 'brain freeze',
      difficulty: 'hard',
      definition: 'A sudden headache from eating something icy too fast.',
    },
    {
      term: 'goosebumps',
      difficulty: 'hard',
      definition:
        'Tiny raised dots that pop up on your skin when you feel cold or scared.',
    },
    {
      term: 'heartbeat',
      difficulty: 'hard',
      definition:
        'The steady thump of the organ pumping blood through your chest.',
    },
    {
      term: 'hiccups',
      difficulty: 'hard',
      definition: "Sudden jumpy little gulps you can't stop: hic, hic, hic.",
    },
    {
      term: 'fever',
      difficulty: 'hard',
      definition:
        "A high body temperature when you're sick, checked with a thermometer.",
    },
    {
      term: 'nosebleed',
      difficulty: 'hard',
      definition:
        'Blood dripping from your nostrils, often after a bump or very dry air.',
    },
    {
      term: 'hearing aid',
      difficulty: 'hard',
      definition:
        'A tiny device tucked behind the ear that makes sounds louder.',
    },
    {
      term: 'chickenpox',
      difficulty: 'hard',
      definition: 'An itchy childhood illness that covers you in red spots.',
    },
    {
      term: 'rib cage',
      difficulty: 'hard',
      definition:
        'The curved bones in your chest that guard your heart and lungs.',
    },
    {
      term: 'spine',
      difficulty: 'hard',
      definition:
        'The long column of bones running down the middle of your back.',
    },
    {
      term: 'sore throat',
      difficulty: 'hard',
      definition:
        'A scratchy pain when you swallow, often the start of a cold.',
    },
    {
      term: 'stretcher',
      difficulty: 'hard',
      definition: 'A flat bed with handles, used to carry a hurt person.',
    },
    {
      term: 'tummy ache',
      difficulty: 'hard',
      definition: 'A sore belly from eating too much or feeling unwell.',
      aliases: ['stomachache'],
    },
    {
      term: 'sneeze',
      difficulty: 'hard',
      definition: 'A sudden loud achoo that bursts out of your nose.',
    },
    {
      term: 'wrinkles',
      difficulty: 'hard',
      definition:
        'Lines and creases in skin that come with age or a big frown.',
    },
    {
      term: 'funny bone',
      difficulty: 'hard',
      definition:
        'The spot on your elbow that tingles strangely when you bump it on a table.',
    },
    {
      term: 'bad breath',
      difficulty: 'hard',
      definition:
        'Stinky air from a mouth that makes everyone nearby hold their nose.',
    },
    {
      term: 'comb-over',
      difficulty: 'hard',
      definition:
        'Long strands of hair swept sideways across a bald spot, flapping in the wind.',
    },
    {
      term: 'wisdom tooth',
      difficulty: 'hard',
      definition:
        'A big back molar that shows up when you are nearly grown, often pulled out by the dentist.',
    },
    {
      term: 'contact lens',
      difficulty: 'hard',
      definition:
        'A tiny clear dome balanced on a fingertip and popped onto the eyeball to help you see.',
      aliases: ['contacts'],
    },
    {
      term: 'flu shot',
      difficulty: 'hard',
      definition:
        "A quick poke in the arm at the doctor's office that keeps winter sniffles away.",
      aliases: ['vaccine'],
    },
    {
      term: 'tongue depressor',
      difficulty: 'hard',
      definition:
        'A flat wooden stick the doctor presses on your tongue while you say ahh.',
    },
    {
      term: 'reflex hammer',
      difficulty: 'hard',
      definition:
        'A little rubber mallet the doctor taps on your knee to make your leg kick by itself.',
    },
    {
      term: 'blood pressure',
      difficulty: 'hard',
      definition:
        'A squeezy cuff puffed up around your arm while a needle on a dial bounces.',
    },
    {
      term: 'MRI',
      difficulty: 'hard',
      definition:
        'A giant tube-shaped scanner that a patient slides into, lying very still, to get pictures of the inside.',
    },
    {
      term: 'growth spurt',
      difficulty: 'hard',
      definition:
        'A kid shooting up so fast that all their pants are suddenly too short.',
    },
    {
      term: 'sick day',
      difficulty: 'hard',
      definition:
        'Staying home in pajamas under a blanket with soup, tissues, and a thermometer.',
    },
    {
      term: "farmer's tan",
      difficulty: 'hard',
      definition:
        'Tanned arms and neck but pale shoulders and chest where the T-shirt sleeves were.',
    },
    {
      term: 'seasick',
      difficulty: 'hard',
      definition:
        'Turning green and queasy while a boat rocks up and down on the waves.',
    },
    {
      term: 'jet lag',
      difficulty: 'hard',
      definition:
        'Feeling sleepy at noon and wide awake at midnight after a long flight across time zones.',
    },
    {
      term: 'frostbite',
      difficulty: 'hard',
      definition:
        'Numb, icy fingers and nose from staying out far too long in freezing cold.',
    },
    {
      term: 'tonsils',
      difficulty: 'hard',
      definition:
        'Two pink lumps hanging at the back of your throat, sometimes swollen and sore.',
    },
    {
      term: 'sprained ankle',
      difficulty: 'hard',
      definition:
        'A swollen, twisted joint above the foot, propped up on pillows with an ice bag.',
      aliases: ['twisted ankle'],
    },
    {
      term: 'hospital gown',
      difficulty: 'hard',
      definition:
        'A thin, flimsy robe that ties in the back and lets a chilly breeze in.',
    },
    {
      term: 'IV drip',
      difficulty: 'hard',
      definition:
        "A bag of liquid hanging from a tall pole, with a thin tube running to a patient's arm.",
      aliases: ['IV'],
    },
    {
      term: 'stitches',
      difficulty: 'hard',
      definition:
        'Little black thread loops holding a cut closed while it heals.',
    },
    {
      term: 'double vision',
      difficulty: 'hard',
      definition:
        'Seeing two of everything, like two blurry moons and four wobbly hands.',
    },
  ],
}
