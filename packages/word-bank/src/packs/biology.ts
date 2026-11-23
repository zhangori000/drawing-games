import type { WordPackData } from '../play/types'

/**
 * Curated `biology` pack, a subcategory of Science. Ids derive from
 * `biology/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead. Words that came from `space-science` keep their old ids
 * through `LEGACY_WORD_IDS`.
 */
export const BIOLOGY_PACK: WordPackData = {
  id: 'biology',
  words: [
    // Easy
    {
      term: 'beak',
      difficulty: 'easy',
      definition:
        'The hard pointy mouth a bird uses to crack seeds and snatch up worms.',
    },
    {
      term: 'claw',
      difficulty: 'easy',
      definition:
        "A sharp hooked nail on a cat's paw or an eagle's foot, made for gripping.",
    },
    {
      term: 'fin',
      difficulty: 'easy',
      definition:
        'The flat flap a fish waves to steer, like the scary one a shark pokes above the water.',
    },
    {
      term: 'gills',
      difficulty: 'easy',
      definition:
        "The slits on a fish's neck that let it breathe by pulling oxygen out of the water.",
    },
    {
      term: 'tusk',
      difficulty: 'easy',
      definition:
        "A giant curved tooth sticking out of an elephant's or a walrus's mouth.",
    },
    {
      term: 'fang',
      difficulty: 'easy',
      definition: 'A long pointy tooth, like the two a snake uses to strike.',
    },
    {
      term: 'whiskers',
      difficulty: 'easy',
      definition:
        "The long stiff hairs on a cat's face that help it feel its way in the dark.",
    },
    {
      term: 'hoof',
      difficulty: 'easy',
      definition:
        "The hard bottom of a horse's or goat's foot that goes clip-clop on the road.",
    },
    {
      term: 'antlers',
      difficulty: 'easy',
      definition:
        'The big branching bony crown a deer or moose grows on its head.',
    },
    {
      term: 'paw print',
      difficulty: 'easy',
      definition:
        'The little pads-and-toes mark a dog or cat leaves in mud or snow.',
    },
    {
      term: 'tentacle',
      difficulty: 'easy',
      definition:
        'A long bendy grabbing arm, like the ones dangling under a jellyfish or waving on a squid.',
    },
    {
      term: 'stinger',
      difficulty: 'easy',
      definition:
        'The sharp little point at the back end of a bee or wasp that makes you yelp.',
    },
    {
      term: 'trunk',
      difficulty: 'easy',
      definition:
        "An elephant's long bendy nose that sprays water and picks up peanuts.",
    },
    {
      term: 'fish bones',
      difficulty: 'easy',
      definition:
        'The spine and ribs left after a fish is eaten, the kind a cartoon cat pulls from the trash.',
      aliases: ['fish skeleton'],
    },
    {
      term: 'webbed feet',
      difficulty: 'easy',
      definition:
        'Toes joined by flaps of skin, the built-in paddles a duck swims with.',
      aliases: ['duck feet'],
    },
    {
      term: 'bug jar',
      difficulty: 'easy',
      definition:
        'A glass jar with air holes poked in the lid, holding a beetle you caught.',
    },
    {
      term: 'butterfly net',
      difficulty: 'easy',
      definition:
        'A long-handled mesh bag for catching fluttering insects in a meadow.',
    },
    {
      term: 'honeycomb',
      difficulty: 'easy',
      definition:
        'The waxy six-sided cells bees build and fill with sweet golden honey.',
    },
    {
      term: 'hatching egg',
      difficulty: 'easy',
      definition:
        'An egg with a zigzag crack and a tiny beak poking out of the shell.',
    },
    {
      term: 'cell',
      difficulty: 'easy',
      definition:
        'The tiny building block of every living thing, drawn as a blob with a dot in the middle.',
    },
    {
      term: 'mane',
      difficulty: 'easy',
      definition: "The big shaggy ring of hair around a male lion's head.",
    },
    {
      term: 'hump',
      difficulty: 'easy',
      definition:
        "The big lump on a camel's back that stores fat for long desert treks.",
    },
    {
      term: 'blowhole',
      difficulty: 'easy',
      definition:
        "The hole on top of a whale's head that shoots up a spout of water and air.",
    },
    {
      term: 'snout',
      difficulty: 'easy',
      definition:
        'The long nose and mouth of a pig or crocodile, sticking out the front of its face.',
    },
    {
      term: 'pouch',
      difficulty: 'easy',
      definition: 'The cozy belly pocket where a kangaroo carries its baby.',
    },
    // Medium
    {
      term: 'microscope',
      difficulty: 'medium',
      definition: 'A lab tool with lenses that makes tiny things look huge.',
    },
    {
      term: 'germ',
      difficulty: 'medium',
      definition:
        'A tiny living speck that can make you sick, too small to see.',
      aliases: ['microbe', 'bacteria'],
    },
    {
      term: 'DNA',
      difficulty: 'medium',
      definition:
        'The twisted ladder-shaped code inside every cell that makes you who you are.',
      aliases: ['double helix'],
    },
    {
      term: 'petri dish',
      difficulty: 'medium',
      definition:
        'A shallow round see-through dish where scientists grow spotty colonies of germs.',
    },
    {
      term: 'specimen jar',
      difficulty: 'medium',
      definition:
        'A glass jar on a lab shelf with a frog or snake floating in clear liquid.',
    },
    {
      term: 'bug collection',
      difficulty: 'medium',
      definition:
        'Rows of beetles and butterflies pinned neatly in a glass-topped box.',
    },
    {
      term: 'lab rat',
      difficulty: 'medium',
      definition:
        'A white rat in a science lab, often shown racing through a maze for cheese.',
    },
    {
      term: 'ant farm',
      difficulty: 'medium',
      definition:
        'A thin see-through box of sand where you can watch ants dig tunnels.',
    },
    {
      term: 'terrarium',
      difficulty: 'medium',
      definition:
        'A glass tank set up like a tiny jungle with plants, rocks and a lizard.',
    },
    {
      term: 'incubator',
      difficulty: 'medium',
      definition:
        'A warm glowing box that keeps eggs cozy until the chicks peck their way out.',
    },
    {
      term: 'frogspawn',
      difficulty: 'medium',
      definition:
        'A floating blob of clear jelly full of black dots that will turn into tadpoles.',
      aliases: ['frog eggs'],
    },
    {
      term: 'nectar',
      difficulty: 'medium',
      definition:
        'The sweet juice deep inside a flower that bees and hummingbirds sip.',
    },
    {
      term: 'algae',
      difficulty: 'medium',
      definition:
        'Green slimy stuff that grows on ponds, rocks and the glass of a fish tank.',
    },
    {
      term: 'plankton',
      difficulty: 'medium',
      definition:
        'Tiny drifting creatures floating in the sea that whales gulp down by the ton.',
    },
    {
      term: 'amoeba',
      difficulty: 'medium',
      definition:
        'A shapeless one-celled blob that oozes along and swallows its food whole.',
    },
    {
      term: 'virus',
      difficulty: 'medium',
      definition:
        'A spiky little ball, far too small to see, that sneaks into your body and gives you a cold.',
    },
    {
      term: 'sneeze germs',
      difficulty: 'medium',
      definition:
        'A spray of tiny critters flying out of a nose during a big achoo.',
    },
    {
      term: 'frog tongue',
      difficulty: 'medium',
      definition:
        'The long sticky tongue a frog flicks out to snatch a fly in midair.',
    },
    {
      term: 'slime trail',
      difficulty: 'medium',
      definition:
        'The shiny wet streak a snail leaves behind as it creeps along.',
    },
    {
      term: 'squid ink',
      difficulty: 'medium',
      definition:
        'A dark cloud a squid squirts into the water to escape a hungry hunter.',
      aliases: ['ink cloud'],
    },
    {
      term: 'compost',
      difficulty: 'medium',
      definition:
        'A pile of peels, eggshells and leaves that worms turn into rich garden soil.',
    },
    {
      term: 'identical twins',
      difficulty: 'medium',
      definition:
        'Two kids who look exactly alike because they share the very same DNA.',
      aliases: ['twins'],
    },
    {
      term: 'herbivore',
      difficulty: 'medium',
      definition:
        'An animal that only eats plants, like a cow munching grass or a long-necked dinosaur.',
      aliases: ['plant eater'],
    },
    {
      term: 'carnivore',
      difficulty: 'medium',
      definition:
        'An animal that eats meat, like a lion tearing into its dinner.',
      aliases: ['meat eater'],
    },
    {
      term: 'clone',
      difficulty: 'medium',
      definition:
        'An exact living copy of a plant, sheep or person, made in a lab.',
    },
    {
      term: 'bug hotel',
      difficulty: 'medium',
      definition:
        'A wooden box stuffed with sticks, pine cones and hollow tubes for insects to live in.',
      aliases: ['insect hotel'],
    },
    {
      term: 'blood cell',
      difficulty: 'medium',
      definition:
        'A tiny red disc, shaped like a squished donut, that carries oxygen through your body.',
      aliases: ['red blood cell'],
    },
    {
      term: 'whale song',
      difficulty: 'medium',
      definition:
        'The long eerie moans and clicks whales sing to each other across the ocean.',
    },
    {
      term: 'life cycle',
      difficulty: 'medium',
      definition:
        "The circle of a creature's life, like egg to chick to hen laying a new egg.",
    },
    {
      term: 'evolution',
      difficulty: 'medium',
      definition:
        'Living things slowly changing over millions of years, like the famous ape-to-human lineup.',
    },
    // Hard
    {
      term: 'food chain',
      difficulty: 'hard',
      definition:
        'The order of who eats whom in nature, like grass to rabbit to fox.',
    },
    {
      term: 'hibernation',
      difficulty: 'hard',
      definition: 'A long winter sleep that bears and other animals take.',
      aliases: ['hibernating'],
    },
    {
      term: 'camouflage',
      difficulty: 'hard',
      definition:
        'Colors or patterns that help something blend into its surroundings.',
    },
    {
      term: 'echolocation',
      difficulty: 'hard',
      definition:
        'How a bat finds bugs in the dark by squeaking and listening for the bounce back.',
    },
    {
      term: 'symbiosis',
      difficulty: 'hard',
      definition:
        'Two different creatures teaming up, like a clownfish hiding safely in a stinging anemone.',
    },
    {
      term: 'five-second rule',
      difficulty: 'hard',
      definition:
        'The claim that dropped food is still safe to eat if you grab it before germs climb on.',
    },
    {
      term: 'photosynthesis',
      difficulty: 'hard',
      definition:
        'How a leaf turns sunlight, water and air into sugar while breathing out oxygen.',
    },
    {
      term: 'pollination',
      difficulty: 'hard',
      definition:
        'A bee carrying yellow dust from one flower to the next so new seeds can form.',
    },
    {
      term: 'metamorphosis',
      difficulty: 'hard',
      definition:
        'A total body makeover, like a caterpillar wrapping up and coming out a butterfly.',
    },
    {
      term: 'extinction',
      difficulty: 'hard',
      definition:
        'When the very last of a kind of animal dies out forever, like the dodo.',
      aliases: ['extinct'],
    },
    {
      term: 'endangered species',
      difficulty: 'hard',
      definition:
        'An animal with so few left that it could vanish forever, like the giant panda.',
    },
    {
      term: 'nocturnal',
      difficulty: 'hard',
      definition: 'Awake all night and asleep all day, like an owl or a bat.',
    },
    {
      term: 'ecosystem',
      difficulty: 'hard',
      definition:
        'A whole community of plants, animals, water and soil all depending on each other, like a pond.',
    },
    {
      term: 'habitat',
      difficulty: 'hard',
      definition:
        "The natural home where an animal lives, like a polar bear's icy shore.",
    },
    {
      term: 'omnivore',
      difficulty: 'hard',
      definition:
        'An eater of both plants and meat, like a bear munching berries and fish.',
    },
    {
      term: 'predator',
      difficulty: 'hard',
      definition:
        'A hunter that stalks and catches other animals, like a lion sneaking up on a zebra.',
    },
    {
      term: 'scavenger',
      difficulty: 'hard',
      definition:
        'An animal that eats leftovers it finds, like a vulture circling over old bones.',
    },
    {
      term: 'parasite',
      difficulty: 'hard',
      definition:
        'A freeloader that lives on another creature and feeds off it, like a tick on a dog.',
    },
    {
      term: 'cold-blooded',
      difficulty: 'hard',
      definition:
        'Having a body that only warms up in the sun, like a lizard basking on a rock.',
    },
    {
      term: 'exoskeleton',
      difficulty: 'hard',
      definition:
        'A hard outer shell worn like armor by beetles, crabs and lobsters.',
    },
    {
      term: 'seed dispersal',
      difficulty: 'hard',
      definition:
        "Seeds traveling away from their plant by wind, water, fur or a squirrel's stash.",
    },
    {
      term: 'germination',
      difficulty: 'hard',
      definition:
        'A seed cracking open and pushing out its very first root and shoot.',
    },
    {
      term: 'cell division',
      difficulty: 'hard',
      definition:
        'One tiny blob pinching in the middle and splitting into two identical blobs.',
      aliases: ['mitosis'],
    },
    {
      term: 'mitochondria',
      difficulty: 'hard',
      definition:
        'The bean-shaped power plants inside a cell, famous as its powerhouse.',
    },
    {
      term: 'chromosome',
      difficulty: 'hard',
      definition:
        'An X-shaped bundle of tightly coiled DNA tucked inside a cell.',
    },
    {
      term: 'mutation',
      difficulty: 'hard',
      definition:
        "A surprise change in a living thing's genes, like a frog born with an extra eye.",
      aliases: ['mutant'],
    },
    {
      term: 'gene pool',
      difficulty: 'hard',
      definition:
        'All the traits a group of animals can pass on, drawn as twisty DNA splashing in a swimming pool.',
    },
    {
      term: 'shedding skin',
      difficulty: 'hard',
      definition:
        'A snake wriggling out of its old outer layer and leaving a see-through copy behind.',
      aliases: ['molting'],
    },
    {
      term: 'fight or flight',
      difficulty: 'hard',
      definition:
        "The body's instant choice when scared, to stand and battle or run away fast.",
    },
    {
      term: 'natural selection',
      difficulty: 'hard',
      definition:
        'Nature picking winners, like brown moths surviving on brown bark while white ones get eaten.',
    },
    {
      term: 'decomposer',
      difficulty: 'hard',
      definition:
        'A worm, beetle or mushroom that breaks dead stuff down into rich soil.',
    },
  ],
}
