import type { WordPackData } from '../play/types'

/**
 * Curated `fantasy` pack. Ids derive from `fantasy/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const FANTASY_PACK: WordPackData = {
  id: 'fantasy',
  words: [
    // Easy
    {
      term: 'dragon',
      difficulty: 'easy',
      definition: 'A giant scaly beast with wings that breathes fire.',
    },
    {
      term: 'wizard',
      difficulty: 'easy',
      definition:
        'An old magic user with a long beard, a pointy hat, and a staff or wand.',
    },
    {
      term: 'unicorn',
      difficulty: 'easy',
      definition: 'A white horse with a single spiral horn on its forehead.',
    },
    {
      term: 'mermaid',
      difficulty: 'easy',
      definition: 'A sea creature that is half person and half fish.',
    },
    {
      term: 'fairy',
      difficulty: 'easy',
      definition: 'A tiny magical person with sparkly wings and a wand.',
    },
    {
      term: 'ghost',
      difficulty: 'easy',
      definition:
        'A floating, see-through spirit, often drawn as a white sheet with eyes.',
    },
    {
      term: 'witch',
      difficulty: 'easy',
      definition:
        'A spell-casting woman in a pointy black hat who flies on a broomstick.',
    },
    {
      term: 'king',
      difficulty: 'easy',
      definition:
        'A royal ruler who wears a crown, holds a scepter, and sits on a throne.',
    },
    {
      term: 'queen',
      difficulty: 'easy',
      definition: 'A royal lady who wears a crown and rules over a kingdom.',
    },
    {
      term: 'princess',
      difficulty: 'easy',
      definition:
        'A young royal daughter in a tiara and gown who lives in a castle.',
    },
    {
      term: 'crown',
      difficulty: 'easy',
      definition:
        'A golden ring with points and jewels worn on the head by royalty.',
    },
    {
      term: 'magic wand',
      difficulty: 'easy',
      definition:
        'A small stick waved to cast spells, often with a star or sparkles at the tip.',
      aliases: ['wand'],
    },
    {
      term: 'vampire',
      difficulty: 'easy',
      definition:
        'A pale creature in a black cape with pointy fangs who can turn into a bat.',
    },
    {
      term: 'mummy',
      difficulty: 'easy',
      definition:
        'A spooky figure wrapped from head to toe in old cloth bandages that shuffles out of a tomb.',
    },
    {
      term: 'pirate',
      difficulty: 'easy',
      definition:
        'A sea robber with an eye patch, a hook, and a parrot who hunts for buried gold.',
    },
    {
      term: 'monster',
      difficulty: 'easy',
      definition:
        'A big scary creature with sharp teeth, claws, and wild fur or scales.',
    },
    {
      term: 'treasure map',
      difficulty: 'easy',
      definition:
        'An old paper chart with a dotted path and an X marking where gold is buried.',
    },
    {
      term: 'wizard hat',
      difficulty: 'easy',
      definition: 'A tall, pointy cone-shaped cap covered in stars and moons.',
    },
    {
      term: 'treasure chest',
      difficulty: 'easy',
      definition:
        'A wooden box with a curved lid overflowing with gold coins and jewels.',
    },
    {
      term: 'genie',
      difficulty: 'easy',
      definition: 'A magical being that pops out of a lamp and grants wishes.',
    },
    {
      term: 'zombie',
      difficulty: 'easy',
      definition:
        'An undead creature that shuffles along with its arms stretched out and its clothes torn.',
    },
    {
      term: 'knight',
      difficulty: 'easy',
      definition:
        'A warrior in shining metal armor who rides a horse and carries a sword and shield.',
    },
    {
      term: 'werewolf',
      difficulty: 'easy',
      definition:
        'A person who turns into a howling, hairy wolf when the full moon rises.',
    },
    {
      term: 'pot of gold',
      difficulty: 'easy',
      definition:
        'A black kettle full of shiny coins said to wait at the end of a rainbow.',
    },
    {
      term: 'elf',
      difficulty: 'easy',
      definition:
        'A small magical being with pointy ears, often shown in a green outfit and curly-toed shoes.',
    },
    {
      term: 'magic lamp',
      difficulty: 'easy',
      definition:
        'A shiny golden oil lamp with a curly spout that grants wishes when rubbed.',
      aliases: ['genie lamp'],
    },
    {
      term: 'shield',
      difficulty: 'easy',
      definition:
        'A big curved board with a crest painted on the front that a knight holds up for protection.',
    },
    {
      term: 'mermaid tail',
      difficulty: 'easy',
      definition:
        'A shimmering scaly fish tail with a fanned fin, the bottom half of a sea maiden.',
    },
    {
      term: 'pirate hat',
      difficulty: 'easy',
      definition:
        'A black three-cornered cap with a white skull and crossbones on the front.',
    },
    {
      term: 'pirate flag',
      difficulty: 'easy',
      definition:
        'A black banner with a grinning white skull above two crossed bones.',
      aliases: ['jolly roger', 'skull and crossbones'],
    },
    {
      term: 'trident',
      difficulty: 'easy',
      definition:
        'A giant three-pronged fork carried by the bearded king of the sea.',
    },
    {
      term: 'fairy door',
      difficulty: 'easy',
      definition:
        'A teeny painted door tucked into the bottom of a tree trunk for little magical folk.',
    },
    {
      term: 'scroll',
      difficulty: 'easy',
      definition:
        'A rolled-up sheet of old paper tied with a ribbon, holding a royal message.',
    },
    {
      term: 'humpty dumpty',
      difficulty: 'easy',
      definition:
        'An egg in a bow tie sitting on a wall, just before his great fall.',
    },
    {
      term: 'three little pigs',
      difficulty: 'easy',
      definition:
        'Three piglets who build houses of straw, sticks and bricks to keep out a hungry wolf.',
    },
    {
      term: 'wizard staff',
      difficulty: 'easy',
      definition:
        'A tall knobbly walking stick topped with a glowing crystal for casting spells.',
      aliases: ['magic staff'],
    },
    {
      term: 'pumpkin carriage',
      difficulty: 'easy',
      definition:
        'A giant orange gourd turned into a royal coach on wheels to take a girl to the ball.',
      aliases: ['pumpkin coach'],
    },
    {
      term: 'red riding hood',
      difficulty: 'easy',
      definition:
        "A girl in a scarlet hooded cape carrying a basket of goodies to her grandma's house.",
      aliases: ['little red riding hood'],
    },
    {
      term: 'peg leg',
      difficulty: 'easy',
      definition:
        'A wooden stick a pirate wears in place of one leg, going clunk-clunk across the deck.',
    },
    {
      term: 'magic key',
      difficulty: 'easy',
      definition:
        'An old golden key with a sparkly handle that unlocks a secret door to another world.',
    },
    {
      term: 'unicorn horn',
      difficulty: 'easy',
      definition:
        'A long spiral cone, swirled like a seashell, said to have healing magic.',
    },
    {
      term: 'lucky horseshoe',
      difficulty: 'easy',
      definition:
        'A U-shaped iron shoe nailed above a door, tips up, to catch good luck.',
    },

    // Medium
    {
      term: 'giant',
      difficulty: 'medium',
      definition:
        'An enormous person, as tall as a house, who stomps around in fairy tales.',
    },
    {
      term: 'troll',
      difficulty: 'medium',
      definition:
        'A big, grumpy creature from folk tales that lives under a bridge.',
    },
    {
      term: 'ogre',
      difficulty: 'medium',
      definition:
        'A huge, smelly, green-skinned brute from fairy tales who carries a club.',
    },
    {
      term: 'goblin',
      difficulty: 'medium',
      definition:
        'A small, sneaky green creature with pointy ears and a wicked grin.',
    },
    {
      term: 'gnome',
      difficulty: 'medium',
      definition: 'A tiny bearded man in a pointy red hat who guards gardens.',
    },
    {
      term: 'leprechaun',
      difficulty: 'medium',
      definition:
        'A tiny bearded man in a green suit and hat who hides a pot of gold.',
    },
    {
      term: 'tooth fairy',
      difficulty: 'medium',
      definition:
        'A tiny winged helper who swaps a lost tooth under your pillow for a coin.',
    },
    {
      term: 'cyclops',
      difficulty: 'medium',
      definition:
        'A huge giant with one big eye in the middle of its forehead.',
    },
    {
      term: 'bigfoot',
      difficulty: 'medium',
      definition:
        'A huge, hairy, ape-like creature said to roam the woods and leave giant footprints.',
      aliases: ['sasquatch'],
    },
    {
      term: 'yeti',
      difficulty: 'medium',
      definition:
        'A shaggy white ape-like beast said to live high in snowy mountains.',
      aliases: ['abominable snowman'],
    },
    {
      term: 'sea monster',
      difficulty: 'medium',
      definition:
        'A giant creature with tentacles or a snaky neck that rises out of the ocean.',
    },
    {
      term: 'throne',
      difficulty: 'medium',
      definition: 'A big, fancy chair where a king or queen sits.',
    },
    {
      term: 'crystal ball',
      difficulty: 'medium',
      definition:
        'A clear glass globe that a fortune teller gazes into to see the future.',
    },
    {
      term: 'spell book',
      difficulty: 'medium',
      definition: 'A thick, old volume full of magic recipes and incantations.',
    },
    {
      term: 'potion',
      difficulty: 'medium',
      definition: 'A bubbling magic drink in a little glass bottle.',
    },
    {
      term: 'cauldron',
      difficulty: 'medium',
      definition:
        'A big black pot on legs where witches brew bubbling potions.',
    },
    {
      term: 'magic carpet',
      difficulty: 'medium',
      definition:
        'A flying rug from old stories that carries riders through the sky.',
      aliases: ['flying carpet'],
    },
    {
      term: 'beanstalk',
      difficulty: 'medium',
      definition:
        'A giant vine from a fairy tale that grows from a magic seed up into the clouds.',
    },
    {
      term: 'flying broomstick',
      difficulty: 'medium',
      definition:
        'A broom that soars through the night sky with a rider on it.',
      aliases: ['flying broom', "witch's broom"],
    },
    {
      term: 'winged horse',
      difficulty: 'medium',
      definition:
        'A magical white horse with feathered wings that can fly through the sky.',
      aliases: ['pegasus', 'flying horse'],
    },
    {
      term: 'golden egg',
      difficulty: 'medium',
      definition:
        'A shiny egg made of solid gold, laid by a magical goose in a fairy tale.',
    },
    {
      term: 'magic beans',
      difficulty: 'medium',
      definition:
        'A handful of special seeds that grow into an enormous vine overnight.',
    },
    {
      term: 'centaur',
      difficulty: 'medium',
      definition:
        'A creature from myths with the body of a horse and the chest and head of a person.',
    },
    {
      term: 'sphinx',
      difficulty: 'medium',
      definition:
        "A creature with a lion's body and a human head that guards the pyramids.",
    },
    {
      term: 'three-headed dog',
      difficulty: 'medium',
      definition:
        'A giant guard dog from myths with three snarling heads on one body.',
      aliases: ['cerberus'],
    },
    {
      term: 'dragon egg',
      difficulty: 'medium',
      definition:
        'A big scaly egg that cracks open to hatch a baby fire-breathing beast.',
    },
    {
      term: 'magic mirror',
      difficulty: 'medium',
      definition:
        'A talking looking glass on the wall that answers questions about who is fairest.',
    },
    {
      term: 'poison apple',
      difficulty: 'medium',
      definition:
        'A shiny red fruit cursed by a witch so whoever bites it falls into a deep sleep.',
      aliases: ['poisoned apple'],
    },
    {
      term: 'frog prince',
      difficulty: 'medium',
      definition:
        'A royal who was turned into a frog and changes back after a kiss.',
    },
    {
      term: 'fortune teller',
      difficulty: 'medium',
      definition:
        'A mystic who looks into a crystal ball or reads palms to predict the future.',
    },
    {
      term: 'talking tree',
      difficulty: 'medium',
      definition:
        'A wise old oak with a face in its bark that speaks to travelers.',
    },
    {
      term: 'phoenix',
      difficulty: 'medium',
      definition:
        'A blazing bird of fire that bursts into flames and is reborn from its own ashes.',
      aliases: ['firebird'],
    },
    {
      term: 'kraken',
      difficulty: 'medium',
      definition:
        'A gigantic squid-like beast wrapping its tentacles around a sailing ship.',
    },
    {
      term: 'ghost ship',
      difficulty: 'medium',
      definition:
        'A tattered, glowing sailing vessel drifting through the fog with no crew aboard.',
    },
    {
      term: 'buried treasure',
      difficulty: 'medium',
      definition:
        'A wooden chest of gold hidden deep in the sand below a big red X.',
    },
    {
      term: 'suit of armor',
      difficulty: 'medium',
      definition:
        'An empty set of shiny metal knight clothes standing guard in a castle hallway.',
      aliases: ['suit of armour'],
    },
    {
      term: 'fairy queen',
      difficulty: 'medium',
      definition:
        'A tiny ruler with glittery wings and a crown made from a flower blossom.',
    },
    {
      term: 'goldilocks',
      difficulty: 'medium',
      definition:
        'A curly-haired girl tasting three bowls of porridge in the home of three bears.',
    },
    {
      term: 'wishing star',
      difficulty: 'medium',
      definition:
        'A twinkling star in the night sky that you close your eyes and make a wish on.',
    },
    {
      term: 'troll bridge',
      difficulty: 'medium',
      definition:
        'A rickety bridge with a grumpy creature hiding underneath who demands a toll.',
    },
    {
      term: 'wizard tower',
      difficulty: 'medium',
      definition:
        'A tall crooked stone spire with a pointy starry roof where a spellcaster lives.',
    },
    {
      term: 'amulet',
      difficulty: 'medium',
      definition:
        'A magic pendant on a chain that glows and protects whoever wears it.',
    },
    {
      term: 'garlic necklace',
      difficulty: 'medium',
      definition:
        'A string of garlic bulbs worn around the neck to keep vampires away.',
    },
    {
      term: 'haunted portrait',
      difficulty: 'medium',
      definition:
        'A spooky painting in a castle hall whose eyes follow you around the room.',
    },
    {
      term: 'winged sandals',
      difficulty: 'medium',
      definition:
        'A pair of sandals with little feathered wings that let the wearer zoom through the sky.',
    },
    {
      term: 'wishing tree',
      difficulty: 'medium',
      definition:
        'A tree hung with ribbons and paper notes where people tie their hopes and dreams.',
    },
    {
      term: 'closet monster',
      difficulty: 'medium',
      definition:
        "A shy furry creature peeking out of a kid's bedroom closet after lights out.",
    },
    {
      term: 'magic paintbrush',
      difficulty: 'medium',
      definition:
        'An enchanted brush whose painted pictures, like a bird or a boat, come to life.',
    },
    {
      term: 'leprechaun trap',
      difficulty: 'medium',
      definition:
        'A shoebox contraption with gold-coin bait that kids build to catch a tiny green trickster.',
    },
    {
      term: 'wax seal',
      difficulty: 'medium',
      definition:
        "A blob of red stamped wax closing a royal letter with the king's crest.",
    },
    {
      term: "witch's cat",
      difficulty: 'medium',
      definition:
        'A black cat with glowing eyes perched on the back of a flying broomstick.',
    },
    {
      term: 'cloud castle',
      difficulty: 'medium',
      definition:
        'A shining palace perched on fluffy white puffs high above the top of a beanstalk.',
    },
    {
      term: 'dragon ride',
      difficulty: 'medium',
      definition:
        'A kid clinging to the back of a winged, scaly beast as it soars above the clouds.',
    },
    {
      term: 'moon rabbit',
      difficulty: 'medium',
      definition:
        'A bunny from old legends who lives on the moon pounding rice cakes with a mallet.',
      aliases: ['moon bunny'],
    },
    {
      term: 'tickle monster',
      difficulty: 'medium',
      definition:
        'A furry pretend beast with wiggly fingers that chases giggling kids around the room.',
    },
    {
      term: 'spinning wheel',
      difficulty: 'medium',
      definition:
        'A wooden wheel and pointy spindle for twisting wool into thread, from old fairy tales.',
    },
    {
      term: 'ugly duckling',
      difficulty: 'medium',
      definition:
        'A scruffy gray baby bird teased by fluffy yellow chicks, who grows into a graceful swan.',
    },
    {
      term: 'pied piper',
      difficulty: 'medium',
      definition:
        'A colorful flute player leading a long line of rats out of town with a tune.',
    },
    {
      term: 'sandman',
      difficulty: 'medium',
      definition:
        "A sleepy folk figure who sprinkles magic grains in children's eyes at bedtime.",
    },
    {
      term: 'golden apple',
      difficulty: 'medium',
      definition:
        'A gleaming fruit of solid gold that grows on a magic tree in old myths.',
    },
    {
      term: 'potion shop',
      difficulty: 'medium',
      definition:
        'A crooked little store with shelves of bubbling bottles in every color.',
    },
    {
      term: 'ghost knight',
      difficulty: 'medium',
      definition:
        'A see-through warrior in rattling armor drifting down the halls of an old castle.',
    },
    {
      term: 'crown jewels',
      difficulty: 'medium',
      definition:
        'A sparkling royal collection of crowns, rings and gem-topped rods locked in a vault.',
    },

    // Hard
    {
      term: 'griffin',
      difficulty: 'hard',
      definition:
        'A mythical beast with the head and wings of an eagle and the body of a lion.',
    },
    {
      term: 'minotaur',
      difficulty: 'hard',
      definition:
        "A monster from myths with a bull's head on a man's body that lives in a maze.",
    },
    {
      term: 'gargoyle',
      difficulty: 'hard',
      definition:
        'A grumpy winged stone creature carved on the edge of an old stone building.',
    },
    {
      term: 'boogeyman',
      difficulty: 'hard',
      definition:
        'A made-up creature said to hide under the bed or in the closet to scare children.',
      aliases: ['bogeyman'],
    },
    {
      term: 'big bad wolf',
      difficulty: 'hard',
      definition:
        'The sneaky villain of fairy tales who huffs and puffs to blow a house down.',
    },
    {
      term: 'prince charming',
      difficulty: 'hard',
      definition:
        'The handsome royal hero of fairy tales who rides in on a white horse to save the day.',
    },
    {
      term: 'fairy godmother',
      difficulty: 'hard',
      definition:
        'A kind magical helper who waves her wand to turn a pumpkin into a coach.',
    },
    {
      term: 'scepter',
      difficulty: 'hard',
      definition:
        'A fancy jeweled rod that a king or queen holds as a sign of power.',
    },
    {
      term: 'fountain of youth',
      difficulty: 'hard',
      definition:
        'A legendary spring whose water makes anyone who drinks it young again.',
    },
    {
      term: 'fairy dust',
      difficulty: 'hard',
      definition: 'Sparkly magic powder sprinkled on someone so they can fly.',
    },
    {
      term: 'enchanted forest',
      difficulty: 'hard',
      definition:
        'A magical woodland full of glowing mushrooms, talking animals, and hidden fairies.',
    },
    {
      term: 'magic portal',
      difficulty: 'hard',
      definition:
        'A swirling, glowing doorway that whisks you away to another world.',
    },
    {
      term: 'floating island',
      difficulty: 'hard',
      definition:
        'A chunk of land drifting high in the sky, with waterfalls spilling off its edges.',
    },
    {
      term: 'ghost story',
      difficulty: 'hard',
      definition:
        'A spooky tale told around a campfire with a flashlight under your chin.',
    },
    {
      term: 'glass slipper',
      difficulty: 'hard',
      definition:
        'A see-through, sparkly high-heeled shoe left behind on a palace staircase at midnight.',
    },
    {
      term: 'swamp monster',
      difficulty: 'hard',
      definition:
        'A slimy green creature covered in weeds that rises out of murky water.',
    },
    {
      term: 'crop circle',
      difficulty: 'hard',
      definition:
        'A giant mysterious pattern pressed into a wheat field overnight, said to be left by aliens.',
    },
    {
      term: 'hydra',
      difficulty: 'hard',
      definition:
        'A many-headed serpent that grows two new heads whenever one is snipped off.',
    },
    {
      term: 'jackalope',
      difficulty: 'hard',
      definition:
        'A legendary jackrabbit with a pair of deer antlers on its head.',
    },
    {
      term: 'straw into gold',
      difficulty: 'hard',
      definition:
        'A little imp at a spinning wheel turning a heap of hay into shiny treasure.',
    },
    {
      term: 'breadcrumb trail',
      difficulty: 'hard',
      definition:
        'A path of tiny crumbs dropped through the woods so two lost kids can find home.',
    },
    {
      term: 'happily ever after',
      difficulty: 'hard',
      definition:
        'A royal couple riding off toward a sunset castle at the end of a storybook.',
    },
    {
      term: 'three wishes',
      difficulty: 'hard',
      definition:
        'A genie holding up fingers to count how many favors you may ask for.',
    },
    {
      term: 'imaginary friend',
      difficulty: 'hard',
      definition:
        'A pretend buddy, drawn in dotted lines, that only one kid can see.',
    },
    {
      term: 'sunken city',
      difficulty: 'hard',
      definition:
        'A lost kingdom of crumbling towers resting on the ocean floor among the fish.',
    },
    {
      term: 'fairy ring',
      difficulty: 'hard',
      definition:
        'A circle of mushrooms in the grass where tiny folk are said to dance at night.',
    },
    {
      term: 'invisibility cloak',
      difficulty: 'hard',
      definition:
        'A magic cape that makes whoever wears it vanish except for their feet.',
    },
    {
      term: 'nightmare',
      difficulty: 'hard',
      definition:
        'A scary dream full of monsters that makes a sleeper wake up yelling.',
      aliases: ['bad dream'],
    },
    {
      term: 'sleeping dragon',
      difficulty: 'hard',
      definition:
        'A huge scaly beast snoring on a heap of gold while a knight tiptoes past.',
    },
    {
      term: 'golden touch',
      difficulty: 'hard',
      definition:
        'A king who turns everything he touches into gold, even his lunch.',
    },
    {
      term: 'tortoise and hare',
      difficulty: 'hard',
      definition:
        'A slow, steady shell-backed racer beating a speedy napping bunny to the finish.',
    },
    {
      term: 'shapeshifter',
      difficulty: 'hard',
      definition:
        'A creature that can change its body into any animal or person it likes.',
    },
    {
      term: 'turned to stone',
      difficulty: 'hard',
      definition:
        "A startled knight frozen into a gray statue by a snake-haired monster's glare.",
    },
    {
      term: 'walking the plank',
      difficulty: 'hard',
      definition:
        'A blindfolded pirate prisoner inching along a board over shark-filled water.',
    },
    {
      term: 'stone soup',
      difficulty: 'hard',
      definition:
        'Hungry travelers boiling a rock in a pot until villagers add vegetables to share.',
    },
    {
      term: 'under a spell',
      difficulty: 'hard',
      definition:
        'A dazed prince with swirly eyes and sparkles floating around his head.',
    },
    {
      term: 'mother nature',
      difficulty: 'hard',
      definition:
        'A kind lady with a crown of leaves and flowers who looks after the whole planet.',
    },
    {
      term: 'witching hour',
      difficulty: 'hard',
      definition:
        'Midnight on a spooky clock, when ghosts and witches are said to come out.',
    },
    {
      term: 'jack and jill',
      difficulty: 'hard',
      definition: 'Two kids tumbling down a hill with a spilled pail of water.',
    },
    {
      term: 'hickory dickory dock',
      difficulty: 'hard',
      definition:
        'A little mouse scurrying up a grandfather clock until it strikes one.',
    },
    {
      term: 'open sesame',
      difficulty: 'hard',
      definition:
        'Magic words that make a hidden cave door roll aside to reveal piles of treasure.',
    },
    {
      term: 'city of gold',
      difficulty: 'hard',
      definition:
        'A legendary hidden town where every street, roof and tower shines with treasure.',
    },
    {
      term: 'super strength',
      difficulty: 'hard',
      definition:
        'A kid lifting a whole car over their head with one hand like it weighs nothing.',
    },
    {
      term: 'mind reader',
      difficulty: 'hard',
      definition:
        'A mystic with fingers on their temples who knows exactly what you are thinking.',
    },
    {
      term: 'time freeze',
      difficulty: 'hard',
      definition:
        'Everyone and everything stuck in mid-air except one person strolling around.',
    },
    {
      term: 'knighting ceremony',
      difficulty: 'hard',
      definition:
        'A king tapping a sword on each shoulder of someone kneeling before the throne.',
      aliases: ['knighting'],
    },
    {
      term: 'coronation',
      difficulty: 'hard',
      definition:
        'A new queen kneeling as a glittering crown is placed on her head before a crowd.',
    },
  ],
}
