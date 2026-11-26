# Live room: playable v1 contract

Status: **build contract for the first end-to-end playable Dual Draw**. It
turns the product spec (`docs/product/dual-draw.md`) into concrete module
responsibilities. Where this file and the product spec differ, this file wins
for v1 and the difference is called out.

Dual Draw is the repo's own two-team, simultaneous draw-and-guess game. It is
built in the same genre as other team drawing games, with its own name,
rules, and look. The v1 goals, in priority order:

1. A complete match is playable end to end in real browsers: create a room,
   join by code or link, lobby, word draft, simultaneous drawing and
   guessing, round results, showdown, final stats, rematch.
2. **Better words.** Balanced draft cards, drawer-only definitions, curated
   packs, custom words, and layered anti-repeat memory.
3. **Better keyboard, no weird zoom.** The drawing never jumps when typing;
   no accidental zoom from focusing inputs, double-tapping, or pinching.
4. **Optional quick accounts** (username + password, no email) that keep
   word history and lifetime stats and feed the anti-repeat memory.
5. **Solo testability.** Practice bots let one person play a full match.

## Module ownership

| Module        | Owner files                                         | Notes                                                  |
| ------------- | --------------------------------------------------- | ------------------------------------------------------ |
| Word packs    | `packages/word-bank/src/packs/*.ts`                 | Curated content only.                                  |
| Word engine   | `packages/word-bank/src/play/*.ts`                  | Pool, draft selection, guess matching.                 |
| Room rules    | `packages/game-core/src/room/*.ts`                  | Deterministic reducer + projection.                    |
| Wire protocol | `packages/protocol/src/*.ts`                        | Commands, domain-event payloads, account HTTP schemas. |
| Room server   | `apps/realtime/src/room/*.ts`                       | `GameRoom` Durable Object + `/rooms` routes.           |
| Accounts      | `apps/realtime/src/accounts/*.ts`                   | `AccountActor` Durable Object + `/accounts` routes.    |
| Usage meter   | `apps/realtime/src/usage/*.ts`                      | `UsageMeter` Durable Object + `/usage` route.          |
| Web platform  | `apps/web/src/lib/**`, `apps/web/src/components/**` | Connection, identity, canvas, keyboard, accounts.      |
| Web game      | `apps/web/src/app/play/**`                          | All match screens.                                     |

Type contracts are code, not prose:

- `packages/game-core/src/room/types.ts` — `RoomState`, `RoomCommand`,
  `RoomEffect`, `RoomView` (what a browser renders).
- `packages/game-core/src/room/settings.ts` — `RoomSettings`, defaults, limits.
- `packages/game-core/src/room/records.ts` — account-facing records/stats.
- `packages/game-core/src/room/engine.ts` — reducer entry points.
- `packages/word-bank/src/play/types.ts` — playable words and selection input.
- `packages/protocol/src/commands.ts` — every client command.
- `packages/protocol/src/room-events.ts` — `domain.event` payloads.
- `packages/protocol/src/accounts.ts` — account HTTP request schemas.
- `apps/realtime/src/accounts/client.ts` — room → account calls.

Changing a contract signature requires updating every consumer in the same
change. Adding optional fields is fine.

## Local topology

```text
browser ──HTTP──▶ Next.js (apps/web, :3000)
   │
   └──HTTP + WebSocket──▶ Worker (apps/realtime, wrangler dev :8787)
                            ├─ GameRoom DO  (one per room code)
                            ├─ AccountActor DO (one per username)
                            └─ UsageMeter DO (one, named free-plan)
```

`pnpm dev` runs both. The browser derives the realtime base URL from
`NEXT_PUBLIC_REALTIME_URL`, or else `http(s)://<page hostname>:8787`, so a
phone on the same Wi-Fi can open `http://<laptop-ip>:3000` and play.
`next dev` refuses its dev resources (HMR socket, dev chunks) to origins other
than `localhost`, and the page then never hydrates, so `apps/web/next.config.ts`
sets `allowedDevOrigins` to this machine's own addresses and host names
(`src/lib/dev-origins.ts`). They are read when `next dev` starts: restart it
after joining a different network. The config also turns off the `next dev`
route indicator (`devIndicators: false`): it is pinned to a screen corner,
and on a phone every corner holds a game control (the compact keyboard's
Backspace, Back, the scores). Build and runtime errors still show in the dev
overlay.

## Room rules (game-core reducer)

All randomness uses `state.rngState`; all time uses the `nowMs` argument.
`applyRoomCommand` always runs `advanceRoom(state, nowMs)` first.
Rejections return `{ ok: false, error }` with a short human message and never
throw for player mistakes. Internal fields may be added to `RoomState`
sub-objects (for example a `left` flag on members), but the exported field
names and meanings in `types.ts` must hold.

### Membership and lobby

- `member.join`: rejects with `ROOM_FULL` at 16 members, and also once the
  room stores `MAX_STORED_MEMBERS_INCLUDING_LEFT` (64) members counting the
  ones who left during the running match ("Too many players have joined and
  left during this match. Join again when it ends."), so a join/leave loop
  cannot grow the stored state without limit. Names are trimmed,
  whitespace-collapsed, capped at 24 chars, and de-duplicated with a numeric
  suffix (`Mina 2`). The first human becomes host. A member joins the
  requested team if it has fewer than 8 members, otherwise the smaller team
  (ties → A). Joining mid-match is allowed: the newcomer is a guesser now and
  enters the drawer rotation naturally. A newcomer whose team's draft,
  drawing, or showdown card is under way (and not yet solved) is recorded in
  that turn's `lateJoinerIds` (`markLateJoiner`) and sits it out exactly like
  a former drawer: no guesses (`You joined during this turn, so guess from
the next one.`), no hint vote, not counted as a possible guesser for a
  takeover, no `missed` word event, and `sittingOut: 'joined-mid-turn'` on
  `round.mine` / `showdown.mine`. The server cannot tell a new seat from the
  turn's drawer rejoining by code or a second tab, so this applies to every
  late joiner. A showdown card's list resets with each new card.
- `member.presence` updates `connected`/`lastSeenAtMs`.
- `member.leave`: in the lobby the member is removed. Mid-match the member is
  marked disconnected and left, and their word memory is dropped (nothing
  reads it after they leave; `accountId` and match stats stay for match-end
  credit); they are removed when the room returns to the lobby or the next
  match starts. A drawer who leaves mid-turn hands the turn over (see Drawer
  rotation). Host transfers to the earliest-joined connected human, else any
  human.
- Host also transfers automatically when the host has been disconnected for
  15 s and another human is connected (checked in `advanceRoom`). A drawer
  disconnected for 10 s hands the turn to a connected teammate (see Drawer
  rotation).
- `lobby.set-team` (lobby only): anyone may move themselves; the host may
  move anyone including bots. Teams cap at 8.
- `lobby.shuffle-teams` (host, lobby): seeded shuffle of all members into
  balanced teams (size difference ≤ 1).
- `lobby.set-ready` (humans, lobby). A `member.presence` disconnect in the
  lobby clears that member's ready flag (mid-match drops leave it alone), so
  a returning player readies up again.
- `lobby.update-settings` (host, lobby): validate against
  `ROOM_SETTINGS_LIMITS`; rounds must be even; unknown pack ids are dropped;
  custom words are trimmed, whitespace-collapsed, stripped of control
  characters, 2–32 chars, case-insensitively de-duplicated, max 300. An
  optional difficulty tag (`term|easy|medium|hard`, word-bank
  `parseCustomWordEntry`) is stored canonically (`kite|hard`) and does not
  count toward the length; an entry with any other text after `|` is
  dropped. In the pool (`customPlayableWords`) a tagged word gets that
  difficulty; an untagged one scores as medium with `unrated: true`, which
  `DraftOptionView`, the drawer's `word`, showdown `word` and
  `RoundResultTeamView` carry so the UI says "Custom" (guessers' own-word
  `difficulty` stays `medium`). Custom words have `definition: null`. The id
  is `custom/<slug of the term>`, so re-tagging never makes a word new. There
  must be at least one enabled pack, unless `customWordsMode` is `only` and
  there are at least `2 × wordChoiceCount` custom words. Any accepted change
  clears every human's ready flag. A change that replaces the custom word
  list records the acting host in `state.customWordsOwnerId`; only that
  member is ever sent the list (see Projection secrecy).
- `LobbyView` also forecasts repeats: `unusedWordCount` (pool words never
  drawn in this room, which survives rematches) and `repeatsFromRound`, the
  first round of the configured match whose cards could include a drawn
  word, i.e. the first round `r` with
  `unusedWordCount − h·(r − 1) < h·(wordChoiceCount + replacementsPerDrawer)`
  (`roundWordDemand`), or null, where `h` is the number of hands dealt and
  words drawn per round: 1 with one shared word (`sharedWordOn`), otherwise 2. The lobby shows a warning instead of
  "words never come back" when it is set; it does not block Start.
  `difficultyShortfall` (Balanced mix only, `firstShortDifficulty`) is the
  earliest `{ difficulty, fromRound }` with
  `freshOfDifficulty − h·(r − 1) < h·⌊wordChoiceCount / 3⌋`, i.e. from which
  round a hand may lack that difficulty, or null; the lobby can show it as
  a note (it never blocks Start).
  `freshWordCount` counts distinct pool words that neither the room nor any
  current member has drawn or recently seen (`memory.avoid` and `.soft`);
  like `unusedWordCount` it matches by id, answer key, or inflection
  (`countFreshWords`, the draft's rule), so a custom "chair" (or "chairs")
  is not fresh for someone whose history holds `everyday/chair`.
- `lobby.add-bot` (host, lobby): ids `bot_<n>`; names cycle through
  `Maya, Leo, Nina, Sam, Zoe, Omar, Ivy,
Jack`. Bots are always connected and ready and never have accounts.
- `lobby.remove-member` (host, lobby, not self).
- `match.start` (host, lobby): each team needs 2–8 members, at least 2 of
  them connected (bots always are), and every connected human other than
  the host must be ready (the host pressing Start is their ready). Presence
  is the `connected` flag, not the reconnect grace, so the projection needs
  no clock. Offline members beyond the minimum do not block. Blockers appear
  in `LobbyView.blockers` in plain words, e.g.
  `Team 2 needs at least 2 players`,
  `Dev is offline, so Team 2 would start with 1 player`,
  `Waiting for Theo to ready up`.

### Drawer rotation

Rotation is round-robin per team in join order, with a cursor: each
round's drawer is the first member after the team's previous drawer (the
one who finished last round's turn, after any takeover) who is within the
reconnect grace (connected, or disconnected for at most 10 s)
(`nextRotationDrawer`). Members who left are skipped; a mid-match joiner
slots in at their join position; if nobody is within grace the next
remaining member draws, and if everyone left the next former member keeps
the seat. So nobody draws twice in a row while a teammate within grace is
waiting, and roster changes never shift or repeat turns (e.g. with P2 away
the whole match, A goes P1, P3, P1, P3). `drawerTurns[team]` still counts
completed turns (one per normal round) but no longer picks the drawer. The
showdown relay uses the same cursor: its first card goes to the member
after the last round's drawer, and each new card to the member after the
previous card's drawer.

**A drawer who leaves mid-turn** (an explicit `member.leave` during
`word-draft`, `drawing`, or on an active showdown card) hands the turn to the
next teammate after them in join order: the first one within reconnect grace,
else any remaining teammate. The new drawer continues the same turn, so the
team never waits out a deadline with nobody drawing: in the draft they get the
same cards, the remaining swaps, and the remaining time (a bot schedules its
pick); while drawing or on a showdown card they get the same word and canvas
for the remaining time (bots re-plan around them; a showdown takeover counts
as a card drawn). The opponent's turn and every deadline are untouched. A team
that already solved, or has nobody left, is unchanged. Results then name the
new drawer, who gets `drew`/`offered`; swap reports stay with whoever swapped.
The rotation continues after whoever finished the turn.
`lobby.remove-member` is lobby-only, so it cannot interrupt a turn.

**A drawer who stays disconnected** past the reconnect grace hands the turn
over the same way. `advanceRoom` has due work (`nextDrawerTakeover`, part of
`getNextWakeAtMs`) at `drawer.lastSeenAtMs + 10 s` for every live turn (a
draft, a drawing, or an active showdown card, of a team that has not solved
it) whose human drawer is disconnected while a teammate is connected and a
third teammate (not an earlier drawer of the turn) could still guess. When it
runs,
the first connected teammate after the drawer in join order (a bot counts)
continues the same cards and swaps, or the same word and canvas, for the
remaining time; a showdown takeover counts as a card drawn, as for a leave.
A drawer back within the grace keeps the turn; one back later is recorded in
`formerDrawerIds` and sits the turn out (no guesses or hint votes on a word
they saw; their views carry `sittingOut: 'former-drawer'` on
`round.mine` / `showdown.mine` so the guess box can say why), guessing again
from the next turn; the rotation continues after
the teammate who took over. In a pair (or one human with one bot) nobody
would be left to guess, so the turn waits for the drawer. With nobody
connected the turn stays put, and the first teammate to connect (or join)
takes it at once. A drawer who left with nobody to hand to is treated the
same way, without the grace. The clock never pauses for any of this, so the
web reads `members[].connected` (`turnPresenceNotice` in
`apps/web/src/app/play/_lib/presence.ts`): guessers whose drawer is
disconnected see "Cleo lost connection" in the clue banner and the guess
box's status line, and a drawer whose teammates are all disconnected sees
"Nobody on your team is online to guess right now." above the team feed.

### Word draft (the headline improvement)

At round start, for team A then team B:

1. **Pool**: `buildWordPool(settings)` (enabled packs ± custom words).
   Words are one word when they share an answer key or are the same word
   by inflection (`isSameWord`/`sameWordKeys` in word-bank: simple and
   irregular plurals and singulars, on X of an "X of Y" phrase, exactly the
   noun forms `matchGuess` accepts as correct): `dolphin`/`dolphins`,
   `cat`/`cats`, `mouse`/`mice`. The pool keeps the first of each (curated
   before custom, so a custom `dolphins` gives way to the curated
   `dolphin`), and the same rule applies to room memory, personal memory
   (`poolWordFor`, `termForWordId`), stage exclusions, `drawnBefore`, and
   the lobby counts. Verb forms are not one word (`wave`/`waving` stay two
   cards).
2. **Slots**: `difficultySlots(settings.difficultyMix, wordChoiceCount, rng)`.
   `balanced` means three cards are always one easy, one medium, one hard,
   each labelled with its score multiplier (×1/×1.25/×1.5) so the choice is meaningful.
3. **Exclusions, filled in stages** (`selectDraftWords`). Never offered:
   the drawer's own live cards and words replaced earlier this round. The
   slots are filled from the strictest stage that still has words, and a
   later stage only fills the slots the earlier ones could not:
   1. words never drawn in this room (across rematches, by id, answer
      key, or inflection), not in the drawer's `memory.avoid` (drew before, reported "seen
      it"), and not on the other team's cards this round;
   2. never-drawn words from the drawer's `memory.avoid`;
   3. words drawn in this room, least recently drawn first: only the oldest
      few are let back in, a step at a time (avoid memory still excluded);
   4. any word but the other team's cards;
   5. (tiny pools only, fresh deals only) the other team's cards too.

   Within stages 1–3 a word first fills a slot of its own difficulty
   (`selectDraftSlots` with `strictDifficulty`), and only then a slot of
   another difficulty; in stage 3 that means a drawn word of the slot's
   difficulty comes back before an older one of another difficulty.
   **Sharing a short supply**: when the room's never-drawn words
   (`unusedWordCount`) cannot fill both hands (`< 2 · wordChoiceCount`), team
   A, dealt first, may take at most its share of them (`freshShareFor`:
   half, the odd one to A in odd rounds and to B in even rounds; stages 1–2
   stop there, filling first the slots whose difficulty has the most
   never-drawn words, `maxPicks`), and stage 3 then keeps the rest
   (`neverDrawnIds`) out of A's hand while drawn words can fill it. So B is
   never left with only drawn cards while A holds every fresh one.
   So a drawn word only comes back once no never-drawn word is left for the
   slot (or for this hand's share). With at least `roundWordDemand` never-drawn words at each draft no
   card is ever a drawn word (an invariant checks no chosen word repeats in
   a match while the pool has that room). The drawer's view marks such a
   card `drawnBefore`.

4. **Penalties** (lower odds, multiplied, floored at 0.01):
   - offered in this room within the last 6 drafts: ×0.05; offered earlier:
     ×0.35;
   - in the drawer's `memory.soft`: ×0.2;
   - in any teammate's `memory.avoid` or `memory.soft`: ×0.3 each.
5. **Pack variety**: packs of the last two chosen words ×0.6; cards in one
   draft prefer different packs.
6. **Word families**: options must not share a stem (`wordStems`) with each
   other, with the other team's cards, or with the last two drawn words
   (falls back gracefully on tiny pools). `-ing` words also stem to their
   base verb (`running` ~ `home run`, `waving` ~ `wave`); `-ing` nouns
   (`wedding`, `ceiling`) and words that merely end in the letters (`king`,
   `spring`) do not.

Every offered card updates `wordMemory.offeredAt`, and `draftCounter`
increments per team draft. `canvas.reset` is emitted for both team canvases
(`m<match>-r<round>-<team>`). Deadline: `wordDraftSeconds`.

- `draft.select`: the team's drawer only, before the deadline, a current card.
  When both teams have chosen, drawing starts immediately.
- `draft.replace`: drawer only, while unchosen, within
  `replacementsPerDrawer`. The replacement keeps the replaced card's
  difficulty and excludes all current cards (both teams') and previously
  replaced words. It never falls back to stage 5: on a custom-only list so
  short that only the other team's cards remain, the swap is refused with
  "There are no other words left to swap in." (an opponent card could be
  their locked answer).
  `seen-before` adds the word to the drawer's in-room `memory.avoid`;
  `unknown-definition` adds it to `memory.soft`. The UI shows the definition
  first, so "don't know it" is a last resort rather than the only help.
- At the draft deadline each unchosen team gets a random remaining card
  (`chosenBy: 'auto'`), preferring cards never drawn in this room. The
  drawer's `round.mine.word.autoPicked` is then true (it exists only on the
  drawer's `word`), and the web shows a one-time toast on the switch to
  drawing plus a note in the word banner.

### Drawing and guessing

- Drawing starts for both teams together: deadline `drawingSeconds`. Chosen
  ids are appended to `wordMemory.usedWordIds`, packs to `recentPackIds`.
- `drawing.ops`: only a team's current drawer during `drawing` (or their
  showdown card). The reducer counts `stroke.end` ops into `strokeCount`,
  stamps `firstStrokeAtMs`, and emits `canvas.ops` unchanged. Ops from anyone
  else are rejected. Canvas content itself lives in the realtime layer.
  A command whose only effect is on the ink counters (`strokeCount`,
  `inkLength`, `inkTail`, `firstStrokeAtMs`; `changedOnlyIn` in
  `ink-changes.ts`) keeps `seq`, `lastActivityAtMs` and `changedAtMs`; due
  work run in the same call still bumps `seq` (ADR 0010).
  `drawing.batch` names the canvas it was drawn on (`canvasId`, optional on
  the wire for older clients; the web always sends it). A batch whose
  `canvasId` is not the sender's drawable canvas right now (the round ended,
  or the showdown card moved on, while it was in flight) is refused with
  `STALE_CLIENT`, `retryable: false`, and the web drops it silently, so old
  ink never lands on the next canvas. An untagged batch goes to the sender's
  current canvas, as before.
- `guess.submit`: a member of a team that has not solved, who is not that
  team's drawer. Text is trimmed and must be 1–60 chars. Rate limit: one
  guess per 400 ms per member, at most 50 per member per round. The web
  client never makes a quick typist hit that limit: it queues guesses and
  sends them one at a time, in order, 450 ms after the previous one was
  answered, and resends a guess rejected only as too fast
  (`apps/web/src/lib/realtime/guess-pacer.ts`).
  `matchGuess(text, { term, aliases, otherWords: roomPool })` decides the
  verdict. Besides formatting, plurals, and aliases it accepts `-ing` ↔ base
  verb forms of the last word (`juggle`/`juggling`, `run`/`running`,
  `dance`/`dancing`, `lie`/`lying`, `tightrope walk`/`tightrope walking`)
  and of a leading verb followed by an article, possessive,
  preposition, or (for an `-ing` verb) a plural object (`fly a kite`,
  `brush teeth`, `breaking the ice`). A verb form is never accepted when it
  is another word in the pool (`wave` while `waving` is playable), a known
  `-ing` noun (`wed` is not `wedding`), or a stub (`king`, `spring` keep their
  letters; stems need 3+ letters with a vowel); a verb form refused only
  because it names another word earns `close` (`sneeze` for `sneezing`,
  `cook` for `cooking`). In an "X of Y" phrase the plural goes on X
  (`pots of gold` is correct, `pot of golds` only close). Otherwise `close`
  compares only against the answer and its plurals; `partial` also
  recognises a verb form of one answer word. Every guess emits private `guess.feedback`. The team
  feed keeps the last 60 guesses; near-miss verdicts in it are private too
  (see projection secrecy).
- A correct guess locks that team's points:
  `speed = round(1000·2^(−3·elapsed/drawingSeconds))`, then
  `speed + round(speed·({1,1.25,1.5} − 1)) − hintCost?`, never
  below 0. The other team keeps playing against the same deadline. Both
  solved ends the round early.
- Length hint (`hidden-vote`): from `hintUnlockSeconds` after drawing starts,
  human guessers on a team vote; more than half of that team's human
  guessers approving reveals the pattern to that team only and costs
  `hintCost` if they later solve. `shown` reveals from the start for free;
  `hidden` never reveals. The electorate (non-drawers, not earlier drawers
  of the turn, within reconnect grace) is evaluated at the time of each
  check, so it can shrink with nobody voting; see "Vote resolution" below.
- `categoryHint` shows guessers the pack name of their own word, so every
  curated word sits in the pack a guesser would look in (body words are in
  Body & Health, not Space & Science). A word that moves packs gets a new id;
  `canonicalWordId` maps its old id (`LEGACY_WORD_IDS`), and member memories
  are canonicalized on join and account link (`capMemory`).
- Own-word clues (`MyTeamRoundView.difficulty`, `category`, and the length
  pattern) are withheld from guessers while `opponentDraftVisibility` is
  `options-and-actions` (`ownWordCluesAllowed`): the word-length mode then
  acts as `hidden` (no blanks, `hint.vote` is refused) and `category` and
  `difficulty` are null for everyone but the drawer. Default visibility is
  `actions-only` (ADR 0008).

### Round results, surrender, showdown, final

- Round end: winner = more round points (tie/none → null); shutdown bounty
  via `calculateShutdownBounty`; streak via `updateWinStreak`; both drawer
  turns advance; per-member stats update; account word events are emitted
  for account members of each team (`drew`, `guessed`, `missed`, `offered`,
  `seen-report`, `unknown-report`). Every member's in-room `memory.soft`
  gains both words; each drawer's `memory.avoid` gains their own word.
- Results last `roundResultsSeconds`; the host may `round.continue` early,
  except while a surrender (forfeit) vote is under way during the results
  (`surrenderVoteOpen`: someone on the team voted yes, some voter in its
  electorate has not voted, and yes votes plus undecided voters still reach
  the threshold). The projection then sets `results.canContinue` false and
  `results.continueHeldBy` to that team, and the command is refused with
  `NOT_ALLOWED`.
- `surrender.vote` (the Forfeit button) in any running-match phase
  (`SURRENDER_PHASES`: word draft, drawing, results, Showdown), by either
  team, with no round minimum or deficit (`SURRENDER_RULES`, checked by
  `getSurrenderEligibility`). Two thirds (rounded up) of the team's human
  members within reconnect grace must approve; bots never vote. Only members
  who started the match are voters (`startedTheMatch`: listed in
  `match.startingMemberIds`, or, for a match stored before that list
  existed, joined before `match.startedAtMs`); a later joiner's
  `surrender.vote` is refused with `NOT_ALLOWED`, and they are left out of
  `surrenderElectorate`, so their `SurrenderView` has `canVote` false and
  they never raise `votesNeeded`. Success ends
  the match for the opponent; a round it stops is not scored or added to
  `match.history`. Each team's vote lives in `match.surrenderVotes[team]`
  (`match.surrender` is only read, for a room stored before both teams
  could vote), keyed by the round number, so a vote covers its round's
  draft, drawing and results, and the Showdown continues the last round's
  vote; `startRound` clears them. Votes never move the draft, drawing or
  Showdown deadline. The first yes vote cast during results sets that
  team's `windowEndsAtMs` to 15 s later (`SURRENDER_VOTE_WINDOW_MS`), once,
  and the results deadline becomes the latest of the normal deadline and
  both teams' windows (`resultsDeadlineWithVotes`, also checked by the
  invariants). The projection sends each member their team's
  `SurrenderView` in every forfeit phase, with `yesVoterIds` and `open`
  (`surrenderVoteInProgress`) for the teammates' prompt.
- Vote resolution (`votes.ts`): a vote is checked when it is cast, and
  `advanceRoom` also has due work (`nextVoteResolution`, part of
  `getNextWakeAtMs`) at the earliest moment the yes votes already cast meet
  the threshold of the electorate as it is then. The electorate shrinks
  without a vote when a teammate leaves or a drawer turn is handed over
  (settled at that command or takeover) or when a disconnected teammate's
  grace runs out (`lastSeenAtMs + 10 s + 1 ms`, so a late alarm still
  applies it at that time). A passing hint vote reveals the pattern
  (`revealedAtMs` = that moment); a passing surrender ends the match.
  Resolution never looks earlier than `RoomState.changedAtMs`, the time of
  the latest change by a command or due work.
- Showdown (if enabled and both teams have at least one card): each team
  redraws its own previously chosen words, shuffled, relay style. A correct
  guess clears the card (+100), advances to the next card and the next relay
  drawer, and resets that team's canvas (`m<match>-sd-<team>-<index>`). The
  first team to clear everything gets +200. Ends when both finish or at the
  deadline. No difficulty, hint, or shutdown modifiers.
- Final (`stats` phase, untimed): winner by total score; `largestLead` is
  the biggest margin each team held after any round end or showdown score
  change (`extendLargestLead`); `account.match`
  effects for account members. Host chooses `match.rematch`:
  `same-settings` starts a fresh match immediately (falls back to the lobby
  with blockers if teams are invalid); `change-settings` returns to the lobby
  and clears ready flags. Room word memory survives rematches.
- Results and final views carry each revealed word's `wordId` (with the
  term), so guests' browsers can remember the words they saw.
- `final.members` lists every seat with stats in join order, each with
  `left` (left mid-match). Left seats with no activity
  (`hasMatchActivity`: nothing drawn, guessed, or scored) are omitted, so a
  quick leave-and-rejoin under the same name leaves one tagged row, not an
  empty duplicate.
- **Only play someone was there for is credited.** At round end the
  reducer records `round.absentIds` (internal): humans disconnected since
  before the drawing started. An absent drawer (a deadline pick nobody
  saw) gets no `drew`/`offered` and no drawer stats; an absent guesser gets
  no `missed`. Earlier drawers of a turn someone took over
  (`teamRound.formerDrawerIds`, internal) get `offered` for every card and
  no guesser event; they cannot `guess.submit` or `hint.vote` on that word
  (they saw it) and guess again from the next turn (showdown: the next
  card). A showdown card whose relay drawer was away for all of it is not
  `drew` (`ShowdownCardResult.drawerAbsent`). `account.match` goes only to
  members who took part: present for a finished round, a guess, or a
  showdown card. It is sent once per account: a player who left and
  rejoined on the same account has one seat per visit, so their seats'
  stats are added up (`addMemberMatchStats`) and the latest seat gives the
  team and result (the account keeps one summary per room match, so a
  second summary would be dropped).
- **Abandoned matches.** When no human is connected for 60 s
  (`ABANDON_MATCH_WITHOUT_HUMANS_AFTER_MS`; at once if every human left) during a running match,
  due work abandons it: `match.abandoned` (internal) is set, `endedAtMs` is
  stamped with `endedReason: null`, bots stop, and the room returns to the
  lobby (left members pruned, ready flags cleared). No `account.match` is
  emitted; rounds that finished earlier were already reported. So bots never
  play out (and record a 0-point loss for) a practice match whose player
  closed the tab.
- **Late account link.** `member.link-account` with an account during a match
  or on its final (`stats`) screen credits that match to the account once:
  one `account.words` with the member's events for every finished round they
  were in the room for and every finished showdown card (re-derived from
  state with the original `atMs`), plus `account.match` if the match is over.
  Later rounds reach the account as usual. `match.creditedMemberIds`
  (internal) holds members already credited: account members at match start
  or join, and guests once they link. Linking again, unlinking and relinking,
  or linking a different account never credits the match twice; in the lobby
  nothing is credited. Unlinking (`accountId: null`, what a sign-out sends)
  stops the seat's later rounds and the match summary reaching the account.
- **Where the summary went.** `match.summaryAccountIds` (internal, memberId
  → account) records every seat whose `account.match` was sent: at match end
  (each seat that took part, to the account it had then), or on the final
  screen when a seat links and no account has its summary yet (a guest who
  played, or a seat that signed out before the end and back in, which gets
  the summary but not its words twice). A seat's summary is sent at most
  once; a seat that did not take part (`tookPart`: there for a finished
  round, guessed, or drew or solved a Showdown card) has none. Matches
  stored before the field keep the old rule (credited = settled).
- **`me.matchCredit`** (final screen only, null in every other phase) is
  `{ played, savedTo }`: whether the seat took part, and the account that
  has its summary (`summaryAccountIds`), which may differ from
  `me.accountId` after a sign-out or an account switch. A player back on a
  new seat after the match counts as having played it when their account
  got the summary through an earlier seat. The final screen and
  the link toast read it, so neither says "saved" for a seat the server
  credited nothing to (a late joiner) or for an account that does not have
  the match (a switch after it was saved elsewhere).

### Practice bots

Bots exist so one person can test the full game. Their behavior is scheduled
by the reducer through `state.bots.schedule` and executed in `advanceRoom`;
`getNextWakeAtMs` includes the next bot action.

- Bot drawer: picks a card 2–5 s into the draft (a never-drawn one when the
  hand has one); then draws a **letter puzzle** (`renderLetterPuzzle`), never
  the word written out: one equal-width blank per letter or digit (spaces are
  gaps; hyphens and apostrophes are drawn), one stroke every 0.25–0.45 s
  (`draw.outline` items), then reveals letters one at a time above their
  blanks (`draw.letter`) in a seeded random order: at most 60 % of them and
  never all, spread from 15 % to 75 % of the time budget (±1.5 s). Equal
  blanks keep narrow and wide letters indistinguishable.
  The blanks are only drawn while the team can see its pattern
  (`botPatternVisible`: a normal round's drawing with
  `effectiveWordLengthMode` `shown`, or `hint.revealed`). Otherwise no
  `draw.outline` is scheduled, and each `draw.letter` (carrying its reveal
  `step`) draws the letter as a loose tile in tray cell `step`
  (`renderLooseLetter`, `LETTER_TRAY_BOUNDS`, 10 fixed cells, so at most 10
  loose reveals): the position depends only on the step, never on the word.
  When a hint vote passes (`handleHintVote` or due `revealHint`),
  `planBotOutlineOnReveal` schedules the blanks from that moment, and
  `draw.letter` items due after it fill blanks. With `hidden-vote` the blanks
  use the `below-tray` layout (under the tray); with `shown`, the full text
  area. The decision is made when each item runs, from room state, so it
  stays deterministic. Showdown cards never show a length, so bots draw loose
  tiles there.
- Bot guessers follow **one timing model whoever draws** (`BOT_SOLVE_TIMING_BY_DIFFICULTY`), so
  both teams of a practice match play by the same clock: 1–3 clearly wrong
  guesses (other pool words), then the answer at a uniform share of the time
  budget by difficulty (easy 20–60 %, medium 30–70 %, hard 40–85 %), or, with
  8 % / 12 % / 20 % odds, never (one more wrong guess instead). Showdown cards
  (30 s budget per card) never miss, since there is no per-card deadline.
- A human drawer's canvas must look like a real attempt when the answer is
  due: at least 2 strokes and 1.2 canvas-widths of ink (easy), 4 and 2.5
  (medium), 6 and 4 (hard); otherwise the bot keeps looking and retries every
  4 s until the deadline. Ink is measured by the reducer from human
  `stroke.begin`/`stroke.append` points (`inkLength`, internal).
- Retired `draw.next-stroke` items in a stored schedule are ignored.
- Bots never vote and never record account data.

### Projection secrecy (must be tested with properties)

- A team's draft cards, chosen term, and definition reach only that team's
  drawer. Opponents see cards/actions only during the draft and only as
  `opponentDraftVisibility` allows; a member who joined after the draft's
  cards were dealt never sees that draft's cards. The owning team's guessers
  never see their own term before round results, and no two seats on
  opposite teams together can narrow it to a single card (clues are withheld
  while cards are shown).
- `settings.customWords` reaches only the member who supplied the list
  (`state.customWordsOwnerId`, set to the host whose `lobby.update-settings`
  last changed the list), in every phase, the lobby included; everyone else,
  including a host who did not supply it, gets `[]` and
  `settings.customWordCount`. A host transfer (`runHostTransfer`, or the
  host leaving) never moves the list. A room stored before
  `customWordsOwnerId` existed has no owner, so nobody receives its list
  until a host replaces it. Drawn custom words are revealed in results like
  any word; the rest of the list never is.
- `close`/`partial` verdicts in the team feed reach only the guesser and the
  team's drawer; other teammates see those guesses as `wrong`.
- Guess texts reach only the guesser's own team; correct guesses are shown
  as `text: null`.
- `pattern`/`letterCount` reach guessers only when shown or revealed.
- Results and final views reveal everything about finished rounds.
- Word ids follow the same rule: a viewer's view contains no pool word id
  except the drawer's own cards during their live turn and the chosen words
  of finished rounds in results and final.

### Canvas access

| Phase                | Full strokes                                          | Preview only              |
| -------------------- | ----------------------------------------------------- | ------------------------- |
| word-draft / drawing | own team canvas; opponent canvas once own team solved | opponent canvas otherwise |
| round-results        | both canvases of the round                            | —                         |
| showdown             | own active card; opponent card once own team finished | opponent card otherwise   |
| stats                | every normal-round canvas of the match                | —                         |
| lobby                | —                                                     | —                         |

Non-members get previews during play and full access in results/stats.

## Room server (`GameRoom`)

- Storage uses `ctx.storage.sql` (small key/value table for the state JSON,
  plus `sessions`, `canvases`, `canvas_retired_strokes` and `commands`
  tables) to avoid KV value-size limits. State is loaded in the constructor
  inside `blockConcurrencyWhile`; memory is only a cache. The state is
  stored in six parts (`state.core`, `members`, `match`, `history`,
  `wordMemory`, `bots`), and a commit rewrites only the parts that changed
  (the core compared field by field, the rest by reference). A `canvases`
  row holds the finished document. A `canvas_retired_strokes` row
  (`WITHOUT ROWID`, only for a canvas that has any) holds the canvas's team
  and its retired stroke ids as a JSON list: ids known to the canvas but
  neither finished nor in progress. The team lets a canvas whose only change
  was an erase of a stroke still open on the room load without a `canvases`
  row. Apart, neither row nears the
  SQLite row cap: the largest legal document is 2,122,033 characters and
  4,000 retired 128-character ids 524,001, while local workerd refuses a
  row over about 2.2 million (one row holding both could pass it). A room
  stored by older code gets the table on load
  (`upgradeSchemaOfRoomStoredByOlderCode`, `CREATE TABLE IF NOT EXISTS`).
  Loading forgets every team's `inkTail` (`forgetUnfinishedStrokes`), since
  the canvas never stores unfinished strokes. All room SQL runs through
  `meterSql`, which counts rows for the usage meter (below).
- `POST /rooms` creates a room with a random 5-character code from
  `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (retrying on collision via the DO's
  `create` RPC). `GET /rooms/:code` returns `{ exists, phase, memberCount }`.
  Connecting to a room that was never created upgrades (a refused upgrade
  would look like a network failure that clients retry), sends
  `ROOM_NOT_FOUND`, and closes with code 4404, which clients treat as final.
  That socket is accepted through the hibernation API without an attachment
  (never a member, nothing stored); a request-bound `accept()` closed during
  the fetch raised an uncaught "Network connection lost".
- Per-address HTTP limits (`apps/realtime/src/client-limits.ts`, token
  buckets keyed by `CF-Connecting-IP`; IPv6 by /64, plus a second bucket per
  /48 site worth 16 subscribers, so rotating through one site's /64s does
  not multiply the limit): `POST /rooms` 30 back to back then one per 2 s; room lookups (`GET /rooms/:code` and socket
  upgrades together, against code probing) 120 then 2/s; `GET /usage` 30
  then one per 2 s. Over the limit:
  `429 {error, code: 'RATE_LIMITED', retryAfterMs}` with `Retry-After`
  (exposed to browsers via `Access-Control-Expose-Headers`); a refused
  upgrade is retried by the client's backoff. Requests without an address
  (unit tests calling the Worker directly) or from loopback (a browser on the
  machine running `wrangler dev`, the e2e suite) are never limited. Buckets
  live in each isolate's memory (best effort, no config); a public deployment
  should add a Cloudflare rate-limiting rule for global limits. Each limiter
  tracks 10,000 keys. A full limiter forgets a key only when that key's
  bucket has refilled, and otherwise puts new keys in one shared bucket, so
  flooding it with addresses never hands anyone a fresh allowance.
- Handshake: the first command on a socket must be `room.join` or
  `room.resume`. Join generates a member id and a 32-byte resume token, stores
  only `SHA-256(token)`, sends `session.issued` privately, then a snapshot and
  canvases. Resume looks up the hash; unknown or removed seats get
  `UNAUTHORIZED` so the browser can show the join screen. Only one live socket
  per member: a newer socket closes the older one with code 4001 (the client
  must not auto-reconnect after 4001). A member has one resume token at a
  time: issuing a new one deletes the old (`replaceMemberSession`). A
  `room.join` that repeats a logged command id takes that seat only when its
  signature matches, and a join's signature covers the joining `sessionId`
  as well as the command; anything else is refused before any account
  lookup. Web clients make session and command ids from
  `crypto.getRandomValues` only (`randomId`, 132 bits).
- Handshake deadline: a socket that is not bound to a member (never joined,
  or its member left) is closed with code 4008 `HANDSHAKE_TIMEOUT_MS` (30 s)
  after it connected or was unbound. The attachment stores
  `unboundSinceMs`, and the alarm wakes at the earliest deadline. Clients
  treat 4008 like any drop and reconnect with backoff, so a tab on the join
  form just reopens its socket and joining stays instant. The deadline is
  armed at its exact time even when already due: moving a due alarm (e.g.
  from the constructor when the alarm wakes the room) makes the runtime
  cancel its handler.
- Command budgets (`CommandLimiter`, `COMMAND_RATE_LIMITS`), checked right
  after decoding and before validation: a bound socket spends its member's
  budget (so reconnecting never refills it), an unbound socket its own.
  Control lane (everything but drawing): 20 back to back, then 5/s. Drawing
  lane (`drawing.batch`): 240, then 30/s (the web client flushes at most
  20/s, every `DRAWING_FLUSH_INTERVAL_MS` = 50 ms, and resends its whole
  backlog after a reconnect). Over budget the command gets
  `protocol.error` `RATE_LIMITED`, `retryable: true`,
  `details: {retryAfterMs}` (`rateLimitDetailsSchema`); it is not applied or
  logged, so resending it unchanged after the delay is safe. Only an exact
  resend (same member, same signature) of a logged command is answered
  without spending budget. Any other reuse of a logged command id is
  charged, then refused with `BAD_COMMAND`.
  Budgets are memory only (a woken room starts full).
- Every command is de-duplicated by `commandId`, drawing batches included.
  A stroke batch (only `stroke.begin`, `stroke.append` and `stroke.end`;
  `needsStoredDedupe` is false) is remembered in memory only. Every other
  command, including any batch with an erase, clear, undo or redo (these are
  not idempotent), is stored in `commands`. Both tiers keep each member's
  newest 1,040 records (`COMMAND_LOG_RECORDS_PER_MEMBER`, four full bursts),
  so one member's flood cannot push another member's records out, and a
  member's records go when they leave. A resend in the same object lifetime
  gets `duplicate` from either tier. After a restart (a deploy, an eviction,
  or hibernation, which discards memory) a resent stroke batch is applied
  again. That is safe: the reloaded canvas refuses the begin of every
  finished or retired stroke, and appends and ends touch only strokes in
  progress, so a settled stroke never changes; at most a stroke that was
  unfinished at the restart is rebuilt. game-core's ink tally knows no
  stroke ids, so a resent whole stroke counts again in `strokeCount` and
  `inkLength`; only the practice bots' ink gate reads them (ADR 0010).
- A command that awaited anything (its signature hash, an account check) is
  applied only if its socket is still bound to the same member afterwards
  (`isStillBoundTo`), and the command log is read again before the write.
- After each accepted change: persist state, run effects, ack the sender,
  then send each bound socket its own `projectRoomView` — skipped when
  identical to the last view sent to that socket. One transaction writes the
  changed state parts, dirty canvases, the command (stored commands only)
  and session changes. The state is compared with the state as last saved,
  not the previous one, and is not written when only live ink moved
  (`inkLength`, `inkTail`, `firstStrokeAtMs`: `LIVE_INK_FIELDS`). Such a
  commit never moves `seq`, so an ack's `roomSeq` is always a stored `seq`.
  Measured rows written: a batch that only begins or extends a stroke 0,
  one that finishes a stroke on a stored canvas 2, an erase, a clear, or an
  undo or redo that takes an id out of the document 5 (log 3, canvas 1,
  retired ids 1), an undo or redo that only puts ids back (undo of an erase
  or clear, redo of an end) 4 (log 3, canvas 1), an erase of a stroke still
  open on the room (a cancelled drag) 4 (log 3, retired ids 1), a guess 5.
  The room's own cancels (below) are outgoing messages, and a cancelled op
  adds no rows to its batch: a batch that only touches the lost stroke
  writes 0 (3, its log entry, for an erase), and the rest of a batch writes
  what it would anyway (2 when it also finishes a stroke on a stored
  canvas).
- Canvas effects apply ops with the drawing-model reducer, cap each canvas at
  400 strokes / 20,000 points and 4,000 stroke ids over its life
  (`MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS`; `__proto__` is never a stroke
  id), persist the document (without undo history) when an op changes it,
  persist its retired stroke ids when an op takes an id out of the
  document, drops an unfinished stroke (an erase of an open stroke, or a
  clear of unfinished strokes), or the point cap abandons a stroke, and fan out ops to sockets
  with full access except the sender's own socket. A stroke end writes only
  the document, and an empty retired list is deleted, not stored. An undo
  or redo that only puts ids back leaves the stored list as it was, so it
  may still hold ids now in the document; loading takes the document and
  the list together as the known ids, so the reloaded canvas knows and
  refuses the same ids (ADR 0010). The check runs per op, so `[end x, undo]`
  in one batch still writes. Both rows are written before fan-out, so
  everything a teammate receives is already stored, except unfinished ink.
  Previews are computed with `computeCanvasPreview` and throttled to at most
  one per canvas per 800 ms. When access widens (a team solves, results
  reveal) the newly allowed canvases are sent as snapshots.
- A stroke a cap refuses (a begin past the stroke, point or id cap, or an
  append past the point cap) gets its author a `stroke.delete` correction
  and a fresh `canvas.snapshot` (`overLimit`). The resync goes through
  `resyncAuthorByCanvasId`: the outbox forgets that it sent the author that
  canvas, so the snapshot loop sends it again with the in-progress
  catch-up. Every author resync is preceded by a `canvas.history.reset`
  event (`{canvasId}`), which tells the tab that its undo history for that
  canvas may no longer match the room's, so the snapshot that follows
  rebuilds it even when the document is unchanged (Canvas store, below).
  The room cannot tell whether the tab already finished, erased or undid
  the refused stroke, so at every author resync it also empties that
  canvas's undo history (`forgetHistory`): at the refused op, so an undo
  later in the same batch is refused rather than applied to an older step,
  and again at the end of the batch, so steps the batch added after the
  refusal are gone too. The snapshot is taken after the batch, so the tab's
  rebuilt history (its in-flight and queued ops replayed on the snapshot)
  is what the room builds from the same ops, and an undo or redo still in
  flight is refused and resynced in turn. The exception is an in-flight
  end or erase of a stroke the room still holds open (Known issues). After
  a cap refusal,
  Undo and Redo therefore turn off until the next change; at the stroke cap
  only an erase or a clear makes one, so the drawer cannot undo back below
  the cap.
  The author's socket gets the ack, then its view if it changed, then the
  reset, the snapshot and catch-up, then corrections, then cancels (below).
  Watchers never get a reset. Bots are never resynced. Web builds older than
  the event skip it, since they ignore domain events they do not know, and
  keep their old behaviour.
- An undo or redo the canvas refuses is still acked `applied`, and the room
  resyncs its author the same way (`authorNeedsSnapshot`). Watchers get
  nothing, because nothing changed. The canvas refuses one when it has no
  history since the room's last restart or its last author resync (above),
  or while a stroke is open on the room. The room can undo only changes
  made since its last restart (a deploy, an eviction, hibernation after
  about 10 s of quiet, or a reload after an internal error) or its last
  author resync, while the web keeps up to 100 steps. So after a
  restart, Undo of older work removes the stroke on the drawer's screen at
  once, the snapshot puts it back about one round trip later, and Undo and
  Redo turn off until the next change. Undo and redo of changes made after
  the restart work as usual. A refused undo or redo also makes the room
  forget the rest of that canvas's history (`forgetHistory`), because the
  drawer's tab has just moved one step the room did not. Without that, a
  redo the drawer sends before the snapshot arrives would redo a step on
  the room that the drawer never undid; now it is refused and resynced the
  same way. The batch writes only its log entry (3 rows); history is never
  stored. A resent undo or redo gets `duplicate` from the stored log and no
  second snapshot. A refused erase or clear gets no snapshot, because the
  documents already match. When a refused undo and a redo are both in
  flight, the redo's replay onto the snapshot changes nothing, so the
  snapshot can equal the drawer's screen; the reset still drops the stale
  history, so Undo and Redo turn off as above.
- An append, end or erase that names a stroke id the canvas never knew
  changes nothing. An append or end writes nothing; an erase writes only
  its log entry (3 rows), like any erase batch. That happens when its stroke
  was open at a restart: only finished ink is stored, so it is gone. The
  batch is still acked `applied`, and the room cancels the stroke: it sends
  `canvas.ops` with `stroke.delete` of that id to every socket with full
  access to the canvas, the author included, after the snapshots and
  corrections. It sends one per id per batch, and again for every later
  batch that names the id, so a drag cut by a restart repeats it until the
  lift. The author needs the cancel too: a drag that the turn cuts off never
  sends an end, and without the cancel its tab would carry the unfinished
  stroke into every later snapshot. A cancel that reaches the author after
  it finished the stroke on its tab becomes an undo step there that the
  room never took, and an erase or clear the drawer makes before the
  correction arrives does the same. So a cancelled end resets and resyncs
  the author, and the room empties its own history for the canvas as at
  every author resync: the tab rebuilds the canvas and its undo history
  from the snapshot and the batches still in flight, which the room
  applies on top of the same document. The drawer's next Undo then removes
  the same step on both sides, with the same exception for an in-flight
  end or erase of a stroke the room still holds open. "Never knew" means
  not
  in the document, not in progress and not retired (`knowsStroke`), so
  stale resends of finished, erased or cancelled ids stay quiet. The rest of
  a stroke whose begin a cap refused stays quiet too: each canvas remembers
  its last 32 refused begins in memory (`MAX_DRAWING_OPERATIONS_PER_BATCH`,
  as many as one batch holds) and forgets them at a reset, a reload or a
  restart. Bots get the same cancels and no resync. Watchers drop the
  frozen stroke at their next snapshot (after a hibernation the first
  commit sends everyone one; after a close their resume does), or at the
  first cancel on older web builds. The drawer keeps seeing the live stroke
  under the finger; it vanishes at the lift, or about one round trip after
  it when the cancel arrives late, and the drawer redraws it. Unfinished ink lost at a restart is not
  recovered. A cancelled op adds no rows to its batch. Cancels and
  resyncs are outgoing socket messages, which the Durable Objects pricing
  page does not bill (read 2026-11-26).
- `canvas.sync` (no fields) resends one socket every canvas its member may
  see right now, under the same `getCanvasAccess` rules: a snapshot (plus
  in-progress strokes as `canvas.ops`) for each canvas with full access, a
  preview for each preview-only canvas, nothing else. It changes no room
  state, is logged and de-duplicated like any command (a resend after a
  reconnect only gets its ack, since the new bind already sent fresh
  canvases), and its canvases go out before its ack. The web client sends
  it when it drops local ink unsent (a batch refused as `TOO_LARGE`) instead
  of reconnecting, unless the room is already closing the socket (below),
  and falls back to a fresh bind if the room refuses it (an older room
  answers `BAD_COMMAND`) or does not answer within 8 s.
- Client messages are UTF-8 JSON of at most 64 KiB
  (`MAX_COMMAND_MESSAGE_BYTES`, shared by room and client). Every protocol
  string is length-capped before any pattern or refinement runs
  (`stringCappedBeforeAnyPatternRuns`), and custom-word difficulty tags are
  read with a linear scan, not a regular expression. A message that
  cannot be decoded gets `BAD_COMMAND`, naming its `commandId` when one can
  be read cheaply from the first 512 characters (`sniffCommandId`; the
  message is never parsed). An oversized one gets `BAD_COMMAND` "Commands
  are limited to 64 KiB." with `messageTooLargeDetailsSchema` details
  (`reason: 'message-too-large'`, `maxBytes`), then close 1009. The web
  client refuses oversized commands itself before sending. If the room
  names one anyway, the client gives up that command (`TOO_LARGE`) and the
  1009 close drops nothing else; without a name the close gives up the
  largest command sent on that socket. Either way the resume after the
  close sends fresh canvases. Neither error, nor any other `BAD_COMMAND`
  that no pending command claims, is shown to the player as a toast.
- Alarms wake at `min(getNextWakeAtMs, next handshake deadline, cleanup)`.
  A room with no member socket is deleted after 6 hours of inactivity;
  unbound sockets do not keep it alive, and any still open (someone on the
  join form) get `ROOM_NOT_FOUND` and close 4404 when it is deleted.
- Account effects call `apps/realtime/src/accounts/client.ts` inside
  `ctx.waitUntil` and never block or fail the game loop.

### Known issues

None of these is fixed. Unless an entry says otherwise, each was found by
reading code and was not reproduced. A restart here means a deploy, an eviction, hibernation (a
quiet stretch of about 10 s can cause it mid-round), or a reload after an
internal error. The two restart bugs this section used to list (an undo
after a restart acked but dropped, and a frozen ghost of a stroke open at a
restart) are fixed by the author resync, the history reset and the cancel
above, and by the web `CanvasStore` below.

- **A watcher rebuilt from a snapshot can keep a stroke the drawer undid.**
  A late joiner, an opponent whose team solved, or a reconnect whose
  snapshot differed gets the canvas with no undo history, while the room
  keeps its own. The room fans out the drawer's raw `drawing.undo` and
  `drawing.redo`, and that watcher's reducer ignores the ones for older
  steps, so it keeps a stroke everyone else lost until its next snapshot.
  Fix sketch: the room keeps, per socket and canvas, a floor on the history
  that socket holds (0 after each snapshot), and sends a fresh snapshot
  instead of a raw undo or redo that would go below it.
- **An undo in flight across a plain reconnect can split the drawer from
  the room.** If the socket drops after the drawer sent an undo and before
  the room got it, the resume snapshot differs from the drawer's screen, so
  the web rebuilds the canvas with no history and replays the undo as a
  no-op: the stroke comes back. The resent undo then reaches the room,
  which kept its history (there was no restart), and removes the stroke for
  everyone but its author, until the drawer's next snapshot.
- **A stroke finished or erased while its end or erase was in flight
  across a snapshot stays unfinished on the drawer.** The snapshot (a plain
  reconnect's resume, or any author resync) cannot replay that end or
  erase, because the room still holds the stroke open, so the stroke
  vanishes and the room's catch-up adds it back unfinished. The end or
  erase then reaches the room and goes to everyone but its author. The
  drawer keeps the unfinished stroke, with Undo and Redo off (a stroke is
  in progress), until its next snapshot. An undo or redo the drawer sent
  after that end or erase is applied by the room and sent to everyone but
  its author instead of being refused, so until that snapshot the room's
  history is a step ahead of the drawer's (the drawer cannot undo, so no
  step splits). A reviewer reproduced the erase
  case: Undo and a new stroke in one 50 ms flush after a restart, then a
  pointercancel before the correction arrives. Fix sketch for the erase
  case: the rebuild marks the ids of in-flight and queued erases as known,
  so the catch-up's begin is refused.
- **A rate-limited drawing batch resent after later ones can be applied
  out of order.** The room charges each message as it arrives (240 drawing
  batches, refilling 30 per second). If a socket stalls while the drawer
  keeps drawing, more than 240 batches pile up and are written back to back
  on reconnect; one can be refused `RATE_LIMITED` while a later one wins a
  refilled token, and the web resends the refused one after it. An append
  then lands before the one it follows (the stroke stays open on the room,
  and the room refuses Undo while it is open), or an undo lands after a
  stroke drawn later (the room undoes that stroke while the tab undid the
  earlier one). A reviewer reproduced both against the room with a fake
  clock; the real refill timing was not. Fix sketch: while a drawing batch
  is held for budget on a socket, the room answers that socket's later
  drawing batches for the same canvas `RATE_LIMITED` too, without spending
  a token.
- **A drawer who leaves, drops out or reloads mid-stroke leaves that stroke
  open on the room until the canvas resets.** `member.leave`, and a
  takeover once the drawer has been disconnected for `RECONNECT_GRACE_MS`
  (10 s), hand the turn to the next drawer on the same canvas, and a reload
  loses the tab's own ink. The room refuses undo while a stroke is open,
  and every screen shows it unfinished, so Undo stays off for whoever draws
  next on that canvas, the reloaded drawer included.
- **A teammate who takes over the canvas can see Undo or Redo bounce
  once.** Every author resync (a cap refusal, a stroke the point cap
  abandons, a cancelled end, a refused undo or redo) empties the room's
  history for that canvas, while watchers, who never get a reset, keep
  theirs; a cap refusal needs no restart. If a watching teammate becomes
  the drawer (the drawer leaves, or is taken over after 10 s away) and taps
  Undo or Redo, the stroke vanishes or appears for about one round trip,
  then the room refuses it, resets the teammate and resyncs it, and Undo
  and Redo turn off. Nobody's screen splits from the room. A reviewer
  reproduced the room side for a stroke-cap refusal followed by the
  drawer leaving; the tab side is inferred.
- **Web builds older than `canvas.history.reset` can still undo a
  different step than the room after a restart.** They skip the event and
  keep their undo history whenever the correcting snapshot equals their
  screen, so a cancel that lands after the lift, or an erase or clear made
  before the correction arrives, leaves an undo step the room never took.
  A reload of the page picks up the current build. The web tests reproduce
  these cases against the store with the reset switched off.
- **A cap that refuses a begin resent after a restart leaves a ghost on
  older web builds.** The canvas remembers the refused begin, so the rest
  of that stroke stays quiet and nobody gets a cancel. Watchers on older
  web builds that got the begin before the restart keep the unfinished
  stroke until they reload; the current web drops it at its next snapshot.
  It needs a cap reached after the restart that was not reached before,
  which the lost stroke itself makes unlikely.
- **The ink tally can count a stroke the canvas refused.** game-core's
  `tallyOpsTheCanvasAccepts` follows its own open stroke (`inkTail`), not
  what the canvas accepted, so a stroke a full canvas refused can still add
  to `strokeCount` and `inkLength`. Only the practice bots' ink gate reads
  them.

### Possible follow-ups (not built)

Two product options were designed with the restart fixes and left for a
decision.

- **Keep undo history through restarts.** Store each canvas's undo history
  in the rows already written: a history column on the `canvases` row, and
  the bodies of strokes it can bring back on the `canvas_retired_strokes`
  row. By the design's reading every history move already rewrites the
  `canvases` row, so this adds 0 rows written (not measured). Medium
  effort: a schema upgrade (`ALTER TABLE` to add the columns), a size
  budget that keeps each row under the SQLite row cap, and a guard against
  a stale history in a row older code wrote. It also needs the teammate
  history floor (the fix sketch for the first known issue), or watchers
  diverge once older undos work. The drawer's tab already resets its
  history when the room drops its lost stroke (`canvas.history.reset`). In
  return the drawer's Undo keeps
  working after a hibernation instead of turning off.
- **Ask the drawer's phone to resend a stroke cut off by a restart.** The
  room would ask the author for the lost stroke instead of cancelling it,
  so no ink is lost. It needs a new room event that older web builds do not
  know. It also has a hazard: if another of the drawer's strokes finishes
  on the room before the resent stroke's end, the room's stroke order and
  undo history differ from the drawer's, and a later Undo removes different
  strokes on each side with nothing to detect it.

## Quick accounts (`AccountActor`)

- `POST /accounts {username, password, displayName?}` → `201 {token, profile}`
  or `409 USERNAME_TAKEN`. `POST /accounts/session` logs in (`401` on bad
  credentials; `429` once one client network, the /48 for IPv6, has failed 8
  times in 10 minutes, which locks only that network, or once all networks
  together have failed 80 times, which locks the account). An attempt is
  counted before the password is checked, and a success clears only that
  network's count. `DELETE
/accounts/session` logs out the bearer token. `GET /accounts/me` returns
  `AccountProfileView`. `PATCH /accounts/me {displayName}`.
- Per-address limits on top of the per-account lockout, counted only once
  the body is valid (right before the PBKDF2 work): sign-ups 20 back to back
  then one per 30 s ("Too many new accounts from this network…"), sign-ins
  30 then one per 5 s across usernames. The bearer-token routes
  (`GET /accounts/me`, `PATCH /accounts/me`, `DELETE /accounts/session`)
  share `accountSession` ("Too many account requests from this network…"):
  60 back to back then one per second, checked after the token format (for
  `PATCH`, after the body) and before the actor call, so a malformed token
  gets `401` without spending one. All three answer `429 RATE_LIMITED` with
  `Retry-After`; same keying and loopback exemption as the room routes.
- Request bodies are JSON objects of at most 16 KiB (`readJsonBody`). A
  declared `Content-Length` over the cap is refused without reading the
  body, and a body without one is read only until it passes the cap: both
  answer `413` "Payload too large." (code `INVALID_INPUT`, which clients
  already handle). An empty, malformed, non-UTF-8, or non-object body is
  `400` "Body must be a JSON object."; schema problems name the field.
- Display names (signup and `PATCH`) are cleaned like room member names
  (game-core `cleanDisplayName`: control, zero-width, bidi and other
  invisible format characters stripped, whitespace collapsed, at most 24
  code points). A name with no visible character left (only invisible
  characters, combining marks, or blank fillers) is `400 INVALID_INPUT`
  "Display names need at least one visible character."; an omitted signup
  name defaults to the username. In a room the same rule falls back to
  "Player".
- One actor per username (`idFromName('user:' + username)`): uniqueness for
  free, no global index. Passwords use PBKDF2-SHA-256 (100,000 iterations,
  16-byte salt) and constant-time comparison. Tokens are
  `<username>.<32 random bytes base64url>`; only SHA-256 hashes are stored;
  at most 10 sessions per account (oldest evicted).
- History keeps the newest 1,000 word events and 50 match summaries, for
  display and the `soft` memory. Two lifetime sets outlive that log:
  `drawn_words` (up to 5,000 ids, also behind `distinctWordsDrawn`) and
  `seen_reports` (the newest 600 "Seen it" ids). `verifySession` derives
  memory: `avoid` = the newest `WORD_MEMORY_LIMITS.avoid` (600) ids across
  both sets, by last drawn or reported time; `soft` = guessed, missed,
  offered, unknown-report ids from the event log (capped by
  `WORD_MEMORY_LIMITS.soft`). The profile's `avoidedWordCount` is that same
  `avoid` list's length, so /me counts exactly what rooms keep out of the
  player's drafts. An account created before `seen_reports` existed gets the
  table on its actor's first wake (`migrateAccountSchema`), seeded from the
  reports still in its event log.
- Rooms report word events at round end (and per showdown card, tagged
  `showdown: true` so /me can tell a relay card from the round word it
  repeats; the actor keeps that field only when it is exactly `true`), a
  match summary at match end, and a one-time backfill when a guest links an
  account mid-match or on the final screen. The actor also ignores repeated
  `(wordId, role, roomCode, atMs)` events and `(roomCode, matchNumber)`
  summaries, so a retried report never double counts.
- Bearer tokens, not cookies, so the Worker can allow any origin.

## Usage meter (`UsageMeter`)

See [ADR 0010](../decisions/0010-free-plan-usage-meter.md). The meter
estimates how much of the Workers Free plan today has used and how many
matches are left.

- Every `GameRoom`, `AccountActor` and Worker isolate keeps a `UsageTally`
  in memory, per UTC day: rows read and written (each SQL cursor's own
  `rowsRead`/`rowsWritten`, through `meterSql`), Durable Object requests,
  socket messages, Worker requests, active time, and matches started, ended
  and finished. A match ends when the open match gets an end time or is
  replaced, or is still open when the room is deleted; it is finished only
  with `endedReason` `'completed'`, so abandoned and forfeited matches are
  ended, not finished. A match's start, end and finish all count on the UTC
  day it started (`match.startedAtMs`), whatever day the commit or the
  deletion runs. Rows the cursors cannot see are estimated: 1 per
  `setAlarm`, and at room teardown `rowsWrittenByDeletingRoom` (each stored
  row times 1 plus its table's indexes) plus 1. Active time adds the gap
  since the object's last event, capped at 1 s.
- Rooms count `create` and `alarm`, and `info` and `fetch` on a room that
  exists, as requests, and each `webSocketMessage` on a room that exists as
  a socket message (close and error events are not counted). An object
  that holds no room counts nothing for `info`, `fetch` or socket messages,
  so a message a client sends on a missing room's socket before its close
  arrives is counted nowhere (one incoming message; the meter counts socket
  messages 1 to 1, ADR 0010). The object marks its socket answer with an
  internal `X-Room-Missing` header, and the Worker counts that socket, and
  any lookup answered `exists: false`, in its own tally as 1 request and 1 s
  active (`MISSING_ROOM_REQUEST_USAGE`) and strips the header, so each room
  request is counted exactly once. An account actor counts only the calls it
  serves (a successful sign-up, sign-in or name change, a session found by
  `getProfile` or `verifySession`, a logout that ends a session, and
  `alarm`, `recordWords` or `recordMatch` on an actor that holds an
  account). A refused call is counted once by its caller as 1 request and
  1 s active (`REFUSED_ACCOUNT_CALL_USAGE`): the Worker for the account
  routes, the room for a refused `verifySession` of a token that names an
  account. The Worker counts every request, preflights included.
- Reports (metering adds no timers to rooms): a room reports on its next
  counted event at least 15 s after its last report (or its wake's first
  count), and at once on a match start or end, when it is deleted, and when
  its last member with a bound socket leaves while it exists (that socket
  closes or errors, or a commit removes the member). Sockets that never
  joined, or were already unbound, wait for the 15 s cadence, and lookups
  and sockets on a missing room reach the meter only through the Worker's
  30 s cadence, never as a write of their own. A wake that hibernates sooner
  loses its counts (ADR 0010 gives the measured size). An isolate reports on
  its next request at least 30 s after its last report; an account actor
  once, 1 s after the first call of a burst that it served or that wrote
  rows, so forged tokens never reach the meter. Reports go through
  `ctx.waitUntil` and a failure is logged and dropped; usage never blocks or
  fails the game.
- `UsageMeter` is one SQLite-backed object named `free-plan` (wrangler
  migration `v3`). Table `usage_days`, one row per UTC day, added to with
  `x = x + excluded.x`; 14 days kept. Malformed days are dropped and bad
  counts become 0. It counts its own requests and rows. When its own write
  fails it keeps the days in memory, logs `usage: meter write refused`,
  and stores them with its next successful write. After two refused writes
  in a row (`REFUSED_WRITES_BEFORE_USED_UP`), and until the next success or
  the next UTC day, it answers `matchesLeft` 0 with `limitedBy`
  `rowsWritten`.
- `GET /usage` returns `usageTodaySchema` (`packages/protocol/src/usage.ts`):
  `day`, `resetsAtMs` (next 00:00 UTC), `matchesLeft`, `limitedBy`,
  `matchesToday`, `matchesMeasured`, `socketMessages`,
  `socketMessagesPerRequest`, and `used`, `limits` and `perMatch` for rows
  written, rows read, Durable Object requests, Worker requests and GB-s. It
  is sent with `Cache-Control: public, max-age=60` and CORS `*`; other
  methods get `405`, the rate limit `429 RATE_LIMITED`, and a meter failure
  `503 {error: 'Usage is not available right now.'}`. No server-side cache.
- `matchesLeft` is the smallest over the five limits of
  (remaining − reserved) ÷ `perMatch`, rounded down, where remaining is
  limit − used today (at least 0), reserved is live × `perMatch` but at
  most half of remaining (`LIVE_MATCHES_RESERVE_AT_MOST`, so idle live
  matches can at most halve the line), and live is today's matches started
  minus ended (at least 0), both on the day each match started, so a match
  running past midnight is in neither of the new day's counts; `limitedBy`
  names that limit (ties go to the order above).
  `perMatch` is the last 7 days' totals plus three assumed matches
  (`FALLBACK_MATCH_USAGE` × `FALLBACK_WEIGHT`), divided by the 7 days'
  finished matches plus 3, and at least half the fallback
  (`PER_MATCH_FLOOR_OF_FALLBACK`). `matchesMeasured` is the 7 days' finished
  matches and `matchesToday` today's starts. Socket messages count as
  requests 1:1 (`SOCKET_MESSAGES_PER_FREE_REQUEST`); GB-s are active seconds
  times 0.128.
- The home page (`FreePlanNote`) shows one paragraph below the actions. It
  renders the plain free-plan line from the first paint, fetches `/usage`
  once, and swaps in about N more matches today, or the local time free
  matches return when none are left. It reserves 3 lines on phones and 2
  from 640 px up, so the swap does not move the footer. "Coffee money" in it
  links to `NEXT_PUBLIC_DONATION_URL` when that is an https URL. The web
  parses only `matchesLeft` and `resetsAtMs` (`usageNoteSchema`, which drops
  other keys), so other fields can change with either app deployed first;
  `usageTodaySchema` stays strict on the server.

## Web

### Keyboard and zoom rules

- Every text input is at least 16 px (iOS Safari zooms smaller inputs on
  focus), uses `autocomplete/autocorrect/autocapitalize off`,
  `spellcheck=false`, and `enterkeyhint=send`. Beyond the guess box, a
  base-layer rule in `globals.css` holds every text field on every page
  (lobby, accounts, Word Library) to at least 16 px on coarse pointers: an
  inherited small size is floored, and `text-xs`/`text-sm` resolve to 1rem
  inside fields there. `e2e/form-fields.spec.ts` checks the pages with an
  iPhone profile.
- Submitting a guess never blurs the input, navigates, or scrolls; focus is
  restored with `preventScroll`.
- The play screen is a fixed full-screen layout pinned to the visual
  viewport; the document itself never scrolls (`overscroll-behavior: none`).
  The play route's viewport uses `interactive-widget=resizes-content` and
  `viewport-fit=cover`, and safe-area insets are respected.
- The whole play UI (`GameViewport`) uses `touch-action: pan-x pan-y`: scroll
  panes still scroll, but pinch zoom and double-tap zoom are blocked
  everywhere on the play screen in Chrome/Android/Firefox (`manipulation`
  would still allow pinch). Safari's `gesture*` events are cancelled too, and
  the canvas uses `touch-action: none`. Page zoom is not disabled in the
  viewport meta (no `maximum-scale`), so browser and accessibility zoom still
  work; while the visual viewport is zoomed (`scale > 1.01`) the layout keeps
  its last unzoomed size instead of re-pinning into the zoomed rectangle.
- The canvas has a fixed 4:3 logical aspect ratio, letterboxed in its pane,
  so every device sees the same drawing proportions and the keyboard opening
  only rescales it.
- Optional **compact keyboard** on touch devices: an in-app QWERTY (40 px
  rows, about 180 px tall) that never opens the native keyboard. Default on
  for coarse pointers. A keyboard button in the guess input row switches to
  the native keyboard and back (the choice persists); a "hide keyboard" key
  tucks the keys away for this screen and tapping the input brings them back.
  A "123" key swaps the letter rows for digits and symbols at the same
  height (custom words may hold digits; "ABC" or sending a guess goes back).
- Controls a guesser taps mid-guess keep focus in the guess input
  (`pointerdown` `preventDefault`, as on Send): the compact keys, the
  keyboard switch, and the reveal vote. The whole one-line clue banner,
  shown only while a keyboard is up, does the same, so tapping it never
  closes the phone keyboard.
- Keyboard-aware layout: `GameViewport` exposes `keyboardOpen` (device
  keyboard, from the visual viewport) and `inAppKeyboard` (the guess dock
  registers its compact keys with `useInAppKeyboard`). While either is up on
  a phone (`PlayLayout` stacked or landscape), the guesser's layout tightens
  instead of shrinking the drawing: the clue banner collapses to one 44 px
  line, the feed row and opponent tile hide and the dock's status line shows
  the newest teammate guess and an opponent progress chip, and the top bar
  slims to 44 px while the device keyboard is open. On a 390 x 664 phone the
  paper stays 374 x 280 with the compact keys up and about 250 px wide with
  the device keyboard covering 45% of the screen.
- One element tree for every play layout: `PlayLayout` always renders the
  same regions in the same order (pane with banner and canvas, tools, side,
  dock) inside one CSS grid, and a layout change only swaps the grid
  template. Rotating a phone or resizing a window therefore never remounts
  the canvas or the guess dock: a half-typed guess, its focus, the phone
  keyboard, `↑` recall and send errors all survive.
- The layout (`usePlayLayoutMode`, rule in `_lib/layout-mode.ts`) is decided
  on `GameViewport`'s `width` and `layoutHeight`: the keyboard-closed height
  (the height at this width before something editable was focused, or the
  tallest seen while typing) while the device keyboard is open, so a
  keyboard that shrinks the layout viewport (Android's
  `interactive-widget=resizes-content`, tablets, foldables, a desktop window
  resized while typing) cannot flip `wide` to `wide-short` or `stacked` to
  `wide`. Media queries stand in until the first measurement. A tablet
  typing in `wide` collapses the clue banner to one line and hides the
  scoreboard (the scores are in the top bar) so the feed keeps room.
- Landscape phone with the device keyboard (about 148-162 px visible): the
  top bar hides (`useTypingOnShortLandscape`), the one-line clue banner
  shows the clock, and the sidebar holds the guess box and its status line
  first, then the clue; the feed and opponent tile give way to the status
  line's teammate guess and opponent chip. The paper keeps the full height
  (176 x 132 on 844 x 148, 194 x 146 on 863 x 162).
- Drawer tools on phones are all on screen at once (no hidden sideways
  scroll): under the canvas in portrait a tool row (pen, eraser, size, undo,
  redo, clear) and the 12 colors in two rows of six, and the same in a panel
  in the landscape sidebar. Every color swatch is at least 40 x 40 px (about
  50 x 40 on a 320 px phone, 62 x 40 at 390 px). Sizes open from a size
  button. Desktop keeps the single strip.
- The drawer's word banner keeps the word on a line of its own ("Draw this
  · pack" and the difficulty chip share the line above it; the pack name
  truncates first), so the word is never cut off and a long one wraps.
- Landscape phones (`wide-short`): nothing floats over the paper. The
  drawer's sidebar is 17 rem (tools, opponent row, feed), wide enough for six
  40 px swatches a row; the paper is height-limited there, so it keeps its
  size (321 x 241 on 667 x 375). A guesser's
  (opponent row, feed, dock with the compact keys) takes the width the
  height-limited 4:3 paper leaves over:
  `clamp(19rem, 100cqw - (100cqh - 5.5rem) * 4/3 - 1rem, 26rem)`, with the
  play area under the top bar as a size container. The 5.5 rem assumes a
  shorter banner than the real one, so the paper never shrinks; letter keys
  are 30 px wide on 667 x 375 and 37 px from about 740 px wide.
- Touch targets are at least 40 px in their smaller dimension (inline links
  get a 44 px box); compact keys are 40 px tall and one tenth of the row
  wide.
- The word draft on phones (narrower than 640 px or shorter than 560 px)
  shows each card as a compact row (difficulty, term, multiplier; tap to
  pick) with a visible Swap button and a `?` that opens the meaning, so
  every card and multiplier is visible without scrolling.
- Desktop: type anywhere to start a guess; `↑` recalls the last guess;
  drawer shortcuts B/E, 1–9 colors, `[`/`]` size, Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z.

### Identity

- Per-room `{memberId, resumeToken}` in localStorage; a per-tab marker in
  sessionStorage. A new tab with a saved seat asks "Continue as X" or "Join as
  someone new", which also makes multi-tab local testing easy.
- Guests keep word history locally (`dd.wordHistory.v2`, newest first, 300
  ids per list; a v1 single list is moved into `soft` once) and send it on
  join: `recentAvoidIds` = words this browser drew (it was still the drawer
  named in the round results) or reported "seen it" on (recorded when the
  room acks the swap), `recentWordIds` = every other word it met. Draft
  cards (and the drawer's word) are written the moment the view deals them,
  not at the round results, so a reload, a closed tab or a match abandoned
  mid-round keeps them; the drawn word moves to `avoid` at the results. The
  room puts them in the joining member's `avoid` and `soft` memory, exactly like
  an account's `drew`/`seen-report` and other roles, so a guest is not dealt
  their own drawn words again either. Both lists only shape that player's
  own cards (and their teammates' drafts a little), so they are taken on
  trust. The realtime server must be deployed before a web build that sends
  `recentAvoidIds` (the join schema is strict).
- The account token lives in localStorage and is sent on join/resume. A
  bound `RoomClient` also watches the token store (this tab and, through
  `storage` events, every other tab) and reconciles the seat with it: when
  `view.me.accountId` differs from the signed-in account it sends
  `account.link` with the current token, or `null` after a sign-out, so a
  seat stops being recorded to an account the moment this browser signs out
  (also on the first view after reopening a room signed out meanwhile). Each
  mismatch is tried once (a refused link for an expired session is not
  retried until the seat or the token changes), and a request for the same
  token already in flight is shared, so the final screen's sign-up form and
  the automatic link send one command. A seat on another device is not
  unlinked by signing out here. The link toast comes from the room's next
  view of the seat (`me.accountId` changed), not from the ack, so on the
  final screen it can say what `me.matchCredit` reports: saved here, only the
  next matches (did not play), or kept by the account that already had it.

### Canvas store

- The web `CanvasStore` remembers which unfinished strokes this tab began
  (`ownStrokeIds`). `queueLocalOps` adds each begun id, and `setState`
  forgets an id once its stroke is no longer in progress (ended, erased,
  cleared, cancelled, or dropped by a snapshot). "Own" means this tab, not
  this member: the room never sends an author its own ops, so a member's
  second tab sees those strokes only through snapshots.
- A `canvas.snapshot` rebuilds the canvas from its document, replays the
  in-flight and queued local ops, and carries over only this tab's
  unfinished strokes (`carryOwnInProgress`). Everyone else's unfinished
  strokes are dropped, even when the document is unchanged; then the store
  keeps its document object and undo history, and changes nothing at all
  when the unfinished stroke ids already match. A snapshot whose document
  differs resets undo history, as before. After a `canvas.history.reset`
  for that canvas (`resetHistoryAtNextSnapshot`), the next snapshot of it
  takes the rebuilt undo history, which holds only the steps of the
  replayed in-flight and queued ops, even when the document is unchanged;
  it still keeps the old document object so the painter's cache stays
  valid. The room's in-progress catch-up,
  sent right after every snapshot, adds back the strokes the room still
  holds, with the room's points.
- On the unchanged-document path the tab's known stroke ids come from the
  snapshot, so it forgets retired ids that its kept history still names.
  Stroke ids are random and the room never sends a begin for an id it
  knows, so this is taken to be harmless (inferred, not tested).
- A cancel (`stroke.delete` from the room) removes the stroke like any
  remote op, on the author's tab too. `painter.ts` draws the live gesture
  from the gesture, not from the store, so the drawer's cancelled stroke
  stays under the finger until the lift; the local end is then refused and
  the stroke vanishes. A cancel that lands after the lift erases the
  finished stroke and adds an undo step, which the reset before the end's
  snapshot drops.

## Tests that must exist

- Word engine: selection honors slots, exclusions, determinism, and never
  repeats inside a room until exhaustion; matching table tests; pack
  validation (unique ids and terms across packs, definitions present,
  difficulty spread).
- Reducer: full match walkthrough, each rule above, bots, secrecy
  properties under every visibility setting, determinism.
- Realtime: join/resume/replace, command dedupe, alarm-driven phase changes,
  canvas fan-out and access (including `canvas.sync`), oversized and
  malformed messages, account signup/login/verify/record, rows written per
  kind of command, resends, refused undo and redo, and lost strokes across a
  restart (`room-writes.test.ts`), the largest legal canvas and retired ids
  stored and reloaded (`room-units.test.ts`), the usage meter and `/usage`
  (`usage.test.ts`), and account calls on the meter and the bearer-token
  rate limit (`accounts.test.ts`, `room-accounts.test.ts`,
  `client-limits.test.ts`).
- Browser: create → practice bots → play a round on desktop; two real
  players in two contexts; mobile keyboard stability on the play screen; on a
  390 x 664 phone the guesser's paper stays at least 250 px wide with the
  compact keyboard up, all draft cards fit on screen, and every drawing tool
  is visible in portrait and landscape; pinching the play screen never zooms
  it; `?next=` after signing in never leaves the site.
