import type { WordPackData } from '../play/types'

/**
 * Curated `animals` pack. Ids derive from `animals/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const ANIMALS_PACK: WordPackData = {
  id: 'animals',
  words: [
    // Easy
    {
      term: 'cat',
      difficulty: 'easy',
      definition:
        'A small furry pet that purrs, meows, and loves to chase mice.',
    },
    {
      term: 'dog',
      difficulty: 'easy',
      definition:
        'A loyal furry pet that barks, wags its tail, and fetches sticks.',
    },
    {
      term: 'rabbit',
      difficulty: 'easy',
      definition:
        'A small furry animal with long ears and a fluffy tail that hops around.',
      aliases: ['bunny'],
    },
    {
      term: 'octopus',
      difficulty: 'easy',
      definition:
        'A soft sea creature with eight long arms covered in round suckers.',
    },
    {
      term: 'goldfish',
      difficulty: 'easy',
      definition:
        'A small orange pet that swims around in a glass bowl of water.',
    },
    {
      term: 'pig',
      difficulty: 'easy',
      definition:
        'A pink farm animal with a flat snout and a curly tail that oinks.',
    },
    {
      term: 'cow',
      difficulty: 'easy',
      definition:
        'A big spotted farm animal that moos, chews grass, and gives milk.',
    },
    {
      term: 'horse',
      difficulty: 'easy',
      definition:
        'A large animal with hooves, a flowing mane, and a long tail that people ride.',
    },
    {
      term: 'sheep',
      difficulty: 'easy',
      definition: 'A farm animal covered in thick, fluffy wool that says baa.',
    },
    {
      term: 'duck',
      difficulty: 'easy',
      definition:
        'A water bird with a flat orange bill and webbed feet that quacks.',
    },
    {
      term: 'chicken',
      difficulty: 'easy',
      definition: 'A farm bird with a red comb that clucks and lays eggs.',
    },
    {
      term: 'owl',
      difficulty: 'easy',
      definition:
        'A bird with big round eyes that hoots and is awake at night.',
    },
    {
      term: 'penguin',
      difficulty: 'easy',
      definition:
        'A black-and-white bird that waddles on ice and swims but cannot fly.',
    },
    {
      term: 'frog',
      difficulty: 'easy',
      definition:
        'A green pond animal with long back legs that leaps and croaks.',
    },
    {
      term: 'turtle',
      difficulty: 'easy',
      definition:
        'A slow reptile that can hide inside the hard shell on its back.',
    },
    {
      term: 'snake',
      difficulty: 'easy',
      definition: 'A long reptile with no legs that slithers and hisses.',
    },
    {
      term: 'snail',
      difficulty: 'easy',
      definition:
        'A slow, slimy little creature that carries a spiral shell on its back.',
    },
    {
      term: 'bee',
      difficulty: 'easy',
      definition:
        'A fuzzy yellow-and-black flying insect that buzzes, makes honey, and can sting.',
      aliases: ['bumblebee'],
    },
    {
      term: 'butterfly',
      difficulty: 'easy',
      definition:
        'An insect with big, colorful wings that flutters from flower to flower.',
    },
    {
      term: 'ladybug',
      difficulty: 'easy',
      definition: 'A tiny round red beetle with black spots on its back.',
    },
    {
      term: 'spider',
      difficulty: 'easy',
      definition:
        'An eight-legged creature that spins a sticky web to catch bugs.',
    },
    {
      term: 'elephant',
      difficulty: 'easy',
      definition:
        'A huge gray animal with a long trunk, floppy ears, and ivory tusks.',
    },
    {
      term: 'giraffe',
      difficulty: 'easy',
      definition:
        'A very tall spotted animal with a long neck that nibbles leaves from treetops.',
    },
    {
      term: 'zebra',
      difficulty: 'easy',
      definition:
        'A horse-like wild animal covered in black and white stripes.',
    },
    {
      term: 'lion',
      difficulty: 'easy',
      definition: 'A big wild cat with a shaggy mane and a mighty roar.',
    },
    {
      term: 'tiger',
      difficulty: 'easy',
      definition: 'A big orange wild cat with bold black stripes.',
    },
    {
      term: 'monkey',
      difficulty: 'easy',
      definition:
        'A playful animal with a long tail that swings through trees and eats bananas.',
    },
    {
      term: 'shark',
      difficulty: 'easy',
      definition:
        'A big ocean fish with rows of sharp teeth and a fin that sticks out of the water.',
    },
    {
      term: 'whale',
      difficulty: 'easy',
      definition:
        'A gigantic sea animal that breathes air and sprays water from a blowhole.',
    },
    {
      term: 'crab',
      difficulty: 'easy',
      definition:
        'A sea creature with a hard shell and two pinching claws that walks sideways.',
    },
    {
      term: 'starfish',
      difficulty: 'easy',
      definition:
        'A sea animal with five arms that looks like a star lying on the ocean floor.',
      aliases: ['sea star'],
    },
    {
      term: 'bat',
      difficulty: 'easy',
      definition:
        'A furry flying animal that sleeps upside down and comes out at night.',
    },
    {
      term: 'mouse',
      difficulty: 'easy',
      definition:
        'A tiny furry animal with round ears and a long thin tail that squeaks.',
    },
    {
      term: 'panda',
      difficulty: 'easy',
      definition: 'A black-and-white bear that sits and munches on bamboo.',
    },
    {
      term: 'bear',
      difficulty: 'easy',
      definition:
        'A big, furry brown animal that stands up on its back legs and loves honey.',
    },
    {
      term: 'ant',
      difficulty: 'easy',
      definition:
        'A tiny six-legged insect that marches in a long line carrying crumbs home.',
    },
    {
      term: 'worm',
      difficulty: 'easy',
      definition:
        'A long, wiggly pink creature that tunnels through dirt and pops up after the rain.',
      aliases: ['earthworm'],
    },
    {
      term: 'goat',
      difficulty: 'easy',
      definition:
        'A farm animal with little horns and a chin beard that will nibble almost anything.',
    },
    {
      term: 'donkey',
      difficulty: 'easy',
      definition:
        'A gray farm animal like a small horse with very long ears that says hee-haw.',
    },
    {
      term: 'swan',
      difficulty: 'easy',
      definition:
        'A graceful white water bird with a long, curved neck that glides across lakes.',
    },
    {
      term: 'eagle',
      difficulty: 'easy',
      definition:
        'A large bird of prey with a hooked yellow beak and sharp talons that soars up high.',
    },
    {
      term: 'deer',
      difficulty: 'easy',
      definition:
        'A gentle forest animal with long skinny legs, a white tail, and antlers on the males.',
    },
    {
      term: 'seal',
      difficulty: 'easy',
      definition:
        'A sleek gray sea animal with flippers that barks and flops around on the rocks.',
    },
    {
      term: 'gorilla',
      difficulty: 'easy',
      definition: 'A huge, strong ape that thumps on its chest with its fists.',
    },
    {
      term: 'hamster',
      difficulty: 'easy',
      definition:
        'A small, chubby pet rodent that stuffs food in its cheeks and runs on a wheel.',
    },
    {
      term: 'rooster',
      difficulty: 'easy',
      definition:
        'A proud male farm bird with a floppy red comb that crows loudly at sunrise.',
    },
    {
      term: 'chick',
      difficulty: 'easy',
      definition:
        'A fluffy yellow baby bird that just pecked its way out of an egg.',
    },
    {
      term: 'lizard',
      difficulty: 'easy',
      definition:
        'A small scaly reptile with four legs and a long tail that suns itself on rocks.',
    },
    {
      term: 'crow',
      difficulty: 'easy',
      definition:
        'A big, glossy black bird that caws loudly from fences and treetops.',
    },
    {
      term: 'pigeon',
      difficulty: 'easy',
      definition:
        'A gray city bird that bobs its head and pecks at crumbs on the sidewalk.',
    },
    {
      term: 'seagull',
      difficulty: 'easy',
      definition:
        'A white-and-gray beach bird that squawks and swoops down to steal your french fries.',
      aliases: ['gull'],
    },
    {
      term: 'fly',
      difficulty: 'easy',
      definition:
        'A buzzing little insect with big red eyes that loves to land on your food.',
      aliases: ['housefly'],
    },
    {
      term: 'turkey',
      difficulty: 'easy',
      definition:
        'A big farm bird with a fan of tail feathers and a wobbly red wattle that gobbles.',
    },
    {
      term: 'bull',
      difficulty: 'easy',
      definition:
        'A big, strong male cow with sharp horns that snorts and stamps before it charges.',
    },
    {
      term: 'beaver',
      difficulty: 'easy',
      definition:
        'A furry animal with big orange front teeth and a flat paddle tail that builds dams.',
    },
    {
      term: 'lobster',
      difficulty: 'easy',
      definition:
        'A red sea creature with two giant claws, a long tail, and waving feelers.',
    },
    {
      term: 'goose',
      difficulty: 'easy',
      definition:
        'A big honking water bird with a long neck that chases people around the park.',
    },
    {
      term: 'mosquito',
      difficulty: 'easy',
      definition:
        'A tiny buzzing bug with a needle nose that bites you and leaves an itchy bump.',
    },
    {
      term: 'moose',
      difficulty: 'easy',
      definition:
        'A huge, long-faced forest animal with wide, flat antlers shaped like shovels.',
    },
    {
      term: 'hedgehog',
      difficulty: 'easy',
      definition:
        'A small, round, prickly animal with a pointy nose that curls up into a spiky ball.',
    },
    {
      term: 'squid',
      difficulty: 'easy',
      definition:
        'A sea creature with a pointy head and ten arms that squirts ink to escape.',
    },
    {
      term: 'shrimp',
      difficulty: 'easy',
      definition:
        'A small, curled-up pink sea creature with lots of tiny legs and long feelers.',
    },

    // Medium
    {
      term: 'kangaroo',
      difficulty: 'medium',
      definition:
        'An Australian animal that hops on big back legs and carries its baby in a pouch.',
    },
    {
      term: 'dolphin',
      difficulty: 'medium',
      definition:
        'A smart, friendly sea animal with a curved fin that leaps out of the waves.',
    },
    {
      term: 'jellyfish',
      difficulty: 'medium',
      definition:
        'A see-through sea creature with a soft dome and long stinging tentacles.',
    },
    {
      term: 'seahorse',
      difficulty: 'medium',
      definition:
        'A tiny fish with a horse-shaped head and a curly tail that swims upright.',
    },
    {
      term: 'stingray',
      difficulty: 'medium',
      definition:
        'A flat, diamond-shaped fish that glides along the seafloor with a long, thin tail.',
    },
    {
      term: 'pufferfish',
      difficulty: 'medium',
      definition:
        'A spiky fish that blows itself up like a balloon when it is scared.',
      aliases: ['blowfish'],
    },
    {
      term: 'walrus',
      difficulty: 'medium',
      definition:
        'A big, blubbery sea mammal with long white tusks and a bristly mustache.',
    },
    {
      term: 'polar bear',
      difficulty: 'medium',
      definition:
        'A huge white bear that lives on Arctic ice and swims in freezing water.',
    },
    {
      term: 'koala',
      difficulty: 'medium',
      definition:
        'A fuzzy gray Australian animal that hugs eucalyptus trees and sleeps most of the day.',
      aliases: ['koala bear'],
    },
    {
      term: 'camel',
      difficulty: 'medium',
      definition: 'A desert animal with one or two humps on its back.',
    },
    {
      term: 'hippopotamus',
      difficulty: 'medium',
      definition:
        'A huge, round animal that wallows in rivers and can open its mouth super wide.',
      aliases: ['hippo'],
    },
    {
      term: 'rhinoceros',
      difficulty: 'medium',
      definition:
        'A big, thick-skinned gray animal with one or two horns on its nose.',
      aliases: ['rhino'],
    },
    {
      term: 'crocodile',
      difficulty: 'medium',
      definition:
        'A long reptile with a toothy snout that lurks in rivers with only its eyes showing.',
    },
    {
      term: 'fox',
      difficulty: 'medium',
      definition:
        'A wild animal with orange fur, pointy ears, and a big bushy tail.',
    },
    {
      term: 'wolf',
      difficulty: 'medium',
      definition:
        'A wild relative of the dog that lives in packs and howls at the moon.',
    },
    {
      term: 'raccoon',
      difficulty: 'medium',
      definition:
        'A gray animal with a black mask around its eyes and a ringed tail that raids trash cans.',
    },
    {
      term: 'skunk',
      difficulty: 'medium',
      definition:
        'A black animal with a white stripe down its back that sprays a terrible smell.',
    },
    {
      term: 'squirrel',
      difficulty: 'medium',
      definition:
        'A small tree-climbing animal with a bushy tail that gathers acorns.',
    },
    {
      term: 'sloth',
      difficulty: 'medium',
      definition:
        'A very slow animal that hangs upside down from tree branches.',
    },
    {
      term: 'parrot',
      difficulty: 'medium',
      definition:
        'A colorful tropical bird with a hooked beak that can copy human words.',
    },
    {
      term: 'flamingo',
      difficulty: 'medium',
      definition: 'A tall pink bird that often balances on one long leg.',
    },
    {
      term: 'peacock',
      difficulty: 'medium',
      definition:
        'A bird that spreads a giant fan of colorful tail feathers covered in eye spots.',
    },
    {
      term: 'ostrich',
      difficulty: 'medium',
      definition:
        'A giant bird with a long neck and long legs that runs fast but cannot fly.',
    },
    {
      term: 'toucan',
      difficulty: 'medium',
      definition: 'A tropical bird with an enormous, brightly colored beak.',
    },
    {
      term: 'hummingbird',
      difficulty: 'medium',
      definition:
        'A tiny bird that hovers beside flowers by beating its wings super fast.',
    },
    {
      term: 'dragonfly',
      difficulty: 'medium',
      definition:
        'An insect with a long thin body and four clear wings that zips over ponds.',
    },
    {
      term: 'caterpillar',
      difficulty: 'medium',
      definition: 'A fuzzy, crawling baby butterfly that munches on leaves.',
    },
    {
      term: 'grasshopper',
      difficulty: 'medium',
      definition:
        'A green insect with long, bent back legs that jumps through fields.',
    },
    {
      term: 'T-rex',
      difficulty: 'medium',
      definition:
        'A huge meat-eating dinosaur with giant jaws, sharp teeth, and tiny arms.',
      aliases: ['tyrannosaurus', 'tyrannosaurus rex'],
    },
    {
      term: 'triceratops',
      difficulty: 'medium',
      definition:
        'A plant-eating dinosaur with three horns and a big bony frill behind its head.',
    },
    {
      term: 'llama',
      difficulty: 'medium',
      definition:
        'A fluffy, long-necked mountain animal with banana-shaped ears that might spit at you.',
    },
    {
      term: 'porcupine',
      difficulty: 'medium',
      definition:
        'A chubby animal covered in long, sharp quills that stand straight up when it is scared.',
    },
    {
      term: 'mole',
      difficulty: 'medium',
      definition:
        'A little digging animal with tiny eyes, a pink nose, and huge paws that lives underground.',
    },
    {
      term: 'orca',
      difficulty: 'medium',
      definition:
        'A black-and-white whale with a tall back fin that hunts in family groups.',
      aliases: ['killer whale'],
    },
    {
      term: 'swordfish',
      difficulty: 'medium',
      definition:
        'A big ocean fish with a long, flat, pointy bill sticking out of its face like a blade.',
    },
    {
      term: 'clownfish',
      difficulty: 'medium',
      definition:
        'A small orange fish with white stripes that hides among the tentacles of a sea anemone.',
    },
    {
      term: 'cheetah',
      difficulty: 'medium',
      definition:
        'The fastest runner on land, a slim spotted wild cat built for super-speedy sprints.',
    },
    {
      term: 'bison',
      difficulty: 'medium',
      definition:
        'A huge, shaggy brown animal with a big hump and short horns that roams the plains.',
      aliases: ['buffalo'],
    },
    {
      term: 'pelican',
      difficulty: 'medium',
      definition:
        'A big water bird with a stretchy pouch under its long beak for scooping up fish.',
    },
    {
      term: 'stork',
      difficulty: 'medium',
      definition:
        'A tall, long-legged bird that, in old stories, delivers babies wrapped in a bundle.',
    },
    {
      term: 'cobra',
      difficulty: 'medium',
      definition:
        'A snake that rears up tall and spreads a wide hood around its head.',
    },
    {
      term: 'scorpion',
      difficulty: 'medium',
      definition:
        'A desert creature with two pincers and a curled tail that ends in a stinger.',
    },
    {
      term: 'cockroach',
      difficulty: 'medium',
      definition:
        'A brown, shiny bug with long feelers that scurries away when the lights come on.',
      aliases: ['roach'],
    },
    {
      term: 'centipede',
      difficulty: 'medium',
      definition:
        'A long, skinny creepy-crawly with dozens and dozens of tiny legs.',
    },
    {
      term: 'moth',
      difficulty: 'medium',
      definition:
        'A dusty, fuzzy night insect that flutters around and around the porch light.',
    },
    {
      term: 'poodle',
      difficulty: 'medium',
      definition:
        'A curly-haired dog groomed with fluffy pom-poms on its head, legs, and tail.',
    },
    {
      term: 'dalmatian',
      difficulty: 'medium',
      definition:
        'A white dog covered in black spots, famous for riding along on fire trucks.',
    },
    {
      term: 'chipmunk',
      difficulty: 'medium',
      definition:
        'A tiny striped animal that stuffs its cheeks so full of nuts that they bulge.',
    },
    {
      term: 'tadpole',
      difficulty: 'medium',
      definition:
        'A baby frog with a round body and a wiggly tail that swims around in ponds.',
      aliases: ['polliwog'],
    },
    {
      term: 'oyster',
      difficulty: 'medium',
      definition:
        'A rough, flat shellfish that sometimes hides a shiny pearl inside.',
    },
    {
      term: 'robin',
      difficulty: 'medium',
      definition:
        'A small brown songbird with a bright orange-red chest that tugs worms from the lawn.',
    },
    {
      term: 'canary',
      difficulty: 'medium',
      definition:
        'A little yellow songbird that chirps and sings inside a cage.',
    },
    {
      term: 'orangutan',
      difficulty: 'medium',
      definition:
        'A shaggy orange ape with very long arms that swings through rainforest trees.',
    },
    {
      term: 'warthog',
      difficulty: 'medium',
      definition:
        'A wild pig with big curved tusks and lumpy bumps all over its face.',
    },
    {
      term: 'sea urchin',
      difficulty: 'medium',
      definition:
        'A round, spiky ball of a sea creature that clings to rocks on the ocean floor.',
      aliases: ['urchin'],
    },
    {
      term: 'dachshund',
      difficulty: 'medium',
      definition:
        'A long, low dog with stubby little legs, shaped a lot like a hot dog.',
      aliases: ['wiener dog', 'sausage dog'],
    },
    {
      term: 'pug',
      difficulty: 'medium',
      definition:
        'A small dog with a squished, wrinkly face, bulging eyes, and a curly tail.',
    },
    {
      term: 'catfish',
      difficulty: 'medium',
      definition:
        'A whiskery river fish that lurks along the muddy bottom with long feelers by its mouth.',
    },
    {
      term: 'rattlesnake',
      difficulty: 'medium',
      definition:
        'A snake that shakes the noisy, beaded tip of its tail as a warning.',
    },
    {
      term: 'inchworm',
      difficulty: 'medium',
      definition:
        'A little green caterpillar that scoots along by arching its back into a loop.',
    },
    {
      term: 'piranha',
      difficulty: 'medium',
      definition:
        'A small river fish with a mouthful of razor-sharp teeth that hunts in hungry groups.',
    },
    {
      term: 'slug',
      difficulty: 'medium',
      definition:
        'A slimy, snail-like creature with no shell that leaves a shiny trail behind it.',
    },
    {
      term: 'hyena',
      difficulty: 'medium',
      definition:
        'A spotted, scruffy wild animal of the plains famous for its giggling laugh.',
    },
    {
      term: 'sheepdog',
      difficulty: 'medium',
      definition:
        'A shaggy farm dog that runs circles around the flock to herd it into the pen.',
    },
    {
      term: 'duckling',
      difficulty: 'medium',
      definition:
        'A fuzzy yellow baby bird that waddles in a line behind its mother on the pond.',
    },

    // Hard
    {
      term: 'hermit crab',
      difficulty: 'hard',
      definition:
        'A crab that moves into an empty seashell and carries it around as its home.',
    },
    {
      term: 'praying mantis',
      difficulty: 'hard',
      definition:
        'A long green insect that holds up its spiky front legs folded like hands in prayer.',
      aliases: ['mantis'],
    },
    {
      term: 'chameleon',
      difficulty: 'hard',
      definition:
        'A lizard with a curly tail and swiveling eyes that changes color to blend in.',
    },
    {
      term: 'platypus',
      difficulty: 'hard',
      definition:
        "A furry Australian animal with a duck's bill and a beaver's tail that lays eggs.",
    },
    {
      term: 'anteater',
      difficulty: 'hard',
      definition:
        'An animal with a very long snout and a sticky tongue that slurps up ants.',
    },
    {
      term: 'armadillo',
      difficulty: 'hard',
      definition:
        'A small animal covered in bony armor plates that can roll up into a ball.',
    },
    {
      term: 'narwhal',
      difficulty: 'hard',
      definition:
        'An Arctic whale with one long, spiral tusk sticking out of its head like a horn.',
    },
    {
      term: 'electric eel',
      difficulty: 'hard',
      definition:
        'A long, snakelike fish that can stun its prey with a powerful shock.',
    },
    {
      term: 'pterodactyl',
      difficulty: 'hard',
      definition:
        'A flying reptile from dinosaur times with leathery wings and a long, pointed beak.',
    },
    {
      term: 'stegosaurus',
      difficulty: 'hard',
      definition:
        'A plant-eating dinosaur with tall plates along its back and spikes on its tail.',
    },
    {
      term: 'guinea pig',
      difficulty: 'hard',
      definition:
        'A chubby, tailless pet rodent that squeaks and lives in a cage.',
    },
    {
      term: 'meerkat',
      difficulty: 'hard',
      definition:
        'A small desert animal that stands up tall on its back legs to keep watch.',
    },
    {
      term: 'vulture',
      difficulty: 'hard',
      definition:
        'A large bird with a bald head that circles in the sky looking for a meal.',
    },
    {
      term: 'firefly',
      difficulty: 'hard',
      definition:
        'A beetle whose tail glows with light as it flies on summer nights.',
      aliases: ['lightning bug'],
    },
    {
      term: 'woolly mammoth',
      difficulty: 'hard',
      definition:
        'A giant prehistoric elephant covered in long shaggy fur, with huge curved tusks.',
      aliases: ['mammoth', 'wooly mammoth'],
    },
    {
      term: 'saber-toothed tiger',
      difficulty: 'hard',
      definition: 'A prehistoric big cat with two very long, knife-like fangs.',
      aliases: ['saber-tooth tiger'],
    },
    {
      term: 'otter',
      difficulty: 'hard',
      definition:
        'A playful furry swimmer that floats on its back and cracks shells on its belly.',
      aliases: ['sea otter'],
    },
    {
      term: 'hammerhead shark',
      difficulty: 'hard',
      definition:
        'A shark with a wide, flat head that sticks out on both sides, with an eye at each end.',
      aliases: ['hammerhead'],
    },
    {
      term: 'opossum',
      difficulty: 'hard',
      definition:
        'A gray animal with a pointed face and a bare tail that plays dead when scared.',
      aliases: ['possum'],
    },
    {
      term: 'anglerfish',
      difficulty: 'hard',
      definition:
        'A deep-sea fish with a glowing lure dangling in front of its toothy mouth.',
    },
    {
      term: 'woodpecker',
      difficulty: 'hard',
      definition:
        'A bird that hammers holes into tree trunks with its strong, pointed beak.',
    },
    {
      term: 'sea cucumber',
      difficulty: 'hard',
      definition:
        'A squishy, sausage-shaped sea creature that lies around lazily on the ocean floor.',
    },
    {
      term: 'manatee',
      difficulty: 'hard',
      definition:
        'A slow, chubby gray sea mammal with a paddle tail that munches underwater plants.',
      aliases: ['sea cow'],
    },
    {
      term: 'puffin',
      difficulty: 'hard',
      definition:
        'A black-and-white seabird with a big, colorful striped beak, often full of little fish.',
    },
    {
      term: 'lemur',
      difficulty: 'hard',
      definition:
        'A wide-eyed tree-climbing animal with a long, black-and-white ringed tail.',
    },
    {
      term: 'blobfish',
      difficulty: 'hard',
      definition:
        'A droopy, pink, gloomy-faced deep-sea fish often called the ugliest animal alive.',
    },
    {
      term: 'axolotl',
      difficulty: 'hard',
      definition:
        'A pink salamander with feathery frills around its head and a permanent little smile.',
    },
    {
      term: 'capybara',
      difficulty: 'hard',
      definition:
        'A giant, calm rodent that lounges in the water, often with a bird sitting on its head.',
    },
    {
      term: 'red panda',
      difficulty: 'hard',
      definition:
        'A fluffy, rust-colored tree animal with a striped tail and a white-masked face.',
    },
    {
      term: 'flying squirrel',
      difficulty: 'hard',
      definition:
        'A squirrel with stretchy skin between its legs that glides from tree to tree.',
    },
    {
      term: 'dung beetle',
      difficulty: 'hard',
      definition:
        'A bug that rolls a big ball of animal droppings across the ground with its back legs.',
    },
    {
      term: 'flea',
      difficulty: 'hard',
      definition: 'A teeny jumping bug that makes a dog scratch and scratch.',
    },
    {
      term: 'termite',
      difficulty: 'hard',
      definition:
        'A pale little bug that chews through wooden houses and builds giant dirt towers.',
    },
    {
      term: 'baboon',
      difficulty: 'hard',
      definition:
        'A big monkey with a long, dog-like snout and a bright red, bald bottom.',
    },
    {
      term: 'barnacle',
      difficulty: 'hard',
      definition:
        'A tiny shelled creature that glues itself onto ships, rocks, and even whales.',
    },
    {
      term: 'brontosaurus',
      difficulty: 'hard',
      definition:
        'A giant plant-eating dinosaur with a super long neck and an even longer tail.',
    },
    {
      term: 'velociraptor',
      difficulty: 'hard',
      definition:
        'A quick, clever dinosaur with a big curved claw on each foot that hunted in packs.',
      aliases: ['raptor'],
    },
    {
      term: 'dodo',
      difficulty: 'hard',
      definition:
        'A chubby, flightless bird with a big hooked beak that went extinct long ago.',
    },
    {
      term: 'stick insect',
      difficulty: 'hard',
      definition:
        'A long, skinny bug that looks exactly like a twig until it starts to walk.',
      aliases: ['stick bug'],
    },
    {
      term: 'sea anemone',
      difficulty: 'hard',
      definition:
        'A soft, colorful sea creature with waving tentacles that looks like an underwater flower.',
      aliases: ['anemone'],
    },
    {
      term: 'fainting goat',
      difficulty: 'hard',
      definition:
        'A goat whose legs lock up so it tips over stiffly whenever it gets startled.',
    },
    {
      term: 'queen bee',
      difficulty: 'hard',
      definition:
        'The big boss of the hive, wearing a tiny crown and laying all the eggs.',
    },
    {
      term: 'school of fish',
      difficulty: 'hard',
      definition:
        'A huge group of little swimmers all moving together in the same direction.',
    },
    {
      term: 'flying fish',
      difficulty: 'hard',
      definition:
        'A fish with big wing-like fins that leaps out of the sea and glides over the waves.',
    },
    {
      term: 'hairless cat',
      difficulty: 'hard',
      definition:
        'A wrinkly cat with no fur at all, just bare pink skin and very big ears.',
    },
    {
      term: 'salmon',
      difficulty: 'hard',
      definition:
        'A silvery fish that leaps up waterfalls to swim upstream while hungry bears wait.',
    },
    {
      term: 'howler monkey',
      difficulty: 'hard',
      definition:
        'A monkey that hollers so loudly it can be heard for miles across the jungle.',
    },
    {
      term: 'megalodon',
      difficulty: 'hard',
      definition:
        'A prehistoric shark so gigantic that each of its teeth was as big as your hand.',
    },
    {
      term: 'whale shark',
      difficulty: 'hard',
      definition:
        'The biggest fish in the sea, a gentle spotted giant that gulps down tiny plankton.',
    },
    {
      term: 'lionfish',
      difficulty: 'hard',
      definition:
        "A striped fish with long, frilly, spiky fins that fan out like a lion's mane.",
    },
  ],
}
