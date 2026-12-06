# ADR 0016: Origin lock, Turnstile, and outside checks for passwords

- Status: Accepted
- Date: 2026-12-05

## Context

The security review of 2026-12-05 (`docs/security/2026-12-05-review.md`)
found that any website could use its visitors' browsers to call the game
server (finding 7). CORS allowed every origin and the server read any content
type, so a hostile page could send logins, plays, likes and reports from its
visitors' home addresses. Each visitor brings a fresh address, which gets
around the per-address rate limits. ADR 0006 allowed every origin because
bearer tokens carry no ambient authority; that still holds for stolen
sessions, but it missed the borrowed-browser problem, which needs no session
at all.

The review also asks for a bot check on the community and sign-in paths
(findings 2 and 5) and a check of new passwords against known leaks
(finding 3). Both need a service outside this project, and AGENTS.md asks for
a decision before adding one.

## Decision

### Origin lock at the front door

- `ALLOWED_ORIGINS` (a `vars` entry in `wrangler.jsonc`) lists the exact
  addresses a browser may call from, today `https://drawing-games.vercel.app`.
  Matching is exact: no wildcards and no suffix rules, because anyone can
  create `drawing-games-evil.vercel.app`.
- A request from an origin that is not on the list gets `403` with
  `{ code: 'ORIGIN_NOT_ALLOWED' }` for a preflight (`OPTIONS`), every method
  other than `GET` and `HEAD`, and every WebSocket upgrade (a room socket
  opened by another site would otherwise act inside a room). `GET` and `HEAD`
  are still served, without `Access-Control-Allow-Origin`, so the browser hides
  the answer from the other site's page.
- An allowed origin gets `Access-Control-Allow-Origin` with its own address.
  Every answer except a WebSocket handshake carries `Vary: Origin`, so a cache
  never hands one site's answer to another. The headers are added once, in
  `index.ts`; routes no longer set CORS headers.
- A request with no `Origin` header passes. Scripts, servers and tests send
  none, and a hostile page cannot make a browser leave it off a write. The
  lock is about borrowed browsers, not scripts: a script can write any
  `Origin` it likes, so rate limits and Turnstile deal with scripts.
- **Only JSON bodies are read.** A browser sends `text/plain`, form and
  untyped bodies to another site without asking first (no preflight).
  Current browsers still put an `Origin` header on such a write, and the lock
  refuses it, but the server should not rest on that one header: older
  browsers left it off form posts (from memory, not re-checked for this
  record). Every body that is not `application/json` (a `charset` parameter
  is fine) is refused with `415`. A JSON body forces the preflight, and the
  preflight is refused.
- **Local development is the exception.** With `DEV_TOOLS` on (`pnpm dev`),
  any origin is allowed, because phones test over the local network from
  addresses like `http://192.168.1.20:3000`.
- **Vercel preview deployments are blocked on purpose.** A preview runs an
  unreviewed branch and has its own address, and only a pattern could cover
  them all. To try a preview against the real server, add its exact address
  for the session and remove it after, or point the preview at a separate
  Worker. The end-to-end tests start their own Worker without developer
  tools, so that command has to pass the test web address, for example
  `--var ALLOWED_ORIGINS:http://127.0.0.1:3100`.
- **Admin in local development comes from this computer only.** With
  `DEV_TOOLS` on, admin access needs a loopback `CF-Connecting-IP` (or none);
  a phone on the same Wi-Fi no longer gets it. Wrangler keeps a
  `CF-Connecting-IP` header the client sent itself, so a script on the same
  network can still claim to be `127.0.0.1`; a browser page cannot, because
  CORS does not allow that header. On a network you do not trust, keep the dev
  server on this computer or use an `ADMIN_KEY` in `.dev.vars`. Open the admin
  pages at `localhost`: opened by this computer's Wi-Fi address, its own
  requests arrive from that address and are refused too.
- **The admin key in the browser** stays in `localStorage` for 30 days from
  when it was typed, and each admin page (`/admin/load`, `/admin/community`,
  `/admin/ideas`) has a "Forget key" button
  (`apps/web/src/lib/admin-key.ts`). The review suggested keeping it for the
  browser tab only; this keeps it longer so it is not typed on every visit.

### Turnstile for actions bots like

- Cloudflare Turnstile checks that a person is at the keyboard, usually with
  no puzzle. The web app shows the widget and sends its token; the Worker
  checks it with Cloudflare's `siteverify` (`apps/realtime/src/turnstile.ts`).
- It is optional until the owner creates a widget: with `TURNSTILE_SECRET`
  (a secret) empty, every check answers "not configured" and the request goes
  through. The site key goes to the web app as a public variable.
- A token that is missing or longer than 2,048 characters fails without a
  call. Cloudflare's answer must say `success: true`; its host name, when
  given, must be one of the hosts in `ALLOWED_ORIGINS` (any host with
  developer tools on, which Cloudflare's test keys need: they always answer
  `example.com`); and its action, when both sides name one, must match.
- **Fail open on an outage, as `unverified`.** A network error, no answer
  within 5 seconds, a `5xx`, an unreadable answer, or Cloudflare's own
  `internal-error` code answers `unverified` (not `passed`) and logs a
  warning. Every place that only needs "not refused" (`turnstileAllows`) lets
  it through: a Cloudflare outage must never stop people from sharing a pack,
  signing up or signing in, and rate limits still apply while it lasts. No
  answer opens the account-wide sign-in lock, `passed` included (ADR 0015,
  decision b), so an outage cannot be used to skip it. A refused secret
  (`invalid-input-secret`) fails the check and logs an
  error, so a typo in the secret is noticed instead of switching the check
  off quietly.
- **Where it is asked for:** sharing a pack, reporting a pack, posting an
  idea, signing up, and signing in after repeated failed logins. New
  browsers wait out the account-wide lock: solved checks can be bought, so a
  passed check does not open it. A browser that signed in before skips the
  lock, and passkeys and Google never meet it (ADR 0015, decisions b and o).
- **The form says "tap again", not "finish the check".** The widget runs in
  interaction-only mode, so it usually shows nothing. When the server asks
  for the check, the form says "One more step: checking you're a person. Tap
  Log in again." When the widget cannot load, the form says so and loads it
  again on the next tap instead of refusing forever.

### Have I Been Pwned for new passwords

- When a password is set (sign-up and password change), the Worker hashes it
  with SHA-1 and sends only the first 5 hex characters of the hash to
  `https://api.pwnedpasswords.com/range/<prefix>`. The answer lists every
  leaked hash with that prefix; the Worker compares the rest of the hash
  locally. The password, its full hash, and the player's username never leave
  the server.
- Requests send `Add-Padding: true`, so every answer holds 800 to 1,000
  entries and its size does not give the prefix away. Padded entries have a
  count of 0 and are ignored.
- A password found in a leak is refused with a plain message asking for a
  different one. If the service is down or slow, the check is skipped (fail
  open); the length rules still apply.
- No key, no account and no rate limit are involved. The accounts work builds
  this check; this record only allows the outside call.
- Since the 2026-12-06 review the same check also runs when a password is
  added to an account without one, and after each successful password
  sign-in, where a leaked password is not refused but the player is asked
  to change it (ADR 0015, decision p).

### Settings

`wrangler.jsonc` holds the plain settings: `ALLOWED_ORIGINS`,
`WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS`, `GOOGLE_CLIENT_ID` (empty means Sign in
with Google is off), `CLOUDFLARE_PLAN`, `LIST_EDGE_CACHE` and
`COMMUNITY_WRITES_PAUSED`. `TURNSTILE_SECRET`, `ALERT_WEBHOOK_URL` and
`ADMIN_KEY` are secrets, set with `wrangler secret put`, and never go in the
file. `ADMIN_KEY` must be 32 characters or more (`openssl rand -base64 32`);
a shorter one never grants access.

## Consequences

### Positive

- Another website can no longer turn its visitors into anonymous writers,
  and cannot open room sockets in their name.
- Turnstile and the leak check cost nothing until switched on, and an outage
  of either never blocks play.
- No password and no full password hash leaves the server.

### Negative

- Every new web address (a custom domain, a preview to test) needs an
  `ALLOWED_ORIGINS` change and a deploy. Moving to a custom domain also means
  changing `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGINS` (ADR 0015).
- Two new outside services, Cloudflare `siteverify` and Pwned Passwords. Each
  check is one outbound request and adds its time to the action it guards.
- Failing open means a Cloudflare outage also switches off the bot check for
  its length.
- The web app loads Turnstile's script from `challenges.cloudflare.com`; a
  Content-Security-Policy has to allow it.
- Local admin access on a shared network still trusts a header a script can
  forge (see above).

## Revisit when

- the site moves to a custom domain, or previews need to talk to production;
- bots solve Turnstile at a rate the rate limits do not absorb; or
- an outage shows that failing open let through abuse worth a stricter rule.

## Sources

- Cloudflare, "Server-side validation" and "Testing" for Turnstile
  (developers.cloudflare.com/turnstile/get-started/server-side-validation/ and
  /turnstile/troubleshooting/testing/), read on 2026-12-05: endpoint, form or
  JSON body, 2,048-character tokens, error codes, test keys answering
  `example.com` with no action.
- Have I Been Pwned API v3, Pwned Passwords section (haveibeenpwned.com/API/v3),
  read on 2026-12-05: range endpoint, 5-character prefix, `Add-Padding`, no
  key and no rate limit.
- Which requests skip the CORS preflight (the CORS-safelisted content types
  `text/plain`, `application/x-www-form-urlencoded` and `multipart/form-data`)
  comes from the Fetch standard; it was not re-read for this record.
- O'Reilly searches returned only titles, among them _API Security in Action_
  (Madden, Manning 2021) and _Web Application Security_, 2nd edition (Hoffman,
  O'Reilly 2024); no chapter was read for this record.
