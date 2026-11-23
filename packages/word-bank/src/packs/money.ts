import type { WordPackData } from '../play/types'

/**
 * Curated `money` pack, a subcategory of Society. Ids derive from
 * `money/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead.
 */
export const MONEY_PACK: WordPackData = {
  id: 'money',
  words: [
    // Easy
    {
      term: 'coin',
      difficulty: 'easy',
      definition:
        'A small round piece of metal money with a face on one side and a design on the other.',
    },
    {
      term: 'wallet',
      difficulty: 'easy',
      definition:
        'A folding leather pouch that holds paper money and cards in your back pocket.',
    },
    {
      term: 'dollar bill',
      difficulty: 'easy',
      definition:
        'A green paper note with a portrait in the middle and numbers in each corner.',
      aliases: ['banknote'],
    },
    {
      term: 'money bag',
      difficulty: 'easy',
      definition:
        'A lumpy cloth sack tied at the top with a big dollar sign printed on it.',
    },
    {
      term: 'safe',
      difficulty: 'easy',
      definition:
        'A heavy metal box with a spinning dial and a thick door for locking away treasure.',
    },
    {
      term: 'cash register',
      difficulty: 'easy',
      definition:
        'A shop counter machine whose drawer pops open with a cheerful ding.',
    },
    {
      term: 'credit card',
      difficulty: 'easy',
      definition:
        'A thin plastic card you swipe or tap at the store instead of paying with bills.',
    },
    {
      term: 'receipt',
      difficulty: 'easy',
      definition:
        'A long curly strip of paper from the store listing everything you just bought.',
    },
    {
      term: 'coupon',
      difficulty: 'easy',
      definition:
        'A little paper ticket with dotted edges that you clip out to save money at the store.',
    },
    {
      term: 'tip jar',
      difficulty: 'easy',
      definition:
        'A glass jar on a cafe counter stuffed with coins and crumpled bills for the staff.',
    },
    {
      term: 'ATM',
      difficulty: 'easy',
      definition:
        'A machine in a wall that spits out paper money when you put in your card.',
      aliases: ['cash machine'],
    },
    {
      term: 'gold bar',
      difficulty: 'easy',
      definition:
        'A shiny brick of solid gold, stacked in a little pyramid inside a vault.',
    },
    {
      term: 'briefcase',
      difficulty: 'easy',
      definition:
        'A flat leather case with a handle for carrying papers to the office.',
    },
    {
      term: 'for sale sign',
      difficulty: 'easy',
      definition:
        'A sign stuck in a front yard showing that the house is up for grabs.',
    },
    {
      term: 'shopping bag',
      difficulty: 'easy',
      definition:
        'A paper bag with rope handles, stuffed with new clothes from the mall.',
    },
    {
      term: 'pie chart',
      difficulty: 'easy',
      definition:
        'A circle sliced into colorful wedges like a pizza, showing how something is split up.',
    },
    {
      term: 'dollar sign',
      difficulty: 'easy',
      definition:
        'A curvy letter S with a line running straight through it that stands for money.',
    },
    {
      term: 'gift card',
      difficulty: 'easy',
      definition:
        'A plastic card with a bow on it, loaded with money to spend at one store.',
    },
    // Medium
    {
      term: 'allowance',
      difficulty: 'medium',
      definition:
        'A few coins a parent hands a kid each week for doing chores.',
      aliases: ['pocket money'],
    },
    {
      term: 'broke',
      difficulty: 'medium',
      definition:
        'Having no money at all, drawn as an empty wallet with a moth fluttering out.',
    },
    {
      term: 'millionaire',
      difficulty: 'medium',
      definition:
        'A grinning person in a top hat diving into a swimming pool full of gold coins.',
    },
    {
      term: 'bargain bin',
      difficulty: 'medium',
      definition:
        'A big messy bin of cheap stuff that shoppers dig through hunting for a deal.',
    },
    {
      term: 'shopping spree',
      difficulty: 'medium',
      definition:
        'Someone dashing through a store, sweeping everything off the shelves into a cart.',
    },
    {
      term: 'self-checkout',
      difficulty: 'medium',
      definition:
        'A shopper scanning their own groceries at a beeping machine with no cashier.',
    },
    {
      term: 'flea market',
      difficulty: 'medium',
      definition:
        'A crowded outdoor bazaar of old junk and treasures, with tiny bugs hopping around the stalls.',
    },
    {
      term: 'haggling',
      difficulty: 'medium',
      definition:
        'A buyer and a seller at a market stall arguing back and forth over the price.',
    },
    {
      term: 'payday',
      difficulty: 'medium',
      definition:
        'A happy worker getting an envelope of money at the end of a long week.',
    },
    {
      term: 'loose change',
      difficulty: 'medium',
      definition:
        'A few stray coins and a button found hiding under the couch cushions.',
      aliases: ['spare change'],
    },
    {
      term: 'sandwich board',
      difficulty: 'medium',
      definition:
        "Two signs hung over a person's shoulders, front and back, advertising a shop.",
    },
    {
      term: 'suggestion box',
      difficulty: 'medium',
      definition:
        'A box with a slot on the office wall where workers drop in their ideas.',
    },
    {
      term: 'coffee break',
      difficulty: 'medium',
      definition:
        'Office workers chatting around the coffee pot for a few minutes away from their desks.',
    },
    {
      term: 'rubber stamp',
      difficulty: 'medium',
      definition:
        'A handheld block you press on an ink pad, then thump onto papers to say approved.',
    },
    {
      term: 'paperwork',
      difficulty: 'medium',
      definition:
        'A tired worker buried under a wobbly tower of forms on a desk.',
    },
    {
      term: 'boss',
      difficulty: 'medium',
      definition:
        'The person in charge, sitting in the biggest chair with a mug that says number one.',
    },
    {
      term: 'business card',
      difficulty: 'medium',
      definition:
        'A small card with your name and phone number to hand out at meetings.',
    },
    {
      term: 'deadline',
      difficulty: 'medium',
      definition:
        'A frantic worker typing fast as the clock is just about to strike midnight.',
    },
    {
      term: 'online shopping',
      difficulty: 'medium',
      definition:
        'Someone in pajamas clicking buy on a laptop while boxes pile up at the front door.',
    },
    {
      term: 'coin collection',
      difficulty: 'medium',
      definition:
        'An album with rows of old and foreign coins tucked into little clear pockets.',
    },
    {
      term: 'mannequin',
      difficulty: 'medium',
      definition:
        'A plastic dummy standing in a shop window, showing off the newest clothes.',
    },
    {
      term: 'armored truck',
      difficulty: 'medium',
      definition:
        'A heavy truck with tiny windows and a thick door that carries bags of money to the bank.',
    },
    {
      term: 'spreadsheet',
      difficulty: 'medium',
      definition:
        'A grid of little boxes full of numbers on a computer screen.',
    },
    {
      term: 'presentation',
      difficulty: 'medium',
      definition:
        'A worker pointing at a chart on a big screen while the team takes notes.',
    },
    {
      term: 'cheapskate',
      difficulty: 'medium',
      definition:
        'A stingy person who never pays, drawn as someone ice-skating on a pair of coupons.',
    },
    {
      term: 'sold out',
      difficulty: 'medium',
      definition:
        'An empty store shelf with a big red sign and a crowd of disappointed shoppers.',
    },
    {
      term: 'job interview',
      difficulty: 'medium',
      definition:
        'A nervous person in a tie answering questions across a desk from a boss with a clipboard.',
    },
    {
      term: 'tax collector',
      difficulty: 'medium',
      definition:
        'A grumpy official knocking on doors with a ledger, collecting coins for the king.',
    },
    // Hard
    {
      term: 'inflation',
      difficulty: 'hard',
      definition:
        'Prices puffing up bigger and bigger, like a balloon with a dollar sign blown up too far.',
    },
    {
      term: 'stock market',
      difficulty: 'hard',
      definition:
        'Busy traders watching a zigzagging arrow on a big board go up and down.',
    },
    {
      term: 'cash flow',
      difficulty: 'hard',
      definition:
        'Paper money pouring out of a faucet and splashing down like a river.',
    },
    {
      term: 'sales pitch',
      difficulty: 'hard',
      definition:
        'A salesperson throwing a shiny new gadget at a customer like a baseball pitcher.',
    },
    {
      term: 'cold call',
      difficulty: 'hard',
      definition:
        'A shivering salesperson ringing strangers on a phone covered in icicles.',
    },
    {
      term: 'elevator pitch',
      difficulty: 'hard',
      definition:
        'Someone excitedly explaining a big idea to a boss in the few seconds an elevator ride takes.',
    },
    {
      term: 'bidding war',
      difficulty: 'hard',
      definition:
        'Two people at an auction raising their paddles higher and higher for the same vase.',
    },
    {
      term: 'barter',
      difficulty: 'hard',
      definition:
        'Trading a chicken for a loaf of bread, the way people shopped before money.',
    },
    {
      term: 'board meeting',
      difficulty: 'hard',
      definition:
        'Bosses in suits around a long table, drawn as people perched on a giant plank of wood.',
    },
    {
      term: 'rainy day fund',
      difficulty: 'hard',
      definition:
        'A jar of coins hiding under an umbrella, saved up for when trouble pours down.',
    },
    {
      term: 'sticker shock',
      difficulty: 'hard',
      definition:
        "A shopper's hair standing straight up after flipping over a price tag.",
    },
    {
      term: 'money laundering',
      difficulty: 'hard',
      definition:
        'Dirty cash tumbling in a washing machine, then hung on a clothesline to dry.',
    },
    {
      term: 'printing money',
      difficulty: 'hard',
      definition:
        'A machine spitting out paper bills nonstop until they pile up to the ceiling.',
    },
    {
      term: 'splitting the bill',
      difficulty: 'hard',
      definition:
        'Friends at a restaurant table each grabbing a piece of the receipt to pay their share.',
    },
    {
      term: 'loan shark',
      difficulty: 'hard',
      definition:
        'A grinning shark in a suit offering a stack of cash with a very long string attached.',
    },
    {
      term: 'impulse buy',
      difficulty: 'hard',
      definition:
        'A shopper grabbing a giant lollipop at the checkout without thinking twice.',
    },
    {
      term: "buyer's remorse",
      difficulty: 'hard',
      definition:
        'A gloomy shopper staring at a weird expensive thing they wish they never bought.',
    },
    {
      term: 'promotion',
      difficulty: 'hard',
      definition:
        'A worker climbing a ladder up to a bigger desk and a fancier name plate.',
    },
    {
      term: 'corner office',
      difficulty: 'hard',
      definition:
        'A huge room with windows on two sides and a city view, where the top boss sits.',
    },
    {
      term: 'price hike',
      difficulty: 'hard',
      definition:
        'A price tag wearing hiking boots, climbing up a steep mountain.',
    },
    {
      term: 'time is money',
      difficulty: 'hard',
      definition:
        'A ticking clock with coins spilling out of it as each second goes by.',
    },
    {
      term: 'deep pockets',
      difficulty: 'hard',
      definition:
        'A rich person whose pockets are so long they drag along the floor.',
    },
    {
      term: 'on the house',
      difficulty: 'hard',
      definition:
        'A waiter handing over a free pie, drawn as a pie sitting on top of a roof.',
    },
    {
      term: 'work from home',
      difficulty: 'hard',
      definition:
        'Someone in a shirt and tie on top and pajama pants below, on a video call from the couch.',
    },
    {
      term: 'retirement',
      difficulty: 'hard',
      definition:
        'An old worker waving goodbye to the office, carrying a cake and a fishing rod.',
    },
    {
      term: 'bounced check',
      difficulty: 'hard',
      definition:
        'A paper check bouncing like a rubber ball because there is no money to pay it.',
    },
    {
      term: 'retail therapy',
      difficulty: 'hard',
      definition:
        'A sad person cheering up by carrying home ten shiny shopping bags.',
    },
  ],
}
