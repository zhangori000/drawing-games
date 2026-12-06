# ADR 0017: A load gauge, webhook alerts and prepared scaling levers for the shared objects

- Status: Accepted
- Date: 2026-12-05

## Context

ADR 0014 put every shared word pack in one Durable Object (the community
library) and every idea in another (the idea board), and said the way out was
known: an edge cache first, then splitting by key or moving to D1, each with a
measurement. Nothing measured how close either object was. The usage meter
(ADR 0010) is a third single object.

Cloudflare's limits page gives one Durable Object "a soft limit of 1,000
requests per second"; past it, requests queue and then fail with "Durable
Object is overloaded" errors (limits and troubleshooting pages, read on
2026-12-05). The owner wants to hear about it privately and long before that:
woken up at half the limit, so he can open Claude Code and migrate, with a
plan written down in advance. Players must never see any of it.

On the free plan the daily caps come first: 500 requests a second uses a
100,000-request day in 200 seconds. The security review of 2026-12-05
(finding 1) already names the free caps as the way the whole site can stop
for a day.

## Decision

### Count requests in each shared object

- `LoadGauge` (`apps/realtime/src/load/load-gauge.ts`) counts each handled
  request in memory, in a ring of per-second counters covering the last hour.
  A snapshot gives the 10-second average (`perSecondNow`, the current second
  included), the busiest second of the last minute, of the last hour and of
  the UTC day, and the hours with traffic since midnight UTC six days ago.
- **Levels**, judged on the 10-second average against 1,000 a second: calm
  under 10%, watch from 10%, heads-up from 25%, wake-up from 50%, critical
  from 80%. One busy second alone does not raise the level.
- **Storage:** one row per hour that had traffic (hour start, busiest second,
  requests) in a new `load_hours` table, written when the hour ends and kept
  14 days, so a restart or eviction keeps history. That is at most 24 rows
  written a day per object, and about as many again once a day when hours
  older than 14 days are deleted (a deleted row counts as a row written),
  against the free plan's 100,000. The current hour is also
  written the moment its busiest second first reaches a new level (at most
  four extra rows an hour, only under real load), so a burst is kept even if
  the object shuts down before the hour ends. A later lifetime adds only
  what it counted itself (busiest second by maximum, requests by sum). A quiet
  hour cut short by a shutdown is lost; it does not matter for this limit.
- A refused write (for example the daily rows cap) stays in memory and is
  tried again after a minute; the gauge never fails a request. A backlog is
  stored 30 hours per statement, because Cloudflare allows 100 bound values
  per query and each hour binds three.
- `LoadWatch` (`load/watch.ts`) wraps the gauge and the alerts for one object.
  It is a field of the object, so its two new tables are created when the
  object starts (`CREATE TABLE IF NOT EXISTS`, which never touches existing
  rows; tested from a usage meter stored by older code). `count()` runs where
  each handled request starts; the `loadSnapshot()` RPC used by the admin page
  does not count.
- Three objects carry one, listed in this order in `load/registry.ts`: the
  community library, the idea board and the usage meter.
  - **Community library:** `begin()`, which every public method calls,
    counts the request. The developer's own calls (`reported()`, `review()`)
    and `loadSnapshot()` do not count as load; `loadSnapshot()` still counts
    as a Durable Object request in the usage estimate, because Cloudflare
    bills every call.
  - **Idea board:** each public method counts at its start (list, lookup,
    comments, similar, post, remove, like, add and remove a comment). The
    developer's methods and `loadSnapshot()` do not.
  - **Usage meter:** `add()` and `today()` count; `adminToday()` and
    `loadSnapshot()` do not.
- `/admin/load` calls only `loadSnapshot()` on each object and `adminToday()`
  on the meter. A test checks this through fake bindings that record every
  method called, and another spies on each object's counter while calling
  those methods directly. Neither depends on timing: the earlier test that
  compared the meter's gauge before and after five page loads failed when
  another test's usage report reached the shared meter in between.

### Alert through one optional webhook

- `sendAlert` (`load/alerts.ts`) posts to the `ALERT_WEBHOOK_URL` secret, only
  over https: ntfy.sh gets plain text with `Title` and `Priority` headers
  (`urgent` for wake-up and critical, `high` for heads-up, `low` for watch);
  Discord gets `{ content }`; Slack incoming webhooks get `{ text }`; any other
  address gets `{ level, title, body }`. A 5-second deadline covers the answer
  and its body. It never throws, and its warning names the service but never
  the address, which is a secret.
- Alerts leave the object through `ctx.waitUntil`. Each level goes out at most
  once an hour per object, and a lower level stays quiet for an hour after a
  higher one. The cooldown is stored (`alert_cooldowns`, one row written per
  alert), so a restart does not repeat it.
- **A failed send is tried again after 5 minutes, not after the full
  cooldown** (`FAILED_ALERT_RETRY_MS`). The cooldown is recorded before the
  send, so a second request cannot send the same alert while the first is on
  its way; when the webhook fails, `AlertCooldowns.send()` puts the cooldown
  back as it was and stores a `failed:<key>` row that holds that alert (and,
  for load, every lower level) back for 5 minutes. A failure costs two more
  rows written. The free-plan alerts use the same rule, so a lost 80% alert
  comes back in 5 minutes instead of the next day.
- **A failed read of the stored cooldowns is not kept.** The rows are read
  once per object lifetime, but only a read that worked is cached. After a
  failed one, the object answers from what it recorded itself in this
  lifetime and reads again a minute later (`COOLDOWN_READ_RETRY_MS`), so a
  passing storage error cannot make every old alert look unsent for the
  rest of the object's life.
- Each alert names the object, the rate, the share of 1,000 and the next step
  from `docs/runbooks/library-scaling.md`. Since the 2026-12-06 review every
  alert carries full links, because a bare path cannot be tapped on a phone:
  the runbook section on GitHub, and the live numbers page built from the
  first `ALLOWED_ORIGINS` entry (`load/links.ts`). ntfy also gets that page
  as its `Click` header, so tapping the notification opens it. The runbook
  link opens at the named section (GitHub's heading anchor, made from the
  heading text by `githubHeadingAnchor`); a test reads the runbook and fails
  when a heading the alerts link to is renamed.
- The community library also alerts when reports hide more than 10 packs in
  a day (at most once an hour), and when the day's sharing passes half and reaches the 300-pack
  cap (ADR 0014). Those alerts link to `/admin/community`.
- **Free plan:** while `CLOUDFLARE_PLAN` is `free`, the usage meter compares
  today's Worker requests, Durable Object requests, rows written and rows read
  (the home page's estimate, ADR 0010) with the free caps at most once a
  minute, reading only today's row. It alerts once a UTC day per cap at half
  (priority high) and at 80% (urgent); a cap that jumps past 80% gets only
  the 80% alert.
- This webhook is the only new outside service. The owner chose it, and it is
  optional: with the secret unset nothing is sent and nothing breaks.

### A private page

- `GET /admin/load` (admin key, `adminRead` limit) returns each gauged object
  with its level and share of the limit, today's free-plan use against each
  cap, whether alerts are on (and which service, never the address), and the
  thresholds. An object that does not answer is marked as such, since that
  can itself mean it is overloaded. `POST /admin/load/test-alert` (admin key,
  `alertTest` limit, no body) sends a test alert titled "Test alert from Dual
  Draw" and says whether the webhook took it. Without the key both answer
  404, like every developer endpoint. Both take their rate limit before the
  key check, so guesses at the key are slow (review F9).
- The web page `/admin/load` uses the same key flow as the other developer
  pages. It refreshes every 10 seconds while visible and pauses after 30
  minutes, because each check costs a Worker request and a few object
  requests from the same daily caps.

### Levers prepared, not pulled

- `LIST_EDGE_CACHE` keeps pack lists in each Cloudflare data center's cache
  for 20 seconds. It needs the Worker on a custom domain.
- `COMMUNITY_WRITES_PAUSED` sheds shares, edits, likes, plays and reports, and
  idea posts, likes and comments, while reads keep working.
- Moving likes and plays out of the library, sharding packs by id behind an
  index object, and moving the catalog to D1 are written up with their costs
  in the runbook. Each needs its own decision record with the measurement
  that forced it.

## Consequences

### Positive

- The owner hears about load at 10%, 25%, 50% and 80% of the per-object
  limit, and about free caps at 50% and 80%, with the next step in the alert.
- History survives restarts for about 48 rows written a day per object (24
  hours stored, and the same hours deleted 14 days later).
- No cache, no new storage product and no new deployable now; the switches
  cost nothing while off.

### Negative

- Counting adds a little work to every request of each gauged object (a
  counter, and a sum of ten counters for the alert check).
- The gauge sees only requests the object handles. Requests Cloudflare
  refuses before they reach it are not counted, so at overload the logs, not
  the gauge, are the truth; the page says "Did not answer" then.
- The levels are a share of a documented soft limit, not a measured one. Real
  trouble may start earlier if requests are slow.
- Alerts depend on a third-party service the owner picks; if it is down, the
  alert is tried again every 5 minutes while the level lasts (a warning stays
  in the logs each time).
- The free-plan alert lags by up to a minute and uses the home page's
  estimate, which can differ from Cloudflare's own count (ADR 0010).

## Why no cache or new storage now

At today's traffic (a few dozen matches a day on the free plan) the library is
nowhere near 10% of the limit, and the free caps would stop the site long
before it got there. An edge cache needs a custom domain and makes lists up to
20 seconds stale; sharding and D1 add lasting complexity and, for D1, a new
storage product. AGENTS.md asks for a measured need first; this record
provides the measurement, and the runbook says which lever to pull at which
reading.

## Revisit when

- any object reaches Heads-up, or a free cap passes 80% on two days in a
  week;
- the site moves to the paid plan (the free-plan alerts then stop, and the
  home page's estimate needs its own change);
- Cloudflare changes the per-object limit; or
- alerts turn out noisy enough to be ignored.

## Sources

- Cloudflare Durable Objects limits page
  (developers.cloudflare.com/durable-objects/platform/limits/) and
  troubleshooting page
  (developers.cloudflare.com/durable-objects/observability/troubleshooting/),
  read on 2026-12-05: the soft limit, the overloaded messages and the 100
  bound parameters per query.
- Cloudflare Durable Objects pricing page
  (developers.cloudflare.com/durable-objects/platform/pricing/) and Workers
  limits page (developers.cloudflare.com/workers/platform/limits/), read on
  2026-12-05: the free plan's 100,000 Worker requests, 100,000 Durable Object
  requests, 100,000 rows written and 5 million rows read a day, reset at
  midnight UTC.
- ntfy publishing docs (docs.ntfy.sh/publish/), read on 2026-12-05: headers
  and priorities.
- Cloudflare Workers Cache API page, read on 2026-12-05: cache contents stay
  in their data center, and custom domains have working cache operations.
- An O'Reilly search for alerting and capacity guidance returned titles only
  (The Art of Capacity Planning, 2nd edition, by Kejariwal and Allspaw;
  Effective Monitoring and Alerting by Ligus); their contents were not read,
  so nothing here rests on them.
