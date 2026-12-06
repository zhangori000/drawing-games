# ADR 0014: Community word packs and the idea board

- Status: Accepted (2026-11-29). Built on a working branch, not committed
  and not deployed when this record was written.
- Date: 2026-11-29

## Context

The owner asked (2026-11-28) for the two features already designed on the
"study sets and folders" canvas to be built, and gave free rein on how the
"online publishing" should work:

- **Community word packs.** A player shares one of their My words packs.
  Anyone can search shared packs, sort them (most played, newest, most
  liked, trending), filter by topic, "with definitions" and "kid-friendly",
  play one in a room, or save a copy. Anonymous by default.
- **Idea board.** Players post ideas, like them and comment. Anonymous
  unless a signed-in player chooses to show a username. Similar ideas can
  be merged: the app suggests pairs and the developer approves.

Both are the first data in this project that is shared by everyone and
outlives a room. Until now every durable object was either one room or one
account, and AGENTS.md forbids adding a database, queue, cache, AI provider
or service without a measured need.

## Decision

### Storage: two singleton actors in the existing worker

- `PackLibrary`, addressed by the fixed name `library`, and `IdeaBoard`,
  addressed by the fixed name `ideas`. Both are SQLite-backed Durable
  Objects in `apps/realtime` (migration tag `v4`). No new database, queue,
  cache, service or dependency.
- Each holds its whole feature, so a like, a report, a merge and the
  counters they change happen in one place, in order, inside one
  transaction. Lists are served from stored counters through indexes and
  paged by offset.
- The wire shapes live in `packages/protocol` (`community.ts`, `ideas.ts`)
  as zod schemas, used by the worker to refuse bad input and by the web app
  to read answers.

### Identity without accounts

- Each browser makes a random id once (`dd.device.v1` in localStorage) and
  sends it as the `X-Device` header. The worker stores only its SHA-256
  hash. It is used to count one like, one play per day and one report per
  browser, and to cap how much one browser can post in a day.
- Sharing a pack returns an **owner key**, once. The browser keeps it on
  the local pack; the worker stores its hash. Changing or un-sharing a pack
  needs the key. A browser that loses its storage loses control of the
  pack; the developer can still remove it.
- A username is shown only when the poster asks for it and the request
  carries a valid account token. A name sent by the client is never
  trusted.

### Moderation, with no AI

- Text is checked against a small blunt word list (`moderation.ts`, with
  look-alike letters folded) before it is stored. A refusal names no word.
- Any player can report a pack. Reports from three different networks hide
  it until the developer restores, hides or removes it at
  `/admin/community`. A pack the developer cleared is not hidden again by
  the same reports. Since the 2026-12-06 review (F5) each network's reports
  count towards hiding only for 5 different packs a day, and more than 10
  packs hidden by reports in a day sends the developer an alert with a
  link to `/admin/community` (a day, not an hour, so hiding a few packs
  every hour cannot stay under it; third review,
  R2-report-hide-alert-paced-under). One network with a few addresses can no longer
  empty the library. Popular packs need the same 3 networks as any other:
  the extra networks once asked of them let a crowd of made-up plays and
  likes shield a pack from reports (second 2026-12-06 review, F6;
  `PACK_LIBRARY_LIMITS` in `community/pack-library.ts`).
- Sharing has a site-wide cap of 300 new packs a day and 10 per network.
  Once 150 are used in a day each network may share only 3 (review F10),
  and the developer gets an alert at half and at full.
- The developer pages and endpoints need `ADMIN_KEY` (a worker secret of 32
  or more characters, compared in constant time; 16 until the 2026-12-06
  review, finding F9) or local `DEV_TOOLS`. Without it they answer 404, so
  their existence is not advertised. Each developer route takes a
  per-address rate limit before it checks the key, so guesses are slow.
- Idea look-alikes use plain word overlap (`ideas/similarity.ts`): 0.15 to
  show "Looks like these" while a player types, 0.33 to suggest a merge.
  Synonyms are not caught; that is accepted. A merge only re-points likes
  and comments, so it can be undone exactly.

### Playing a shared pack

- A shared pack is not a new kind of room setting. The host's browser
  fetches it and puts its words into the room's existing custom words, so
  the room server, its limits and its rules are unchanged.
- "Play in a room" opens a new room with `?pack=<id>`. The lobby adds the
  pack once. When the room had no words of its own and the pack is big
  enough to draft from, the room plays only that pack; when the pack is too
  short for Frenzy, the room is set to Normal so it can start.
- Plays are counted once per browser, per pack, per day. Trending is plays
  in the last seven days.

## Consequences

- **One actor is one thread.** Cloudflare's guidance warns that a single
  global Durable Object can become a bottleneck, and each has a storage
  cap (10 GB on the paid plan, from a search summary of the docs, not the
  limits page itself). At this project's size (a free plan with room for a
  few dozen matches a day) that is far away, and unauthenticated reads are
  cacheable for 20 seconds on the idea board.
- **The way out is known.** If either actor gets slow: put list reads
  behind the edge cache first; then split by key (packs by topic or by id
  prefix, with a small index actor for search), or move that feature to D1.
  Either needs a new decision record with the measurement that forced it.
- **Abuse is slowed, not stopped.** A browser id can be thrown away, so the
  caps are per address as well (`client-limits.ts`). A determined person
  can still post rubbish; reports and the developer pages are the backstop.
- **The usage meter.** `PackLibrary` reports its rows and requests to the
  free-plan meter (ADR 0010). `IdeaBoard` does not yet, so the homepage
  estimate does not count it.
- **Not done here.** Account sync of My words across devices, and showing
  shared packs made by a signed-in player on their profile.

## Sources

- Cloudflare Durable Objects documentation, read through web search
  summaries on 2026-11-28 (the singleton warning and storage limits).
- An O'Reilly search for guidance on singleton actors returned only general
  titles (Designing Data-Intensive Applications on partitioning); nothing
  specific was used.
