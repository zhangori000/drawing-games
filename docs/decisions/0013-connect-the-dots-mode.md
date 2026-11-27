# ADR 0013: Connect the dots rounds

- Status: Shelved (2026-11-27). The owner decided against the mode for now
  and moved it to the backlog. It is not in the game. The full build (puzzles,
  guide painter, lobby choice, tests) is kept on the branch
  `backlog/connect-the-dots`; the rest of this record describes that build.
- Date: 2026-11-26

## Context

The owner asked for a third round mode (2026-11-26), in his words:

- The drawers connect the dots and create something cool.
- The challenge is connecting the dots within the time limit faster than
  the other team's drawer.
- No assistance. Drawers must draw the straight lines themselves: no
  snapping, no auto-lines.
- The dots show a suggested colour. A drawer can change pen colour to match,
  or ignore it to save time.
- The puzzles should be fairly complicated, like the old connect-the-dots
  worksheets.

Frenzy (ADR 0012) already added round modes, the `roundModes` setting and
the mouse pick, so this record only adds one mode to that frame. It adds no
database, queue, cache, service or dependency.

**What worksheets do** (web search summaries, 2026-11-26; the pages were
not read in full):

- Dot counts grow with age: about 4 to 35 dots in apps for small children,
  20 to 40 for ages 3 to 5 and 40 to 80 for ages 6 to 8 in one printable
  generator, 20 to 100 in one puzzle book, hundreds to thousands in
  "extreme" books for adults.
- Dots are numbered and joined in order. One convention marks a number
  where the pen lifts and the line does not continue.
- The first dot is marked: one generator rings it and prints its number
  bold.
- Dot and number sizes are scaled to the reader.
- No timed, two-team dot-to-dot race turned up. The nearest were Dots and
  Boxes style games and a co-op board game with 30-second windows, so there
  was no proven rule set to copy.

## Decision

### The round

A Dots round is a Normal round with three changes.

1. **No draft.** The server deals one word and its puzzle to both teams and
   drawing starts at once. Both teams draw the same word from the same
   puzzle, so the round is a fair race.
2. **The drawer sees a guide.** Their canvas shows the puzzle under their
   ink: numbered dots in several chains, each chain in its suggested
   colour.
3. **Guessers see only ink.** The dots are never drawn on anyone else's
   screen, so the picture appears only as fast as the drawer connects it.

Everything else is Normal: one drawer per team, the room's drawing time
(`drawingSeconds`), the same guessing, hints, letter blanks, opponent
preview, win streak and shutdown bonus.

**Why no Dots time setting.** The puzzles average 65 dots. At the 90 s
default that is about 1.4 s per dot, tight but doable, and a team scores as
soon as the picture is recognisable, well before the last dot. A separate
setting can come later if play shows the need.

### Scoring

Normal guess-speed scoring, unchanged. The team whose drawer connects
faster shows a recognisable picture sooner, gets guessed sooner and scores
more. Finishing the puzzle is not scored and not required.

**Why not score dots connected.** It would need the server to judge ink
against dots, which means a tolerance, which means arguing about near
misses, and it would reward tracing over being understood. Guess speed is
already measured, already fair and already explained to players.

### No assistance

- Ink is exactly what the finger drew. Nothing snaps to a dot, straightens
  a line or draws one.
- The guide gives no progress feedback. Dots do not fade when ink passes
  them and nothing marks the next dot or a chain's start: finding the next
  number is the game (owner, 2026-11-26, after trying a version that faded
  passed dots and ringed the next one: "that makes it too easy").
- The drawer's banner lists the puzzle's suggested colours as one-tap pen
  colours. Matching them is optional.

### The guide

- **Chains.** A puzzle is 1 to 12 chains. A chain is an ordered list of
  dots, a suggested colour and a `closed` flag (a closed chain goes back to
  its first dot).
- **Numbering.** Each chain is numbered from 1. A dot's number is its place
  in the list, so numbering cannot have gaps or repeats. Chains are told
  apart by colour, which keeps numbers to one or two digits.
- **No start marker.** Each chain's 1 is a plain numbered dot like the
  rest; the drawer finds it.
- **Going back to 1.** The last dot of a closed chain with 7 or more dots
  reads "24→1". Shorter loops are plainly loops and skip it.
- **Numbers avoid lines.** Each number is placed on the side of its dot
  with the most room from the guide's own lines, other dots and numbers
  already placed. The choice is a pure function in `drawing-model`, so
  every device puts every number on the same side.
- **Small numbers that hug their dot.** Each number is treated as a box of
  its digits, placed just clear of its dot (a gap of 0.003 paper widths),
  and the side is chosen first to hit nothing, then for room. Dot radius
  0.006 and number size 0.019 paper widths, with floors of 2 and 7 pixels
  on small phones; placing and painting share these sizes. A test checks
  that no number in the catalog covers another number (owner, 2026-11-27,
  after numbers ran into each other on the first hard set).
- **Same place on every phone.** Dots are stored in the existing 0..1
  canvas space and drawn on the same 4:3 paper as ink. Spacing rules are
  measured in paper widths, not in the stretched 0..1 square.
- **Colours.** Suggested colours are stroke colours from the drawing
  palette (literal hex values, never white). The canvas stays white in both
  themes.

### The puzzles

- **24 puzzles of things that are hard to draw freehand** and easy
  to name once connected, with their dot counts: scorpion (124), seahorse (101), chameleon (107), camel (128), elephant (131), moose (130), horse (128), kangaroo (108), triceratops (104), stegosaurus (97), crab (129), crocodile (122), squirrel (102), butterfly (136), rhinoceros (94), lion (96), giraffe (92), bat (93), shark (97), turtle (105), rooster (97), armadillo (102), spider (127), eiffel tower (94). The first
  catalogue (51 original drawings of easy things such as a carrot, a
  goldfish and a house) was replaced: the owner found that anyone can draw
  those without the dots, so the guide was ignored. The point of connect
  the dots is to let a drawer make a picture they could not make alone.
- **Sources: public domain and CC0 only.** 23 animal outlines are
  traced from PhyloPic silhouettes (21 under CC0 1.0, 2 under the
  Public Domain Mark 1.0) and the Eiffel Tower from a Wikimedia Commons
  file marked PD-OpenClipart (1 file). Each puzzle's `source` field in
  the data file records the file's page, licence and author; a test checks
  that every puzzle has one. Files under CC BY or any other licence were
  not used. No hand-made outline is in the catalogue.
- **How they were made.** The source SVGs were downloaded to a scratch
  folder, never into the repository, and read as data only (path geometry;
  nothing in them is run or rendered). A throwaway script fitted each
  outline to the 4:3 paper, put a dot on every sharp corner and at even
  steps between corners, and dropped any dot closer than the spacing rule
  to another. Every result was rendered and looked at before it was kept.
  Only the derived dot coordinates are committed.
- **Detail chains were added by hand** where they help the picture:
  armadillo bands, chameleon stripes, turtle shell, giraffe and
  stegosaurus spots, butterfly wing rings, shark gills, bat wing ribs and
  a little scenery (seaweed and bubbles, a sun or moon, clouds and birds).
- **Size.** 92 to 136 dots, 110 on average, 1 to 11 chains. The limits are
  40 to 160 dots, at least 0.028 paper widths between any two dots (about
  10 px on a phone) and a 3% margin. The spacing rule is what bounds
  detail: a part thinner than one dot gap cannot be traced, so thin-legged
  subjects (mantis, lobster, mosquito) were tried and left out.
- **Not yet in the catalogue.** Landmarks other than the Eiffel Tower, and
  machines and instruments (bicycle, steam locomotive, piano, harp and the
  like). The public-domain files found for them were too simple or too
  thin once traced, and the owner asked to review this set before more are
  made.
- **Only puzzle words are dealt.** Each puzzle names a word-bank id, so the
  drawer gets the word's real definition, aliases and difficulty, and a
  word drawn in a Dots round is not dealt again in a Normal round.
- **Dots ignores the room's packs.** The puzzle catalogue is its own word
  source, like a pack that is on whenever Dots is on. Its words are
  family-safe and of any difficulty; one word (Eiffel Tower) was added to
  the Places pack for it.
- **Adding a puzzle is a data-only change**: one entry in
  `packages/game-core/src/room/dot-puzzle-data.ts`. Tests check every
  entry.
- **Looking at them.** `/games/dual-draw/lab/dots` shows every puzzle as a
  drawer sees it and lets you draw over it.

### Choosing the puzzle

The server picks with the room's seeded rng, one draw per round, from the
best non-empty group:

1. words this room has not drawn;
2. words this match has not drawn;
3. any puzzle.

A match has at most 16 rounds and there are 24 puzzles, so a word never
repeats within a match.

### What goes over the wire

- Room state stores only the puzzle id.
- The dots travel in the room view, in `round.mine.dots`, **only to a
  team's current drawer and only while drawing**. Guessers, the other
  seats, spectators and the results screen never receive them. A drawer who
  takes over mid-round receives them then.
- The guide is about 1 to 2 KB of JSON. How often a view is resent during a
  round was not measured for this record.
- The catalogue itself is not secret: it ships in the code, like the word
  bank. What is secret is which puzzle is in play.

### Protocol and server

- `ROUND_MODE_IDS` gains `'dots'`. The settings patch schema accepts it.
- No version bump: the change only adds an enum value and optional view
  fields. An older web build shows a Dots round as a Normal round without
  the guide and names the mode "New mode" on the mouse screen.
- `OFFERED_ROUND_MODES` and `MIX_OFFERED` already offer every mode, so the
  server accepts Dots alone or in Mix. `POST /rooms?modes=` accepts `dots`.
- Mix with three modes deals 9 holes, 3 per mode. The mode is still drawn
  first and uniformly.

### Where the code lives

- `packages/drawing-model/src/dot-puzzle.ts`: the puzzle type, the
  validity rules and number placement.
- `packages/game-core/src/room/`: `dot-puzzle-data.ts` (the puzzles),
  `dot-puzzle-catalog.ts`, `dots.ts` (dealing and who may see the guide),
  `round-start.ts` (the Dots round), `projection.ts`, `invariants.ts`.
- `packages/protocol/src/commands.ts`: the mode id.
- `apps/web/src/components/drawing/dot-guide.ts` and `painter.ts`: the
  guide painted under the ink.

### Tests

- Puzzle data: at least 20 puzzles, known words, a public-domain or CC0
  source on each, whole in-bounds coordinates, no doubled dots, 90 to 160
  dots, continuous
  numbering, palette colours.
- Dealing: no draft, same word and puzzle for both teams, only puzzle
  words whatever packs are on, same puzzle for the same seed, no repeat in
  a 16-round match.
- Secrecy: both drawers get the guide; guessers, spectators and everyone
  after the round get nothing, checked on the serialised view.
- Mix with three modes: 9 holes, 3 per mode, every phone the same pick,
  each mode about a third of 9000 draws, every hole evenly.

## Consequences

### Positive

- A third mode with almost no new rules: a Dots round is a Normal round
  with a dealt word and a guide.
- A fair race by construction: same word, same puzzle, same clock.
- Puzzles are plain data with tests, so more can be added without code.

### Negative

- A Dots round deals from 24 words, not the room's packs.
- The painter now paints white, then the guide, then ink, on every canvas.
  Canvases without a guide look the same as before.
- A drawer who paints with the white pen covers the guide.

### Stays open

- **Blind guessing from a short list.** With 24 words, a guesser who has
  memorised the catalogue can guess blind sooner than in a Normal round.
  The fix is more puzzles; a per-round guess cap for Dots is the fallback.
- **Bots.** A bot drawer still draws its letter puzzle in a Dots round. It
  does not connect dots.
- **Progress.** Each team sees the other's drawing only as the usual
  blurred preview. A "34 of 65 dots" race bar would need the server to
  judge ink against dots, which this record avoids.
- **The lobby.** The game-mode picker lists Dots, and Mix has an "In the
  mix" checklist (at least two modes). New rooms are still created with
  Normal and Frenzy; tapping Mix from a single mode turns on all three.
- **More subjects.** Landmarks, machines and instruments need better
  public-domain sources or hand-made outlines; the owner reviews the
  current 24 first.

## Alternatives considered

- **Show the dots to guessers too.** They could read the picture from the
  dots alone, and the race would be decided before anyone drew.
- **Snap ink to dots, or draw the line on a tap.** Faster and neater, but
  the owner asked for hand-drawn lines, and the wobble is the fun.
- **Trace permissively licensed line art.** More puzzles sooner, but every
  source needs a licence check and a credit, and traced art does not come
  split into chains that draw well. Hand-drawn outlines needed neither.
- **Generate puzzles with an AI provider.** Forbidden without a measured
  need (AGENTS.md), and output would still need a human look.
- **One long chain per puzzle.** Closest to a classic worksheet, but
  numbers reach three digits and a picture cannot have separate parts
  (eyes, windows, wheels) without the pen crossing itself.
- **Send only the puzzle id and let the client look the dots up.** Smaller
  views, but a version skew between server and client could show the wrong
  picture. The server sends the dots it dealt.

## Sources

- The owner's request (2026-11-26) and ADR 0012 (round modes, Mix, the
  pick).
- Web search summaries on dot-to-dot design, 2026-11-26:
  miniwebtool.com/connect-the-dots-generator,
  webspace.science.uu.nl/~loffl001/puzzles/html/drawingpuzzles.html,
  uu.nl (geometric computing, connect the dots), and the App Store pages
  for Dot-a-Pix and a children's dinosaur dot-to-dot app.
