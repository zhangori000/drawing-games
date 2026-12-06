# Manual steps and credential status

The owner-only steps for Turnstile, Sign in with Google, phone alerts, the
deploy order and the custom-domain-or-paid-plan decision are in
`docs/operations/owner-setup.md`.

## What Orien must do now

**Nothing is required to preserve this code or run its automated checks.** The
repository, CI, and security scanning use the existing personal GitHub account.
No API key, cloud account, database, billing method, or AI provider is needed.

To use the local word-library console yourself:

1. Open Terminal.
2. Go to the repository root.
3. Run `corepack enable` once if `pnpm` is not available.
4. Run `pnpm install`.
5. Run `pnpm dev` and leave that terminal open.
6. Open `http://localhost:3000/admin/words` in your normal browser.
7. Use **Export backup** after meaningful edits. The current console saves only
   in that browser's local storage; clearing site data or changing browsers does
   not carry the catalog with you.

The console is a local authoring baseline, not production admin security. It is
not yet connected to live room word selection, and it must not be treated as a
shared multi-device source of truth.

## When the usage meter ships (ADR 0010)

Do these in order the first time this change is deployed.

1. **Check two numbers before merging.** No other branch may have taken
   wrangler migration tag `v3` (in `apps/realtime/wrangler.jsonc`) or ADR
   number `0010`. On 2026-11-25 every sibling worktree stopped at `v2` and
   at ADR 0008 or 0009. The meter's `usage_days` table gained
   `matches_ended` and `matches_finished` without an `ALTER`, because it
   has never been deployed. If an earlier build of this branch ever was,
   that table lacks the two columns, every meter read and write fails, and
   `/usage` answers 503 (read from the code, not run); it would need an
   `ALTER TABLE` first.
2. **Deploy realtime first.** The home page's free-plan line reads
   `GET /usage` from the realtime Worker. Run
   `pnpm --filter @drawing-games/realtime exec wrangler deploy`; it
   applies migration `v3`, which creates the `UsageMeter` object. Then open
   `<NEXT_PUBLIC_REALTIME_URL>/usage` in a browser and check that it answers
   JSON with a `matchesLeft` field. A web build that reaches users first is
   not broken: it gets a 404 and shows only the plain "free plan" line.
   Later changes: the web reads only `matchesLeft` and `resetsAtMs` and
   ignores every other key, so any other field can be added, changed or
   removed with realtime and web deployed in either order. Only a change to
   one of those two fields needs care: deploy web first with code that
   accepts both the old and the new shape, then realtime.
3. **Set `NEXT_PUBLIC_DONATION_URL` in Vercel, then redeploy.** In the
   Vercel project open Settings → Environment Variables, add
   `NEXT_PUBLIC_DONATION_URL` with an `https://` link for Production (and
   Preview if you want it there), and save. Next.js writes `NEXT_PUBLIC_`
   values into the browser bundle when it builds, so the change does nothing
   until the web project is redeployed. Only `https:` links are used;
   anything else, or a blank value (today's choice), leaves "Coffee money" as
   plain text. The value is public, since it ships inside the page.
4. **Compare `/usage` with the Cloudflare dashboard, weekly at first.** Open
   `<NEXT_PUBLIC_REALTIME_URL>/usage` (a browser may show a copy up to 60 s
   old). Its `day` is a UTC day. Compare `used.rowsWritten`,
   `used.rowsRead`, `used.doRequests`, `used.workerRequests` and
   `used.gbSeconds` with the dashboard's figures for the same UTC day: the
   Durable Objects page, then the namespace, then its Metrics tab, and the
   account's Workers usage. `used.doRequests` already counts each socket
   message as one request (`socketMessages` is also listed on its own), so
   compare that part with any WebSocket message figure the dashboard shows.
   Expect the meter to read a little low for rows and requests, and
   possibly high on a day many rooms were deleted (teardown is estimated).
   A room wake that hibernates within 15 s of its first count loses all of
   its counts (about 1 request and up to 7 rows written in a lobby, more in
   a room's first wake), and an isolate can lose up to 30 s. If `/usage`
   says 0 matches left, limited by `rowsWritten`, while the dashboard shows
   rows to spare, the meter's own write failed: look for
   `usage: meter write refused` in the Worker's logs. If the two differ by
   more than 15% over a week, revisit ADR 0010. Which charts the free-plan
   dashboard offers has not been checked.
5. **Usage alerts.** `docs/quality/cost-and-scaling.md` still asks for hard
   usage alerts. The Durable Objects pricing page links to spend management
   and email alerts; check which of them the free plan offers and turn on
   what it has.

## What Codex will ask for later

Only an intentional external integration creates manual credential work:

1. **First realtime deployment:** sign in to a Cloudflare account and choose the
   target account. Codex can prepare and verify the deployment command, but the
   browser login and any billing acceptance remain yours.
2. **Frontend deployment/domain:** choose the hosting account and domain. Codex
   can configure environment variable names without seeing secret values.
3. **Production admin accounts:** choose an authentication provider and initial
   admin identity. Authorization will be enforced again in every server-side
   mutation, not only by hiding a page.
4. **AI word generation:** approve a provider and spending limit, then create an
   API key in that provider's console. Store it in the deployment's secret
   settings—never in this repository or browser-visible environment variables.

When one of these milestones begins, the handoff must include exact URLs,
commands, environment-variable names, verification steps, expected cost tier,
and a rollback/revocation step. Until then, do not create keys speculatively.
