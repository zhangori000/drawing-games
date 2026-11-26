# Testing strategy

## Mental model

Testing is a risk portfolio. Each important failure should be caught by the
cheapest test that can observe it faithfully. Browser tests prove that the
assembled product works; they should not re-prove every scoring branch that a
millisecond domain test can explain better.

“Shift left” means discovering ambiguity and failure earlier while keeping
real-browser, real-runtime, and production evidence for risks that cannot be
faithfully moved left.

## Test layers

| Layer                | What it protects here                                                         | Tool                                           | Expected speed           |
| -------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------ |
| Example unit tests   | Named scoring, settings, phase, drawing, and word-validation cases            | Vitest                                         | Milliseconds             |
| Property tests       | Invariants over many generated values and command sequences                   | fast-check with Vitest                         | Milliseconds to seconds  |
| Contract fixtures    | Old protocol messages and server-snapshot compatibility                       | Zod plus checked-in v1 fixtures                | Milliseconds             |
| Runtime integration  | Durable Object transactions, WebSockets, persistence, dedupe, and eviction    | Cloudflare Workers Vitest pool                 | Seconds                  |
| Headless room runs   | Whole seeded matches with fake players and practice bots, and room invariants | `RoomDriver` over the game-core room reducer   | Seconds                  |
| Browser E2E          | A few critical multi-user and mobile layout journeys                          | Playwright browser contexts                    | Tens of seconds          |
| Nonfunctional checks | Latency, load, longevity, accessibility, and reconnect budgets                | Focused harnesses and real devices             | Pre-release or scheduled |
| Production learning  | Failures no finite suite predicted                                            | Metrics, traces, canaries, and recovery drills | Continuous after launch  |

## What to test at each layer

### Domain unit and property tests

Keep game rules framework-free and inject time or randomness. High-value
properties include:

- scores are bounded and never decrease when more authoritative time remains;
- duplicate commands have one semantic effect;
- legal command sequences never create an impossible phase or roster;
- drawer turns remain balanced within one turn;
- a chosen word is visible only to its authoritative active drawer;
- either team may solve first while the other retains exactly one scoring
  opportunity through the shared deadline;
- every word-replacement reason consumes one shared anti-abuse allowance;
- the Master collection equals the active playable catalog set, and failed
  imports leave both words and memberships unchanged;
- undo followed by redo restores the same drawing document;
- a tap remains one round, single-point vector stroke, while threshold-crossing input
  becomes a drag without creating another drawing object;
- malformed or out-of-order drawing operations cannot corrupt state;
- the same seed and command sequence produce the same result.

Generated failures must print their seed and shrink to a small counterexample
so they can be replayed and promoted to a named regression test.

### Protocol contract tests

Runtime schemas are compatibility contracts, not merely TypeScript types.
Every supported major protocol version keeps representative serialized client
and server fixtures. A new version must test:

- old client to new server;
- new client to old server when rollback can create that pairing;
- added, missing, unknown, null, and invalid values;
- ordering, duplication, stale sequence, and error behavior;
- explicit rejection of unsupported major versions.

Breaking changes use a parallel version and a measured retirement window. Do
not scatter nominal-version conditionals through game rules.

### Realtime integration tests

Run the room adapter in Cloudflare's Workers runtime, not a hand-written fake,
when testing transaction, WebSocket, alarm, storage, or eviction semantics.
Exercise:

- several sessions in one room and isolation between room codes;
- commit-before-broadcast ordering and monotonic room sequence;
- command retry deduplication and conflicting ID reuse;
- actor eviction/restart in every timed phase and after scoring/edit changes;
- stale socket replacement and reconnect snapshots;
- delayed alarms, malformed frames, bounded payloads, and slow receivers.

Restarts are reproduced in `room-writes.test.ts` under both evictions
(`hibernate` and `close`). Message order is checked with
`RoomSocket.indexOf` before `next()` or `domain()` consume the envelopes it
compares. `flood` and `sendInOrder` take the acks first; the room sends
each ack before its reset, and a reset and its snapshot are sent back to
back, so the reset is checked to sit right before the snapshot.

- 'undo and redo after the restart': an undo and a redo of work from before
  the restart each get the ack, then a `canvas.history.reset` right before a
  snapshot, both to the drawer only, and write only the log entry (3 rows).
  An undo and a redo sent back to back are both refused and resynced, so
  the room never redoes a step the drawer did not. A resent undo gets
  `duplicate` and no snapshot. An undo of a stroke drawn after the restart
  fans out, with no snapshot.
- 'resends': a stroke lost at the restart is cancelled for the drawer and
  the teammate, its end resets and resyncs the drawer before the cancel,
  and the batches write nothing (`NO_WRITES`). The same cancels, reset and
  resync, and `NO_WRITES`, hold when a batch acked before the restart is
  resent after a teammate woke the room. An erase of the lost stroke is
  cancelled with no reset and writes only its log entry. A lost stroke
  finished in one batch with a new one gets the drawer a reset right before
  the snapshot, and the room forgets the new stroke's undo step, so the
  next undo is refused and resynced. A resent begin rebuilds the stroke,
  with no cancel.
- The refused undo and redo and the lost-stroke cases timed out before the
  fixes, under both evictions. The back-to-back redo and every reset check
  failed when their fix was taken out.

Three pins run without an eviction. A flood of 221 batches of one stroke
is applied in order with no cancel, which pins the in-order processing
across `await commandSignature` that the cancel rule relies on. A drag the
full canvas refuses gets one correction and one snapshot with the reset
right before it, and the teammate gets no ops or reset about it. On a full
canvas, an undo sent right after a refused stroke (alone, or after an erase
in the same batch) is refused and resynced, and an undo in the same batch
as the refused stroke is refused too, so the room never undoes an older
stroke than the drawer meant.

Below them, `room-units.test.ts` covers `CanvasStore` refused undo and
redo, lost strokes, the memory of refused begins, the room forgetting its
history at every author resync (a cap refusal, the point cap abandoning a
stroke, a cancelled end, a refused undo or redo, and steps added later in
the same batch, but not a cancelled append), and `applyCanvasEffects`;
drawing-model `reducer.test.ts` covers `knowsStroke` and `forgetHistory`;
and web `canvas-store.test.ts` covers snapshots that drop other tabs'
unfinished strokes, keep the document and history when the document is
unchanged, keep this tab's own strokes, forget own ids once their strokes
finish, and, after a `canvas.history.reset`, take the rebuilt undo history
even when the document matches. Three web tests replay the streams a
restart produces. In the Clear and erase cases they check that the next
Undo removes the same step as the room. In the finished-lost-stroke case
they check that Undo and Redo are off: the tab's rebuilt history is empty,
as the room's is. Each fails with the reset switched off.
`room-client.test.ts` checks that the event reaches only its own canvas,
and `room-connection.test.ts` that an unknown domain event name is dropped,
which is what older web builds do with the reset.

The randomized scripted replay still sends undos and redos its own
reducer refuses, which a tab never sends (Undo and Redo are off then). Its player applies the room's rule: when
its reducer would refuse an undo or redo, it forgets its history at that op
and again at the end of the batch (`forgetHistory`), so its documents are
the ones the room must store. The rule matters only in the first pass,
since every batch with an undo or redo is answered `duplicate` after a
restart, and few seeds' final documents depend on it; the unit tests pin
the rule itself.

The realtime suite runs every file in one workerd runtime (`isolate: false`,
`maxWorkers: 1` in `apps/realtime/vitest.config.ts`), so Durable Objects,
fake clocks and the shared usage meter's day carry across files. Assert on
the object under test (its own tally or rows), not on a shared object other
files also write to. A scratch room that a unit test fills with values that
are not JSON on purpose (`withSql` in `room-units.test.ts`) deletes its
storage when the test ends: `usage.test.ts` later opens every room, and a
room that was evicted and reloaded in between would otherwise fail to load
and fail that file's setup, depending on file order and timing. `usage.test.ts` has to read the shared meter, so it first
deletes the alarms of rooms that earlier files left behind. Dozens are still
due within a minute, and one that fires under its far-future clock ends that
room's match and reports it on the test's day.

`@cloudflare/vitest-pool-workers` 0.18.4 is patched. Its
`createProxyPrototypeClass` wrapped the class prototype in one more `Proxy`
on every construction, and the Worker entrypoint is constructed on every
request, so each request made the next one slower. The suite took about
97 s, and a fresh runtime threw `RangeError: Maximum call stack size
exceeded` after about 2,100 requests. The patch wraps the prototype once, on
the first construction; the suite now takes about 20 s, and 3,000
back-to-back requests stay flat at about 0.2 ms each. It is recorded in
three places that must be committed together, or a frozen-lockfile install
fails: `patches/@cloudflare__vitest-pool-workers@0.18.4.patch`, the
`patchedDependencies` entry in `pnpm-workspace.yaml`, and the patch hash in
`pnpm-lock.yaml`. `apps/realtime/package.json` asks for exactly 0.18.4 (no
`^`), so a lockfile refresh cannot move past the patched version; port or
drop the patch when the pool is upgraded (by the ADR 0010 review's reading of its source, 0.23.0 still
wraps on every construction).

### Headless room runs

The room reducer is pure, so a test can play whole matches without a server or
a browser. `RoomDriver` in `packages/game-core/src/room/test-driver.ts` joins
fake players and practice bots, sends their word choices, drawings, guesses,
and disconnects as commands, advances server time, and checks the room
invariants after every step. Each room takes an explicit seed, so a run can be
replayed exactly.

Use this layer for fairness, secrecy, scoring, surrender, rematch, showdown,
and reconnect invariants. The property tests generate seeds and command
sequences on top of it and report the seed of a failing run. It deliberately
does not claim that canvas rendering or Safari focus works.

### Browser E2E

Use one isolated Playwright `BrowserContext` per fake player so cookies and
storage behave like separate devices. Keep only valuable user journeys:

1. fake drawers receive their selected words while guessers do not;
2. a wrong guess followed by another guess keeps the drawing viewport stable;
3. refresh/background/reconnect restores the current room and role;
4. drawing, object erase, undo, redo, and clear work through real controls;
5. mouse, pen, Android touch, and mobile WebKit touch all create a visible dot;
6. a local admin can create a collection, add a word, refresh, and recover the
   same stable catalog state; and
7. the critical flow passes in Chromium and mobile WebKit.

Use semantic roles and labels rather than CSS selectors. Create state through a
fast owned test driver instead of clicking through every setup screen. Wait on
observable readiness, never arbitrary sleeps. Capture a trace and screenshot
only on failure or first retry.

The current browser suite is a walking skeleton over the implemented room
surface. It must not be described as full realtime-game E2E until the web client
is actually wired through WebSockets to the authoritative room reducer.

## Feedback pipeline

### Local and commit gate

Run formatting, dependency boundaries, static analysis, types, unit/property
tests, protocol fixtures, runtime integration tests, and builds. This gate must
remain deterministic and fast enough to run before every push.

### Pull-request browser gate

Run the small Playwright suite after the fast gate succeeds. Public-repository
standard GitHub runners keep this from requiring a paid test service. A retry
may classify a failure as flaky, but a flaky result is still a defect to fix.

### Scheduled or pre-release gate

Run larger seed counts, load, longevity, mobile-browser, accessibility, and
reconnect/degraded-network scenarios. Promote a check to every pull request
when it becomes fast and reliable enough or protects a frequently changing
high-risk area.

### Production gate

Deploy gradually, observe user outcomes, and retain a recovery switch. Convert
escaped defects into a new specification partition, property, contract,
integration case, browser journey, or production fitness function.

## Anti-flake contract

- no wall-clock sleeps when a condition can be observed;
- inject clocks and random seeds below the browser;
- use a unique room, session, and command namespace per test;
- make setup and cleanup idempotent;
- never share mutable test accounts between parallel workers;
- keep tests independent of execution order;
- include seed, room code, browser, trace, and relevant logs on failure;
- quarantine only as short containment with an owner and removal condition;
- do not accept “passed on retry” as equivalent to a first-run pass.

## Adequacy and stopping rules

Line coverage is an investigation signal, not the goal. A feature is adequately
tested when its important behavior partitions, boundaries, state sequences,
contracts, integration assumptions, and user outcome each have proportionate
evidence.

Mutation testing is valuable for scoring, secrecy, and state-transition rules
once those modules stabilize. Start with a focused scheduled slice; do not slow
every commit by mutating the entire repository.

## Source lenses

This strategy applies the local synthesized notes for _Effective Software
Testing_, _Continuous Delivery_, _Building Evolutionary Architectures_, and
_Release It!_ Current tool behavior was checked against:

- [Playwright browser contexts](https://playwright.dev/docs/api/class-browsercontext)
- [Playwright web-server configuration](https://playwright.dev/docs/test-webserver)
- [Playwright best practices](https://playwright.dev/docs/best-practices)
- [fast-check](https://fast-check.dev/docs/introduction/)
- [Cloudflare Durable Object testing](https://developers.cloudflare.com/durable-objects/examples/testing-with-durable-objects/)
