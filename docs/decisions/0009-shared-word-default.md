# ADR 0009: One word for both teams by default, picked by the team behind

- Status: Accepted
- Date: 2026-11-22

## Context

Dual Draw started with each team's drawer picking their own word from their
own draft, and the product spec deferred a "same-prompt race" to a later
setting. The owner asked for the race as the normal game: both teams draw the
same word, one drawer picks it, the other drawer is handed the pick, and the
difficulty bonus still rewards picking a harder word. Who picks should also be
a room choice, defaulting to the team that is behind.

## Decision

- Two lobby settings in `RoomSettings`: `sharedWord` (default on) and
  `sharedWordPicker` (`trailing` by default, or `alternate` / `leading`).
  The host can switch back to each team picking its own word.
- At round start game-core's `chooseWordPicker` names the picker team from
  the match score and history: `trailing` picks the team behind, `leading`
  the team ahead, `alternate` ignores the score. A tie (round 1 included)
  goes to the team that did not pick the previous shared word; Team 1 picks the
  first. The round records it as `RoundState.wordPicker` (and the view as
  `RoundView.wordPicker`).
- Only the picker's drawer is dealt cards, steered away from words anyone in
  the room has met (`wordAudience`). Locking a card (by the drawer, a bot, or
  the deadline) also gives that card to the other team as its only option,
  `chosenBy: 'shared'`, and drawing starts for both. The other drawer's
  select, swap, and highlight commands are refused with a message naming
  the picker.
- Picking is two steps so the other drawer can watch: `draft.highlight`
  (protocol and reducer) records the card the picker is considering
  (`TeamRoundState.highlightedWordId`), and `draft.select` locks it in. It
  travels like every control command (same per-member rate limit). The
  other team's drawer sees the picker's cards and the highlight in
  `OpponentRoundView.options`; a swap of that card or a drawer handoff
  clears it; the deadline locks in the highlighted card, else a random one.
- The other team's guessers are never shown the picker's cards or the
  highlight, whatever `opponentDraftVisibility` says (`opponentCardsVisible`
  and the projection's drawer-only rule), so the `ownWordCluesAllowed` rule
  keeps every guesser clue on in shared rounds. A drawer who hands the turn
  over mid-draft already sits the word out (`formerDrawerIds`).
- Scoring is unchanged. Each team scores from its own first correct guess;
  the difficulty bonus is the same for both because the word is.
- Rooms saved before these settings existed have no `sharedWord` value and
  keep playing with each team picking its own word (`sharedWordOn`), so a
  stored match never changes rules mid-way.

## Consequences

### Positive

- A direct race on one word: speed decides, and the picker's choice of
  difficulty is a real decision that affects both teams equally.
- The `trailing` default gives the team behind a comeback lever.
- The old mode is one toggle away and keeps its tests (the test driver
  starts rooms with `sharedWord: false` unless a test opts in).

### Negative

- The other team's drawer knows the word your team is guessing, so a player
  with a seat (or second tab) on the other team could relay it. Like
  "options + actions" (ADR 0008), the shared word is a trust-based casual
  mode; a ranked/public mode should pick words per team.
- Each team's blurred preview of the other team's canvas now shows a
  picture of its own answer. It stays the server's coarse 16 x 12 grid, so it
  shows activity and colour, not a readable drawing.
- The other drawer gets no say in the word: only the picker's "seen it" /
  "don't know it" swaps can avoid a word, so the other drawer may have to
  draw one they do not know (their banner's "What's this?" still explains
  it).

## Compliance

- `packages/game-core/src/room/shared-word.test.ts`: picker choice for every
  setting and tie, dealing only to the picker, the refusal message, handing
  the pick over (drawer, deadline, bot), the live highlight (only the other
  drawer sees it; refusals; deadline locks it in; swap and handoff clear it),
  card secrecy and clues, identical bonus, mid-draft handoff, and the
  setting being off.
- `packages/game-core/src/room/invariants.ts`: a shared round's other team
  has no cards before the pick and exactly the picked card after it.
- `apps/realtime/test/room-match.test.ts` ("one word for both teams"): the
  same flow, including the live highlight, through the room server and its
  protocol.
- `e2e/play.spec.ts`: Team 2's drawer watches Team 1's drawer highlight a card,
  then both draw the locked-in word.
