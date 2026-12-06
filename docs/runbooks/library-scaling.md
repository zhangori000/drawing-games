# Runbook: when the community library gets busy

Written for the owner. Read it when an alert arrives or when `/admin/load`
shows anything other than Calm. The decision behind it is ADR 0017.

## What can go wrong

Every shared word pack lives in one Durable Object, the community library.
Every pack list, pack page, like, play, share and report goes through it, and
it handles them one at a time. Cloudflare gives one object "a soft limit of
1,000 requests per second". Past that, requests queue and then fail with
errors like:

```
Error: Durable Object is overloaded. Too many requests queued.
Error: Durable Object is overloaded. Requests queued for too long.
Error: Durable Object is overloaded. Too many requests for the same object within a 10 second window.
```

The idea board and the usage meter are single objects too, with the same
limit. Rooms and accounts are one object per room or per player, so they
never get near it.

On the free plan, a different limit bites much earlier: the daily caps of
100,000 Worker requests, 100,000 Durable Object requests and 100,000 rows
written. At 500 requests a second, 100,000 requests last 200 seconds. That is
why step 1 below comes first.

## What players see

Nothing about load, alerts or this page. When the library cannot answer, the
community pages say "Community word packs are not available right now." and
the idea board says "The idea board is not available right now." Games keep
working: rooms never call the library, and only adding a shared pack to a room
needs it. While writes are paused (step 4), sharing, likes, plays and reports
say "Posting, likes and reports are paused for a few minutes. Playing still
works."

## The levels

The gauge counts the requests each shared object handles and averages the last
10 seconds. The level comes from that average, as a share of the 1,000 a
second soft limit.

| Level    | 10-second average  | Alert                     | What to do                   |
| -------- | ------------------ | ------------------------- | ---------------------------- |
| Calm     | under 100 a second | none                      | nothing                      |
| Watch    | 100 to 249 (10%)   | quiet (ntfy priority low) | nothing yet; look once today |
| Heads-up | 250 to 499 (25%)   | ntfy priority high        | step 2: the list cache       |
| Wake up  | 500 to 799 (50%)   | urgent                    | step 3: start the migration  |
| Critical | 800 and up (80%)   | urgent                    | step 4: pause writes now     |

Each level alerts at most once an hour per object, and a lower level stays
quiet for an hour after a higher one went out. If the webhook fails, the same
alert is tried again 5 minutes later while the level lasts. On the free plan the usage
meter also alerts once a day per cap when today's use passes half (priority
high) and 80% (urgent). Every alert says which object, the rate, the share of
1,000 and the next step from this page, with full links to this page's
section and to `/admin/load`. On ntfy, tapping the alert opens `/admin/load`.

## How to read /admin/load

Open `/admin/load` on the web app and type the developer key (the
`ADMIN_KEY` secret, 32 characters or more) if asked. It is the same key as
`/admin/community`. A shorter key never opens the page; make one with
`openssl rand -base64 32` (`docs/operations/owner-setup.md`, section 1).

- **Each object's line**, for example "Community library: 12 of 1,000
  requests a second (1%)", is the 10-second average. The chip under it is the
  level, with what it means.
- **Busiest second today, last hour, last minute** are single seconds. They
  are spikier than the average; a busy second alone does not raise the level.
- **The 7-day strip** shows the busiest second of each UTC day, coloured by
  the level that second would be.
- **"Did not answer"** means the object did not reply to the page's check. A
  busy object may be overloaded right now; check the logs (below).
- **Free plan today** lists Worker requests, Durable Object requests, rows
  written and rows read against the free caps, with "Half used" or "Nearly
  used up" past 50% and 80%. They reset at midnight UTC.
- **Alerts** says whether alerts are on. "Send a test alert" sends one now.
- The page checks again every 10 seconds while it is open, and pauses after
  30 minutes, because each check costs a Worker request and a few object
  requests from the same daily caps. "Resume" starts it again.

The page lists the community library, the idea board and the usage meter, in
that order.

## Turning alerts on

1. Install the ntfy app on your phone.
2. Subscribe to a long random topic name: use the topic `/admin/load` suggests
   (`dd-alerts-` plus 16 random characters), made fresh in your browser.
   Anyone who knows the name can read the alerts, so do not use a guessable
   one.
3. In the project folder run
   `pnpm --filter @drawing-games/realtime exec wrangler secret put ALERT_WEBHOOK_URL`
   and paste `https://ntfy.sh/<that topic>`.
4. Open `/admin/load` and press "Send a test alert". Your phone should buzz
   within seconds.

A Discord webhook (`https://discord.com/api/webhooks/...`) or a Slack incoming
webhook (`https://hooks.slack.com/...`) works too; any other https address
gets JSON `{ level, title, body }`. To turn alerts off, run
`pnpm --filter @drawing-games/realtime exec wrangler secret delete ALERT_WEBHOOK_URL`.

## Deploying a settings change

The switches below are plain settings in `apps/realtime/wrangler.jsonc`
under `vars`. Change the value, then deploy:

```
pnpm --filter @drawing-games/realtime exec wrangler deploy
```

Use that exact command: `pnpm --filter ... deploy` without `exec wrangler`
runs pnpm's own `deploy` command instead of the script. A deploy takes about
a minute to reach every data center. Do not change these values in the
Cloudflare dashboard: the next deploy replaces dashboard values with the
file's.

In an emergency, one setting can be changed for this deploy only:

```
pnpm --filter @drawing-games/realtime exec wrangler deploy --var COMMUNITY_WRITES_PAUSED:on
```

The next plain deploy puts the file's value back, so also commit the file
change if it should stay.

## Step 1: on the free plan, the first real alarm is the daily cap

**When:** a "Free plan: ... at 50% of today's cap" alert, or any object at
Watch while `CLOUDFLARE_PLAN` is `free`.

1. In the Cloudflare dashboard open Workers & Pages, then Plans, and move to
   Workers Paid ($5 a month at the time of writing; usage past the included
   amounts is billed, so set a billing notification in the dashboard).
2. Set `"CLOUDFLARE_PLAN": "paid"` in `apps/realtime/wrangler.jsonc` and
   deploy.

**Effect:** the daily caps stop applying, so a busy day no longer stops the
site until midnight UTC. The free-plan alerts stop, and `/admin/load` shows
the caps for comparison only. The home page's "matches left today" line still
uses the free caps; that is a separate change.

## Step 2: heads-up, put pack lists in the edge cache

**When:** the library reaches Heads-up (250 a second).

1. The Worker must run on a custom domain first: the Cache API does nothing on
   `workers.dev`. If it is still on `workers.dev`, move it (add the domain
   under `routes` in `wrangler.jsonc` with `custom_domain: true`, set the web
   app's `NEXT_PUBLIC_REALTIME_URL` to the new address in Vercel and redeploy
   the web app, because its security headers are built from that address).
2. Set `"LIST_EDGE_CACHE": "on"` in `wrangler.jsonc` and deploy.
3. Watch `/admin/load` for a few minutes.

**Effect:** a pack list is the same for every visitor, so each Cloudflare data
center keeps each list for 20 seconds and answers repeats itself. Busy list
pages then cost the library about one request per list, per data center, per
20 seconds instead of one per visitor. Pack pages, likes, plays and shares
still reach the library. If the rate does not drop, the lists were not the
load; go to step 3.

## Step 3: wake up, take work out of the one object

**When:** the library reaches Wake up (500 a second), or stays at Heads-up
with the cache on. Open Claude Code and start here, in this order. Each choice
needs a new decision record with the measurement that forced it.

1. **Move likes and plays out of the library.** They are the writes that grow
   with players. Two ways:
   - _Batch plays at the front door._ Each Worker copy adds up plays in memory
     and sends one batched call every 10 seconds, the way usage is reported
     today. Plays then cost a few calls a minute instead of one each. A copy
     that shuts down before sending loses up to 10 seconds of plays, which is
     fine for a counter. Likes are harder to batch, because each one is a
     per-browser on/off.
   - _One small object per pack for likes and plays._ Each pack's counters
     live in their own object, which tells the library the totals now and
     then. The load spreads over many objects, but lists show counts that lag
     by up to that interval, and existing likes must be copied over once.
2. **Shard the packs.** Split them across N library objects by pack id, with
   a small index object that holds what search and lists need (title, topics,
   counts). Each object then gets about 1/N of the pack traffic. The cost:
   lists and search must go through the index or ask every shard, changing N
   later means moving packs, and the code gets noticeably more complex.
3. **Move the catalog to D1**, Cloudflare's SQL database. Lists and search
   become queries from the Worker and no longer wait in one object's queue,
   and D1 can serve reads from replicas. The cost: a new storage product
   (AGENTS.md asks for a decision record first), a one-time copy of every
   pack, D1's own limits and free-plan caps (check its pricing page), and
   writes still go to one primary database.

## Step 4: critical, pause writes while migrating

**When:** the library reaches Critical (800 a second), or players start
seeing "not available".

1. Deploy with `--var COMMUNITY_WRITES_PAUSED:on` (above), or set
   `"COMMUNITY_WRITES_PAUSED": "on"` in `wrangler.jsonc` and deploy.
2. Keep migrating (step 3). Turn it back to `"off"` and deploy when the rate
   is below Heads-up.

**Effect:** shares, edits, likes, plays and reports of packs, and idea posts,
likes and comments, answer "Posting, likes and reports are paused for a few
minutes. Playing still works." without reaching the objects. Reads keep working, and games are not
affected.

## Idea board

The same levels apply. Its lists carry a 20-second browser cache only, so at
Heads-up ask Claude Code to put idea lists behind the edge cache the way pack
lists are. At Wake up, plan moving likes and comments out of the board. At
Critical, `COMMUNITY_WRITES_PAUSED` pauses idea posts, likes and comments as
well.

## Usage meter

The meter takes a usage report from each Worker copy every 30 seconds and from
rooms, accounts and the library as they save. Its load grows with the number
of busy objects, not with players directly. If it gets busy, raise
`FRONT_DOOR_REPORT_EVERY_MS` in `apps/realtime/src/index.ts` and the objects'
usage flush delays, so each reports less often. If the meter fails, games keep
working; only the home page's estimate and `/admin/load` run low.

## Finding "overloaded" in Cloudflare's logs

- **Live:** run
  `pnpm --filter @drawing-games/realtime exec wrangler tail --format pretty`
  and watch for `community: request failed` or `ideas: request failed` with a
  message starting `Durable Object is overloaded`.
- **Afterwards:** in the Cloudflare dashboard open Workers & Pages, then
  `drawing-games-realtime`, then Logs (observability is on in
  `wrangler.jsonc`), and search for `overloaded`.
- A different message, "Your account is generating too much load on Durable
  Objects. Please back off and try again later.", is account-wide, not one
  object. Cloudflare says waiting briefly and retrying is safe for it.
- `load: an object did not answer` in the logs means `/admin/load` could not
  reach an object, which happens when it is overloaded.

## Pack words are stored twice for one release

Starting with the release that added `pack_words` (built 2026-12-06), each
pack's words are written to both
`packs.words` (the old place) and the `pack_words` table (the new one), and
pages read them from `packs.words`. The first start of that release copied
every pack's words into `pack_words` once and stored the marker
`words_copied` in `library_meta`; it does not drop the old column. That was
meant to keep a Worker rollback safe: the release before this one still
finds every pack's words where it expects them.

**But Cloudflare will not roll back across this release.** It also adds the
`SignInPointer` Durable Object class (migration `v5`), and Cloudflare
refuses a rollback across a Durable Object class change. So the undo for
this release is a fix-forward deploy, or pausing writes
(`COMMUNITY_WRITES_PAUSED`, step 4) while the fix is made. The double write still helps if old code is ever
redeployed by hand with migration `v5` kept and a `SignInPointer` stub
added, and it makes rollbacks to this release safe once a later release
that changes no Durable Object classes is live
(`docs/operations/owner-setup.md`, "Rolling back").

**Drop `packs.words` in a later release**, not before this release has run
in production long enough that you will not roll back past it. That release
must, in this order and in one migration:

1. Copy `packs.words` into `pack_words` for every pack once more (a rollback
   window may have written packs that only the old place has), using a new
   marker so it runs once.
2. Switch the pack read in `PackLibrary.read()` to `pack_words`.
3. Drop `packs.words` and stop writing it in `share()` and `change()`.

After that release a Worker rollback needs a point-in-time recovery of the
library's storage, so note the release date before deploying it.

## Sources

- Cloudflare Durable Objects limits page
  (developers.cloudflare.com/durable-objects/platform/limits/), read on
  2026-12-05: the 1,000 requests a second soft limit and the overloaded error.
- Cloudflare Durable Objects pricing page
  (developers.cloudflare.com/durable-objects/platform/pricing/) and Workers
  limits page (developers.cloudflare.com/workers/platform/limits/), read on
  2026-12-05: the free plan's daily caps (100,000 Worker requests, 100,000
  Durable Object requests, 100,000 rows written, 5 million rows read), reset
  at midnight UTC.
- Cloudflare Durable Objects troubleshooting page
  (developers.cloudflare.com/durable-objects/observability/troubleshooting/),
  read on 2026-12-05: the exact overloaded messages.
- ntfy publishing docs (docs.ntfy.sh/publish/), read on 2026-12-05: the
  `Title` and `Priority` headers and priorities `low`, `default`, `high`,
  `urgent`.
- The edge cache needing a custom domain comes from the community code's own
  note (apps/realtime/src/community/routes.ts) and Cloudflare's Cache API page,
  which says custom domains have working cache operations; Cloudflare's pages
  disagree about `workers.dev`, so check the effect after turning it on.
