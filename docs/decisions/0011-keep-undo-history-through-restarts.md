# ADR 0011: Keep each canvas's undo history through room restarts

- Status: Proposed (not built)
- Date: 2026-11-26

## Context

The room keeps each canvas's undo history only in memory
(`DrawingState.history`: up to 100 earlier documents in `past`, and the
documents Redo brings back in `future`). A restart loses it. A restart is a
deploy, an eviction, hibernation after about 10 s of quiet, or a reload
after an internal error. After one, the drawer's Undo of older work is
refused: the stroke vanishes on the drawer's phone, comes back about one
round trip later, and Undo and Redo turn off (live-room.md, canvas bullets).
ADR 0003's Persistence section asks for undo, redo and clear to survive
actor eviction, so the current behaviour falls short of an accepted
decision.

Facts this decision builds on:

- **History is one chain.** Each pair of neighbouring documents in
  `past + [document] + future` differs by exactly one finished stroke (an
  id added at the end), one erase (an id removed), or one clear (every id
  removed) (reducer.ts `commitDocument`, `undoDrawing`, `redoDrawing`).
  `past + future` never holds more than 100 documents. Stroke ids are never
  reused on a canvas (`beginStroke` refuses known ids), so an id names one
  stroke body for the canvas's whole life.
- **The alignment rule.** The restart fixes rely on one rule. When the room
  and a tab hold histories of different lengths, the shorter must be the
  newest end of the longer one on the past side, and its start on the
  future side. Then one Undo never removes different strokes on the two
  sides. Every author resync empties the room's history for that canvas and
  sends the author `canvas.history.reset` just before the snapshot.
- **Today the tab infers its history.** At a snapshot the web rebuilds the
  canvas from the document with an empty history. It replays its in-flight
  and queued ops, and keeps its old history only when the result equals its
  screen. It cannot see the room's history, the room's open strokes (they
  arrive after the snapshot), or whether a batch whose ack was lost was
  applied. A second review of an earlier draft showed that every rule built
  on that inference fails somewhere: an Undo right behind a stroke's
  in-flight end, a lost ack, or a tab reclaimed from another tab.
- **Every history move already writes the rows.** Every finished stroke,
  erase, clear, undo and redo changes the document, so it already rewrites
  the `canvases` row. A body becomes needed only when its id leaves the
  document (an erase, a clear, an undo of an end, a redo of an erase or
  clear). Those batches already rewrite the `canvas_retired_strokes` row
  (ADR 0010).
- **Row size limits.** Cloudflare's limits page (read 2026-11-26) allows
  8 MB per row and 100 KB per SQL statement. Local workerd, which the tests
  run on, refuses a row over 2,200,000 bytes with `SQLITE_TOOBIG`.
  Reviewers measured that cap on workerd 1.20260708.1, for both rowid and
  `WITHOUT ROWID` tables. The largest legal document is 2,122,033
  characters; the largest retired-id list is 524,001 characters. A failed
  flush makes the room reload from storage, which drops every open stroke
  in the room, so every row needs a hard cap.
- **A wake resends every canvas.** After a hibernation, socket entries are
  rebuilt with no record of what was sent (sockets.ts `entry()`). So the
  first commit sends every socket, the drawer included, a fresh snapshot of
  each canvas it can see. A watcher's tab rebuilds from that snapshot with
  no undo history. Once the room can undo pre-wake steps, a raw
  `drawing.undo` sent to that watcher would be ignored, and its screen
  would keep a stroke everyone else lost. Today that is a rare known issue
  ("A watcher rebuilt from a snapshot can keep a stroke the drawer undid").
  With stored history it would happen after every quiet pause.
- **Older code cannot see new columns or events.** Older room code's canvas
  upsert sets only `team`, `document` and `updated_at`, and its load reads
  only `team` and `document`. After a rollback, a new column is ignored and
  goes stale. Older web builds skip domain events whose names they do not
  know (`decodeDomainEvent` returns null).

AGENTS.md asks for a decision record before storage changes.

## Decision

### The room tells the drawer its history

- **New domain event `canvas.history`:**
  `{canvasId, past: step[], future: step[], strokes: {id: stroke}, retired: id[]}`.
  - The steps use the encoding of the stored copy below.
  - `strokes` holds the bodies of strokes the steps bring back that the
    document lacks.
  - `retired` holds the room's other known ids that are neither in the
    document nor named by a step: erased, undone, cancelled or refused
    strokes. It is usually empty or short, and at most the 4,000-id list
    (524,001 characters). The tab then refuses exactly the begins the room
    refuses.
  - It is capped like the stored copy from build step 1 on: steps at most
    64,000 characters, bodies at most 1,475,999, nearest steps first, each
    side stopping at the first step whose bodies do not fit. Without the
    cap a crafted drawer could make one message of 48 to 79 MB (a
    reviewer's estimate).
  - When the cap cut the history it sends, the room trims its own memory to
    the same steps in the same delivery. Memory, the sent copy and, from
    step 2, the stored copy then hold the same steps. A resent undo past
    the cut is refused and resynced, as after a restart.
- **When it is sent.** Every time the room sends a `canvas.snapshot` of a
  canvas to the member who can draw on it right now. That includes:
  - the first bind;
  - every resume;
  - every wake;
  - every author resync, where it is empty after the forget;
  - a handoff.

  It goes right after the snapshot's in-progress catch-up, in the same
  delivery, so nothing changes between them.

- **What the drawer's tab does with it.** It rebuilds the canvas from:
  1. the room's canvas: the snapshot's document plus the ops that followed
     it, which are the room's open strokes;
  2. the room's known ids: the document, `retired`, and every id the steps
     and bodies name;
  3. the room's history from the event;
  4. its in-flight and queued ops, replayed on top;
  5. its own unfinished strokes, carried over as today.

  So an in-flight end, erase or undo lands on exactly the state the room
  will apply it to.

- **The confirmed copy.** The store keeps that rebuilt room state, before
  the replay, until the next `canvas.history`. Then:
  - an ack `applied` adds its batch to the copy;
  - a remote op adds to it;
  - an ack `duplicate` for a batch the rebuild replayed means the room had
    already applied that batch before the snapshot (its first ack was
    lost). The tab rebuilds from the copy without that batch. For one
    round trip the screen shows that batch twice, for example an undo
    applied twice; then it settles.
  - After a restart the room re-runs a resent stroke-only batch (their
    de-duplication lives in memory) and acks it `applied`. The copy re-runs
    it too and, knowing the same ids, refuses the same begins, so both end
    the same.
  - A batch refused for good (any error except `RATE_LIMITED`, which is held
    for a resend) rebuilds the screen from the copy plus the remaining
    in-flight and queued ops. Today such a batch, for example one rejected
    as `STALE_CLIENT` after the round ended, stays on the drawer's screen.
- **Acks and refusals are handled synchronously,** in the connection's
  handler before the command's promise resolves: the same callback updates
  the copy and takes the batch out of the in-flight set. The order then
  holds in the tests' fake socket as well as in browsers.
- **Every `canvas.snapshot` drops the copy** and the marks of replayed
  batches; the `canvas.history` in the same delivery re-creates them.
  - So a snapshot with no `canvas.history`, from an older room after a
    rollback, behaves exactly as today.
  - A tab that never got a `canvas.history` behaves as today too.
- **Older web builds skip the event** and keep today's inference. The reset
  rule below covers the cases where that inference would keep a history
  the room does not have.

### Watchers get a raw undo only when they can apply it

- **The floor.** The room keeps, in memory, for each watcher socket and
  canvas, a floor: how many undo and redo steps that socket's tab is sure to
  hold.
- **What resets it.** The floor is 0 and 0 after every snapshot sent to the
  socket, and whenever the socket's entry is rebuilt after a wake.
- **What moves it.** Moves come from the canvas store's own before-and-after
  documents, not from op names:
  - an applied op that commits a new document adds a past step (at most 100) and empties the future;
  - an undo needs a past step;
  - a redo needs a future step.
  - A cancelled drag, or a clear of only unfinished ink, moves nothing.
- **When a batch would go below the floor,** that socket gets none of the
  batch's ops and a fresh snapshot of the canvas instead.
  - These fallback snapshots are coalesced to at most one per socket and
    canvas every 800 ms. Raw ops for that canvas are held back during the
    window, and the latest document is sent when it closes.
  - Toggling Undo and Redo therefore costs each watcher a few snapshots a
    second at most, not one per tap.
- **The drawer's own socket is never walked** and never gets a fallback
  snapshot; it gets its own ops' effects through its tab. Its floor resets
  to 0 on any batch that moves history, which matters only if it later
  watches the canvas.
- **Why a lower bound is safe.** A tab may hold more steps than its floor,
  and then the room sends a snapshot it did not strictly need. It never
  holds fewer, so a watcher never ignores an undo. This fixes the known
  issue for every web build, because older builds already handle snapshots.

### Resets for builds that do not know `canvas.history`

- **When it is sent.** The room sends `canvas.history.reset` before the
  drawer's snapshot in two cases:
  - at every author resync, as today;
  - whenever the room holds no history for that canvas, meaning no past and
    no future steps, and no stroke is open on the room for it. With a
    stroke open, the catch-up after the snapshot is not empty, and today's
    keep-the-history branch is the safer choice for today's build.
    Otherwise the reset would leave that build an unfinished ghost stroke
    with Undo and Redo off.
- **Read before checking.** The room reads the stored history before it
  checks, so a history that has not been read yet is never taken as empty.
- **Effect.** Today's web build then drops any history the room does not
  have. The current web takes its history from `canvas.history` anyway.

### Handoffs

- **"The drawer" means the drawable rule everywhere:** the member who may
  draw on that canvas right now. That is the drawing phase, or a Showdown
  team that is not finished; never word-draft, round results or stats. The
  `canvas.history` event, the reset rule and the handoff all use it.
- **What counts as a handoff:** the same canvas id, drawable before and
  after a commit, with two different drawers.
- **What does not count.** Round starts and ends and Showdown card changes
  use new canvas ids or leave no drawable member.
- **What the room does.** It resyncs a human new drawer with a bound socket:
  a reset, a snapshot, then `canvas.history`. The room keeps its history.
  - On the current web, the new drawer can undo the previous drawer's
    strokes.
  - Today's web build starts the new drawer empty, which stays aligned.
- **A new drawer who is offline at the handoff.** The room forgets the
  canvas's history instead, so the reset rule fires at that drawer's
  resume. From step 2 the forget's `UPDATE` keeps this true across a
  restart.
- **Bots** are never resynced and never undo.

### Storage: two new columns on the rows already written

- **`canvases.undo_history TEXT` (nullable).**
  - JSON: `{"v":1,"at":<updated_at>,"past":[…],"future":[…]}`. An empty
    history is stored as NULL.
  - `past` is newest first. Each entry turns the later document into the
    earlier one:
    - `["e",id]`: the later document ends with `id`; drop it;
    - `["d",id,i]`: put `id` back at index `i`;
    - `["c",[ids]]`: the later document is empty; put `ids` back in order.
  - `future` is nearest first. Each entry is the forward op Redo applies:
    `["e",id]`, `["d",id]` or `["c"]`.
  - The steps come from comparing neighbouring documents of the chain. A
    pair that matches no shape cuts that side there; the reducer never
    produces one, so this is a guard only.
- **`canvas_retired_strokes.undo_bodies TEXT` (nullable).**
  - JSON: `{"v":1,"strokes":{"<id>":{"id","style","points"}}}`.
  - It holds only strokes that a stored step brings back and that the
    current document lacks.
  - It is encoded again on every write of the retired row, including
    cancel-only batches, so it is never left behind while the id list
    grows. That costs no extra rows: it is the same upsert.
- **No new table, no new index.** `ROOM_TABLE_INDEXES` and
  `rowsWrittenByDeletingRoom` do not change.

### Size caps

- **`undo_history`: at most 64,000 characters**, farthest steps dropped
  first.
  - The biggest legal document plus this cap is 2,186,033 characters. That
    is under the 2,200,000-byte local cap even after a rollback, when older
    code rewrites the document beside a stale history. A reviewer measured
    that 2,122,033 + 77,000 stores and 2,122,033 + 78,727 fails.
  - With the web's own 15-character ids, 100 ends and erases use about
    2,500 characters. A clear of 400 ids adds about 7,200, and a realistic
    worst case is about 11,000. Only crafted ids reach the cap.
- **`undo_bodies`: at most 1,475,999 characters.** That is 2,000,000 minus
  the largest possible id list (524,001), so the retired row stays under
  2,000,000 characters whatever later batches or older code add to its id
  list.
  - Bodies are added nearest step first, alternating past and future. Each
    side stops at the first step whose strokes do not fit.
  - For scale, a reviewer's estimate for a full 20,000-point canvas with
    full-precision coordinates:

    | Pressure in the points                                      | Characters | Fits? |
    | ----------------------------------------------------------- | ---------- | ----- |
    | None                                                        | 1,013,000  | yes   |
    | 0.5                                                         | 1,313,000  | yes   |
    | Fractional per point (stylus, some Android touch, inferred) | 1,618,000  | no    |

    Typical canvases are far smaller.
- **The room's memory has its own, larger budget.** Its history may reference
  at most 100,000 points of strokes the document lacks (five full canvases;
  about 10 MB at worst), farthest steps dropped first. Today it is
  unbounded: a crafted drawer could make it reach 84 to 108 MB (a
  reviewer's estimate), close to a Durable Object's memory. The web's 100
  steps are unchanged; the room being shorter keeps the alignment rule.
- **When history does not fit the stored or sent caps,** memory keeps its
  steps until a `canvas.history` is cut (above), and only the stored copy
  is shorter. After a restart,
  an Undo past the stored depth is refused and resynced, as today. Only the
  farthest steps are cut, so the alignment rule holds.

### Loading

The document always loads as today. Each check below can only shorten or
drop the history:

1. **When the history is read.** Each live canvas has a history state:
   unread or read. The stored history is read the first time something
   needs it, whichever path first loaded the document:
   - before `applyOps`;
   - before a `canvas.history` or a reset check for the drawer;
   - before a forget.

   Loads for results, stats, previews and teammates' snapshots leave it
   unread.

2. **Bad rows.** NULL, bad JSON, `v` other than 1, a step of the wrong
   shape, or more than 100 steps: no history. The room logs
   `room: stored canvas history is invalid`; the load never throws.
3. **Rows older code rewrote.** `at` is not the row's `updated_at`: no
   history (Kleppmann, _Designing Data-Intensive Applications_, ch. 4, on
   older code rewriting records written by newer code).
4. **Rebuild.** The room rebuilds outward from the stored document, taking
   stroke bodies from the document and `undo_bodies`. Any of these empties
   the whole history:
   - an `e` whose id is not last;
   - a `d` index out of range, or a `d` of an id already present;
   - a `c` on a non-empty document;
   - a future step that cannot apply;
   - an id outside the document plus the retired ids;
   - a rebuilt document over 400 strokes or 20,000 points.
5. **Missing body.** A missing body stops that side at that step; this is
   the budget cut.
6. **Bad bodies.** Bad `undo_bodies` JSON or an invalid stroke: no bodies
   are used. Strokes are checked with the protocol's `strokesById` schema,
   and each key must equal its stroke's id.

### Writing

- The canvases upsert also sets `undo_history`, so every document write
  stores the matching history in the same statement and the same
  transaction.
- When the room forgets a canvas's history without changing its document
  (any author resync, a refused undo or redo), it runs
  `UPDATE canvases SET undo_history = NULL WHERE canvas_id = ? AND undo_history IS NOT NULL`
  in the same commit, whether or not the history had been read. A forgotten
  step can therefore never come back after a restart.
- `reloadFromStorage`, the reload after an internal error, nulls every
  stored history before loading. The batch the error rejected was already
  applied on the drawer's tab, so the stored history may no longer match.
  - The UPDATE runs in its own try/catch.
  - If it fails (for example past a daily write limit), the room logs and
    loads no stored history for the rest of this lifetime.

### Rows written

Today's numbers are from ADR 0010 and `room-writes.test.ts`, except where
marked inferred.

| Batch                                                     | Today                             | After                                                  |
| --------------------------------------------------------- | --------------------------------- | ------------------------------------------------------ |
| Begin or extend a stroke                                  | 0                                 | 0                                                      |
| Finish a stroke on a stored canvas                        | 2                                 | 2                                                      |
| Erase, clear, or undo/redo that takes an id out           | 5                                 | 5                                                      |
| Undo/redo that only puts ids back                         | 4                                 | 4                                                      |
| Erase of a stroke still open on the room                  | 4                                 | 4                                                      |
| Append or end of a lost stroke                            | 0                                 | 0, or 1 when the end's resync forgets a stored history |
| Erase of a lost stroke                                    | 3                                 | 3                                                      |
| Refused undo/redo                                         | 3                                 | +1 when the forget empties a stored history            |
| Cap refusal; point-cap abandon                            | 0 and 1 (inferred, per statement) | +1 when the forget empties a stored history            |
| Handoff to a new drawer who is offline                    | state rows                        | +1 when the canvas has a stored history                |
| Other handoffs; guess; round reset; match start; teardown | as today                          | as today                                               |
| Reload after an internal error                            | 0 canvas rows                     | +1 per canvas with a stored history                    |

Two figures a reviewer measured on local workerd make the "After" column:
a one-row `UPDATE` of an unindexed column writes 1 row, and one that
matches nothing writes 0. Undo and redo of steps from before a restart now
cost 5 or 4 rows instead of a refused 3, the same as before a restart. The
modelled match stays at about 4,500 rows written (inferred;
`room-writes.test.ts` will pin each line).

### Where the code goes

- **packages/drawing-model** (pure, framework-free):
  - a history codec: describe a state's history as steps, list the bodies
    each step needs, and restore a history from steps, bodies and limits
    (null when corrupt);
  - a floor walk that moves a floor through a batch's history moves;
  - `createDrawingState` takes an optional history.
- **packages/protocol:**
  - `canvas.history` in `ROOM_DOMAIN_EVENT_NAMES`, with a strict payload
    schema for the steps, strokes and retired ids;
  - a v1 fixture.
  - `PROTOCOL_VERSION` stays 1; older builds skip the event.
- **packages/game-core:** the drawable-canvas rule now inline in drawing.ts
  becomes a selector (canvas id to the member who may draw on it now). The
  handoff rule, the reset rule and the outbox all use it.
- **apps/realtime:**
  - **Schema:** both columns in `CREATE TABLE`. For rooms stored by older
    code, an idempotent `ALTER TABLE … ADD COLUMN`, guarded by
    `pragma_table_info`. A reviewer measured both on local workerd, and
    each `ALTER` writes 1 row once per room.
  - **Canvas store:** the history state, the memory point budget, the
    stored and sent caps, encode and parse, the forget `UPDATE`, and the
    history moves each batch makes.
  - **Outbox and sockets:** `canvas.history` after a drawer's snapshot
    (with the memory trim when it is cut), the floor, coalesced fallback
    snapshots, and the reset rule.
  - **Canvas effects:** the handoff resync, or the forget when the new
    drawer is offline.
  - **Game room:** the guarded null-all on `reloadFromStorage`.
- **apps/web canvas store:**
  - the rebuild on `canvas.history`;
  - the confirmed copy, dropped at every snapshot;
  - the rebuilds on a `duplicate` ack and on a batch refused for good;
  - a synchronous ack and refusal callback from the connection that also
    takes the batch out of the in-flight set.

### Build order

0. **First commit and deploy the work already in the tree.** The restart
   fixes and the usage meter are not committed, and that work adds the
   `canvas_retired_strokes` table. If this feature shipped in the same
   deploy, a rollback would land on code that never writes or deletes that
   table, and retired rows (with their bodies) would sit orphaned until
   teardown.
1. **Alignment, no storage, about 3.5 days.** Deploy realtime first.
   - `canvas.history` from the room's in-memory history, with its cap and
     the memory trim;
   - the memory point budget;
   - the web rebuild and confirmed copy;
   - the watcher floor, the reset rule, and the handoff resync.

   Without any storage this fixes, inside one room lifetime:
   - the watcher who keeps a stroke the drawer undid;
   - the undo in flight across a plain reconnect;
   - the stroke left unfinished when its end or erase was in flight across
     a snapshot;
   - the takeover bounce;
   - a batch refused after the round ends staying on the drawer's screen.

2. **Storage, about 4 days.** The codec's stored form, the columns, caps,
   load checks and writes. This is what keeps Undo and Redo working after a
   pause. Existing tests that rely on a reload losing all history change
   with it:
   - room-units: the reloaded-store undo cases;
   - room-writes: the pair at lines 961-995, so that a redo sent behind a
     refused undo still has a refusal to test, using an undo past a small
     injected stored depth;
   - the write-watcher helper. It marks rows with `updated_at = -1`, which
     the `at` guard would read as older code's write; it will mark them
     another way.

### Tests (each names the mistake it must catch)

- **drawing-model, property tests:**
  - random scripts of up to 150 ends, erases, clears, undos and redos
    restore to the same history at every prefix (catches a wrong delete
    index, a reversed order, a clear restored out of order, a missing 100
    cap);
  - removing the nearest needed body cuts that side exactly there;
  - every corrupt shape in Loading returns null;
  - the floor walk caps at 100, empties the future on a commit, fails at
    zero, leaves the floor unchanged when it fails, and does not move for a
    cancelled drag or a clear of only unfinished ink.
- **web canvas store, against the real reducer:**
  - stroke x spread over two batches, then Undo, in three settings. Each
    must end with the tab's document and history equal to the room's:
    - the room holds x open across a reconnect;
    - a wake snapshot sent in the commit of x's first batch;
    - the room applied both before the drop and answers `duplicate`.
  - `[end s]` with its ack lost, then `[undo]`, across a reconnect, then an
    erase of s: the tab ends with no step the room lacks.
  - after a restart with every ack lost:
    - a cancelled drag (two stroke-only batches, the second ending in a
      delete) leaves no ghost stroke and Undo on;
    - a stroke over two flushes then an undo, and the same with an erase,
      end with the tab equal to the room.
  - a batch refused as `STALE_CLIENT` after the round ended leaves the
    drawer's canvas equal to the room's.
  - a snapshot with no `canvas.history` after one with it drops the
    confirmed copy and behaves as today.
  - a tab replaced by the member's second tab, then reclaimed, takes the
    room's history, not its own.
  - with no `canvas.history` (an older room) the store behaves as today.
  - a property test runs the real store against a model room built from
    drawing-model, feeding each commit's messages back to back as the room
    sends them. It includes restarts and lost acks. Its model room re-runs
    stroke-only batches after a restart instead of answering `duplicate`,
    as the real room does. Once quiet, the
    documents and the undo depths are equal, and each tab's past is the
    newest end of the room's and its future the start of it.
- **room-units:**
  - reload after every step of `[s1][s2][erase s1][clear][undo][undo][redo]`
    behaves like a store that never reloaded;
  - rows per statement;
  - **size cases:**
    - the reviewer's 78,727-character history beside the largest document:
      the stored history is at most 64,000 characters, and older code's
      upsert of that document then succeeds;
    - bodies at their cap, then id drops up to 4,000 ids of 128 characters
      through both the new and the older retired SQL, never fail a flush;
    - a 20,000-point erased stroke beside 4,000 long ids: that step's undo
      is refused after a reload;
  - older code's exact SQL leads to no history; garbage, `v:2`, `at` off by
    one, 101 steps, an unknown id and a bad point all load the document
    without throwing;
  - old-shaped tables upgraded twice;
  - a teammate's snapshot or an opponent's preview leaves the history
    unread, and a later write first reads it;
  - a null-all UPDATE that throws leaves `reloadFromStorage` working and no
    history loading afterwards.
- **room-writes (step 1, no storage needed):**
  - a late joiner and a solved opponent get a snapshot, not `drawing.undo`,
    for a step made before they arrived, and a raw undo for a step made
    after;
  - 20 alternating undo and redo batches below a watcher's floor produce at
    most a small fixed number of snapshots for that watcher;
  - a cancelled drag does not raise a watcher's floor;
  - the drawer never gets a fallback snapshot for its own undo;
  - a drawer's snapshot is followed by `canvas.history` after its catch-up,
    and a watcher's is not;
  - a reconnect while the room's history is empty sends the reset, one
    while it is not does not, and one with a stroke open on the room does
    not;
  - `canvas.history` carries the retired ids no step names;
  - 50 pairs of [a 20,000-point end, Clear] give a `canvas.history` of at
    most about 1.54 MB, the room's memory is trimmed to the steps it sent,
    and the drawer's Undo stops at the cut;
  - the room's memory history never references more than 100,000 points of
    strokes the document lacks;
  - a takeover sends the new drawer a reset, the snapshot and
    `canvas.history`. A teammate offline at the handoff finds the history
    forgotten and gets the reset at its resume; the previous drawer draws
    then erases before the handoff, so the test pins it;
  - round starts, round ends and Showdown card changes send no extra
    resync.
- **room-writes (step 2):**
  - hibernate, then two undos as the first messages: both applied;
  - hibernate, then a teammate's guess, a drawer socket close and resume,
    or an opposing guess as the first message: the drawer's undo of a
    pre-wake step is applied with 5 rows and no reset;
  - after a wake, end s3, undo s3, undo a pre-wake step, then redo: the
    teammate gets a snapshot, not a raw redo;
  - exact rows for every line of the table above.

## Consequences

### Positive

- After a pause, deploy or eviction, the drawer's Undo and Redo keep
  working for every stored step, up to 100.
- The tab stops guessing its history: the room tells it.
- Step 1 alone fixes four known issues and one older bug, and a teammate who takes over can
  undo the previous drawer's strokes.
- Drawing batches write no extra rows.

### Negative

- **More data after a snapshot.**
  - The drawer gets `canvas.history` after every snapshot of its canvas:
    usually a few KB, up to about 1.5 MB with crafted bodies.
  - Watchers below their floor get coalesced snapshots: a few hundred KB
    for a typical canvas, up to about 2.1 MB for the largest.
  - Outgoing messages are not billed.
- **More code to keep correct:** a codec, a floor, a confirmed copy. The
  property tests are the guard.
- **CPU per flush is not measured.** The room compares up to 100 document
  pairs, and encodes up to about 1.5 million characters of bodies on every
  retired-row write. A per-stroke JSON cache is the fix if it shows up.

### Stays unfixed

- Unfinished ink lost at a restart (its cancelled end also forgets the
  history).
- Steps beyond the caps, including a Clear of a full canvas drawn with
  fractional pressure, and all stored history after an internal error.
- The tab's own history after a page reload is replaced by the room's at
  the first snapshot, which is the right history but may be shorter.
- A lost ack shows its batch twice for one round trip before the
  `duplicate` ack settles it.
- Web builds older than `canvas.history` keep today's inference, so an
  in-flight undo across a reconnect can still split them from the room,
  now also after a deploy or a hibernation. A page reload picks up the
  current build.
- The other known issues: the rate-limited reorder, a drawer leaving
  mid-stroke, the ghost of a refused begin on older builds, and the ink
  tally.

## Alternatives considered

- **Make the tab infer the room's history** (an earlier draft of this
  record). A second review found it fails when an undo follows an in-flight
  end, when an ack is lost, and when a tab reclaims a seat. Each fix made
  the inference more fragile than sending the history.
- **One new history table, one row per canvas.** It keeps each row's size
  separate, but adds a row to every finished stroke. Finished strokes are
  the most frequent writing batch, so that is roughly 20 to 30% more rows a
  match (inferred).
- **One row per step.** Also adds a row per stroke, plus one row for every
  dropped redo step.
- **Store only counters, or only the past side.** Least code, but after a
  restart it still refuses Redo and every Undo across an erase or a clear,
  including an accidental Clear followed by a pause.
- **Send the tab's own history to the room after a restart.** The room
  would then trust a client for history, which AGENTS.md rules out.
- **Forget the history at every handoff** (the earlier draft). Simpler, but
  the new drawer cannot undo the previous drawer's strokes, and
  `canvas.history` makes it unnecessary.
- **A client capability flag** so the room raises a watcher's floor after
  sending it `canvas.history`. It would avoid fallback snapshots for current
  builds, but it adds a command field. It is left for later, if snapshot
  traffic shows up.

## Sources

- **How the design was made.** Three independent drafts (storage first,
  consistency first, smallest change) were merged, then reviewed by three
  adversarial passes (state sync; storage, size and rollback; build and
  tests). A second review of the revised record attacked the web rebuild
  rule, the room side, and completeness. It ran a simulation of the real
  reducer (scratchpad `rule-sim/`). This version answers both reviews:
  - the tab takes the room's history instead of inferring it;
  - the history state is explicit;
  - floor moves come from document changes;
  - fallback snapshots are coalesced;
  - the null-all is guarded;
  - corrected numbers, test rework and step 1 tests.
- **Third review.** `canvas.history` and the duplicate-ack rebuild had their
  own adversarial pass, which simulated them on the real reducer
  (scratchpad `rule-sim/adr11*.mts`, `history-size/`). Every earlier
  failure ended aligned. It found:
  - the copy not knowing the room's retired ids after a restart (fixed by
    `retired`);
  - the missing cap in step 1 (moved into step 1);
  - a cut history the room still held in memory (the trim);
  - the unbounded memory history (the point budget);
  - the reset ghost on today's build (no reset with a stroke open);
  - the offline new drawer (the forget);
  - the in-flight set in the fake-socket test, and a rollback keeping a
    stale copy (both fixed above).

  This version has not been reviewed again.

- Kleppmann, _Designing Data-Intensive Applications_, ch. 4, "Encoding and
  Evolution": older code rewriting records written by newer code. Found
  through the O'Reilly search on 2026-11-26; the chapter text was not read
  in this session.
- Cloudflare Durable Objects limits and pricing pages, read 2026-11-26.
