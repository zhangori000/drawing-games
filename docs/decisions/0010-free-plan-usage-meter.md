# ADR 0010: Count free-plan usage in memory and keep it in one meter

- Status: Accepted
- Date: 2026-11-25

## Context

The realtime Worker runs on Cloudflare Workers Free. Its Durable Object
limits are daily: 100,000 requests, 13,000 GB-s of duration, 5 million SQLite
rows read and 100,000 rows written (Durable Objects pricing page, read on
2026-11-25). The same page applies a 20:1 ratio to incoming WebSocket
messages "for compute requests billing-only" and does not say whether that
ratio applies to the free request cap.

Before this change every accepted drawing batch rewrote the room's core and
match state and logged its command: about 5 rows written per batch, plus
prunes once a member's log passed 1,040 records. The per-statement costs the
tests now pin (a kv or canvas upsert of a stored key 1 row, a command insert
3, a prune 1 per row) put a default match at about 70,000 rows written, so
the free plan held one or two matches a day by rows alone. That total is
modelled (8 players, 6 rounds, 2 drawers flushing 20 times a second while the
pen moves), not measured on a real match.

`docs/quality/cost-and-scaling.md` already asks for hard usage alerts and for
treating a free-tier refusal as a visible capacity signal. The owner also
wants the home page to say honestly how many matches are left today. The
Cloudflare dashboard cannot give the page that number without an API token
in the Worker. A Durable Object that is idle for 10 seconds may hibernate,
and hibernation discards its memory, so in-memory totals alone do not last.
AGENTS.md asks for an ADR before adding storage; the meter adds one
SQLite-backed Durable Object class.

## Decision

### Write less while drawing

- **Ink changes never bump `seq`.** game-core's `changedOnlyIn`
  (`room/ink-changes.ts`) compares two room states outside a list of ink
  fields. In `applyRoomCommand`, a command whose only effect is on
  `strokeCount`, `inkLength`, `inkTail` or `firstStrokeAtMs` keeps `seq`,
  `lastActivityAtMs` and `changedAtMs` and skips the settle pass. It still
  emits `canvas.ops`. Due work run in the same call still bumps `seq`.
- **The room saves state only when more than live ink changed.**
  `GameRoom.commit` compares the next state with `stored` (the state as last
  written), not with the previous in-memory state, and skips
  `saveRoomState` when only `LIVE_INK_FIELDS` (the four fields above except
  `strokeCount`) differ. `saveRoomState` compares the core part shallowly,
  so a commit that changes only the match rewrites only `state.match`. On
  load, `forgetUnfinishedStrokes` drops every `inkTail`.
- **Canvases remember retired stroke ids, in their own table.** Retired ids
  are known to the canvas but neither finished nor in progress. They live in
  `canvas_retired_strokes` (`canvas_id` primary key, `team`, `stroke_ids` as
  a JSON list; `WITHOUT ROWID`), one row per canvas that has any, and the
  `canvases` row keeps only the document, as before. A reloaded canvas
  refuses the begin of any stroke that ever finished or was erased, undone,
  cancelled or cleared, and the 4,000-id cap survives a reload. The row
  stores the team too, so a canvas whose only change was an erase of a
  stroke still open on the room loads without a `canvases` row. A room stored by older code gets the table from
  `CREATE TABLE IF NOT EXISTS` on load
  (`upgradeSchemaOfRoomStoredByOlderCode`).
- **Why a separate table.** A first version kept the ids in a column of the
  `canvases` row, and one row could then pass SQLite's row cap: 3,600
  retired 128-character ids (471,601 characters) beside the largest legal
  document (400 strokes, 20,000 points, 24-character numbers: 2,122,033
  characters). Local workerd refuses a row over about 2.2 million characters
  with `SQLITE_TOOBIG`, and the failed flush made the room reload from
  storage, so one drawer could keep dropping every open stroke in the room.
  Apart, the largest rows are 2,122,033 and 524,001 characters (4,000 ids),
  and `room-units.test.ts` stores and reloads both. Cloudflare's limits page
  gives 8 MB per row; the local cap is the one the tests run under.
- **`CanvasStore` writes each row only when it changes.** It keeps two dirty
  sets, checked per op, so `[end x, undo]` in one batch still writes. The
  document row is written when an op changes the document. The retired row
  is written when an op takes an id out of the document or drops an
  unfinished stroke, or when the point cap abandons a stroke; an empty list
  is deleted, never stored. A stroke end writes only the document. A
  round-start reset marks both; for a fresh canvas the retired `DELETE`
  finds no row and writes nothing.
- **Putting an id back writes no retired row.** An undo or redo that only
  puts ids back into the document (undo of an erase or clear, redo of an
  end) leaves the stored list as it was, so it may still hold ids that are
  in the document again. That list reloads to the same canvas: load takes
  the document and the list together as the known ids; known ids leave only
  through a round-start reset or a match start's delete of every canvas,
  both of which rewrite or delete both rows; and an id in the list is never
  in progress, since the list holds only ids the canvas already knew and a
  begin needs one it never knew.
  `room-writes.test.ts` reloads such a list across both evictions (same
  document, known ids and retired ids; resent begins still refused; the
  next erase rewrites the row), and `room-units.test.ts` reloads the store
  after each step.
- **Stroke batches are de-duplicated in memory only.** A batch made only of
  `stroke.begin`, `stroke.append` and `stroke.end` (`needsStoredDedupe` is
  false) is kept in `CommandLog`'s memory tier, the newest 1,040 per member,
  instead of the `commands` table. Every other command, including batches
  with an erase, clear, undo or redo, is logged as before. A resend in the
  same object lifetime gets `duplicate` with its original `roomSeq` and
  spends no budget.
- **Why a resend after a restart is safe.** After every commit the stored
  canvas rows reload to the live document and known ids, less the strokes
  in progress. After a reload
  no stroke is in progress, so a resent begin is refused unless its stroke
  was unfinished at the restart, and appends and ends touch only strokes in
  progress. A resent stroke batch therefore never changes a settled stroke;
  at most it rebuilds a stroke that was unfinished at the restart.
- **Measured rows written** (`room-writes.test.ts`): a batch that begins or
  extends a stroke 0; a batch that finishes a stroke on a stored canvas 2
  (match and canvas); an erase, a clear, or an undo or redo that takes an
  id out of the document (undo of an end) 5 (log 3, canvas 1, retired ids
  1); an undo or redo that only puts ids back (undo of an erase or clear,
  redo of an end) 4 (log 3, canvas 1); an erase of a stroke still open on
  the room 4 (log 3, retired ids 1); an
  undo or redo the canvas refuses, or an erase of a stroke it never knew
  (one lost at a restart), 3 (the log); an append or end of a lost stroke
  0; a guess 5, as before; a resend in the same lifetime 0; a resend of a
  finished stroke after a restart 1 (the match). The point-cap abandon
  writes only the retired row; `room-units.test.ts` pins it at the store
  and per statement, not as a whole batch.

### Count usage in memory, keep it in one meter

- **What is counted.** `UsageTally` (`apps/realtime/src/usage/tally.ts`)
  keeps, per UTC day: rows read and written, Durable Object requests, socket
  messages, Worker requests, active time, and matches started, ended and
  finished. `meterSql` wraps `ctx.storage.sql` and adds each cursor's
  `rowsRead` and `rowsWritten`, the counters Cloudflare bills from, to the
  day of the event that ran it. A match ends when the open match gets an end
  time or is replaced in a commit, or is still open when the room is
  deleted. It is finished only when it ended with the final scores
  (`endedReason` `'completed'`), so abandoned and forfeited matches count as
  ended, not finished. `GameRoom.commit` adds the match counts right after
  its transaction, before fan-out. A match's start, end and finish are all
  added to the UTC day it started (`utcDay(match.startedAtMs)`, through
  `UsageTally.add`'s optional day, which leaves the day rows settle into
  alone), so a match that runs past midnight never puts its end on the
  next day; its other usage stays on the day it was spent.
- **What is estimated.** Rows the cursors cannot see: 1 row per `setAlarm`
  (the pricing page bills each as one row written), and at room teardown
  `rowsWrittenByDeletingRoom` (each stored row times 1 plus its table's
  indexes) plus 1 for `deleteAll` and `deleteAlarm`. Active time: each
  Durable Object event adds the gap since the object's previous event,
  capped at 1 s (the first event adds 1 s). Worker requests add none.
  GB-s are active seconds times 0.128 (128 MB per object).
- **Who counts.** `GameRoom` counts `create` and `alarm`, and `info` and
  `fetch` on a room that exists, as requests, and each `webSocketMessage`
  on a room that exists as a socket message; close and error
  events are not counted. The Worker's `fetch` counts every request,
  preflights included, in one tally per isolate.
- **A room request that finds no room is counted once, at the front door.**
  An object that holds no room does not count `info`, `fetch` or a socket
  message, since nothing would report its tally before it is evicted. It answers `fetch`
  (the socket upgrade, still a 101) with an internal `X-Room-Missing`
  header (`ROOM_MISSING_HEADER`), and the Worker's room routes count that
  socket, and any lookup answered `exists: false`, in the front-door tally
  as `MISSING_ROOM_REQUEST_USAGE` (1 request, 1 s active, the first-event
  rule above), then strip the header. An existing room counts its own
  requests and the Worker counts none of them, so no request is counted
  twice. The 1 row such an object reads to learn it has no room (measured
  in local workerd) is never reported.
- **Each account call is counted once, and only a served call reaches the
  meter.** `AccountActor` counts a call (1 request plus its active gap) only
  when it serves it: a sign-up, sign-in or name change that succeeds, a
  profile or session check that finds the session, a logout that ends one,
  or `alarm`, `recordWords` or `recordMatch` on an actor that holds an
  account. A refused call is counted by its caller as
  `REFUSED_ACCOUNT_CALL_USAGE` (1 request, 1 s active, the first-event rule
  above): the Worker's front-door tally for the account routes, including an
  actor call that throws, and the room's tally when `verifySession` refuses
  a token that names an account (join, resume, `account.link`). A refused
  call that wrote rows (a failed sign-in's record and alarm, an expired
  session's delete, a schema migration) still arms the actor's flush for
  those rows, without counting the request. So a forged token, for a name
  with no account or a real one, never makes the meter write.
- **Bearer-token account routes are rate-limited per address.** `GET` and
  `PATCH /accounts/me` and `DELETE /accounts/session` share the
  `accountSession` bucket: 60 back to back, then 1 per second (16 times that
  per IPv6 /48), checked after the token format (for `PATCH`, after the
  body) and before the actor call. A refusal answers `429 RATE_LIMITED` with
  `Retry-After`, the same shape as sign-up and sign-in. A malformed token
  gets `401` without spending a token. The web asks for `/accounts/me` once
  per page load or token change and at most every 5 s on window focus
  (`account-provider.tsx`), so normal play stays far below the bucket.
- **When they report.** Metering adds no timers to rooms, since a pending
  timer keeps an object from hibernating:
  - a room reports on the next counted event at least 15 s after its last
    report (or after the first count of its wake), and at once when a match
    starts or ends, when it is deleted, and when its last member with a
    bound socket leaves while the room exists: a bound socket closing or
    erroring, or a commit that removes a member. A socket that never joined,
    or was already unbound, leaves its counts to the 15 s cadence, and junk
    lookups and sockets on missing rooms are counted at the front door
    (above), so none of them forces a meter write;
  - an isolate reports on the next request at least 30 s after its last
    report;
  - an account actor sends one trailing report 1 s after the first call of
    a burst that it served or that wrote rows (`scheduler.wait` inside
    `ctx.waitUntil`), counting that 1 s as active time.
- **Fire and forget.** Every report goes through
  `ctx.waitUntil(reportUsage(...))`. A failed report is logged and dropped;
  metering never blocks or fails a game or an account call.
- **A refused meter write means no matches left.** If the meter's own write
  fails (Cloudflare fails further writes once a free limit is passed), it
  keeps the merged days, its own report included, in memory, logs
  `usage: meter write refused`, and stores them with its next successful
  write. A failed transaction stores nothing, so nothing is counted twice.
  Until a write succeeds, or the UTC day changes, `today()` merges the kept
  days and answers `matchesLeft` 0 with `limitedBy` `rowsWritten`.
- **One meter.** `UsageMeter` is one SQLite-backed Durable Object named
  `free-plan` (wrangler migration `v3`). Its `usage_days` table is
  `WITHOUT ROWID` with one row per UTC day, upserted as `x = x + excluded.x`.
  `matches_ended` and `matches_finished` are in its first `CREATE TABLE`,
  with no `ALTER`, because the meter has never been deployed. It keeps 14
  days and deletes older rows on its first successful report of each day per
  wake. It drops malformed days and turns any count that is not a
  non-negative safe integer into 0. It counts its own requests and rows; its
  own rows are stored one call late.
- **`GET /usage`** answers `usageTodaySchema`
  (`packages/protocol/src/usage.ts`): today's `used`, the free `limits`,
  `perMatch`, `matchesLeft`, `limitedBy` and `resetsAtMs` (the next 00:00
  UTC). It is rate-limited per address (`usageRead`: 30 back to back, then
  one per 2 s), sent with `Cache-Control: public, max-age=60`, has no
  server-side cache, and answers 503 when the meter fails.
- **Matches left.** `perMatch` blends the last 7 days with three assumed
  matches (`FALLBACK_MATCH_USAGE`: 4,500 rows written, 50,000 rows read, 250
  requests, 12,100 socket messages, 150 Worker requests, 750 s active;
  `FALLBACK_WEIGHT = 3`): per limit, (7-day totals + 3 × fallback) ÷ (7-day
  finished matches + 3), and never less than half the fallback
  (`PER_MATCH_FLOOR_OF_FALLBACK = 0.5`). Only finished matches divide, while
  every match's usage, abandoned and forfeited ones included, stays in the
  totals; this errs toward fewer matches. Matches still running are set
  aside: live = max(0, matches started today − matches ended today), where
  both count only matches that started today, since a match's end is added
  to its start day, and `matchesLeft` is the smallest, over the five
  limits, of max(0, limit − used today − live × `perMatch`) ÷ `perMatch`,
  rounded down.
  Socket messages count toward requests at
  `SOCKET_MESSAGES_PER_FREE_REQUEST = 1`, the cautious reading of the 20:1
  rule. With nothing measured yet that gives 8 matches a day, limited by
  requests. The floor (6,175 requests, 2,250 rows written, 25,000 rows read,
  75 Worker requests, 48 GB-s) means cheap matches can at most double that,
  to 16 on an empty day. `matchesMeasured` reports the 7 days' finished
  matches and `matchesToday` today's starts.
- **The home page line.** `FreePlanNote` sits below the home actions and
  renders the plain free-plan line from the first paint (the page is
  prerendered). It fetches `/usage` once and, when the answer is usable,
  swaps in about how many matches are left today, or the local time free
  matches return when none are left. It reads only `matchesLeft` and
  `resetsAtMs`, through `usageNoteSchema`, which drops every other key; a
  failed answer, or one where those two are missing or not whole
  non-negative numbers, keeps the plain line. The paragraph reserves 3 lines
  on phones (`min-h-18`) and 2 from 640 px up (`sm:min-h-12`), so the swap
  does not move the footer links. "Coffee money" links to
  `NEXT_PUBLIC_DONATION_URL` when that is an https URL and is plain text
  otherwise.
- The web's drawing flush interval is unchanged at 50 ms and now has a name,
  `DRAWING_FLUSH_INTERVAL_MS`.

### Why one global meter despite ADR 0006

ADR 0006 says global queries "must not become a single global actor", and
ADR 0002 says cross-room features must not turn one actor into a bottleneck.
The meter is an exception because:

- it is off the game path: nothing waits for it, and an outage loses counts,
  not games, the same rule ADR 0006 uses for account reports;
- it is the only writer of a tiny aggregate (one row per day), so it needs
  no coordination with other objects; and
- its load is bounded by the quota it measures: a room reports at most every
  15 s plus a few forced reports, each needing a match start or end, a
  deletion, or a joined member leaving; an account actor reports only after
  calls it served or that wrote rows, so forged tokens make no meter write;
  junk lookups and sockets on missing rooms make none either, since the
  Worker counts them in its front-door tally; an isolate reports every
  30 s; and `/usage` is rate-limited and cacheable for 60 s in the
  browser.

## Consequences

### Positive

- A drawing batch that only begins or extends a stroke writes nothing, and
  finishing a stroke writes 2 rows instead of about 6. The modelled match falls
  from about 70,000 rows written to about 4,500, plus about 1,600 estimated
  at teardown. (Keeping retired ids in their own row costs erase and clear
  batches, and undos and redos that take an id out of the document, one
  more row each, at most about 60 a match by the model.)
  Guesses are now the largest writer.
- No legal canvas reaches the SQLite row cap, so a drawer cannot make
  canvas flushes fail.
- Players and the owner see an estimate of the matches left today, built
  from measured usage, and `/usage` gives a number to check against the
  dashboard. Starting a match never raises it, abandoned starts never
  lower the per-match cost, and however cheap the finished matches are, it
  stays at most twice what the fallback alone would give.
- No new vendor, secret or deployable; local development and the tests need
  nothing new.
- ADR 0002's persistence rule still holds: finished strokes, erases, undo,
  redo and clears are stored before anyone receives them, and unfinished ink
  is still the only drawing a restart can lose.

### Negative

- **The meter undercounts rows and requests, and a short wake loses
  everything.** A room's non-forced report needs a counted event at least
  15 s after the first count of its wake. A wake that hibernates or is
  evicted before then, with no match start or end, no last member leaving
  and no deletion, loses all of its counts, once per hibernation; a longer
  wake loses at most its last 15 s. A sparse lobby (events 10 s or more
  apart) loses every wake. Measured locally with hibernate evictions in a
  1-member lobby: each later one-command wake lost about 1 socket message,
  25-31 rows read, 4-7 rows written and 1 s active (0.128 GB-s); the room's
  first wake (create, join, one command) lost 2 requests, 2 socket
  messages, about 15 rows read, about 45 rows written and about 1 s. That
  is under 1% of a fallback match (12,350 requests, 4,500 rows written) per
  wake; larger rooms read more rows per wake (not measured). An isolate can
  lose up to 30 s the same way, and the refused account calls and
  missing-room requests it holds with them. Requests refused before the
  Worker runs are never seen, and the rows a refused account call reads
  (about 1, measured) and a missing room reads (1, measured) are never
  reported.
  Active time is an estimate with a 1 s gap cap.
- **Running matches pull the line down hard.** A live match is counted
  three ways: its usage so far in `used`, the same usage in the per-match
  totals, and one whole `perMatch` set aside. This errs toward fewer
  matches but jumps while matches run: on day 1 one match at 90% shows 4
  (idle 8), and 7 once it finishes at fallback cost.
- **Live matches set aside at most half of what is left.** Per limit,
  `free = remaining - min(live x perMatch, remaining x 0.5)`
  (`LIVE_MATCHES_RESERVE_AT_MOST`). Without the cap an outsider could pin
  the line at "used up" all day for almost nothing: one idle human socket
  plus 3 bots and `match.start` keeps a match live, and 8 such rooms took
  `/usage` from 8 to 0 while real usage was 74 requests and 530 rows
  written (measured in local workerd by the fix re-review). With the cap,
  any number of live matches can at most halve the line (8 becomes 4, never
  0), and only real usage takes it the rest of the way. The cost: when many
  real matches run at once the line can overstate by up to half until their
  usage arrives in `used`.
- **A match running across midnight is not set aside on the new day.** A
  match's end counts on the day it started, so it never cancels one of
  today's starts. But `live` counts only today's starts and ends, so a
  match started before 00:00 UTC and still running after it is in neither,
  and the new day's line sets nothing aside for it; the usage it spends
  after midnight still reaches today's `used` as it is reported.
- **Forfeits do not count as finished.** A lone player with bots can start
  and forfeit as cheaply as an abandoned start, so only matches that reach
  the final scores divide. If many real matches end by forfeit, `perMatch`
  is overstated and the line too cautious.
- **The refused-write flag is in memory and trusts any two failures.** If
  the meter is evicted, the flag and the kept days are lost, and the flag
  returns only after the next two reports fail. Two failed writes in a row
  (`REFUSED_WRITES_BEFORE_USED_UP`) set it, transient ones included,
  because Cloudflare does not document the quota error's text; the line
  then says "used up" until the next successful write or the next UTC day.
  One failure alone keeps the estimate, so a single blip on a quiet site no
  longer shows "used up" for a minute or more; at a real cap rooms report
  every 15 s, so the second failure comes soon.
- **When a real cap is hit the page may show only the plain line.** If
  Durable Object requests run out, `today()` itself fails and `/usage`
  answers 503; if Worker requests run out, Cloudflare answers with a page
  that has no CORS headers (inferred). Either way the home page shows the
  plain free-plan line, not "used up until …". It shows the used-up line
  when the estimate reaches 0 first, or when the meter's writes are refused.
- **Teardown is probably overcounted.** The estimate charges each deleted
  row 1 plus its indexes, but an explicit `DELETE` measured 1 row per deleted
  row whatever the indexes. Whether `deleteAll` is billed at all is not
  documented.
- **The request limit may be overstated.** At the default 1:1, socket
  messages make requests the binding limit (about 8 matches a day); at 20:1
  rows would bind (about 22).
- One global object takes about 4 reports a minute per active room, plus
  two forced reports per match and the isolate and account reports. This
  load is not measured.
- An account actor stays awake up to 1 s after each burst it served or that
  wrote rows (about 0.13 GB-s).
- **The account limit bounds rate, not daily use.** Buckets live in each
  isolate's memory, and at 1 call per second one address can still make
  about 86,000 account calls a day, close to the 100,000 request cap on its
  own (`roomLookup` already allows 2 per second). A `429` on
  `DELETE /accounts/session` leaves the server session valid until it
  expires; the web clears its token anyway.
- Logout now checks the token before deleting the session, so a real
  logout writes one more row, its session touch (read from the code, not
  measured).
- **Only `matchesLeft` and `resetsAtMs` bind web to realtime.** The web
  parses `/usage` with `usageNoteSchema`, which keeps those two fields and
  drops the rest, so any other field can be added, changed or removed in
  either deploy order. `usageTodaySchema` stays strict for realtime and its
  tests. Changing or renaming one of those two fields needs web shipped
  first, accepting both the old and the new shape, then realtime.
- Stroke batches lose `duplicate` acks across a restart. A resent batch that
  holds a whole stroke counts it again in `strokeCount` and `inkLength`
  though the canvas refuses it, and `inkLength` may keep partial ink of a
  stroke lost after a guess or presence commit saved it. Only the practice
  bots' ink gate reads these, so a bot may solve a little earlier after a
  restart. In a rare case (an end the room had refused) a resend may finish
  a stroke that was unfinished at the restart.
- The memory tier holds up to 1,040 command records per member in each room
  instance. Its memory cost is not measured.
- At the 4,000-id cap the stored retired ids leave out ids still unfinished,
  so after a reload a begin refused for the cap may be accepted.

## Alternatives considered

- **Cloudflare's GraphQL Analytics API:** needs an API-token secret in the
  Worker, and the Durable Objects metrics docs name requests, WebSocket
  messages and storage but no rows read or written.
- **A storage write per counted event:** spends the rows it measures.
- **One meter object per day:** a 7-day average would take 7 calls.
- **Workers KV or Analytics Engine:** new storage products with no measured
  need beyond what one Durable Object already covers.
- **Logging every stroke begin:** about 3 more rows per stroke.
- **Logging only clear batches, or only clear, undo and redo:** resends after
  a restart diverge (`[s2][clear]`, `[erase y][undo, clear, undo]`,
  `[erase y][undo]`).
- **Retired ids as a column of the `canvases` row, with a byte budget or
  hashed ids:** saves the extra row on erase, undo, redo and clear, but adds
  a size rule to every canvas op. A separate row keeps every legal state
  under the cap with no new rule.
- **Counting a match when it starts:** a start was force-reported before the
  match spent anything, and nothing was set aside for live matches, so the
  line rose as people played (8 to 16 on day 1's first match), and 300
  cheap bot starts took 3 matches left to 151.
- **Forcing a report on each wake's first event:** recovers short wakes but
  costs about 1 meter request and 1 row per wake, roughly what it recovers,
  while requests bind. Carrying the unreported tally in a socket attachment
  would cost no rows; it is not built.
- **Matching the quota error's text before treating a meter write as
  refused:** Cloudflare does not document the text.

## Compliance

- `packages/drawing-model`: `reducer.test.ts` (retired ids,
  `droppedUnfinishedStroke`, `isStrokeAction`, the id cap across a reload)
  and `replay.test.ts` (fast-check: resending any suffix of stroke batches
  after a reload never changes a settled stroke, plus the counterexamples
  above).
- `packages/game-core`: `ink-changes.test.ts`; `match-flow.test.ts`,
  `determinism.test.ts` and `votes.test.ts` (drawing keeps `seq`, due work
  still bumps it, vote timing is unchanged, the recount is pinned).
- `packages/protocol`: `protocol.test.ts` (`usageTodaySchema` strict;
  `usageNoteSchema` keeps only `matchesLeft` and `resetsAtMs`).
- `apps/realtime`: `room-units.test.ts` (state store; retired ids in
  `canvas_retired_strokes`, which rows each op writes, the largest legal
  document beside 3,600 retired ids, 4,000 retired ids, a cancel-only
  canvas, the schema upgrade; the memory tier; `needsStoredDedupe`; rows per
  statement under `meterSql`; `UsageTally`, including counts added to a
  given day; `summarizeUsage`: the weighted
  fallback, finished-only divisor, half-fallback floor, live reservation,
  junk bot starts, day 1; `rowsWrittenByDeletingRoom`);
  `room-writes.test.ts` (exact rows written per kind of batch, resends in
  the same lifetime and after hibernate and close evictions, a retired list
  that still holds an id an undo put back reloading to the same canvas, a
  scripted replay); `usage.test.ts` (meter merging, day split, trimming and
  sanitizing, refused writes, `GET /usage`, forced reports only for bound
  sockets and member removal, matches ended and finished, a match ended or
  deleted after midnight counted on its start day, lookups and sockets on a
  missing room counted once at the front door and an existing room's
  counted only in the room, no message counted on a missing room's socket,
  the account flush, teardown);
  `accounts.test.ts` and `room-accounts.test.ts` (forged
  tokens make no meter write, each account call is counted once);
  `client-limits.test.ts` (the `accountSession` bucket).
- `apps/web`: `usage-api.test.ts`, `donation.test.ts`, both
  `free-plan-note.test.ts` files (the copy, and the first paint with its
  reserved height), and `canvas-store.test.ts` (uses
  `DRAWING_FLUSH_INTERVAL_MS`).

## Revisit when

- the project moves to a paid plan;
- Cloudflare says whether the 20:1 ratio counts toward the free request cap,
  or documents how `deleteAll` is billed;
- `/usage` and the dashboard differ by more than 15% over a week;
- meter reports exceed about one per second;
- guesses, now the largest writer, bind the rows limit;
- Cloudflare documents the free-tier refusal error, so the meter can tell it
  from a transient failure; or
- forfeits become a common way for real matches to end.
