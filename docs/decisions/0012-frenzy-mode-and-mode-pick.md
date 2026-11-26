# ADR 0012: Frenzy rounds and the hamster mode pick

- Status: Proposed (not built)
- Date: 2026-11-26

## Context

Today every round is the same game. One drawer per team draws one word,
both teams draw at once, teammates guess, and each team sees the other's
drawing only as a blurred coarse preview (docs/product/dual-draw.md). The
owner asked for a second mode and a fun way to mix modes.

**What the owner settled (2026-11-26):**

- **Frenzy:**
  - Each team still has one drawer, but the drawer has three boards at once.
  - Every word is easy.
  - The teams cannot see each other's boards at all; each team sees the
    other's word count.
  - When a teammate guesses the word on any board, the team sees a short
    "got it", that board clears at once and the next word appears on it.
  - The round is timed.
  - Every solved board scores a flat 100 points for that team, with no win
    bonus.
- **The words:** both teams work through the same predetermined list of easy
  words in the same order, each team at its own pace, so it is fair.
- **Phone layout:** the drawer gets one big board to draw on and two small
  boards underneath; tapping a small board makes it the big one. Guessers
  see all three boards side by side.
- **Mode setting:** Normal only, Frenzy only, or Mix. In Mix the next round's
  mode is picked at random before each round, with equal holes per mode.
- **The pick:**
  - A hamster sits under a glass in the middle of a circle of holes, one
    hole per mode.
  - The glass lifts and the hole the hamster runs into is the next round's
    mode.
  - The server picks; the animation only shows the pick.

**Settled by the owner after the first version of this record:**

- 2 skips per team per round;
- Frenzy wins count toward the win streak;
- custom words with no difficulty tag go into Frenzy;
- the guessers' boards rearrange to fit the screen, like a video-call
  gallery, instead of always sitting in one row. One typed guess is checked
  against all three boards.

This record ends the rule of one canvas per team per round, adds a phase,
and changes the cost model, so it is written down before building. It adds
no database, queue, cache or service.

**How the design was made.**

- Four code maps (round rules, room server and cost, phone screens, words)
  fed one designer.
- Two adversarial reviews attacked the design: one on rules, secrecy and
  sync, one on phone layout, speed and cost.
- A completeness critic and a layout check then attacked a first version of
  this record.
- Every finding is fixed below or listed under Stays open.
- Cost figures are modelled, not measured; layout sizes come from the web
  layout code's own formulas (scratchpad `layout/calc.mjs`).

## Decision

### Settings

- **`roundModes`:** a non-empty set of modes, stored in `ROUND_MODES` order,
  `['normal']` by default.
  - One entry plays only that mode; two or more is Mix.
  - The protocol schema and the settings rules refuse duplicates, so every
    mode always has exactly one hole.
  - A stored room without the field plays Normal
    (`roundModes ?? ['normal']`).
  - A room with only Normal draws exactly the same random numbers as today.
- **The lobby control.** One three-way control sits at the very top of
  Settings (Normal | Frenzy | Mix), above Words, Match and Advanced. One
  line under it describes the choice:
  - Normal: "One word per team. Guess fast for more points."
  - Frenzy: "Three boards each, easy words, 100 per word. Teams can't see
    each other."
  - Mix: "A hamster picks Normal or Frenzy before each round."
  - From three modes on, Mix becomes one checkbox per mode.
- **`frenzySeconds`:** 45, 60, 90 or 120, default 60.
  - Three boards of nonstop drawing tires a drawer faster than one word,
    and 60 s keeps messages per match close to a Normal match.
  - In a Frenzy-only room the lobby's "Drawing time" becomes "Round time".
    Mix shows both.
- **Normal-only settings are hidden in Frenzy-only rooms** and labelled
  "Normal rounds only" in Mix. They are:
  - word choices and swaps;
  - same word for both teams, and who picks;
  - the opponent's draft;
  - hints, including word length;
  - difficulty;
  - Showdown.
  - Frenzy shows no hints at all: no letter blanks, no category and no
    word-length vote, whatever those settings say.
- **The server refuses** `frenzy` in `roundModes` until build step 5, and Mix
  until step 7, so a crafted settings patch cannot start a mode the build
  cannot run.

### The Frenzy round

**Start.** No word draft. Drawers rotate as in Normal, one per team, and
drawing starts at once with a `frenzySeconds` deadline. Each drawer starts
with three boards (slots 1 to 3) holding list words 1, 2 and 3.

**The shared list.**

- **How it is built.** The server builds one list at round start from the
  room rng and stores it in room state, so a restart replays it.
  - Length L = 3 + ceil(frenzySeconds / 3): 18, 23, 33 or 43 words.
  - Pack words are easy only, never medium.
  - Custom words count when they are tagged `|easy` or have no tag at all,
    in every room. Custom words tagged `|medium` or `|hard` stay out. Hosts
    rarely tag their words, and the owner may later let Frenzy use harder
    words too, which would become a setting.
  - No two list words may match each other ("correct" or "close"), so one
    guess solves at most one board.
- **Dealing.** Each team deals list words strictly in index order from its
  own pointer.
  - When one of a team's boards is solved or skipped, that board at once
    gets the word at the team's pointer, on a new canvas, and the pointer
    moves on.
  - A solve or a skip moves only that team's pointer. The other team still
    gets a word this team skipped.
  - The room's used-word list never affects dealing within a round.
  - Dealing draws no randomness, so how fast a team plays never changes the
    order. Each team's dealt words are always the start of the same list.
- **When fresh words run short,** the list falls back in this order:
  1. words never used, without either drawer's never-again words;
  2. words never used;
  3. the least recently used;
  4. any easy word.
- **Too few easy words.** Start is blocked while the pool holds fewer than
  max(3 × L, 120) easy words. The message is computed from that number, for
  example "Frenzy needs at least 120 easy words. Turn on more packs or tag
  your own words |easy."
  - The default packs hold 801 easy words (measured on the working tree).
  - The floor stays above one player's guess cap at every length. It is
    aimed at small custom pools, whose words the players already know and
    could type blind.
- **End of the list.**
  - A board with no word left shows "No more words".
  - When a team's three boards are all empty, its guessers see "You cleared
    the whole list!" and further guesses are refused without being stored.
  - The round ends early once both teams have emptied their boards.

**Boards are canvases.**

- Each board is its own canvas, `m<match>-r<round>-<team>-w<index>`. A board
  opens with `canvas.reset` when its word is dealt, and closes with a new
  internal `canvas.closed` effect when it is solved, skipped or the round
  ends.
- Closing ends any stroke still open on it, so the stored drawing matches
  what players saw.
- The per-canvas caps, rows and the `STALE_CLIENT` refusal apply unchanged,
  so late ink can never land on the next word.
- In a Frenzy round a drawing batch with no canvas id, or for a closed
  board, is refused as `STALE_CLIENT`.

**Skip** (2 per team per round).

- Only the drawer can skip, and a skip scores 0. The team feed shows
  "Skipped". Bots never skip.
- The word line shows "Skip · 2". The first tap changes it to "Tap again to
  skip" for 2 s. The confirm is tied to that board's canvas id and is
  cancelled if the board changes, so a solve or a swap in between can
  never skip a word the drawer did not confirm.
- The button is sized for "Tap again to skip" from the start, so the banner
  never resizes. The confirm lives in the web client; the server receives
  one `frenzy.skip {canvasId}`.
- A skip for a closed board is refused as `STALE_CLIENT`.
- Skip is hidden when the team's list has no next word.

**Guessing.**

- Each guess is checked against all of the team's open boards. The best
  result wins (correct, then close, then part right); on a tie the lowest
  slot wins.
- Near-miss feedback stays private to the guesser and the drawer, as today.
- A guess that arrives after its board cleared counts as wrong and costs
  nothing.
- **The limit** is 60 guesses per player per round, counted for the whole
  round, not per board (50 in Normal). The 400 ms spacing does not reset
  when a board clears.
- **Who sits out.** Anyone who has drawn in this Frenzy round sits out
  guessing for the rest of it. That includes a drawer replaced at a
  handoff, who saw the live words.
- Frenzy guesses and solves stay out of Normal's accuracy and timing stats
  (guesses submitted, close guesses, correct guesses, fastest and time to
  correct), as the Showdown's already do.

**"Got it".**

- **The drawer.**
  - The banner's "Draw" line becomes "Mina got it · apple" for about 1.1 s.
    The banner has a fixed height in Frenzy, so the paper never moves.
  - That board's border flashes green once. Nothing covers the paper while
    the next word starts.
  - A finger already down when the board's new word was dealt is ignored
    until it lifts.
- **The solving team's guessers.**
  - The solved tile gets a check badge. On tiles at least 110 px wide the
    badge carries "Mina got it", with the name truncated.
  - On narrower tiles the badge stands alone, and "Mina got it" goes in the
    guess dock's status line.
  - Guessers learn the solved words on the results screen, not during the
    round. With one shared list, a term shown during play would tell a
    player seated on the leading team the trailing team's next words.
- **The other team** sees only the count go up. "Got 5 · Team 2 got 4"
  appears in both banner variants (a short chip in the compact one).
- **Replays and access.**
  - It plays only for solves newer than the tab's first view, so a refresh
    never replays one.
  - With reduced motion it only fades.
  - Screen readers hear "Mina got it. New word on that board."

**Scoring and the end.**

- Each solved board scores 100 for the solving team only, added to the
  match score when the round ends, as in Normal. Nothing else scores:
  there is no shutdown bonus in Frenzy.
- The round ends at the deadline, or early once both teams have emptied
  their boards.
- The team with more points wins the round and gets a round won.
- **Win streaks.** Frenzy rounds update the win streak exactly as Normal
  rounds do: a win extends it, a loss ends it. The shutdown bonus is never
  paid inside a Frenzy round, since Frenzy scores only 100 per board. So a
  Frenzy win that ends the other team's streak ends it with no bonus. A
  streak built partly from Frenzy wins pays the usual bonus to whoever
  breaks it in a later Normal round.
- The Frenzy counters (`frenzyBoardsDrawn`, `frenzyBoardsGuessed`) and
  `pointsWon` are added in `endRound`, so a forfeit mid-round credits
  neither.

**Results screen.**

- **Order on a phone:**
  1. the winner, the scores and the next step ("Next: Frenzy round",
     "Next: the hamster picks", Showdown, or Final scores), above the fold;
  2. per team, "Team 1 · 7 words · +700";
  3. one "Same word, two drawings" pair (the first list word both teams
     solved), with a swipe to up to two more;
  4. word chips: solved with the solver's name, skipped struck through, and
     still on a board marked "unsolved".
- **The required word fields** for each team come from its first solved
  word, or, when it solved none, from its first dealt word with its real
  outcome (skipped or unsolved). That word's canvas stays in results
  access. Without this, the view would throw after the state was saved,
  and the room would stay frozen at 0:00.
- **One bad view never freezes a room:** the outbox catches and logs a
  per-viewer projection error.

**The rest of the game in Frenzy:**

- **Showdown.** Its cards come only from Normal rounds. A match with no
  Normal round skips it, and the toggle is hidden in Frenzy-only rooms.
- **Drawer handoff.**
  - The next eligible teammate takes over all three boards, the same words
    and the skips left: "Max lost connection. You're drawing now: same three
    words, same boards."
  - Late joiners are not eligible. With nobody eligible, the boards stay
    with the absent drawer, as a Normal handoff does today.
- **The big board on the drawer's phone.**
  - It defaults to slot 1, for a new drawer too.
  - The choice is kept in sessionStorage by round and slot, so it survives
    a refresh and stays put when that slot's word changes.
  - When the big board has no word left, the lowest slot that still holds a
    word becomes big.
- **Reconnect.** The view holds the boards and the round's solves, so a
  refresh resumes and replays nothing.
- **Late joiners.** They sit out the round with no board access and no
  solves ("You joined during this round, so you'll play from the next
  one"). Seeing the boards would leak upcoming words.
- **Practice bots.**
  - A bot drawer works all three boards at once. Each board gets a letter
    puzzle with a 30 s budget.
  - A bot guesser on a human's board starts its timing at that board's
    first stroke.
  - Bots' wrong guesses never match a list word.
- **Repeat prevention.**
  - A word enters the room's used list when it is first dealt; the undealt
    rest of the list is never recorded.
  - Drawers add every word they drew to their never-again list.
  - Each team adds its solved and skipped words to its soft-avoid list.
- **Account stats.**
  - "drew" for each board the drawer held at its end.
  - "guessed" for the solver.
  - A skip counts as "offered".
  - There are no "missed" events, as in the Showdown.
- **Postgame recap.** Each round row gets a mode badge. A Frenzy row reads
  "7 vs 5 words" and opens its pairs.

### Mix and the hamster pick

**The phase.**

- `startMatch` and the move on from round results call `startNextRound`.
- With one mode it starts the round at once and draws no random number.
- With more, it stores
  `match.modePick = {roundNumber, modes, picked: rng.pick(modes), startedAtMs}`
  and enters a new `mode-pick` phase with a 4,000 ms deadline. When the
  deadline passes, the round starts with `picked`.
- The pick runs before every round, round 1 included. It needs its own
  phase because round 1 has no results screen and Frenzy has no draft.
- `dev.skip-phase` can skip it; the host cannot.

**During the pick.**

- The top bar and the phase announcement read `modePick.roundNumber`
  ("Round 3/6"), not the finished round.
- `surrender.vote` is refused. A vote there would be filed under the old
  round and cleared seconds later.
- Anyone who joins during the pick plays the round.

**Every screen shows the same run.**

- The hamster's path depends only on the number of modes, the picked hole
  and the round number.
- Every animation delay is set to `-(serverNow − phaseStartedAtMs)`, so a
  refresh resumes mid-run, or shows the final frame, and never replays.

**The drawing.** An original SVG made of simple shapes in a 320 × 320 view
box, in the app's calm palette:

- **Ground:** a sand-coloured disc.
- **Holes:** dark ellipses with light rims around it, one per mode, evenly
  spaced from the left. Each hole has a 15 px label and an icon (a pencil
  for Normal, three squares for Frenzy). An unknown mode shows as "New
  mode".
- **Hamster:** a tan oval with a cream belly, pink-lined ears, dot eyes, a
  pink nose, whiskers and small feet.
- **Glass:** a translucent dome with a rim, a highlight and a shadow.

**The motion** (4 s; movement, scale and fade only):

| Time      | What happens                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------- |
| 0–0.3 s   | The nose twitches.                                                                                 |
| 0.3–0.7 s | The glass lifts, tilts and fades.                                                                  |
| 0.7–2.4 s | The hamster hops out and runs about one and a half laps, fast then slowing, sniffing a wrong hole. |
| 2.4–2.8 s | It dives into the picked hole, which pops and glows.                                               |
| 2.8–3.1 s | "Next round: Frenzy · Three boards each, easy words, 100 per word" fades in.                       |
| 3.1–4.0 s | The result holds, fully visible, until the round starts.                                           |

- **Reduced motion:** a still picture of the hamster's head peeking out of
  the picked hole, with the text, announced at once (aria-live) and shown
  for the whole phase. Otherwise it is announced at 2.8 s.
- **Adding a mode later:** add its id to `ROUND_MODES`, the protocol enum
  and the web's mode list. The circle gains a hole.

### Phone layout

Sizes below come from the web layout's own formulas, with a 4 to 8 px gap
between boards (inferred). Keyboard heights use the e2e's factors.

**Drawer, portrait.** Top to bottom:

- **Banner:** "Draw" (or the got-it line), the big board's word, and the
  Skip button on the right. It has a fixed height, so a solve or a skip tap
  never moves the paper.
- **Big board:** full width when everything fits. Otherwise it shrinks to
  fit the height, never below 270 px wide.
- **Tools:** under the paper, as today.
- **Bottom row:** the two small boards, each 88 × 66 with a one-line
  truncated word under it, and the team feed to their right ("Got 5 · Team
  2 got 4"). The row's minimum height is raised to fit them. Tapping a
  small board swaps it with the big one; nothing else moves.
- **Sizes by screen:**

  | Screen    | Big board | Bottom row                |
  | --------- | --------- | ------------------------- |
  | 390 × 664 | 374 × 280 | fits, about 608 px in all |
  | 320 × 568 | 304 × 228 | 116 px                    |
  | 375 × 553 | 306 × 229 | limited by height         |

**Drawer, landscape.**

- The paper uses the full height: 322 × 241 at 667 × 375, 302 × 226 at
  640 × 360.
- The sidebar holds the tools, then the two small boards side by side
  (about 121 × 90 and 101 × 75), then the feed.

**Guessers.**

- **Three equal boards, arranged to fit** (the owner's pick), inside the
  pane, so the keyboard never hides one. Like a video-call gallery, the
  layout tries three arrangements and uses whichever gives the biggest
  boards for the space the pane has right now:
  - a row of three;
  - two above one, with the third centred below;
  - a column of three.
- **When it rearranges.** It recomputes when the pane resizes (rotation, the
  keyboard opening or closing), never in the middle of a round for any
  other reason. Boards keep their slot order (1, 2, 3, reading order), so
  a board never jumps to a different place while the size stays the same.
  In portrait with the keyboard hidden, the pane is sized to the chosen
  arrangement, not to one full-width paper.
- **No tap needed.** Guessers just type. One guess is checked against all
  three boards, and any board it matches scores, with the got-it animation
  on that board.
- **Landscape.** With the phone keyboard up, the sidebar is held at its
  existing 16rem floor in Frenzy.
- **The guess dock** and the compact keyboard are unchanged. There is no
  opponent tile; the counts sit in the banner.
- **Sizes by screen** (modelled from the layout formulas). Each board in the
  best arrangement, against today's Normal paper:

  | Screen and keyboard       | Best arrangement | Each board      | Normal today |
  | ------------------------- | ---------------- | --------------- | ------------ |
  | 390 × 664, compact        | two above one    | about 183 × 137 | 374 × 280    |
  | 390 × 664, phone keyboard | row of three     | about 119 × 89  | 250 × 187    |
  | 375 × 553, compact        | two above one    | about 117 × 88  | 244 × 183    |
  | 320 × 568, compact        | two above one    | about 127 × 95  | 264 × 198    |
  | 320 × 568, phone keyboard | row of three     | about 96 × 72   | 180 × 135    |
  | 667 × 375, compact        | two above one    | about 149 × 111 | 293 × 219    |
  | 667 × 375, phone keyboard | row of three     | about 126 × 94  | 168 × 126    |
  | 640 × 360, compact        | two above one    | about 131 × 98  | 273 × 204    |
  | 640 × 360, phone keyboard | row of three     | about 117 × 87  | 161 × 120    |

  With the phone keyboard up, the pane is too short for two rows, so the
  row of three wins.

- **Smaller room views.** A Frenzy view sends the newest 20 feed entries,
  not 60, and no opponent guess count. Every guess sends each teammate a
  fresh room view (about 11 KB measured with a full feed), and Frenzy has
  many more guesses.

### Architecture

**packages/game-core.**

- **New files:**
  - `round-modes.ts`: modes, their defaults and the set check;
  - `mode-pick.ts`: `startNextRound`;
  - `frenzy.ts`: the list, start, per-team dealing, solve, skip, open
    boards and points.
- **`types.ts` gains:**
  - the `mode-pick` phase;
  - `RoundState.mode` and `frenzyWords`;
  - `MatchState.modePick`;
  - the `canvas.closed` effect;
  - `TeamRoundState.frenzy`: the boards, the team's pointer, skips used,
    who has drawn this round, and per-board results.

  Every new field is optional, so stored version-1 states load.

- **The rest learns the new phase and mode:**
  - the phase lists, the deadline switch and the invariants;
  - access, projection, guess, drawing and handoff;
  - bots, records and account effects;
  - lobby (the Start blocker) and the settings rules.
- **`ink-changes`** treats each board's ink like team ink, so drawing on a
  board never bumps `seq` or writes room state.
- **`runPhaseDeadline`** gains a default branch that ends the match instead
  of spinning, for any phase a build does not know.

**Access.**

- During a Frenzy round full access is the viewer's own open boards, and
  nothing else. The other team, spectators and late joiners get no board
  and no preview.
- On results and stats, each team's word-field canvas and the pair canvases
  are shown, at most 6 per round.

**Older web builds.**

- The view's single `canvasId` and `word` point at the board with the
  newest ink; with no ink anywhere, at the lowest open slot.
- In Frenzy `hint.canVote` is false, and category and pattern are null.
- An older tab therefore shows one board, may drop a queued guess when that
  board clears, and shows its results countdown at 0 during a pick. That is
  accepted as a short transition cost, since a reload picks up the current
  build.

**packages/protocol.**

- The settings patch gains `roundModes` (an enum array with no duplicates)
  and `frenzySeconds`.
- A new `frenzy.skip {canvasId}` command.
- No event changes. Boards travel as canvas ids, and solves in the room
  view, which is free-form JSON.
- `PROTOCOL_VERSION` and `ROOM_STATE_VERSION` stay 1. The settings patch is
  a strict object, so realtime deploys before the web.

**apps/realtime.**

- `frenzy.skip` goes to the control lane.
- After `canvas.closed`, the canvas leaves memory at the end of `flush`,
  after its writes. It reloads from storage if a results screen needs it.
- `previewToWatchers` checks for a watcher, and skips closed canvases,
  before it reads the canvas. Otherwise every Frenzy drawing batch would
  build a preview nobody receives, and a pending preview would reload a
  closed board.
- The outbox catches a per-viewer projection error. Fan-out does not
  change.

**apps/web.**

- The new phase in the phase lists.
- The realtime client gains `drawableCanvasIds` (a set), a per-round guess
  scope so a queued guess survives a board clearing, and `skipFrenzyWord`.
- The canvas store gains `forget(canvasId)`.
- New screens: the Frenzy screen and boards, the got-it badge, the
  mode-pick screen and hamster, and the Frenzy results section.

**Rollback.** Rolling realtime back past the Frenzy or mode-pick deploy is
not supported while such rooms are live: older code has no case for the
new phase and would throw on every alarm. Wait for those matches to end;
the server gate in Settings keeps new ones from starting.

### Cost

These figures are modelled. A full bot-played Frenzy match in
`room-writes.test.ts` will pin them.

- **Rows per solve or skip:** about 7 (the guess 5, the canvas 2), plus 2
  when the next match deletes that canvas. A Frenzy round starts with 6
  canvases, not 2.
- **A 6-round Frenzy match at 60 s, not counting canvas teardown:**
  - **At a plausible pace** (3 guessers per team, one guess every 2 s):
    - about 180 guesses a round;
    - about 7,500 rows written, about 1.7 times a Normal match's 4,500;
    - about 12,000 socket messages.

    That is about 13 matches a day by rows and about 8 by requests, so
    requests still bind first, as in Normal.

  - **At the guess cap** (360 guesses a round): about 12,900 rows, about 7.7
    matches a day. With every player signed in, account word events add
    about 1,000 rows (inferred), so at the cap rows can bind first.
  - **Teardown:** deleting about 25 canvases a round adds roughly 300 rows a
    match (inferred).
  - **Longer rounds:** at 90 s with nonstop drawing, drawing messages rise by
    about half (inferred). That is one more reason for the 60 s default.
- **Docs and `/usage`.** Add a Frenzy row to cost-and-scaling.md, and weigh
  `/usage`'s fallback match by mode. Then the "matches left today" line
  does not overstate.

### Build order

Each step ships hidden behind the server gate.

| Step | Work                                                                                                                                                                     | Effort     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 1    | Settings fields, protocol schema, v1 fixtures, the server gate, the default deadline branch, the outbox's per-viewer catch, and the Normal replay test. Deploy realtime. | 1 day      |
| 2    | The Frenzy engine in game-core: per-team dealing, views, access, invariants, memory and stats.                                                                           | 3–4 days   |
| 3    | Bots in Frenzy.                                                                                                                                                          | 1–1.5 days |
| 4    | Realtime: skip mapping, canvas eviction, the preview check, rows (including the full-match test) and secrecy tests. Deploy.                                              | 1 day      |
| 5    | Web: the Frenzy screens, got-it, results, the lobby control with Normal and Frenzy, `/usage` weighting and the cost doc row. The gate opens Frenzy.                      | 3–3.5 days |
| 6    | The `mode-pick` phase in game-core and the web phase lists together.                                                                                                     | 1.5 days   |
| 7    | The hamster screen and Mix in the lobby. The gate opens Mix. Update dual-draw.md and live-room.md.                                                                       | 1.5 days   |

About 12.5 to 14 days in total.

### Tests

**game-core `frenzy.test.ts`.**

- **The list:**
  - its length matches L for each `frenzySeconds`;
  - every pack word is easy;
  - no two words match;
  - the four fallback tiers apply in order;
  - untagged and `|easy` custom words count, and `|medium` and `|hard`
    custom words do not;
  - the Start blocker and its computed message, at 45 s too.
- **Dealing:**
  - Team A skips word 4, and Team B is later dealt word 4;
  - both teams' dealt sequences are always the start of the same list;
  - the room's used list never changes dealing;
  - a skipped word is not dealt again to that team.
- **Round start:** no draft, the deadline matches `frenzySeconds`, six canvas
  resets.
- **Solving:**
  - a solve deals the next word on a new canvas id and emits
    `canvas.closed`;
  - the score moves only at `endRound`, by 100 per solve;
  - correct beats close across boards, and ties go to the lowest slot;
  - a late duplicate guess is wrong;
  - Frenzy guesses do not touch Normal's accuracy and timing stats.
- **End of the list:**
  - an empty list shows no word;
  - a team with no boards left has its guesses refused and not stored;
  - the round ends early when both teams run out.
- **Results:**
  - a one-team zero-solve last round projects valid results and final
    views;
  - the fallback word keeps its real outcome.
- **Limits and stale ink:**
  - the guess cap (60) and the spacing count per round;
  - skips are limited to 2 and drawer only;
  - a skip for a closed board, a batch with no canvas id, and a batch for a
    closed board all get `STALE_CLIENT`;
  - closing a board ends its open stroke.
- **Handoff:**
  - a handoff moves all three boards and the skips left;
  - the replaced drawer can no longer guess this round;
  - a late joiner is never picked to take over.
- **The rest:**
  - the hint vote, and a surrender vote during the pick, are refused;
  - a mid-round forfeit credits no Frenzy counters;
  - Frenzy rounds update the win streak like Normal rounds, and never pay
    the shutdown bonus inside a Frenzy round;
  - a Frenzy-only match has no Showdown, and in Mix the Showdown uses only
    Normal rounds;
  - only dealt words enter memory;
  - "drew", "guessed" and "offered" events are right;
  - bots work three boards with first-stroke timing, never skip, and their
    wrong guesses never match the list.
- **Settings:**
  - `roundModes` refuses duplicates and empty sets;
  - `frenzySeconds` accepts only its four values;
  - the server gate refuses modes the build does not offer;
  - `runPhaseDeadline` ends the match on an unknown phase.
- **Older builds:** the view's `canvasId` follows the newest ink, with the
  lowest open slot as the tie-break, and `canVote`, category and pattern
  are off.

**game-core `mode-pick.test.ts`.**

- A recorded Normal match replays unchanged, which proves no extra random
  numbers.
- Mix picks before every round, round 1 included, for 4,000 ms, and the
  round starts with `picked`.
- Over 2,000 seeds each mode is picked 45–55% of the time.
- A join during the pick plays the round, and a dev skip works.

**Extend existing tests.**

- `secrecy.test.ts`. Its generators cover both modes, and these hold as
  properties:
  - no opponent's or late joiner's board id is ever in `full` or `preview`
    access;
  - no undealt word appears in any view;
  - no solved term reaches a guesser mid-round.
- `determinism.test.ts`: Frenzy and Mix replays.
- `ink-changes.test.ts`: board ink alone never bumps `seq`.
- Projection: the Frenzy feed holds at most 20 entries and has no opponent
  guess count.

**realtime.**

- The rows for a solving guess, a skip, a Frenzy round start and the next
  match's canvas delete.
- A full bot-played Frenzy match's rows.
- A Team B socket never receives ops, snapshots or previews for a Team A
  board, or any Team A word.
- No preview is computed without a watcher, and a pending preview does not
  reload a closed board.
- A closed canvas leaves memory after its write and reloads for results.
- A throwing projection for one viewer leaves the others served.
- A stored state without `roundModes` plays Normal.

**web (vitest).**

- **Boards:**
  - all three boards are drawable;
  - the big board defaults to slot 1, survives a refresh by slot, stays
    when its word changes, and moves to the lowest slot with a word;
  - the guesser layout picks the arrangement with the biggest boards for
    each pane size, keeps slot order, and changes only on a resize;
- **Guessing:**
  - a queued guess survives a board clearing;
  - got-it text on narrow tiles goes to the dock line.
- **Got-it:**
  - the first view does not replay a got-it;
  - a finger already down at a deal is ignored until it lifts.
- **Skip:** it needs the second tap within 2 s, and a board change cancels
  the confirm.
- **Mode pick:**
  - the view accepts `mode-pick`, and its top bar shows the next round's
    number;
  - hole angles are right for 2 to 5 modes;
  - a rejoin uses a negative animation delay.

**e2e `frenzy.spec.ts`.**

- **The flow:** two players and two bots, Frenzy only. The drawer reads
  three words. A guesser solves board 2, the badge shows and board 2 gets a
  new word. No frame on the guesser's page names a Team B board. The
  results show +100, with the winner above the fold.
- **The drawer's paper does not move across a solve.**
- **Phone sizes:** at 320 × 568, 375 × 553 and 390 × 664, and in landscape
  at 667 × 375, 640 × 360 and 844 × 390:
  - the drawer's paper is at least 270 px wide, with every tool and both
    small boards visible;
  - each guesser board is at least 90 px wide in every state, and at least
    125 px wide with the compact keyboard at 320 × 568, 667 × 375 and
    640 × 360;
  - the boards stay visible with either keyboard up.

## Consequences

### Positive

- A fast, loud second mode, built from parts that already exist (Showdown's
  flat 100 per card, canvas resets, stale-canvas refusal), with no new
  storage.
- Mix and the hamster make the mode itself part of the fun, and new modes
  only add holes.
- At the 60 s default a Frenzy match costs about as many requests as a
  Normal one.

### Negative

- About 12.5 to 14 days of work, the largest change to the round model since
  the shared word.
- Guessers' boards are smaller than Normal's paper: about 117 to 183 px
  wide with the compact keyboard and 96 to 126 with the phone keyboard,
  against 161 to 374 for Normal (modelled).
- Mix adds 4 s before every round, 24 s in a 6-round match.
- Rows per match are 1.7 to 2.9 times a Normal match's.
- Older web builds show one board during a Frenzy round until reloaded.

### Stays open

- **Online play with the shared list.** A player seated on the leading team
  from the start can still watch that team's drawings of words the
  trailing team will get. The roster shows who sits where, so in a casual
  room with friends this is accepted as the cost of one fair list. Hiding
  the terms during play and keeping late joiners off the boards close the
  easy versions.
- **Scripted guessing.** A script can sweep the easy pool within the
  per-player cap, as it can sweep the full pool in Normal.
- **Rollback.** Rolling back past the new phase is unsupported while such
  rooms are live (above).

## Alternatives considered

- **Each team its own list.** No race on the same words, but one team can
  get luckier words. The owner chose the shared list.
- **Resetting a board under the same canvas id.** Fewer ids, but stale ink
  from the solved word would land on the next word.
- **A domain event per solve.** A tab that reconnects would miss it. Solves
  travel in the room view instead.
- **Showing the pick inside the results screen.** Saves time from round 2
  on, but round 1 has no results screen, and the results screen is already
  full on a phone.
- **Three in one row always, or tap to enlarge one board.** The row alone
  leaves boards about 100 × 75 in landscape. Tap to enlarge needs a tap
  while typing. The owner chose boards that rearrange to fit instead.

## Sources

- docs/product/dual-draw.md (rules, scoring, Showdown, bots), ADR 0009 (the
  shared word), ADR 0010 and docs/quality/cost-and-scaling.md (rows and
  requests per match).
- The code maps, the design, both reviews, the completeness critic and the
  layout check are in this session's scratchpad (`frenzy-*.md`,
  `layout/`).
