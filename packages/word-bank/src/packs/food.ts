import type { WordPackData } from '../play/types'

/**
 * Curated `food` pack. Ids derive from `food/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const FOOD_PACK: WordPackData = {
  id: 'food',
  words: [
    {
      term: 'pizza',
      difficulty: 'easy',
      definition:
        'A flat round bread baked with tomato sauce and melted cheese on top.',
    },
    {
      term: 'banana',
      difficulty: 'easy',
      definition: 'A long, curved yellow fruit that you peel before eating.',
    },
    {
      term: 'apple',
      difficulty: 'easy',
      definition: 'A round, crunchy red or green fruit with a stem on top.',
    },
    {
      term: 'watermelon',
      difficulty: 'easy',
      definition:
        'A huge green-striped fruit with juicy red flesh and black seeds.',
    },
    {
      term: 'pineapple',
      difficulty: 'easy',
      definition:
        'A spiky tropical fruit with tough skin and a crown of leaves.',
    },
    {
      term: 'strawberry',
      difficulty: 'easy',
      definition:
        'A small red heart-shaped fruit with tiny seeds on the outside.',
    },
    {
      term: 'cherry',
      difficulty: 'easy',
      definition: 'A small round red fruit that grows in pairs on long stems.',
    },
    {
      term: 'grape',
      difficulty: 'easy',
      definition: 'A small round fruit that grows in bunches, green or purple.',
    },
    {
      term: 'lemon',
      difficulty: 'easy',
      definition: 'A sour yellow oval fruit used to make tangy drinks.',
    },
    {
      term: 'pear',
      difficulty: 'easy',
      definition:
        'A sweet fruit that is narrow at the top and round at the bottom.',
    },
    {
      term: 'carrot',
      difficulty: 'easy',
      definition: 'A long orange root vegetable with leafy green tops.',
    },
    {
      term: 'corn',
      difficulty: 'easy',
      definition: 'A yellow cob covered in rows of juicy kernels.',
      aliases: ['corn on the cob'],
    },
    {
      term: 'broccoli',
      difficulty: 'easy',
      definition: 'A green vegetable that looks like a tiny bushy tree.',
    },
    {
      term: 'mushroom',
      difficulty: 'easy',
      definition: 'A small fungus with a round cap on a short stem.',
    },
    {
      term: 'pumpkin',
      difficulty: 'easy',
      definition: 'A big round orange squash with ridges and a thick stem.',
    },
    {
      term: 'hamburger',
      difficulty: 'easy',
      definition:
        'A beef patty in a bun, often with cheese, lettuce, and tomato.',
      aliases: ['burger'],
    },
    {
      term: 'hot dog',
      difficulty: 'easy',
      definition:
        'A sausage in a long bun, often topped with mustard or ketchup.',
    },
    {
      term: 'taco',
      difficulty: 'easy',
      definition: 'A folded corn shell stuffed with meat, cheese, and lettuce.',
    },
    {
      term: 'sandwich',
      difficulty: 'easy',
      definition:
        'Fillings like meat or cheese stacked between two slices of bread.',
    },
    {
      term: 'french fries',
      difficulty: 'easy',
      definition: 'Thin strips of fried potato, often served with ketchup.',
      aliases: ['fries'],
    },
    {
      term: 'pancake',
      difficulty: 'easy',
      definition: 'A flat, round breakfast cake served in a stack with syrup.',
      aliases: ['flapjack', 'hotcake'],
    },
    {
      term: 'waffle',
      difficulty: 'easy',
      definition:
        'A crispy breakfast cake with a grid of little square pockets.',
    },
    {
      term: 'bread',
      difficulty: 'easy',
      definition:
        'A baked loaf made from flour that you slice for sandwiches and toast.',
    },
    {
      term: 'fried egg',
      difficulty: 'easy',
      definition:
        'A yellow yolk surrounded by white, cooked flat in a hot pan for breakfast.',
    },
    {
      term: 'cheese',
      difficulty: 'easy',
      definition:
        'A yellow dairy food, sometimes shown as a wedge full of holes.',
    },
    {
      term: 'popcorn',
      difficulty: 'easy',
      definition:
        'Fluffy white puffs of heated kernels, often eaten at the movies.',
    },
    {
      term: 'cookie',
      difficulty: 'easy',
      definition:
        'A small, flat, sweet baked treat, often with chocolate chips.',
    },
    {
      term: 'cupcake',
      difficulty: 'easy',
      definition:
        'A single-serving cake baked in a paper liner and topped with frosting.',
    },
    {
      term: 'doughnut',
      difficulty: 'easy',
      definition:
        'A sweet fried ring of dough, often glazed or covered in sprinkles.',
      aliases: ['donut'],
    },
    {
      term: 'ice cream cone',
      difficulty: 'easy',
      definition: 'Scoops of a frozen sweet treat piled on a crunchy wafer.',
      aliases: ['ice cream'],
    },
    {
      term: 'lollipop',
      difficulty: 'easy',
      definition: 'A hard candy on a stick that you lick.',
    },
    {
      term: 'milk',
      difficulty: 'easy',
      definition: 'A white drink that comes from cows, often poured on cereal.',
    },
    {
      term: 'orange',
      difficulty: 'easy',
      definition:
        'A round, juicy citrus fruit with a bumpy peel that splits into sweet wedges.',
    },
    {
      term: 'egg',
      difficulty: 'easy',
      definition:
        'An oval with a smooth white shell that a hen lays, with a runny yolk inside.',
    },
    {
      term: 'peach',
      difficulty: 'easy',
      definition:
        'A fuzzy, round, orange-pink fruit with a big wrinkly pit in the middle.',
    },
    {
      term: 'kiwi',
      difficulty: 'easy',
      definition:
        'A small fuzzy brown fruit that is bright green with tiny black seeds inside.',
    },
    {
      term: 'blueberry',
      difficulty: 'easy',
      definition:
        'A tiny, round, deep blue fruit often baked into muffins and pancakes.',
    },
    {
      term: 'tomato',
      difficulty: 'easy',
      definition:
        'A round, juicy red fruit that most people treat like a vegetable.',
    },
    {
      term: 'lettuce',
      difficulty: 'easy',
      definition:
        'A leafy green head of crisp leaves tucked into salads and burgers.',
    },
    {
      term: 'onion',
      difficulty: 'easy',
      definition:
        'A round, papery-skinned bulb with many layers that makes you cry when you chop it.',
    },
    {
      term: 'peanut',
      difficulty: 'easy',
      definition:
        'A bumpy tan shell holding two crunchy nuts, a favorite snack of circus elephants.',
    },
    {
      term: 'chocolate bar',
      difficulty: 'easy',
      definition:
        'A flat, brown, sweet treat that snaps apart into little squares.',
      aliases: ['candy bar'],
    },
    {
      term: 'candy cane',
      difficulty: 'easy',
      definition:
        'A red-and-white striped peppermint stick bent into a hook at the top.',
    },
    {
      term: 'muffin',
      difficulty: 'easy',
      definition:
        'A puffy little breakfast cake with a domed top, often dotted with berries.',
    },
    {
      term: 'salad',
      difficulty: 'easy',
      definition:
        'A bowl of crunchy lettuce, tomatoes, and veggies tossed with dressing.',
    },
    {
      term: 'rice',
      difficulty: 'easy',
      definition:
        'A heap of tiny white grains, often scooped up with chopsticks.',
    },
    {
      term: 'meatball',
      difficulty: 'easy',
      definition:
        'A round lump of ground meat, often piled on spaghetti with tomato sauce.',
    },
    {
      term: 'chicken nugget',
      difficulty: 'easy',
      definition:
        'A small, crispy, breaded bite of chicken that you dunk in sauce.',
    },
    {
      term: 'potato chips',
      difficulty: 'easy',
      definition:
        'Thin, crunchy, salty slices of fried potato that come in a crinkly bag.',
      aliases: ['chips', 'crisps'],
    },
    {
      term: 'orange juice',
      difficulty: 'easy',
      definition:
        'A tall glass of freshly squeezed citrus drink, often poured at breakfast.',
    },
    {
      term: 'coffee',
      difficulty: 'easy',
      definition:
        'A hot, dark, bitter morning drink that grown-ups sip from a steaming mug.',
    },
    {
      term: 'tea',
      difficulty: 'easy',
      definition:
        'A hot drink made by dunking a little bag of leaves into a cup of water.',
    },
    {
      term: 'soda',
      difficulty: 'easy',
      definition:
        'A fizzy, sugary drink in a can or bottle, full of tickly bubbles.',
      aliases: ['pop', 'soft drink'],
    },
    {
      term: 'ice cube',
      difficulty: 'easy',
      definition:
        'A small, clear, frozen block that clinks around in a cold drink.',
    },
    {
      term: 'eggplant',
      difficulty: 'easy',
      definition:
        'A shiny, dark purple vegetable shaped like a big, plump teardrop.',
    },
    {
      term: 'corn dog',
      difficulty: 'easy',
      definition:
        'A hot dog dipped in cornmeal batter, deep-fried, and served on a stick.',
    },
    {
      term: 'snow cone',
      difficulty: 'easy',
      definition:
        'A paper cone of shaved ice soaked in bright, sweet, sticky syrup.',
    },
    {
      term: 'juice box',
      difficulty: 'easy',
      definition:
        'A little cardboard drink with a bendy straw you poke through a foil hole.',
    },
    {
      term: 'lime',
      difficulty: 'easy',
      definition:
        'A small, sour, bright green citrus fruit squeezed over tacos and drinks.',
    },
    {
      term: 'spaghetti',
      difficulty: 'medium',
      definition:
        'Long, thin noodles, often served with tomato sauce and meatballs.',
    },
    {
      term: 'sushi',
      difficulty: 'medium',
      definition: 'Japanese rolls of rice and seaweed, often with raw fish.',
    },
    {
      term: 'burrito',
      difficulty: 'medium',
      definition: 'A big flour tortilla wrapped around beans, rice, and meat.',
    },
    {
      term: 'nachos',
      difficulty: 'medium',
      definition: 'Tortilla chips piled high and covered in melted cheese.',
    },
    {
      term: 'pretzel',
      difficulty: 'medium',
      definition: 'A twisted, salty baked snack shaped like a loose knot.',
    },
    {
      term: 'bacon',
      difficulty: 'medium',
      definition: 'Thin, wavy strips of salty pork fried until crispy.',
    },
    {
      term: 'cereal',
      difficulty: 'medium',
      definition:
        'Crunchy breakfast flakes or loops eaten from a bowl with milk.',
    },
    {
      term: 'croissant',
      difficulty: 'medium',
      definition: 'A flaky, buttery pastry curved like a crescent moon.',
    },
    {
      term: 'cinnamon roll',
      difficulty: 'medium',
      definition:
        'A sweet spiral bun swirled with spice and topped with icing.',
    },
    {
      term: 'pie',
      difficulty: 'medium',
      definition:
        'A baked dessert with a flaky crust and a sweet fruit filling.',
    },
    {
      term: 'fried chicken',
      difficulty: 'medium',
      definition:
        'Crispy, golden, battered drumsticks and wings, often sold in a bucket.',
    },
    {
      term: 'pickle',
      difficulty: 'medium',
      definition:
        'A cucumber soaked in salty vinegar until it turns sour and bumpy.',
    },
    {
      term: 'potato',
      difficulty: 'medium',
      definition:
        'A lumpy brown vegetable dug from the ground, often made into fries.',
    },
    {
      term: 'avocado',
      difficulty: 'medium',
      definition: 'A pear-shaped green fruit with creamy flesh and a big pit.',
    },
    {
      term: 'coconut',
      difficulty: 'medium',
      definition:
        'A hard, hairy brown fruit from a palm tree with white flesh inside.',
    },
    {
      term: 'chili pepper',
      difficulty: 'medium',
      definition: 'A small, curved red or green pod with a spicy, fiery taste.',
      aliases: ['hot pepper', 'chile pepper'],
    },
    {
      term: 'pea pod',
      difficulty: 'medium',
      definition:
        'A green shell that splits open to show a row of little round seeds.',
      aliases: ['peas'],
    },
    {
      term: 'onion ring',
      difficulty: 'medium',
      definition:
        'A crispy battered hoop cut from a sliced bulb that makes you cry when chopped.',
    },
    {
      term: 'ketchup',
      difficulty: 'medium',
      definition: 'A thick red tomato sauce squeezed from a bottle onto fries.',
    },
    {
      term: 'honey',
      difficulty: 'medium',
      definition: 'Sticky golden syrup made by bees, often kept in a jar.',
    },
    {
      term: 'bubble gum',
      difficulty: 'medium',
      definition:
        'A chewy pink candy you can blow into a big balloon until it pops.',
    },
    {
      term: 'cotton candy',
      difficulty: 'medium',
      definition:
        'Fluffy spun sugar wrapped around a paper stick, sold at fairs.',
    },
    {
      term: 'gummy bear',
      difficulty: 'medium',
      definition: 'A small, chewy, fruity candy shaped like a tiny teddy.',
    },
    {
      term: 'marshmallow',
      difficulty: 'medium',
      definition:
        'A soft, white, puffy candy often toasted on a stick over a fire.',
    },
    {
      term: 'milkshake',
      difficulty: 'medium',
      definition:
        'A thick, cold drink of blended ice cream served with a straw.',
    },
    {
      term: 'hot chocolate',
      difficulty: 'medium',
      definition: 'A warm, sweet cocoa drink often topped with marshmallows.',
      aliases: ['hot cocoa', 'cocoa'],
    },
    {
      term: 'lemonade',
      difficulty: 'medium',
      definition:
        'A sweet and sour drink made from squeezed lemons, water, and sugar.',
    },
    {
      term: 'steak',
      difficulty: 'medium',
      definition:
        'A thick slice of grilled beef, sometimes with a T-shaped bone.',
    },
    {
      term: 'mango',
      difficulty: 'medium',
      definition:
        'A juicy tropical fruit with golden flesh wrapped around a big flat seed.',
    },
    {
      term: 'bell pepper',
      difficulty: 'medium',
      definition:
        'A crunchy, hollow, blocky vegetable that comes in red, yellow, and green.',
    },
    {
      term: 'butter',
      difficulty: 'medium',
      definition:
        'A pale yellow stick of creamy spread that melts on warm toast and pancakes.',
    },
    {
      term: 'jam',
      difficulty: 'medium',
      definition:
        'A sweet, sticky fruit spread in a glass jar that you smear on toast.',
      aliases: ['jelly'],
    },
    {
      term: 'ramen',
      difficulty: 'medium',
      definition:
        'A steaming bowl of curly noodles in broth, topped with a soft egg and eaten with chopsticks.',
    },
    {
      term: 'mustard',
      difficulty: 'medium',
      definition: 'A tangy yellow sauce squeezed in a zigzag onto hot dogs.',
    },
    {
      term: 'ice cream sandwich',
      difficulty: 'medium',
      definition:
        'A slab of vanilla ice cream squished between two soft chocolate cookies.',
    },
    {
      term: 'sundae',
      difficulty: 'medium',
      definition:
        'A dish of ice cream piled with hot fudge, whipped cream, nuts, and a cherry on top.',
    },
    {
      term: 'wedding cake',
      difficulty: 'medium',
      definition:
        'A tall, white, tiered dessert with a tiny bride and groom standing on top.',
    },
    {
      term: 'bagel',
      difficulty: 'medium',
      definition:
        'A chewy, round bread with a hole in the middle, often smeared with cream cheese.',
    },
    {
      term: 'fish and chips',
      difficulty: 'medium',
      definition:
        'Golden battered fish with thick fries, served wrapped up in paper.',
    },
    {
      term: 'scrambled eggs',
      difficulty: 'medium',
      definition:
        'Fluffy yellow curds of whisked egg stirred around in a hot pan.',
    },
    {
      term: 'churro',
      difficulty: 'medium',
      definition:
        'A long, ridged stick of fried dough rolled in cinnamon sugar.',
    },
    {
      term: 'egg roll',
      difficulty: 'medium',
      definition:
        'A crispy, golden, fried wrapper stuffed with cabbage and veggies, dipped in sauce.',
    },
    {
      term: 'baguette',
      difficulty: 'medium',
      definition:
        'A super long, skinny loaf of crusty bread, often carried under one arm.',
    },
    {
      term: 'picnic',
      difficulty: 'medium',
      definition:
        'A checkered blanket on the grass with a basket of sandwiches and a few sneaky ants.',
    },
    {
      term: 'jawbreaker',
      difficulty: 'medium',
      definition:
        'A rock-hard, round candy you lick for ages as its colorful layers change.',
    },
    {
      term: 'candy apple',
      difficulty: 'medium',
      definition:
        'A piece of fruit on a stick dipped in shiny, hard, bright red sugar coating.',
      aliases: ['toffee apple'],
    },
    {
      term: 'licorice',
      difficulty: 'medium',
      definition: 'A chewy, twisty rope of red or black candy.',
      aliases: ['liquorice'],
    },
    {
      term: 'candy corn',
      difficulty: 'medium',
      definition:
        'A tiny triangle candy striped white, orange, and yellow, eaten at Halloween.',
    },
    {
      term: 'brownie',
      difficulty: 'medium',
      definition:
        'A chewy square of rich, fudgy chocolate cake cut from a baking pan.',
    },
    {
      term: 'pudding',
      difficulty: 'medium',
      definition:
        'A smooth, creamy dessert, often chocolate, eaten with a spoon from a little cup.',
    },
    {
      term: 'whipped cream',
      difficulty: 'medium',
      definition:
        'A fluffy white swirl sprayed from a can onto pies and sundaes.',
    },
    {
      term: 'gingerbread man',
      difficulty: 'medium',
      definition:
        'A spicy brown cookie shaped like a little person with icing buttons.',
    },
    {
      term: 'grilled cheese',
      difficulty: 'medium',
      definition:
        'A toasted sandwich with gooey melted cheese stretching out as you pull it apart.',
    },
    {
      term: 'barbecue',
      difficulty: 'medium',
      definition:
        'Burgers and ribs sizzling on an outdoor grill as smoky clouds drift up.',
      aliases: ['bbq', 'barbeque'],
    },
    {
      term: 'ribs',
      difficulty: 'medium',
      definition:
        'A rack of sticky, saucy, meaty bones that you eat with your fingers.',
    },
    {
      term: 'mashed potatoes',
      difficulty: 'medium',
      definition:
        'A fluffy, buttery mound of smashed spuds with a pool of gravy on top.',
    },
    {
      term: 'celery',
      difficulty: 'medium',
      definition:
        'Long, crunchy, pale green stalks often smeared with peanut butter.',
    },
    {
      term: 'olive',
      difficulty: 'medium',
      definition:
        'A small green or black fruit, often stuffed with red pepper or speared on a toothpick.',
    },
    {
      term: 'apple core',
      difficulty: 'medium',
      definition:
        'The skinny leftover middle of an eaten apple, with seeds and a stem.',
    },
    {
      term: 'bubble tea',
      difficulty: 'medium',
      definition:
        'A sweet milky drink with chewy black tapioca pearls slurped through a fat straw.',
      aliases: ['boba', 'boba tea'],
    },
    {
      term: 'sprinkles',
      difficulty: 'medium',
      definition:
        'Tiny, colorful candy bits scattered over doughnuts, cupcakes, and ice cream.',
    },
    {
      term: 'turkey leg',
      difficulty: 'medium',
      definition:
        'A giant roasted drumstick that people gnaw on at fairs and theme parks.',
    },
    {
      term: 'salt and pepper',
      difficulty: 'medium',
      definition:
        'Two little shakers, one white and one black, side by side on the dinner table.',
    },
    {
      term: 'ravioli',
      difficulty: 'medium',
      definition:
        'Little square pillows of pasta stuffed with cheese and covered in red sauce.',
    },
    {
      term: 'gumdrop',
      difficulty: 'medium',
      definition:
        'A small, sugar-coated, dome-shaped jelly candy that decorates gingerbread houses.',
    },
    {
      term: 'radish',
      difficulty: 'medium',
      definition:
        'A small, round, bright red root vegetable with a white tip and a leafy top.',
    },
    {
      term: 'gingerbread house',
      difficulty: 'hard',
      definition:
        'A tiny cottage with spiced cookie walls, decorated with icing and candy.',
    },
    {
      term: 'chocolate fountain',
      difficulty: 'hard',
      definition:
        'A tiered tower that pours a curtain of melted cocoa for dipping fruit.',
    },
    {
      term: 'shish kebab',
      difficulty: 'hard',
      definition: 'Chunks of meat and vegetables grilled on a long skewer.',
      aliases: ['kebab', 'kabob', 'shish kabob'],
    },
    {
      term: 'banana split',
      difficulty: 'hard',
      definition:
        'A long boat dish holding a sliced yellow fruit under three scoops of ice cream.',
    },
    {
      term: 'fortune cookie',
      difficulty: 'hard',
      definition:
        'A folded, crispy treat with a little paper message hidden inside.',
    },
    {
      term: 'fruit salad',
      difficulty: 'hard',
      definition:
        'A bowl of mixed, chopped pieces of melon, berries, and grapes.',
    },
    {
      term: 'macaroni and cheese',
      difficulty: 'hard',
      definition: 'Elbow noodles baked or stirred in a creamy, cheesy sauce.',
      aliases: ['mac and cheese', 'mac n cheese'],
    },
    {
      term: 'chicken noodle soup',
      difficulty: 'hard',
      definition:
        'A warm, salty broth with pasta and bits of poultry, served when you feel sick.',
    },
    {
      term: 'burnt toast',
      difficulty: 'hard',
      definition:
        'A slice of bread left in the heat too long until it turns black and smoky.',
    },
    {
      term: 'pomegranate',
      difficulty: 'hard',
      definition:
        'A round red fruit packed with hundreds of juicy, jewel-like seeds.',
    },
    {
      term: 'leftovers',
      difficulty: 'hard',
      definition: 'Extra food from a meal, saved in containers for later.',
    },
    {
      term: 'trail mix',
      difficulty: 'hard',
      definition:
        'A crunchy snack blend of nuts, raisins, and candy for hikers.',
    },
    {
      term: 'peanut butter',
      difficulty: 'hard',
      definition:
        'A thick, sticky spread made from ground nuts, often eaten with jelly.',
    },
    {
      term: 'jelly bean',
      difficulty: 'hard',
      definition:
        'A small, shiny, chewy candy shaped like a kidney, in many colors.',
    },
    {
      term: 'maple syrup',
      difficulty: 'hard',
      definition: 'Sweet golden-brown tree sap that you pour over pancakes.',
    },
    {
      term: 'garlic',
      difficulty: 'hard',
      definition:
        'A strong-smelling white bulb made of cloves, said to scare off vampires.',
    },
    {
      term: 'raisin',
      difficulty: 'hard',
      definition: 'A dried, wrinkly grape that is sweet and chewy.',
    },
    {
      term: 'dumpling',
      difficulty: 'hard',
      definition:
        'A small pocket of dough stuffed with filling and steamed or boiled.',
    },
    {
      term: "s'more",
      difficulty: 'hard',
      definition:
        'A campfire treat of toasted marshmallow and chocolate squished between crackers.',
    },
    {
      term: 'lasagna',
      difficulty: 'hard',
      definition:
        'Wide, flat noodles layered with sauce, meat, and cheese, then baked.',
    },
    {
      term: 'bento box',
      difficulty: 'hard',
      definition:
        'A lunchbox with neat little compartments for rice, veggies, and treats.',
      aliases: ['bento'],
    },
    {
      term: 'samosa',
      difficulty: 'hard',
      definition:
        'A crispy, triangle-shaped pastry stuffed with spiced potatoes and peas.',
    },
    {
      term: 'artichoke',
      difficulty: 'hard',
      definition:
        'A spiky green vegetable bud with layers of leaves you pull off one by one.',
    },
    {
      term: 'starfruit',
      difficulty: 'hard',
      definition:
        'A waxy yellow fruit that makes perfect star shapes when you slice it.',
    },
    {
      term: 'fondue',
      difficulty: 'hard',
      definition:
        'A bubbling pot of melted cheese or chocolate that you dip bites into on long forks.',
    },
    {
      term: 'fruitcake',
      difficulty: 'hard',
      definition:
        'A heavy holiday loaf packed with candied fruit that nobody seems to want as a gift.',
    },
    {
      term: 'breakfast in bed',
      difficulty: 'hard',
      definition:
        'A tray of pancakes and juice delivered to someone still snuggled under the covers.',
    },
    {
      term: 'TV dinner',
      difficulty: 'hard',
      definition:
        'A frozen meal in a tray with little sections, heated up and eaten in front of the screen.',
    },
    {
      term: 'food fight',
      difficulty: 'hard',
      definition:
        'A lunchroom battle where everyone flings spaghetti and mashed potatoes at each other.',
    },
    {
      term: 'free sample',
      difficulty: 'hard',
      definition:
        'A tiny bite on a toothpick handed out at the grocery store so you will buy more.',
    },
    {
      term: 'food coma',
      difficulty: 'hard',
      definition:
        'That stuffed, sleepy feeling after a gigantic meal when you can barely move.',
    },
    {
      term: 'bake sale',
      difficulty: 'hard',
      definition:
        'A table of homemade cookies and brownies sold to raise money for a school.',
    },
    {
      term: 'spicy food',
      difficulty: 'hard',
      definition:
        'One bite makes your face turn red and steam blow out of your ears.',
    },
    {
      term: 'midnight snack',
      difficulty: 'hard',
      definition:
        'Sneaking to the glowing fridge in pajamas for a bite while everyone sleeps.',
    },
    {
      term: 'alphabet soup',
      difficulty: 'hard',
      definition:
        'A bowl of broth with little letter-shaped noodles floating around in it.',
    },
    {
      term: 'quesadilla',
      difficulty: 'hard',
      definition:
        'A folded tortilla stuffed with melted cheese, grilled until crispy and cut into wedges.',
    },
    {
      term: 'macaron',
      difficulty: 'hard',
      definition:
        'A little round, pastel sandwich cookie with a creamy filling in the middle.',
    },
    {
      term: 'rice ball',
      difficulty: 'hard',
      definition:
        'A triangle of sticky rice wrapped with a strip of dark seaweed.',
      aliases: ['onigiri'],
    },
    {
      term: 'guacamole',
      difficulty: 'hard',
      definition:
        'A chunky green dip of mashed avocado, scooped up with crunchy tortilla chips.',
      aliases: ['guac'],
    },
    {
      term: 'sloppy joe',
      difficulty: 'hard',
      definition:
        'A messy bun overflowing with saucy ground meat that drips down your chin.',
    },
    {
      term: 'porridge',
      difficulty: 'hard',
      definition:
        "A bowl of warm, mushy oats, like the three bowls a little girl tasted in the bears' house.",
    },
    {
      term: 'sugar cube',
      difficulty: 'hard',
      definition:
        'A tiny white block of sweetness dropped into tea or fed to a horse.',
    },
    {
      term: 'buffet',
      difficulty: 'hard',
      definition:
        'A long table of trays where you pile your plate with as much food as you want.',
    },
    {
      term: 'french toast',
      difficulty: 'hard',
      definition:
        'Bread soaked in egg and milk, fried golden, and drizzled with syrup.',
    },
    {
      term: 'omelet',
      difficulty: 'hard',
      definition:
        'Beaten eggs cooked flat in a pan and folded over fillings like cheese and ham.',
      aliases: ['omelette'],
    },
    {
      term: 'cookie dough',
      difficulty: 'hard',
      definition:
        'Lumpy, raw, chocolate-chip batter that you sneak spoonfuls of before baking.',
    },
    {
      term: 'rock candy',
      difficulty: 'hard',
      definition:
        'Big sugar crystals grown on a stick that look like sparkly gems.',
    },
    {
      term: 'dragon fruit',
      difficulty: 'hard',
      definition:
        'A bright pink, scaly fruit with white flesh speckled with tiny black seeds.',
    },
    {
      term: 'picky eater',
      difficulty: 'hard',
      definition:
        'A frowning kid pushing every piece of broccoli to the very edge of the plate.',
    },
  ],
}
