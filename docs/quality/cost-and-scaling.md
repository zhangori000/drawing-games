# Cost and scaling plan

The first release should be cheap to operate and cheap to replace. Those are
different goals: a low monthly bill is not useful if every provider decision
leaks into game rules and makes a later move a rewrite.

## Spend ladder

### Stage 0: development

- Run the Next.js client, Durable Object emulator, headless room tests, and
  browser tests locally.
- Use the public GitHub repository and standard GitHub-hosted CI runners.
- Use the curated word bank; no AI account or API key is required.
- Do not provision a database, queue, cache, analytics vendor, or account
  provider yet.

### Stage 1: first playable deployment

- Deploy the web client on a free personal-project tier.
- Deploy the SQLite-backed room actor on Cloudflare Workers Free.
- Set hard usage alerts and treat a free-tier refusal as a visible capacity
  signal rather than silently losing room state.
- Measure the free plan from inside: every room, account actor and Worker
  isolate counts its own usage in memory and reports it to one `UsageMeter`
  object. `GET /usage` returns today's usage and an estimate of the matches
  left, and the home page shows that estimate in one line
  ([ADR 0010](../decisions/0010-free-plan-usage-meter.md)). Check it against
  the Cloudflare dashboard ([manual-steps.md](../operations/manual-steps.md)).
- Keep long-term accounts and global statistics out of the synchronous drawing
  path.

The free tiers are suitable for learning and private play, not a promise that a
popular or commercial game costs nothing. Provider limits and terms must be
rechecked immediately before deployment.

### Stage 2: pay for headroom without redesigning

Upgrade the existing hosting plans first. More room requests, storage, build
capacity, logs, and support should require configuration and billing changes,
not game-rule changes. The same protocol, room identity, tests, and application
artifacts continue to run.

### Stage 3: extract only the measured bottleneck

Consider another deployment boundary only when evidence shows that one part
needs a different scaling, availability, security, or release profile. Likely
candidates are public matchmaking, durable cross-room statistics, moderation,
or offline AI word-bank generation. Live stroke processing remains isolated
from all of them.

## Free-plan budget per match

Workers Free daily limits, as `FREE_PLAN_DAILY_LIMITS` encodes them:
100,000 Durable Object requests, 100,000 Worker requests, 13,000 GB-s,
5 million rows read and 100,000 rows written. The Durable Objects figures
were checked on the pricing page on 2026-11-25; the Worker request figure
was not rechecked. The meter assumes every limit resets at 00:00 UTC.

Rows written per room command, measured by `room-writes.test.ts`:

| Command                                                                    | Rows written                       |
| -------------------------------------------------------------------------- | ---------------------------------- |
| Drawing batch that begins or extends a stroke                              | 0                                  |
| Drawing batch that finishes a stroke on a stored canvas                    | 2 (match, canvas)                  |
| Erase, clear, or undo or redo that takes an id out of the document         | 5 (log 3, canvas 1, retired ids 1) |
| Undo or redo that only puts ids back (undo of erase or clear, redo of end) | 4 (log 3, canvas 1)                |
| Erase of a stroke still open on the room (a cancelled drag)                | 4 (log 3, retired ids 1)           |
| Append or end of a stroke lost at a restart (the room cancels it)          | 0                                  |
| Erase of a stroke lost at a restart, or an undo or redo the canvas refuses | 3 (log)                            |
| Guess                                                                      | 5                                  |
| Resend in the same object lifetime                                         | 0                                  |
| Resend of a finished stroke after a restart                                | 1                                  |

Undo and redo both run as whole batches there. Retired stroke ids have
their own row (`canvas_retired_strokes`), so a stroke end never rewrites
them and no legal canvas reaches the SQLite row cap. Putting an id back
leaves the stored retired list as it was; the list then reloads to the
same canvas, because loading takes the document and the list together as
the known ids (ADR 0010).

A default match (8 players, 6 rounds, 2 drawers flushing 20 times a second
while the pen moves) is modelled from those costs, not measured on a real
match:

- Rows written: about 70,000 before ADR 0010, when every drawing batch
  rewrote state and logged its command; about 4,500 now (about 60 erase,
  undo, redo and clear batches at 4 or 5 rows), plus about 1,600 estimated
  when the room is deleted. By rows alone that is about 1.4 matches a day before
  and about 22 now (about 16 counting the teardown estimate). Guesses are
  now the largest writer.
- Requests: about 12,100 incoming socket messages plus about 250 other
  Durable Object requests per match. Cloudflare applies a 20:1 ratio to
  socket messages "for compute requests billing-only" and does not say
  whether it applies to the free cap. The meter counts them 1:1
  (`SOCKET_MESSAGES_PER_FREE_REQUEST`), so requests bind at about 8 matches a
  day; at 20:1 rows would bind at about 22.
- `/usage` weighs `FALLBACK_MATCH_USAGE` (4,500 rows written, 50,000 rows
  read, 250 requests, 12,100 socket messages, 150 Worker requests, 750 s
  active, about 96 GB-s) as three finished matches and blends it with the
  last 7 days' finished matches. A per-match amount never falls below half
  the fallback, so cheap or abandoned matches can at most double the
  estimate, and each match still running is set aside from what is left,
  up to half of it, so idle matches can at most halve the line (ADR 0010).
- Doubling the web's 50 ms drawing flush interval would roughly halve the
  socket messages (about 15 matches a day at 1:1). It was considered and not
  taken; the interval now has a name, `DRAWING_FLUSH_INTERVAL_MS`.

## Migration seams already required

| Volatile choice                | Stable boundary                                                              |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Cloudflare room implementation | Versioned WebSocket protocol plus framework-free game rules                  |
| Room storage engine            | Versioned snapshots, compatibility fixtures, and actor-recovery tests        |
| Web hosting provider           | Standard Next.js build and environment-based realtime endpoint               |
| Authentication provider        | Room-scoped player identity independent of the socket or login account       |
| AI model/provider              | `WordBankGenerator` contract, deterministic validation, and curated fallback |
| Test browser or CI vendor      | Playwright/Vitest commands runnable locally without a hosted dashboard       |

These seams protect behavior, not vendor method names. A generic wrapper around
every vendor API would add indirection today without proving migration safety.

## Extraction triggers

An architecture change needs a measured trigger and an ADR. Examples:

- room command processing misses its p95 or p99 latency budget under the
  reference workload;
- one room approaches tested actor memory, message, or storage bounds;
- free-tier limits reject real traffic often enough to harm play (`/usage`
  and the dashboard show how close they are);
- public matchmaking needs cross-room queries and abuse controls;
- statistics retention or deletion requirements no longer fit room-private
  storage;
- an AI provider's quality, latency, or price fails the versioned evaluation
  set;
- one module needs independent availability or release cadence.

Until one of those triggers is observed, a modular monorepo and one room actor
per game code remain the lower-risk architecture.

## Manual work and credentials

No credential is required for the current local test suite. A human will be
needed only when an external system is intentionally enabled:

- Cloudflare login/token and account selection for the first realtime deploy;
- web-host linking and domain configuration for the first frontend deploy;
- authentication-provider configuration when accounts are implemented;
- an optional `NEXT_PUBLIC_DONATION_URL` in the web host's settings (a public
  link, not a secret);
- an AI provider key only after a provider adapter and its evaluation gate are
  approved.

Secrets belong in provider environment settings or ignored local files. They
must never be committed or placed in browser-visible configuration.

The current checklist and exact local admin instructions live in
[manual-steps.md](../operations/manual-steps.md).

## Current pricing references

Recheck these before creating a production account or entering billing data:

- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
