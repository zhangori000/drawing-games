# Dual Draw product specification

Status: **working product contract**. Items labelled “hypothesis” are proposed
defaults, not settled user decisions.

## Product promise

Each team receives its own secret prompt. One active drawer on each team draws
simultaneously while their own teammates guess. The game rewards fast guesses,
hard prompts, and comebacks without making the winning team feel cheated.

The experience must remain usable on a phone: drawing stays visible while a
guesser types, pressing Enter does not scroll the canvas away, and returning
from another app resumes the live match.

## Terms

- **Room:** a resumable game session entered with a short code.
- **Team:** Team A or Team B.
- **Active drawer:** the one player currently drawing for a team.
- **Guessers:** the active drawer's teammates for that round.
- **Word draft:** the 15-second period in which the prompt is chosen: by
  default one drawer picks one word for both teams (see "One word for both
  teams"); with that setting off, each active drawer chooses their team's
  prompt independently.
- **Round:** the word draft, both teams drawing and guessing at once, then
  scoring.
- **Showdown:** a redraw relay through each team's shuffled prior word set.

## Core loop

```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> WordSelection: both teams ready
  WordSelection --> Drawing: selected or 15s deadline
  Drawing --> RoundResult: both teams solved or round deadline
  RoundResult --> WordSelection: rounds remain
  RoundResult --> Showdown: standard rounds complete
  Showdown --> FinalStats
  FinalStats --> Lobby: rematch, same settings
  FinalStats --> Settings: change settings
```

The room server, not a browser, owns every transition and deadline.

## Proposed default settings

| Setting                   |                                                 Default | Allowed initially                          |
| ------------------------- | ------------------------------------------------------: | ------------------------------------------ |
| Players                   |                                               4 minimum | 2–8 per team, 16 total                     |
| Standard rounds           |                                                       6 | 4–16, even numbers                         |
| Word-selection time       |                                              15 seconds | Fixed for the first version                |
| Drawing time              |                                              90 seconds | 15, 30, 45, 60, 75, 90, or 120 seconds     |
| Round results             |                                               8 seconds | Fixed for the first version                |
| Word choices              |                                                       3 | 2–7                                        |
| Word replacements         |                                            1 per drawer | 0–5; shared across replacement reasons     |
| Same word for both teams  |                                                      On | On or off                                  |
| Who picks the shared word |                                             Losing team | Losing team, take turns, or winning team   |
| Opponent draft visibility |                                            Actions only | Options + actions, actions only, or hidden |
| Word length               | Hidden; team-majority reveal after 30s costs 100 points | Shown, hidden, or reveal disabled          |
| Prompt difficulty         |                                                   Mixed | Easy, mixed, or hard-biased                |
| Colors                    |                    Accessible palette plus custom color | Host may restrict for modes later          |
| Stroke sizes              |                                               4 presets | Thin through extra thick                   |
| Showdown                  |                                         On; 120 seconds | On or off                                  |

Room settings are visible to everyone before ready-up. The host proposes
changes; the game starts only when every connected player marks ready.

Only players who are here count toward the two-per-team minimum. A team of
two with one teammate offline (a closed tab, a locked phone) would leave the
other drawing for nobody, and in a pair the turn waits for the missing
drawer, so that team could not score. The host sees why Start is off, e.g.
"Dev is offline, so Team 2 would start with 1 player", and can wait, move
someone, add a practice bot, or remove the missing player. Offline players
beyond the minimum do not hold up the start; they rejoin the match when
they come back. Dropping out of the lobby also clears that player's Ready,
so an offline player never shows as ready and a returning one taps Ready
again.

Removing a person asks the host first ("Remove Eve?", with Keep and
Remove), because the ✕ sits beside the move button and a removed player has
to join again with the room code and ready up. A practice bot goes at once;
adding one back is a single tap.

The host's setting changes save as they are made; changes made within
about 300 ms go to the room together. A room needs at least one word pack
on unless it uses only custom words (at least two drafts' worth), so a tap
that would switch off the last pack does nothing and says why ("Keep at
least one word pack on, or use only your own words") instead of sending a
change the room would refuse. Quickly clearing every pack therefore keeps
the last one on rather than undoing every tap. If the room still refuses
changes sent together, each is tried on its own, so only the impossible one
goes back to the room's value (with a message saying why).

Some packs are subcategories of a category, so a group that dislikes one
field can drop just that one: Science is Space, Biology, Chemistry, Physics,
Earth Science, and Technology; Society is Law & Justice, History, and Money &
Business. The lobby shows a category as one box with a switch for the whole
category (marked ✓ all on, – some on, + all off, with how many are on) above
a chip per subcategory. The room still stores and checks ordinary pack ids,
the category hint names the subcategory ("Chemistry"), and switching a
category off follows the same last-pack rule as a single tap.

Two categories are opt-in, off in a new room: Study (Computer Science, Med
School, Law School), class vocabulary whose definitions double as study
notes, for students who would rather draw than flip flashcards; and Brands
(Soda & Snacks, Grocery & Milk, Fast Food, Tech & Gadgets, Apps & Internet,
AI, Big Companies). Brand names are spelled as the company writes them and
appear only in Brands: every other pack stays brand-free, and no pack names
fictional characters, game or film titles, real people, or alcohol, tobacco
and gambling brands. A category marked new shows a small "New" badge and its
one-line description, and the collapsed Words section adds "New: Study,
Brands", until that category has been on screen for five seconds or the host
taps it; the device then remembers it and the badge stays gone.

## Teams, rotation, and word choice

Player names must show something: invisible characters (zero-width spaces,
right-to-left overrides and similar) are stripped, a name left blank becomes
"Player" in a room, and an account display name that is blank this way is
refused with "Display names need at least one visible character."

Drawer rotation is independent and round-robin within each team, skipping
players only after their reconnect grace expires. The turn always passes to
the next teammate (in join order) after whoever drew last, so a teammate who
is away, joins late, or leaves never makes someone draw twice in a row while
another teammate is waiting. Each team has one active drawer and its own
canvas, guesses, and round score; whether it also has its own draft and
prompt depends on the shared-word setting below.

### One word for both teams

By default both teams draw the **same word** each round (setting "Same word
for both teams", on; see ADR 0009). The host can switch it off, and each
drawer then picks their own team's word as described in the rest of this
section.

- **One drawer picks.** At the start of each round one team is the picker
  (setting "Who picks the word"):
  - **Losing team** (default): the team with fewer points picks, a comeback
    lever, since the picker chooses the difficulty and bonus both teams
    play for.
  - **Take turns:** Team 1, then Team 2, then Team 1, whatever the score.
  - **Winning team:** the team with more points picks.
  - **A tie** (including round 1, at 0–0) goes to the team that did not pick
    the previous shared word in this match; Team 1 picks the first one.
- Only the picker team's drawer gets draft cards, and swaps exactly as in
  the draft below (same allowance and reasons). Because the word reaches
  both teams, the cards steer away from words anyone in the room has met,
  not only the picker's teammates.
- **Picking is two steps, and the other drawer watches.** The picker taps a
  card to consider it (number keys on a keyboard) and presses **Lock in**
  (or Enter) to confirm. Until the lock-in the other team's drawer sees the
  picker's cards and which one is being considered, live: that card is
  highlighted and tagged "Ari is looking at this", with no second banner
  repeating it. The highlight goes through the room server like any draft
  command (same rate limit). A swap of the considered card, or a drawer
  handoff, clears it. When the draft clock runs out, the considered card is
  locked in; with none, a random card as usual (the picker is told "Time ran
  out"). The watching drawer sees the cards as large as the picker's own,
  each with its difficulty and bonus, and the considered one is marked. A
  practice bot that picks takes four to seven seconds and marks one card
  after another on the way (a different one each time); the last card it
  marks is the one it locks in, so its choice can be watched the same way.
- **Everyone sees who does what.** Under its heading the draft screen has a
  small table, one row per team with the viewer's own first: who draws and
  who guesses. On a phone the other team's tile on the drawing screen also
  names its drawer.
- The other team's drawer has nothing to pick. Their draft screen says
  "Leo (Team 2) is picking the word for both teams…" and that they will
  draw the same word; trying to pick, swap, or highlight is refused with
  "Team 2's drawer picks the word for both teams this round." The moment the
  picker locks a card (or the deadline does), both teams start drawing it,
  and the other drawer's word banner says "Team 1 picked this word for both
  teams." That drawer is never told "time ran out": it was never their pick.
- The other team's **guessers** never see the picker's cards or the
  highlight, whatever the draft visibility setting: the cards plus their own
  clues would name their own answer. (Only that team's drawer, who will draw
  the word anyway, watches; a drawer who hands the turn over mid-draft sits
  the word out like any former drawer.) They may still see the swaps ("seen
  it" / "don't know it") when visibility allows. Because no guesser ever sees
  the cards, guessers on both teams keep every clue (difficulty, category,
  letter blanks) even if the host chose **options + actions**.
- Scoring is unchanged: each team scores on its own clock from its own
  first correct guess, and both get the same difficulty bonus because it is
  the same word. The first team to solve does not end the round.
- The other team's drawer knows the word both teams are guessing, and each
  team's blurred preview of the other is now a picture of its own answer
  (still only the server's coarse 16 x 12 grid). Like options + actions,
  this is a trust-based casual mode; a ranked/public mode should pick words
  per team.
- Bots follow the same rule: a bot drawer on the picker team picks for both
  teams, and a bot drawer on the other team waits for the pick.

### The word draft

During the 15-second draft, each active drawer sees their candidate words and
difficulty labels and may select one or replace it for either of two explicit
reasons: **seen before** or **I do not know this word's definition**. Both
reasons consume the same configured replacement allowance; unfamiliarity does
not create an unlimited reroll path. At the deadline, the server randomly
selects one of that drawer's remaining candidates. The two drafts do not block
each other. A drawer whose card was picked this way is told so, never left
guessing why the screen changed: a one-time toast on the switch to drawing
("Time's up! We picked paper shredder (Hard ×1.5) for you.") and a short line
in their word banner for the rest of the round ("Time ran out, so we picked
this card for you."). Only the drawer learns this; guessers and the other
team see nothing about it.

Replacement actions retain their reason, actor, and server timestamp for room
history and moderation. Opponents may observe the action only when the room's
draft-visibility setting permits it. A word's stored definition is editorial
metadata for the catalog and is never sent to guessers with a live answer.

Each final answer is hidden from every guesser and, when each team picks its
own word, from the other drawer; it is delivered only to the drawer who chose
it (with one shared word, to both drawers). What the **opposing team** sees
of a draft is an explicit room setting, changeable in the lobby:

- **Actions only (default):** the opposing team sees that the other drawer
  swapped a card and why ("seen it" / "don't know it"), never the words.
- **Options + actions:** the opposing team also sees the other drawer's
  cards (terms and difficulty) while the draft is open, but never the pick.
- **Hidden:** opponents see neither options nor draft actions.

Guessers' own-word clues (the difficulty chip with its bonus, the category
hint, and the letter blanks) each tell a draft's cards apart: a balanced
draft has one card per difficulty, cards prefer different packs, and terms
differ in length. So with **options + actions**, a seat on the other team (a
friend, or the same person in a second tab) plus any one clue would name the
exact answer. Therefore:

- The default is **actions only**, so guessers keep every clue. (The first
  version defaulted to options + actions; see ADR 0008.)
- When a host chooses **options + actions**, guessers get no difficulty, no
  category, and no letter blanks for their own word (the word-length setting
  acts as "never shown" and there is no reveal vote). The lobby says so next
  to the Clues settings; the difficulty, bonus, and category appear in the
  round results as usual. The drawer still sees everything about their word.
- Someone who joins after a draft's cards were dealt never sees that draft's
  cards, only later ones.

Options + actions remains a playful, trust-based mode: the opposing team
could still relay the shortlist of cards to the owning team's guessers. A
future ranked/public mode should use hidden.

The server avoids recently used room words and records seen reports separately
from correctness. A report is a personalization signal, not proof that a word
must be deleted globally.

Personal memory follows a player between rooms. An account's history lives on
the server: the newest 600 words it drew or reported "Seen it" on stay out
of its drafts however many other words it meets (the account's word log
keeps only its newest 1,000 events, but that log does not decide what
comes back), and /me's "never offered again" count is exactly that list. A
guest's browser keeps the same two kinds of memory locally and sends them
when joining a room:

- words the guest drew (still the drawer when the round ended) or reported
  "Seen it" on as drawer. Like an account's, these are never dealt to them as
  drawer again while the pool has a fresh word for the slot;
- every other word they met: their team's word as a guesser, the other draft
  cards they were dealt, "Don't know it" swaps, and the other team's word,
  because round results reveal both words to everyone. These are dealt less
  often.

Draft cards are saved the moment they are dealt, so reloading the page or
leaving before the round results still remembers them. The browser keeps the
newest 300 of each. A drawer whose turn a teammate
took over did not draw the word, so it is only "met" for them, as for an
account.

The quick-account page (/account) checks the form before sending it. Each
error says what to do ("Enter a username.", "Add 3 more characters:
passwords need at least 6.") and appears above the field's hint, which stays
visible, so the password's "There is no reset by email" warning never goes
away while the player picks one. A field with an error is re-checked as the
player types and clears once it is fixed. A failed submit moves focus to the
first field to fix, so screen readers announce it as invalid together with
its error. The join screen's guest line has separate "Log in" and "sign up"
links that open the matching tab and come back to the room.

A seat in a room follows the browser's quick-account sign-in. Signing in
(in any tab, or with "Create a quick account" on the final screen) links the
open seat at once and credits the match so far; signing out (in any tab, or
when the account's session turns out to be expired) unlinks it, so nothing
more from that room is recorded to the account. A toast says which happened
("Saved to @name: this match is in your stats." / "Signed out: this seat no
longer saves stats."), and the lobby's "Stats saved" tag follows.

A match is saved to at most one account, and only for a seat that played
some of it. The final screen and the toast say only what the room actually
saved, never just "you are signed in":

- Signed in and this account has the match: "Stats saved to @name · this
  match is in your history." with a "See your stats" link (opening /me in a
  new tab, so the seat stays for a rematch).
- A guest who played and has nothing saved: "Create a quick account to keep
  your stats". Signing up (or logging in) there saves this match.
- A seat that did not play (it joined after the last round, or was away for
  all of it) is not promised this match: "Save your next matches" for a
  guest, "Signed in as @name · You didn't play in this match…" once signed
  in, and the toast says "your next matches here will be saved." The winner
  banner says "You didn't play this one. You're in for the rematch." instead
  of cheering the team.
- A match already saved to another account stays there: after signing out,
  the screen says "This match is saved to @first" and offers to log in for
  the next matches; signing in to a different account says "This match is
  saved to @first · You're signed in as @second now…", and the toast adds
  "This one stays saved to @first."
- A seat that signed out before the match ended and signs back in on the
  final screen gets the match result then (once), without its words twice.

/me shows every lifetime total the account keeps: matches and win rate,
points won (team points from the player's own correct guesses), drawings
solved and how many different words they have drawn, average solve time as
drawer, correct guesses, accuracy and average time to correct (both timed
from the start of drawing), fastest correct, hard words, and Showdown cards.
In Recent words a Showdown relay card carries a "Showdown" tag, so it is not
mistaken for the round in which the same word was first drawn. A word the
player's team had but someone else on the team solved reads "Missed ·
Teammate got it in 12 s · team +87", and one nobody solved reads "Missed ·
Nobody got it", so a teammate's solve and the team's points never look like
the player's own ("Solved … +points" is kept for Guessed and Drew rows,
where the player's guess or drawing earned them). A signed-in
player who leaves a match and rejoins it by code gets one match in their
stats, with what they did before and after rejoining added together.

### Custom words and repeats

A host can tag a custom word with the difficulty it should score as by adding
`|easy`, `|medium` or `|hard` after it (`paper shredder|hard`, spaces and
capitals around the tag are fine). Tagged words are dealt like curated ones,
so a tagged list gives balanced easy/medium/hard drafts with the usual
bonuses. An untagged word has no rating: it scores like a medium word (×1.25),
and the drawer's card, word banner and the round results label it "Custom ·
×1.25" instead of inventing a difficulty. Guessers' stake chip still reads
"Medium ×1.25", because "Custom" would tell them it is one of the host's words
even with the category hint off. An entry whose tag is not one of the three
is skipped, so a typo never becomes part of an answer. The lobby names
skipped entries (a bad tag, or too short or long) and counts removed
repeats, and the host's text stays in the box exactly as typed after the
box loses focus, so a mistyped entry is still there to fix. Only a change
from elsewhere (another tab, an edit the room refused) replaces it with the
saved list; an import from the Word Library keeps the skipped entries below
the new list. A custom word can carry a short definition (up to 140
characters), stored with it as `term|tag|definition` (the tag may be empty:
`heap||A tree where each parent outranks its children.`). The lobby box shows
only the words and tags and keeps each definition with its word while the
host edits around it. A custom card with a definition offers "What's this?"
like a curated one; without one it offers only Swap.

The host's custom words are answers, so only the player who typed the list
ever receives it, in the lobby and during a match. Everyone else sees how
many custom words there are and whether only they are used. The list never
passes to another player: someone who becomes host because the host left or
dropped sees the count but not the words, exactly like any other player, so
taking over the host seat in the middle of a match reveals no answers. That
new host can still replace the list with their own, which then belongs to
them (the previous list is discarded and its author no longer sees the new
one). Words drawn from the list are revealed one at a time in round results
like any other word; the rest of the list is never revealed, because a
rematch reuses it.

A word and its plural or singular are one word everywhere words are
remembered, because a guess of either one counts for the other:
"dolphins" in a custom list is the curated "dolphin" (the curated card,
with its definition, is kept), "cat" and "cats" in one list are one word,
"mice" is "mouse", and a player who drew "dolphin" in another room does not
count "dolphins" as fresh. Verb forms stay separate cards ("wave" and
"waving").

A word drawn in a room does not come back in that room (across rounds and
rematches) while any never-drawn word is left. Only when the pool runs out
does a draft deal a drawn word, and then the least recently drawn one. When
the never-drawn words left cannot fill both hands, the two hands share them:
each gets half, the odd one going to Team 1 in odd rounds and to Team 2 in even
rounds, so neither team is stuck choosing between drawn words while the
other holds every fresh card. A scarce fresh word also goes to a slot of
its own difficulty first, and a drawn word of the slot's difficulty comes
back before an older one of another difficulty, so Balanced hands stay one
easy, one medium, one hard whenever the pool has them. Such a
card is marked "Drawn here before" for the drawer, and practice bots and the
draft deadline's automatic pick choose a never-drawn card whenever the hand
has one. The lobby counts the room's never-drawn words and, when they cannot
cover every card the configured match could deal (every hand plus every swap
per round, and every word drawn per round: one hand and one word with one
shared word, otherwise two of each), warns everyone from which round cards
may repeat. The host can still start: a short family list is a legitimate
choice, as long as nobody is told words never repeat. With the Balanced mix
the lobby also forecasts, per difficulty, the first round from which a hand
may lack an easy, medium, or hard card because the never-drawn words of that
difficulty run short (for example a custom list tagged with only two easy
words); that slot then gets a word of another difficulty. Every curated pack
has at least 15 words of each difficulty, so any single pack keeps Balanced
hands for a whole match (Phrases & Idioms gained easy idioms such as "top
dog", "hot potato", and "cat nap" for this). A swap never hands a
drawer a card from the other team's hand (it could be their answer): on a
list so short that nothing else is left, the swap is refused with "There are
no other words left to swap in."

Cards show curated terms as written: lowercase, except acronyms and letter
names, which use capitals ("DNA", "watching TV", "T-shirt", "X-ray"). Guess
matching ignores case, and a word's id never changes with its capitals, so
histories and no-repeat memories saved earlier still name it.

### My words and word packs

Anyone can keep their own word packs at `/words` ("My words"): a pack is a
named list of up to 300 words, each with an optional definition and an
optional Easy/Medium/Hard tag, and packs can sit in colored folders (a
class, a book club, game nights) or outside any folder. A pack is filled one
word at a time or with Paste words, which reads one word per line, word and
definition split by a tab, a spaced dash, a colon or a comma, comma lists,
numbered or bulleted lists, spreadsheet and Quizlet rows, and a `| hard` tag
at the end; it skips heading lines, repeats, and lines too long to be a word
(often a sentence), and says what it skipped. The sheet offers a prompt to
copy into any AI chat to get a list in a format it reads.

In the lobby the host sees their packs, grouped by folder, as switches under
"My words". Turning one on adds its words, tags and definitions to the
room's custom words; turning it off takes them out again, keeping any word
another switched-on pack also has. A pack only partly in the list (the room
holds 300 custom words) shows how many of its words are in.

Definitions are shown to the drawer on their cards and banner, and every
player sees the word and its definition in the round results, for curated
and custom words alike, so a study pack teaches while it is played. The
whole custom list travels in one settings command, so when 300 long
definitions would not fit the command limit, the lobby shortens every
definition by the same amount (and drops them only when even short ones do
not fit) and says so.

Word packs are saved in the browser for now. Not built yet, in rough order:

- Keeping packs and folders with the account, on every device.
- "Play this folder" from My words, without opening the lobby first.
- Community word packs: publishing a pack with several topic tags, a
  searchable list sorted by most played or newly uploaded, and playing a
  pack from it; "Stop sharing" takes it back down.
- The idea board: ideas sent from the home page, anonymous unless the sender
  shows their name, with likes and replies, and similar ideas merged.
- An internal dashboard of what players ask for.
- The swipeable home page cards (studying, book clubs, being made for the
  people) from the Claude Design canvas.

## Drawing and guessing

Each team has its own canvas. The initial tool set is:

- freehand strokes with several sizes and an accessible color palette;
- tap-to-dot marks whose diameter follows the selected stroke size, for details
  such as strawberry seeds or eyes;
- object eraser that removes an entire stroke selected by hit testing;
- precise eraser as an optional later tool, not the only eraser;
- undo and redo for the active drawer's semantic actions;
- reversible clear-canvas action; and
- pointer support for touch, pen, and mouse.

The drawer sees local ink immediately. Guessers receive ordered vector updates
and can keep submitting guesses until their team solves the word or time ends.
A short tap commits one round, single-point stroke; beginning a drag must not
add a second dot beneath the line.
Guess matching is server-side, case-insensitive, whitespace-normalized, and
accent-tolerant. Fuzzy spelling tolerance is a later, bounded setting because
overly broad matching can reveal answers or accept wrong words.
Matching forgives plurals (on the head noun of an "X of Y" phrase: "pots of
gold", not "pot of golds") and base verbs ("juggle" for "juggling"). When a
base verb cannot be accepted because it is another card in play ("sneeze"
beside a "sneeze" card, "cook" beside "chef"), the guesser hears "So close"
instead of a flat miss, nudging them to the -ing form.
Near-miss feedback ("So close", "Part right") is private to the guesser and
their team's drawer (who can steer the drawing). Other teammates see those
guesses in the team feed as plain wrong guesses, so nobody can copy a near
miss into a solve.

The opponent view is deliberately unhelpful but entertaining: a low-frequency,
coarse grid derived by the server, followed by visual blur/pixelation. The raw
opponent strokes are never sent to the browser during the round.

### Stable mobile layout

The canvas is the stable primary pane. Guess history scrolls inside its own
region, and the guess composer is a keyboard-aware overlay or dock—not content
inserted above the canvas. Focusing the input uses `preventScroll`; submitting
the form keeps focus and does not navigate, reset the page, or change document
scroll position. Layout follows the visual viewport when the on-screen keyboard
opens, with safe-area insets respected.

Acceptance is behavioral: on supported iPhone and Android sizes, a player can
focus, type, submit a wrong guess, and type again while the same meaningful
portion of the drawing remains visible.

Fast guessing never loses a guess. The input clears as soon as a guess is
sent, so the next one can be typed and sent at once; the game queues them and
delivers each in order (the room takes one guess per player every 400 ms). A
guess that still fails to send comes back into an empty input, selected so
Enter resends it and typing replaces it; if the player is already typing the
next guess, the status line names the one that did not send.

Phone choices that follow from this (portrait and landscape):

- **The drawing stays the main element while typing.** Touch phones default
  to the in-app compact keyboard. While it (or the phone's own keyboard) is
  up, the clue collapses to one line (letter blanks, category, difficulty
  with its bonus, and the reveal vote), the team feed and opponent tile step
  aside, and the guess status line carries the newest teammate guess and the
  other team's progress. On a typical 390 x 664 phone the drawing keeps its
  full width with the compact keys up, and stays about two-thirds of the
  width with the phone keyboard open. A keyboard button next to the input
  switches between the compact and the phone keyboard; a "hide keyboard" key
  tucks the compact keys away to see the drawing larger, and tapping the
  input brings them back. The compact keys' "123" key switches to digits and
  symbols (a custom word such as "Catch 22" needs them) and "ABC" back;
  sending a guess returns to the letters. Tapping the one-line clue,
  including its reveal vote, keeps the phone keyboard up. Nothing covers the keys: the `next dev` route
  indicator, which sat on Backspace when the owner played from a phone on
  `pnpm dev`, is turned off.
- **Landscape typing fits.** A landscape phone with its own keyboard up has
  only about 150 px: the top bar steps aside until the keyboard closes (the
  clue line shows the clock), and beside the full-height drawing the guess
  box and its feedback come first, then the one-line clue.
- **Rotating never loses a guess.** Turning the phone, resizing the window,
  or a tablet's keyboard opening keeps the same guess box: the half-typed
  guess, the keyboard and focus stay. A keyboard opening never switches the
  screen to another layout.
- **No zoom on the game surface.** Pinch and double-tap never zoom any play
  screen (join, lobby, draft, drawing, results). Browser and accessibility
  zoom are still allowed for players who need them, and then the layout
  keeps its size rather than squeezing into the zoomed area.
- **Every drawing tool is on screen.** Phones show pen, eraser, size, undo,
  redo, clear, and all 12 colors without a sideways scroll: a tool row and
  two rows of six colors under the canvas in portrait, a tool panel beside it
  in landscape. Each color is a 40 px or larger target, so a thumb does not
  hit the neighbouring one; on the smallest (320 x 568) phones that costs
  the paper about 6% of its width, and larger phones keep the full-size
  paper. Nothing floats over the drawer's paper, so every corner can be
  drawn on. The drawer's word always shows in full on its own line (a long
  one wraps), with "Draw this" and the difficulty above it; the pack name
  is in the word's meaning.
- **Nothing is cut short.** No text ends in an ellipsis: names, guesses,
  feedback and patterns wrap onto another line instead. On a phone the room
  code leaves the top bar while a match runs, so the round, the clock and
  both scores always fit in full.
- **Edge to edge on a phone.** Bars and sections span the full width, text
  that sits straight on the page keeps one 16 px margin, and no box sits
  inside another box, so a 320 px screen keeps 288 px for content. From
  640 px up a screen is a centered column of rounded cards.
- **A short lobby.** Settings are three rows that open (Words, Match,
  Advanced); each closed row says what is set. The shared-word options
  live under Advanced.
- **The whole draft fits.** On phones the three cards are compact rows with
  the difficulty and score multiplier side by side, so they compare at a
  glance during the 15-second pick. Tapping a row picks it. Every row has a
  visible **Swap** button (counted as "seen it"), so nobody has to discover
  that a word can be skipped; its `?` shows the meaning, with a "Still don't
  know it? Swap" button under it (counted as "don't know it"). The top bar's
  countdown is the only timer. The draft screen keeps its words few: a
  guesser sees who draws and who guesses and nothing else until the word is
  locked in.
- **Big enough to tap.** Controls are at least 40 px in their smaller
  dimension (most are 44 px), inline links included (the join screen's "Log
  in" / "sign up" links, the account page's "Log in" / "Create an account"
  switch). Compact
  keyboard keys are 40 px tall and as wide as ten keys to a row allow, like
  the phone's own keyboard: about 35 px on a 390 px portrait phone. On
  landscape phones the guess sidebar takes the width the drawing does not
  need (the drawing is limited by height there), so the keys are 37 px wide
  from about 740 px and 30 px on a 667 x 375 iPhone SE, and the drawing
  keeps its size.
- **Readable under pressure.** In its last 10 seconds the countdown turns
  coral with dark text (about 6.4:1; white on coral was 2.8:1) and a ring
  pulses out from it once a second. It never fades, and with reduced motion
  it stays still. Other small text on coral (error toasts, a guess that did
  not send, form errors, "Leave room") is dark for the same reason.

## Word-length reveal vote

Default: hide length. After 30 seconds, a team's guessers may vote to reveal
their own word length. More than half of that team's eligible guessers must
approve; drawers do not vote, ties fail, and each guesser gets one vote. A
recently disconnected guesser remains in the electorate until the reconnect
grace expires, preventing a momentary Safari suspension from changing quorum.
The votes already cast count against whoever is eligible right now: if a
teammate leaves, drops past the grace, or takes over the drawing, and the yes
votes already cast are now a majority, the reveal happens at that moment
without anyone voting again.

A successful reveal displays blanks only to that team and deducts 100 points if
the team later solves the prompt. The other team's hint state and score are
unaffected. The 30-second delay is a **playtest hypothesis**; team-local majority
and the 10-point cost are current defaults.

Short rounds still get a vote: it opens no later than 15 seconds before the
end, or halfway through rounds of 30 seconds or less. With the default delay a
15-second round opens it at 7 seconds and a 30-second round at 15 seconds;
rounds of 45 seconds and longer are unchanged.

## Scoring

Only a correct guess scores. Each team is scored independently from the server
receipt time of its first correct guess:

```text
secondsRemaining = clamp((deadlineAt - receivedAt) / 1000, 0, roundSeconds)
elapsed          = 1 - secondsRemaining / roundSeconds
speedPoints      = round(1000 * 2 ^ (-3 * elapsed))
multiplier       = easy: 1, medium: 1.25, hard: 1.5
difficultyBonus  = round(speedPoints * (multiplier - 1))
hintCost         = revealedWordLength ? 100 : 0
roundPoints      = speedPoints + difficultyBonus - hintCost
```

The speed points are a clock that starts at 1000 and halves three times over
the round: 500 a third of the way in, 250 at two thirds, 125 at the buzzer.
It is computed from the server's millisecond timestamps, not whole seconds,
so every fraction of a second moves the score, and the first seconds cost
the most (in a 15-second round, ten milliseconds is already a point). The
curve has no step, so there is no large “first place” jump. The results
screen shows the time left to the hundredth of a second beside the speed
points.

Difficulty multiplies the speed points instead of adding a flat amount, so
speed always matters most: a hard word solved at the buzzer scores 188, less
than an easy word solved a third of the way in (500), and the same fraction
of a second is worth more on a harder word. With one shared word both teams
play for the same multiplier, so the pick cannot favour one side.

An unhinted correct answer is bounded from 125 to 1500 points; an easy hinted
answer can be as low as 25. The active drawer receives a successful-drawing
credit and difficulty credit in personal stats; team score remains the
competitive source of truth.

The first team to solve does **not** end the round. Its first accepted correct
guess locks that team's points and ignores duplicate correct submissions for
scoring, while the other team keeps drawing and guessing against the original
server deadline. The round ends early only after both teams solve; otherwise it
ends at the deadline. This preserves a real chance to redeem diminishing speed
points instead of turning the first solve into a winner-take-all cutoff.

## Word catalog and collections

The canonical **Master list** is the derived set of every active, eligible word
known to the game. An administrator may create custom collections—such as
“Animals,” “Movie night,” or “Orien's favorites”—whose memberships reference
stable word IDs rather than copying word text.

Each catalog word records its display term, normalized term, locale,
definition, difficulty, tags, source/provenance, active status, and version.
The same canonical term cannot be duplicated within a locale. Removing a word
from a custom collection does not remove it from the Master list; deactivating
the word removes it from every playable selection while preserving its stable
identity and history. Bulk imports validate completely before changing the
catalog so one bad row cannot leave a half-imported word bank.

### Shutdown bonus

When the team that was trailing before the round wins that round and breaks an
opponent streak of at least two wins, add:

```text
shutdown = min(300, 100 * (opponentWinStreak - 1))
```

The bonus is 100, 200, or at most 300 points. A tied or leading team cannot collect
it, and it resets when the streak is broken. This is deliberately meaningful
without tracking or refunding the point differential. The constants remain a
playtest target, but the implementation and tests use this exact formula.

## Disconnect behavior

Disconnecting does not remove a player from the room. Their role, team, score,
and drawing remain. A returning browser resumes the current phase, even if the
round advanced while it was away.

An active drawer gets a 10-second reconnect grace (a locked phone or a quick
app switch). Back within it, they simply carry on. If they are still away
when it runs out and a teammate is connected, the next connected teammate in
rotation takes over the same turn: the same cards and remaining swaps during
the draft, or the same word and canvas while drawing or on a Showdown card,
for the remaining time. The returning player sits out the rest of that turn
(below) and plays on as usual. The team never loses a whole round (or the rest of the Showdown) to
one dropped phone, and a single disconnect never pauses either team. If
nobody on the team is connected the turn waits, and the first teammate back
takes it. The 10 seconds remain a playtest target.

An active drawer who explicitly leaves during the word draft, the drawing, or
a Showdown card hands the turn over the same way, at once (to a teammate
within their own grace if there is one). The team keeps playing instead of
waiting out the clock; the other team is unaffected.

Either way the new drawer is told why their screen switched from guessing to
drawing, e.g. "Max left the room. You're picking your team's word now." or
"Max lost connection. You're drawing now: same word, same canvas."

Because the clock never pauses, the screen says when a turn partner is
offline instead of leaving a blank canvas unexplained. While a team's drawer
is disconnected (during the grace, and for as long as the turn waits for
them), its guessers see "Cleo lost connection" in place of "Cleo is drawing"
and "Cleo lost connection. Waiting for them to come back." in the guess
box's status line (also on a Showdown card). A takeover replaces it with the
new drawer's name. A drawer whose teammates are all offline sees "Nobody on
your team is online to guess right now. Keep drawing for when they're back."
above the team's guesses. Practice bots are always online.

A drawer whose turn was taken over has already seen its cards (and maybe the
word), so when they come back they watch the rest of that turn instead of
guessing it, and guess as usual from the next turn. Their guess box says so
("You saw this word as the drawer. Guess next round!", or "…Guess the next
one!" for a Showdown card) while their teammates keep guessing. For the same reason a
takeover only happens when someone else on the team could still guess: in a
pair (or one player with one practice bot) the turn waits for the drawer.

Anyone who **joins mid-turn** sits out that turn the same way: a seat that
joins while its team's draft, drawing, or Showdown card is under way watches
the rest of it and guesses from the next turn (the next round, or the next
Showdown card). The room cannot tell a newcomer from that turn's drawer who
left and came back by code under a new seat, or from the drawer's second tab
("Join as someone new"), and either already knows the cards, so this is the
safe default for everyone. A late joiner may still draw if the turn is handed
to them, never counts as the teammate who "could still guess" for a takeover,
does not vote on the length reveal, and gets no "missed" for a word they
could not guess. Joining a team that already solved its word changes nothing.
Their view carries the reason (`sittingOut: 'joined-mid-turn'`) so the guess
box can say why it is closed.

Nobody is credited with play they were not there for. A word auto-picked for
a drawer who was away the whole time is not "drew" (and never joins their
never-again list), a guesser who was away is not "missed", and a player who
was away for the entire match gets no match result. If nobody human is
connected for a full minute (or everyone has left), the match is abandoned:
the room goes back to the lobby and the match is not recorded, so practice
bots never play out a match, and hand someone a loss, after they closed the
tab. A minute is meant to survive a locked phone or a brief server restart.
The leave dialog says which applies: in a solo practice match (every other
player is a bot) "This practice match ends when you leave"; when the other
humans are all disconnected, the match ends unless one comes back within a
minute; otherwise the match goes on without the leaver.

## Fair-use limits

The servers protect themselves from floods and scripts. The limits are set
far above real play, so nobody in an actual game (or testing locally with
many tabs) should ever meet one:

- **Actions in a room.** Each player can send 20 actions back to back, then 5
  a second (people click a few times a second at most, and guesses are
  already paced to about 2 a second). Drawing has its own, larger budget:
  240 updates back to back, then 30 a second. A fast scribbler sends about
  15 a second, and the burst covers the backlog a phone sends after a
  reconnect. An action over the limit is refused with "Too many actions at
  once. Wait a moment and try again." and nothing happens, so it can simply
  be sent again. Re-sending an action the room already applied (as a
  reconnect does) is always free. The budget belongs to the player, not the
  connection, so reconnecting does not reset it.
- **Joining.** A connection has 30 seconds to join or rejoin the room;
  otherwise the server closes it and the browser quietly reconnects. Someone
  can keep the join form open as long as they like, and joining stays
  instant.
- **Idle rooms.** A room is deleted after 6 hours without activity once no
  player is connected. A tab still on the join form does not keep it alive;
  it is told the room no longer exists.
- **Per network.** Creating rooms (30 at once, then one every 2 seconds),
  looking up room codes or opening room connections (120, then 2 a second),
  creating accounts (20, then one every 30 seconds), and signing in (30, then
  one every 5 seconds) are limited per internet address. The browser on the
  computer running the local dev server is never limited; phones on the
  same Wi-Fi are, but far above what a party needs. These limits live in
  server memory as a first line of defence; a public deployment should add a
  Cloudflare rate-limiting rule as well.

## Forfeit (surrender) and rematch

Either team may forfeit at any point of a running match: the word draft,
drawing, the results between rounds, and the Showdown. There is no round
minimum and no score requirement; a leading team may forfeit too. It
requires two thirds (rounded up) of that team's human voters. Bots never
vote, so a player alone with bot teammates (solo practice) forfeits with one
tap. Only players who were in the room when the match started are voters:
someone who joins a team mid-match cannot vote on a forfeit, is not offered
the Forfeit button, and does not change how many votes the team needs, so
nobody can join the other team on extra tabs and forfeit for it. A
disconnected player remains in the electorate during reconnect grace
and is excluded only after grace expires. As with the hint vote, yes votes
already cast count against the current electorate, so a teammate leaving or
dropping past the grace can complete a forfeit without a new vote. A
successful forfeit ends the match at once and records the opponent as winner
without inventing extra points; the final screen says "Team 1 forfeited." A
round stopped by a forfeit is not scored or shown in the round list.

- **Forfeit button:** a flag button in the match's top bar opens "Forfeit
  the match?". For a player alone on their team it says the match ends now
  and the other team wins; otherwise it asks the team ("Ask to forfeit") and
  says how many must agree. Confirming is a yes vote. Below 359 px wide the
  top bar has no room for the flag, so the Leave dialog offers "Forfeit
  match" (it does at every width while a match runs).
- **Teammates are asked in every phase:** while a vote can still pass, a
  prompt over the top of the screen (it never moves the canvas) says "Ari
  wants to forfeit 1/2" with Keep playing and Forfeit. Whoever asked sees
  "You asked to forfeit. Waiting for your team" and can take it back. The
  prompt goes away once the viewer answers no, and for everyone once the
  vote can no longer pass.
- **A vote lasts one round:** it covers that round's draft, drawing and
  results, and starts fresh when the next round begins; the Showdown
  continues the last round's vote. Both teams can vote at the same time,
  each on its own.
- **Clocks:** voting never pauses or extends the draft, drawing or Showdown
  clock. On the results screen, the first yes vote cast there leaves at
  least 15 seconds on the results clock (extended once; changing or
  re-casting votes never extends it again), so teammates can answer. While a
  team's vote is under way (someone voted yes, someone eligible has not
  answered, and enough yes votes are still possible), the host cannot skip
  ahead; the bottom bar says which team is voting. The results continue when
  the clock runs out, or as soon as the vote can no longer pass.

The postgame screen offers:

1. **Run it back:** preserve roster, teams, and settings; reset scores, rotation,
   seen-word session state, and canvases.
2. **Change settings:** preserve the room and roster, reopen settings, clear all
   ready states, then reset the match.

No one should have to re-enter a game code for either path.

## Showdown and final stats

Showdown is a 120-second redraw relay after the standard rounds. Each team's
previously selected word set is shuffled independently. The current relay
drawer redraws the active card from scratch; a correct team guess advances
immediately to the next card and next round-robin drawer. The schedule is
balanced so teammates' draw counts differ by at most one turn.

Each cleared card adds 100 points. The first team to clear its entire set earns a
200-point finish bonus. Difficulty, normal-round speed scoring, word-length
hints, and shutdown bonuses do not apply. If time expires, the team with more
cleared cards earns only the points for those cards—there is no invented
completion bonus.

Old images are not Showdown clues. They may appear afterward in the match recap,
where players can compare the original and relay drawings.

The winner banner's line fits the result: a loss within 300 points is "So
close. Run it back?", up to 1000 points "Not this time", and anything bigger
"Their match. Shake it off and run it back?"; a win within 300 points is "Down
to the wire".

The final page should make different kinds of contribution visible:

- team score, rounds won, comeback points, and largest lead (the biggest
  margin a team held after any round or showdown card);
- successful drawings, median team solve time while drawing, and hard-word
  successes;
- correct guesses, guess accuracy, median time to correct, and close attempts;
- disconnect/reconnect count as a quality diagnostic, not a public shame stat;
- per-word and per-round timeline for the room's recap.

The match facts (rounds won, largest lead, showdown) sit in one small table
with a column per team, headed by the team's name and color. Every drawing in
the round-by-round recap opens larger from its magnifier, with a way to keep
it: on a phone or tablet "Save image" opens the system share sheet (where
Save Image and the photo apps are), and on a computer "Download" saves a PNG.
The image is the drawing on white paper with a caption band naming the word
and who drew it.

Players who left mid-match keep their row in the per-player table, tagged
"Left", so a player who rejoined by code under the same name (a new seat,
with its own row) can be told apart from the seat they left. A seat that left
without drawing, guessing, or scoring anything has no row.

Avoid a single “best player” number until evidence shows it cannot reward spam,
easy-word selection, or other behavior that makes the game worse.

## Practice bots

Practice bots let one person play a whole match. They should give a fair
contest, not a reading test or a walkover:

- **A bot drawer sets a puzzle, it never writes the answer.** It reveals
  letters one at a time over the round, at most 60 % of them and never the
  whole word. The human guesses from the revealed letters, the category, and
  (when the team can see the length) the blanks, with the usual forgiving
  matching.
- **The puzzle follows the room's word-length setting.** Blanks (one per
  letter, all the same width, so they give nothing away beyond the length
  and word breaks) are only drawn while the team can see its word's length:
  at once when the length is shown, the moment the team's "Reveal letters"
  vote passes, and never when the length is never shown, clues are off
  (opponents see the draft cards), or on a Showdown card. Until then the
  letters appear as loose, scrambled tiles in a row along the top, one per
  fixed cell in the order they are revealed (itself random), so they say
  neither where each letter goes nor how long the word is. After a paid
  reveal the bot draws the blanks under the tiles and puts its later letters
  in them, so the 100 points buy the length and positions the team did not
  have.
- **Both teams' bots play by the same clock.** A bot guesser gets the word at
  a random point of the round that depends only on its difficulty (easy
  sooner, hard later) and sometimes not at all (more often for hard words),
  whether a bot or a human is drawing. So the opposing bot pair no longer
  solves every round in seconds, and the difficulty bonus is a real gamble.
- **A bot teammate only "recognizes" a real attempt.** It needs a few strokes
  and some ink (more for harder words) before it answers a human's drawing;
  a few slashes are not a lighthouse. Bots cannot see the picture, so this is
  deliberately loose.

In simulated solo matches (the human draws properly and solves the bot's
puzzle at its 2nd, 3rd, or 5th letter) the human's team wins about 13, 11,
and 4 of 16: skill decides, and the solo player can win. The constants are
playtest targets.

## Open product questions

1. Should a later game mode let both teams draw the same shared prompt?
2. Should Showdown eventually allow a timed pass that moves a stuck card to the
   back of the team's queue?
3. Resolved: a drawer disconnected past the 10-second grace is replaced by
   the next connected teammate for the rest of the turn (see Disconnect
   behavior). A host setting to pause instead can be revisited after mobile
   playtests.
4. Are rooms private-by-code only, or will public matchmaking and moderation be
   required? This materially changes safety and account architecture.
5. How long should drawings, transcripts, and personal statistics be retained,
   especially if minors may use the product?
