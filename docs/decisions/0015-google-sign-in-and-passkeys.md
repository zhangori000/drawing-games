# ADR 0015: Sign in with Google and passkeys on the existing accounts

- Status: Accepted
- Date: 2026-12-05

## Context

Quick accounts (ADR 0006) have a username and a password, no email and no
recovery. The owner wants two more ways to sign in, Sign in with Google and
passkeys, and wants accounts to hold up against automated attackers: scripts,
possibly driven by capable AI models, that read the public client code, send
thousands of requests from rotating addresses, and build convincing phishing
pages.

Passwords are the weak point against that attacker. A password can be
guessed, reused from another site's leak, or typed into a fake page. A passkey
cannot: the browser only releases a passkey's signature to the site address it
was made for, and the server stores only a public key, so a leak of the
server's data gives an attacker nothing to sign in with. Sign in with Google
hands the password problem to Google, which already runs bot and phishing
defenses, and gives players a way back into an account when they forget a
password, without this project storing an email address.

Accounts are addressed by username (`user:<name>`). Google and passkeys do not
start from a username: Google gives a stable account number (`sub`), and a
passkey login gives a credential id. Both need a way to find the account.

## Decision

Keep accounts in `AccountActor` (ADR 0006) and add both methods there, with
small pointer objects for lookup.

- **Pointer objects instead of a global index.** A Durable Object named
  `google:<sub>` holds the account id it belongs to; one named
  `passkey:<credential id>` does the same for each passkey. Linking writes the
  pointer first and the account second, and the account is the source of truth
  when they disagree. This keeps the ADR 0006 property that every lookup goes
  to its own object, so there is no single object every sign-in waits on.
- **Google.** The web app shows Google's own button (Google Identity Services)
  and sends the ID token it returns to `POST /accounts/google`. The Worker
  verifies the token's signature against Google's published keys
  (`https://www.googleapis.com/oauth2/v3/certs`, cached; see the
  implementation notes), and checks that `aud` is our client id, `iss` is
  `accounts.google.com` or `https://accounts.google.com`, `exp` has not
  passed, and the token's nonce matches the one this browser asked for (as
  built, Google gets the nonce's SHA-256; see stage 3 below). The
  account key is `sub`, never the email, because Google says an account can
  change its email over time. The email is not stored.
- **Passkeys.** Registration and sign-in use the WebAuthn standard, verified
  on the Worker. Per passkey the account stores the credential id, public key,
  sign counter, transports, a nickname and when it was last used. The relying
  party id is the web app's host name and the expected origin is its exact
  address. Every challenge is random, single-use and expires after five
  minutes. Sign-in is usernameless: the browser offers the passkeys it has for
  this site.
- **Methods, not a password, define an account.** An account may have any mix
  of password, Google and passkeys, and must keep at least one. Once it has a
  passkey or Google, the owner may remove the password, which leaves nothing
  to guess.
- **Changing sign-in methods needs a fresh sign-in.** Adding or removing a
  method, and signing out other devices, require a sign-in within the last
  10 minutes. A stolen session token alone cannot lock the owner out.
- **Recovery is another method.** No email recovery. The account page asks
  players with only one method to add a second one.

### Groundwork already built (security review findings 2, 3 and 4)

- Each session stores `authenticated_at_ms`, the time of its real sign-in.
  Sessions made before it existed get a time just older than a fresh
  sign-in, taken when the migration runs (decision a below). The column
  may be empty in every account, new or old, so a Worker rolled back to
  before it can still sign people in; an empty value also counts from when
  the session was made. A session ends 60 days after that sign-in however
  often it is used, as well as after 180 idle days.
- A sign-in is fresh for 10 minutes (`FRESH_SIGN_IN_MS`). Changes that need a
  fresh sign-in answer `403` with code `REAUTH_REQUIRED`
  (`requireFreshSignIn` in `apps/realtime/src/accounts/fresh-sign-in.ts`);
  the web app asks for the password again, which starts a new session and
  signs out the old one. Signing out other devices already uses it.
- Changing the password (`POST /accounts/me/password`) checks the current
  password instead, so it needs no fresh sign-in and counts as one. It signs
  out every other session. A wrong current password counts as a failed
  sign-in, and the sign-in locks apply: the per-network lock, and the
  account-wide lock for a browser the account does not know. The form has no
  human check, so such a browser waits the lock out. A stolen session
  therefore cannot guess the password faster than the sign-in form allows.
- A sign-in that was still checking the old password when a password change
  was saved is refused, so no session made from the old password outlives
  the change.
- `GET /accounts/me/security` lists the methods present (password, passkey
  count, Google), the number of sessions, and whether this sign-in is fresh.
- Browsers that proved the password (their hashed `X-Device` id, newest 20)
  skip the account-wide lock; a password change or signing out other devices
  forgets every browser but the one that asked. Since decision u only
  sign-up, a password sign-in and a password change make a browser known.

### Decisions settled at integration (2026-12-06)

The reviews left these to the owner; each is now built and tested.

- **a. Old sessions get almost 60 days from the account's first use after
  the deploy, and never count as fresh.** The migration fills an empty
  `authenticated_at_ms` with the time it runs minus 10 minutes and 1 ms
  (`signInTimeForSessionsStoredBeforeItMs` in `accounts/schema.ts`), not
  with the session's creation time, so the first deploy signs nobody out and
  players without a recovery method have almost 60 days to add a passkey.
  Each account is its own Durable Object, so the migration runs when that
  account is first opened after the deploy, not at the deploy itself: an
  account left idle for 150 days migrates on day 150, and its old sessions
  then last until about day 210, still never past the 180-day idle limit.
  The stamp is deliberately older than a fresh sign-in. The first request to
  open an account may come from whoever holds an old token, possibly a
  stolen one, and a fresh stamp would let that token add a passkey, link
  Google, sign the owner out or remove the password straight away. Such a
  session must sign in again first, like any other. The migration only
  touches empty values, so running it again changes nothing (tests "giving
  each 60 days from the migration" and "never lets a session stored before
  the sign-in time was kept count as a fresh sign-in" in
  `test/accounts/security.test.ts`).
- **b. New browsers wait out the account-wide lock.** During the lock a
  browser the account does not know gets `RATE_LIMITED` with Retry-After,
  whatever the human check says (since the second 2026-12-06 review, LD1); known
  browsers, passkeys and Google still sign in. When Cloudflare cannot answer
  the check the Worker gets `unverified` (ADR 0016), which sign-up and the
  three-failures-per-network rule still let through, so an outage never
  stops sign-ups or ordinary sign-ins.
- **c. Known browsers expire.** A browser counts as known for 60 days after
  its last successful password sign-in (`knownBrowserMaxAgeMs` in
  `accounts/limits.ts`). A copied browser id therefore stops skipping the
  lock after 60 days without one; expired rows are deleted on the next
  password sign-in. A passkey or Google sign-in never makes a browser known
  (decision u).
- **d. Removing a passkey or the password signs out every other session.**
  Like a password change, the removal, the sign-out and forgetting every
  other browser commit in one transaction; the session that asked stays.
  The account page warns before the removal when other devices are signed
  in, and says afterwards that they were signed out.
- **i. A per-network budget for failed sign-ins, on any usernames.** Each
  network (an IPv4 address or an IPv6 /48 site) may fail 30 sign-ins in a
  burst, the same burst the sign-in limit allows, and then one more every 30
  seconds instead of every 5, whichever usernames it tries (`loginFailure` in
  `client-limits.ts`). Only a refused password takes a
  token, after the account object answers; a successful sign-in reads the
  bucket and costs nothing. The bucket lives in the Worker isolate's memory,
  so it writes no rows at all, which was the condition for building it. The
  cost of that choice: each isolate keeps its own count, so a spray spread
  over many Cloudflare locations gets a budget per isolate. It is a speed
  bump against password spraying and username probing, not a hard cap; the
  per-account locks remain the hard limit for each account. Since the
  2026-12-06 review (F7) the account checks the spent budget after its
  known-browser test, not the Worker before asking the account, so a
  browser the account already knows still signs in with the right password
  while someone else on the same network sprays.
- **k. Plain words.** The Security block hides "Checking your devices…" when
  loading failed and shows "Your devices didn't load." with Try again. A
  password change refused by the account-wide lock says "Too many tries.
  Wait a few minutes and try again." A sign-in refused by it says someone has
  been guessing the password and names passkeys and Google
  (`accountLockedMessage` in `accounts/results.ts`). Server validation
  messages never name a field (`invalidInput` in `accounts/route-helpers.ts`).

### Changes from the 2026-12-06 review

- **l. A prompt after recovery (F2).** Changing the password and "sign out
  other devices" answer with the security view, and the Security block then
  names the ways in that still work ("These can still sign in: your
  password, 2 passkeys and Google. If you didn't add one, remove it below.",
  `waysInLeftText` in `apps/web/src/lib/account/security-text.ts`), pointing
  at the Passkeys and Google blocks, which already have Remove. A first
  version tracked who added each way in (`method_origins`) and listed only
  those from other sessions with Remove and Keep; the review found it missed
  a password and anything added through the owner's own token, so the table
  and the card were removed (second 2026-12-06 review). That review's F2, a
  password change keeping the caller's token so a thief holding a copy of
  that exact token survived it, is closed by decision t for the password
  change and Remove every passkey: each replaces every session, this one
  too, and hands the caller a new token. Signing out other devices,
  removing one passkey and unlinking Google still keep the caller's token
  (second master-key review, MK2-A3, left as is: a copy of the token keeps
  master-key power only for the rest of the 10 minutes after the owner's
  master-key sign-in).
- **m. Removed: a day's wait before a new way in could remove others.** It
  covered only removals, so a thief signed in with a new passkey could still
  add more and sign the owner out (second 2026-12-06 review, F1), and it
  blocked owners on their own
  devices. Deleting it also made its missing test for passkey removal moot
  (R1-remove-passkey-cooling-untested).
- **n. Unlinking Google signs out every other session (F3),** like decision
  d, and the account page warns and confirms the same way.
- **o. Removed: a budget of human-checked tries during the lock.** Whoever
  asked first could spend it and shut out the owner (second 2026-12-06
  review, F4), and it lived only in the account object's memory, so eviction
  reset it (F8, R1-lock-budget-in-memory). New browsers now wait the lock out instead
  (decision b), so the limit comes only from the `failed_logins` rows.
- **p. Old passwords are checked at sign-in (F4).** A successful password
  sign-in answers `passwordWarning: 'too-short'` for a password under 8
  characters (set before the minimum rose) or `'leaked'` when Have I Been
  Pwned lists it. The Security block then asks the player to change it.
  The leak check sends only the first five characters of the password's
  SHA-1, and a sign-in goes through unwarned when the check cannot answer.
- **q. Adding a password.** An account without a password (made with Google,
  or after Remove password) can add one: `POST /accounts/me/password` with
  only `newPassword`, behind a fresh sign-in and the leak check. It signs
  nobody out, because nothing was taken away. An account that has a
  password still needs the current one. Since decision t, an account whose
  master key is Google needs a Google sign-in for it, because the new
  password becomes the master key.
- **r. Passkey sign-in challenges are signed, not stored (F6).** Asking for a
  challenge needs no account, so storing one per request would let a
  script spend the free plan's daily Durable Object requests and rows. The
  challenge is now an HMAC of a random id and its expiry, with the key kept
  in one `SignInPointer` object and cached per isolate
  (`accounts/login-challenges.ts`); the account that accepts the sign-in
  records the id as used until it expires.
  Only a key that finished loading is cached, never a read still running,
  so a request Cloudflare cancels cannot leave every later passkey sign-in on
  that isolate waiting (third review, LD-R3-1).
- **s. Changing the password waits out the account-wide lock on every
  browser (third review, R2-stolen-token-guesses-current-password).** The
  browser id sits in the same storage as the session token, so a known
  browser skipping the lock let a stolen session guess the current password
  from as many networks as it could reach. `changePassword` now checks the
  lock without the browser. The cost: while someone keeps the lock on, the
  owner cannot change the password either; signing in on a known browser,
  with a passkey or with Google still works. Since decision t a passkey or
  Google sign-in no longer removes anything, so on a browser the account
  does not know, the owner cannot remove a thief's way in until the lock
  lifts, and any session can keep the lock on by typing wrong current
  passwords from many networks (master-key review, MK-M1: left as is, since
  it takes about 80 wrong tries every 10 minutes from 10 or more networks).

- **t. The password is the master key (2026-12-06).** The third review
  found that anyone who learned the password could add a passkey or link
  their own Google account, and after the owner changed the password, sign
  in with it, which counted as a fresh sign-in, and remove the owner's
  password, passkeys and Google within seconds (R2-thief-way-in-strips-owner
  and R2-X1). The second review's F2 added that a copy of the owner's token
  survived a password change. The owner chose both fixes the "Known limit"
  section below used to offer, and one rule behind them:
  - **Sessions remember their way in.** A new `signed_in_with` column on
    `sessions` holds `password`, `passkey` or `google`; a migration adds it
    when an account is first opened, and running it again changes nothing.
    Sessions stored before it are unknown, which never counts as the master
    key. Signing in again writes a new session with the way used.
  - **The master key** is the password if the account has one, else the
    linked Google account, else none: an account with only passkeys
    (`masterKeyOf` in `packages/protocol/src/accounts.ts`).
  - **Gated by the master key:** removing a passkey (one or all), unlinking
    Google, and signing out other devices need a session that signed in with
    the master key in the last 10 minutes. Otherwise the server answers
    `MASTER_KEY_REQUIRED` (403, never 401) with "To do this, sign in again
    with your password." (or "…with Google."), and the account page's
    sign-in-again prompt offers only that way in and then retries. Adding a
    passkey and linking Google still take any recent sign-in. On an account
    with only passkeys, every one of these keeps the any-recent-sign-in rule.
  - **Removing the password** always needs the current password typed in
    the same request (`DELETE /accounts/me/password` now takes
    `{ currentPassword }`), under the same locks as changing it (decision s).
    A passkey or Google sign-in, however fresh, never takes it away.
  - **Adding a password** where Google is the master key needs a Google
    sign-in. This goes past the rule as first written: without it a passkey
    a thief added to a Google account could add a password, become the
    master key and then unlink Google, so "Nothing else can remove Google"
    would be false. Adding one then counts as a password sign-in made just
    now for that session, as a password change does: the player just typed
    the new master key and could sign in with it at once anyway, so removing
    a way in right after asks for nothing more (master-key review, X8).
  - **Past the 10-session cap,** sessions that signed in with a passkey or an
    unknown way go first, then Google, then the password, least recently
    used first within each, and the session just made always stays
    (`KEEP_ORDER` in `apps/realtime/src/accounts/session-store.ts`). The cap
    used to drop the least recently used session whatever its way in, so a
    thief's script signing in again and again with its passkey or Google
    link pushed the owner's fresh password session out within a second or
    two of each owner sign-in, and the box could never be sent (master-key
    review, MK-A1). Because the master key is the password when there is
    one, else Google, this order keeps master-key sessions last in line
    without the account object passing anything in.
  - **Change password** has one box, unticked: "Also remove every passkey
    and Google link" (worded for what the account has). The current
    password in the request is the proof. One transaction sets the password,
    removes every passkey and the Google link when the box is ticked, ends
    every session, forgets every other browser, and writes one new session
    for the caller, whose new token comes back beside the security view
    (`token` in `changePasswordResponseSchema`, closing F2). Without the box
    it still replaces the token and signs out the rest. The web app swaps
    the token in place (`replaceAccountTokenIfStillCurrent` in
    `apps/web/src/lib/account/token-store.ts`), as signing in again does.
    A change that sends a current password to an account that has none is
    refused with `INVALID_INPUT`, "Your account has no password now. Reload
    the page to add one." It came from a page that still showed a password
    (the password was removed in another tab), and adding one instead used
    to drop the box, sign nobody out and keep the token while that page said
    it had done all three (third master-key review, LD-R3-1). Add a password
    sends no current password, so it still adds one.
  - **Remove every passkey** (`DELETE /accounts/passkeys`) is the same step
    for an account whose master key is Google, shown in the Passkeys block
    only then, and only with two passkeys or more: with one, that passkey's
    own Remove does the same, so a second button would only confuse
    (second master-key review, MK-UX-4). It needs a Google sign-in in the
    last 10 minutes, runs in one transaction, signs out every other session
    and replaces the token, keeping the session's sign-in time and way. The
    cost of hiding it: removing a single passkey keeps the caller's token,
    as every single removal does (MK2-A3 in the security review status).
  - **A new password can be seen before it counts** (second master-key
    review, MK-UX-1 and MK-UX-2). After the box, the new password is the
    only way in, and an added password at once becomes the master key that
    nothing else can remove, so a typo nobody saw would leave the account
    with a password nobody knows and no reset. Every new-password field
    (sign-up, Change password and Add a password) has a Show button
    (`PasswordInput` in `apps/web/src/components/account/password-input.tsx`);
    a current-password field has none, since a wrong one is only refused.
    Sign-up got it in the third master-key review (R3-PHONE-1): most first
    passwords are set there, and that password is the master key. Tapping
    Show keeps focus in the field, so a phone's keyboard stays open
    (R3-PHONE-2), and a screen reader hears "Show password" or "Show new
    password", not a bare "Show" (R3-PHONE-3).
    While the box is ticked, one line under it says "Your new password will
    be your only way in. There's no reset." Add a password now says the new
    password "will be the only thing that can remove your other ways in". A
    second "type it again" field was not added: Show covers both forms with
    one shared change.
  - **One line under Security:** "Your password can remove every other way
    in. Nothing else can remove your password." The Google version names
    Google; an account with only passkeys gets a nudge to add a password.
  - Kept as they were: the lock rules, the leak check, Turnstile, the
    10-minute window, the ways-in line after a change and the weak-password
    warning.

  Tests: `test/accounts/master-key.test.ts` plays a password thief with a
  passkey, a password thief with a linked Google account, a thief filling
  the 10-session cap, a copied session token and two recovery requests at
  once, then the owner's own flows.

- **u. Only the password makes a browser known (third master-key review,
  R3-ATK-2).** Sign-up, a password sign-in and a password change remember
  the browser; a passkey sign-in, a Google sign-in and a Google sign-up no
  longer do (`rememberBrowser` in `accounts/session-store.ts` is called only
  after the password was checked). The list keeps the newest 20 browsers
  whatever way in they used, so a thief holding only a passkey or a linked
  Google account could sign in 20 times with made-up browser ids and push
  every browser the owner uses out of it. With the account-wide lock held
  on (decision s), a password-only owner then had no browser that could
  sign in with the password, so no master-key session and no way to remove
  the thief's way in for as long as the lock lasted. Decision s accepted the
  lock only because a known browser still signs in; this keeps that true.
  The cost: a browser that signs in only with a passkey or Google is never
  known, so a password sign-in there waits out the lock like any new
  browser. A per-row way in and an eviction order, like the session cap's,
  were not built: no passkey or Google sign-in needs the list. Test: "a
  thief whose passkey signs in with invented browser ids (R3-ATK-2)" in
  `test/accounts/master-key.test.ts`.

### Known limit: a thief who acts first still wins

Decision t stops a way in added by a thief from undoing the owner's
password change. Two races remain, because there is no email recovery:

- **A thief who changes the password first wins.** Whoever knows the
  current password can change it, tick the box and sign the owner out, and
  the owner then has no way to prove who they are. Nothing on the server
  tells the owner from the thief at that point.
- **On an account with only passkeys, whoever acts first wins for good.**
  An account with only passkeys has no master key. Any fresh sign-in there,
  including one with a passkey a thief added, can remove the other passkeys
  and sign everyone else out. It can also add a password or link a Google
  account, and that at once becomes the master key, which the owner's
  passkeys can never remove. So whoever acts first with a fresh sign-in wins
  for good. To avoid this, add a password yourself. The Security block
  nudges these accounts to add one (third master-key review, R3-ATK-1; the
  tests "on an account with only passkeys, whoever first adds a master key
  keeps it" in `test/accounts/master-key.test.ts` pin this rule, so a change
  to it must change this section too). A grace period during which the
  owner's passkeys could still remove a newly added password or Google
  link was considered and not built.

### Passkeys as built (stage 2)

- **Library.** `@simplewebauthn/server` 14 runs in the Worker test pool
  (workerd) with no compatibility flag; `test/passkeys-library.test.ts` checks
  a registration and a sign-in from a test authenticator. Its metadata service
  is off by default, so verification makes no network calls. The web app uses
  `@simplewebauthn/browser` 14. No WebAuthn crypto is written by hand.
- **Options.** Registration asks for a discoverable passkey
  (`residentKey: 'required'`), prefers user verification, wants no
  attestation, and allows ES256 (-7) and RS256 (-257) only. It lists the
  account's passkeys as `excludeCredentials`. The WebAuthn user id is 32
  random bytes kept on the account (`webauthn_user_id`), set once and never
  the username. Sign-in options carry an empty `allowCredentials`.
- **Challenges.** A registration challenge is kept on the account (one row),
  tied to the session that asked for it, and is single use for five minutes;
  asking again replaces it. A sign-in challenge is not stored anywhere: it is
  an HMAC of a random id and its expiry (decision r,
  `accounts/login-challenges.ts`). The account that accepts the sign-in
  records the id in `used_passkey_challenges` until it expires, so each
  challenge signs in once. A body that does not parse is refused before the
  challenge is checked.
- **What is stored per passkey** (table `passkeys`): a random passkey id used
  in URLs, the credential id (unique), the public key, the sign counter,
  transports, device type, whether it is backed up, a nickname (default
  "Passkey", up to 40 characters), and when it was made and last used. At
  most 10 passkeys per account.
- **Linking.** Registration links `SignInPointer('passkey', <credential id>)`
  first and refuses with `PASSKEY_IN_USE` (409) when it points at another
  account; if the account changed while the pointer was being written (the
  session ended, or the same passkey was added twice), a pointer it just
  made is removed again.
- **Sign-in check.** The account verifies the signature with the stored key
  against `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGINS`. A `userHandle`, when the
  browser sends one, must equal the account's WebAuthn user id. A counter that
  does not go up is refused once either side is above 0 (the library's rule;
  passkeys that always report 0 keep working). The counter is read again
  after the await, and the counter, last-used time and new session (with
  `authenticated_at_ms` now) are written in one transaction. It remembers no
  browser (decision u). A pointer whose account no longer lists the passkey
  answers 401 and is removed.
- **Fresh sign-in.** Starting a registration, removing a passkey and
  removing the password need a fresh sign-in (`REAUTH_REQUIRED`). Listing and
  renaming do not, because they cannot lock the owner out. Finishing a
  registration needs the challenge from a fresh session, so it needs no
  second check.
- **Last method.** Removing a passkey or the password is refused with
  `LAST_SIGN_IN_METHOD` (409) when nothing else could sign in. The rule
  reads the account as stored at that moment, not a copy from before an
  await, and the removal is written before the next await, so two removals
  sent at once cannot both pass (`test/passkeys-races.test.ts`).
  `DELETE /accounts/me/password` needs a passkey or Google first and stores
  an empty password, which no password ever matches; password sign-in for
  such an account still spends the hashing time, so its answer takes as long
  as a wrong password.
- **Routes** (all under `/accounts/passkeys`): `POST register/options` and
  `POST login/options` take no body; `POST register/verify` (201),
  `POST login/verify`, `GET` (list), `PATCH /<id>` (rename) and
  `DELETE /<id>` (no body). A failed verification answers `PASSKEY_FAILED`
  (400); an unknown passkey answers `INVALID_CREDENTIALS` (401). When
  `WEBAUTHN_RP_ID` or `WEBAUTHN_ORIGINS` is unset the routes answer 404.
- **Local development.** With `DEV_TOOLS` on, a request whose `Origin` is
  `http://localhost:<port>` uses relying party id `localhost` and accepts that
  origin as well, because browsers allow passkeys over plain http only on
  localhost. A phone testing over the local network sees no passkey buttons.
- **Web app.** "Remove password" is offered only when another way in works
  in this browser (a passkey where the browser has passkeys, or Google): a
  player who removed it from an in-app browser without passkeys could not
  sign in there again. Its question warns when one passkey would be the only
  way in. Signing in again with a passkey of a different account is refused
  by the web app, which signs that new session out at once. In a browser
  without passkeys the log-in form says to open the page in the player's
  usual browser instead.
- **Migration.** Accounts stored before passkeys get the `webauthn_user_id`
  column and both new tables the first time the account is opened, with
  `ALTER TABLE` and `CREATE TABLE IF NOT EXISTS`, following the account's
  existing migrate-on-open pattern. A test starts from the whole schema of
  the Worker before (no known browsers, no sign-in time on sessions, no
  passkeys) with an account and its session in it, and checks that the
  migrated tables match a new account's.

### Sign in with Google as built (stage 3)

- **Off until set up.** While `GOOGLE_CLIENT_ID` (Worker) is empty both
  routes answer 404 (`NOT_FOUND`); while `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (web)
  is empty no Google button shows. The web app cannot see the Worker's
  variable, so set both together: a button facing an empty Worker variable
  answers "Sign in with Google isn't switched on for this server yet."
- **Token check.** `jose` verifies the ID token in the Worker before any
  account object is called: RS256 only, a key from Google's published set,
  `aud` exactly our client id (a token listing other audiences too is
  refused), `iss` either spelling, `exp` present and not passed with at most
  60 seconds of clock tolerance, and `sub` (at most 255 ASCII characters) and
  `nonce` present. Nothing else in the token is read: not the email, not the
  name, not the picture.
- **The nonce.** The browser makes 32 random bytes (base64url), keeps them in
  this tab's `sessionStorage`, and gives Google only their SHA-256. Google
  puts that hash in the token; the browser sends the raw nonce with the
  token, and the server hashes it and compares. The plan said "a nonce equal
  to the one the browser sends", but a plain nonce can be read inside the
  token, so anyone who copied a token could send its nonce too. With the
  hash, a copied token alone cannot sign in (the scheme Supabase and Firebase
  use for Google's button). Once a token comes back the nonce is used up and
  the next press makes a new one. The server keeps no list of used tokens,
  so someone who reads a whole request (token and nonce) could send it again
  until the token expires, about an hour later. Reading a whole request
  takes the player's own browser, where the session token already is, so
  this was accepted rather than adding a server-issued nonce. Since decision
  t that reason is only partly true (third master-key review, R3-ATK-3,
  deferred): Remove every passkey and a password change now end a copied
  session token, but not a copied Google request, and on an account whose
  master key is Google a replayed request is a master-key sign-in that can
  add a password. Single use would close only minutes 10 to 60 after a
  capture, since the copied session is a fresh Google sign-in for its first
  10 minutes anyway, so it waits.
- **`POST /accounts/google { credential, nonce, username?, link? }`**
  (limit `googleSignIn`, 30 then one per 5 s):
  - linked (the `google:<sub>` pointer names an account that lists this
    `sub`): signs in to that account, and the session counts as a fresh
    sign-in. It remembers no browser (decision u). A username that comes
    along is ignored.
  - not linked, no username: `200 { needsUsername: true }`, nothing made.
  - not linked, with a username: makes an account with Google as its only
    way in (empty password), under sign-up's username and display-name
    rules (the username is the display name), `201`. It also takes a token
    from the per-network `signup` limit and, like the password sign-up,
    needs the quick human check (`turnstileToken`, action `signup`, ADR
    0016): without it a script could make accounts past Turnstile by
    reusing one Google account (add a passkey, unlink Google, sign up
    again). Signing in and the `needsUsername` answer never ask for it.
    `USERNAME_TAKEN` (409) when the name is taken; `GOOGLE_IN_USE` (409)
    when another sign-up linked the same Google account first.
  - `link: true` with a signed-in session: needs a fresh sign-in
    (`REAUTH_REQUIRED`), links Google to that account (`200 { security }`),
    and is a no-op for the Google account it already has. A Google account
    linked to another account is refused with `GOOGLE_IN_USE`, never signed
    in to, so the account page's button cannot switch accounts. An account
    holds one Google account; linking a second answers `INVALID_INPUT`.
    `link` and `username` together are refused.
  - A token that does not check out answers `GOOGLE_FAILED` (400). When
    Google's keys cannot be fetched (timeout, network error, non-200) the
    answer is 503 `INTERNAL`, and nothing is made.
- **`DELETE /accounts/me/google`** takes no body, needs a fresh sign-in,
  refuses `LAST_SIGN_IN_METHOD` (409) when Google is the only way in, clears
  the account's `google_sub` first and then removes the pointer.
- **One Google change at a time per account.** A sign-up, link or unlink
  writes the pointer and the account one after the other, so for a moment
  they disagree. While one is under way the account remembers (in memory)
  which Google account it is writing: a second Google change answers
  `RATE_LIMITED` (429, `Retry-After: 1`, "still being saved"), and a Google
  sign-in or a link elsewhere that finds the pointer does not remove it as
  stale. Without this, a Google sign-in arriving during the sign-up removed
  the new pointer, and the account listed a Google account no sign-in could
  reach.
- **Only a way in the server has switched on counts.** Removing the
  password, a passkey or Google is refused with `LAST_SIGN_IN_METHOD` when
  what is left is only a linked Google account while `GOOGLE_CLIENT_ID` is
  empty, or only passkeys while `WEBAUTHN_RP_ID`/`WEBAUTHN_ORIGINS` are
  unset (the Worker passes what is on to the account). The security view
  still reports what is linked.
- **What is stored.** One column, `account.google_sub`, `NULL` when no Google
  account is linked. Accounts from before it get the column on first open
  (`ALTER TABLE`, checked first, so it is safe to repeat); a test starts from
  the schema of the Worker before this stage, with a passkey and a session in
  it, and the passkey migration test now starts from git HEAD's schema with
  neither column.
- **Web app.** Google's own button (Google Identity Services, popup mode,
  loaded from `https://accounts.google.com/gsi/client`) on the sign-up and
  log-in screens, with one plain line under it: "Google only tells us it's
  you. We keep Google's account number, not your email." A new Google account
  gets a username step, with the quick human check; if the check cannot
  load, the step says so and does not send. The account page has a Google
  row: Google's button to link, or Unlink (hidden while Google is the only
  way in). The sign-in again form offers Google for accounts that have it; a
  Google account of a different account there is signed out at once and
  refused. "Remove password" counts Google only where this site shows a
  Google button.
- **One live Google button per page.** Google's script calls back only the
  last button set up, whichever one is pressed. The account page can show
  up to three "sign in again" forms at once (sign out other devices, a
  passkey change, unlinking Google), so a press in one ran another's change,
  or nothing once that other form closed. Only the newest Google button on
  the page draws Google's button now; an older one says "To use Google here,
  finish or cancel the other sign-in on this page first." and comes back
  when the newer one goes (`googleButtons` in
  `apps/web/src/lib/account/google.ts`).

## Implementation notes

- **Pointer objects.** `SignInPointer` is one Durable Object class (SQLite
  backend, key-value API) named `google:<sub>`, `passkey:<credential id>` or
  `key:passkey-login`, the last holding the random key that signs passkey
  sign-in challenges. A pointer holds one account id: `link` writes it only
  when empty and answers `linked`, `already-linked` or `linked-elsewhere`;
  `unlink` removes it only for the account it names. Linking writes the
  pointer first and the account second, and every reader asks the account
  before trusting a pointer: a pointer whose account no longer lists the
  method is removed and counts as no link. Nothing is stored per sign-in
  challenge (decision r). Callers validate every input first, because the
  object throws on bad input.
- **Libraries and their runtime check.** `@simplewebauthn/server` 14 for
  passkeys (`test/passkeys-library.test.ts` runs a registration and a sign-in
  in workerd) and `jose` 6 for Google's ID tokens. `jose` names Cloudflare
  Workers as a supported runtime and needs no compatibility flag;
  `test/google.test.ts` verifies RS256 tokens signed with a locally made key
  in the Worker test pool, and runs the remote key set path with a stand-in
  for `fetch`, so a `jose` upgrade that breaks in workerd fails the tests.
  Google's keys come from `https://www.googleapis.com/oauth2/v3/certs`
  through `jose`'s remote key set: kept 10 minutes per Worker instance,
  fetched again when a token names a key the copy lacks (at most every 30 s),
  with a 5-second timeout. `jose` does not read Google's `Cache-Control`; 10
  minutes is shorter than Google's, which only costs an extra fetch. Tests
  swap the key set through `replaceAccountOutsideChecksForTests({ googleKeys })`
  and never reach Google.
- **60-day session limit.** Every session, whichever way it signed in, ends
  60 days after that sign-in however often it is used, and after 180 idle
  days. Signing in with a passkey or Google sets `authenticated_at_ms` to
  now, as a password sign-in does.
- **Fresh sign-in by signing in again.** Changes to how the account signs
  in, and signing out other devices, need a sign-in within 10 minutes. There
  is no separate "confirm it's you" step: the web app signs in again with the
  password, a passkey or Google, which makes a new session, signs the old one
  out, and then runs the change. A passkey or Google account of a different
  account is refused there. Changing the password checks the current password
  instead and counts as a fresh sign-in.
- **What the owner must set up for Google.**
  1. In Google Cloud Console, create an OAuth client of type "Web
     application" with only `https://drawing-games.vercel.app` as an
     authorized JavaScript origin. No redirect URI is needed: the button
     uses a popup. For local testing, make a second client with
     `http://localhost:3000` and `http://localhost`, used only in
     `apps/web/.env.local` and `apps/realtime/.dev.vars`. A live client that
     trusted localhost would let any page on a player's computer at that
     address get tokens the live Worker accepts (2026-12-06 review, F11).
  2. Fill in the OAuth consent screen (app name, support email, and a
     privacy note saying Google shares only that it is the player; only
     Google's account number is kept).
  3. Put the client id in `GOOGLE_CLIENT_ID` in
     `apps/realtime/wrangler.jsonc` (it is not a secret) and deploy the
     Worker. Commit and push the wrangler.jsonc change so every later deploy
     keeps it. The client ID is public, so committing it is safe.
  4. Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to the same id in Vercel (and in
     `apps/web/.env.local` for local work) and rebuild the web app: the value
     is fixed at build time.
  5. On a custom domain, add its address to the OAuth client's origins as
     well.

## Consequences

### Positive

- Players who use a passkey or Google have nothing an attacker can guess,
  reuse or phish.
- No new database, queue or deployable. Google is the only new outside
  service, and only for players who choose it.
- A forgotten password no longer locks out anyone with a second method:
  they can still sign in and play. Removing a way in, signing out other
  devices, and changing or removing the password still need the password
  wherever the account has one (decision t; see the Negative list).

### Negative

- **Passkeys are tied to the site's address.** Passkeys made on
  `drawing-games.vercel.app` will not work on a different domain later
  without extra work (WebAuthn related origins). Choosing the final domain
  before launching passkeys avoids that.
- **Google needs setup only the owner can do:** an OAuth client in Google
  Cloud Console with the site's addresses as allowed origins, its client id
  set as a Worker variable and a web app variable, and a short privacy note
  saying what Google shares and what is kept (only `sub`).
- **More code on the trust boundary.** Token verification, challenge signing
  and the pointer objects each need tests for the failure paths: wrong
  audience, expired token, replayed challenge, a pointer whose account no
  longer lists it.
- **A new dependency on the trust boundary.** `@simplewebauthn/server`
  documents Node 22+ and Deno, not Workers. Its verification passes in the
  Worker test pool today, and that test has to keep passing on every upgrade.
  It adds weight to the Worker bundle.
- **Adding a password back needs a fresh sign-in.** A player who removed
  the password, or made the account with Google, can add one from the
  Security block after signing in again with a passkey or Google
  (decision q); with Google linked, only a Google sign-in will do
  (decision t).
- **The master key costs a sign-in more often** (decision t). An owner on a
  phone signed in with a passkey must sign in with the password (or Google)
  before removing a passkey, unlinking Google or signing out other devices,
  and must type the password to remove it. Where Google is the master key
  and Google is switched off, in the Worker (`GOOGLE_CLIENT_ID` empty) or
  in the web app (`NEXT_PUBLIC_GOOGLE_CLIENT_ID` unset), no session can meet
  that rule, so those steps and Add a password wait until Google is back
  (master-key review, MK-L2: left as a deploy rule, since switching Google
  off already locks Google-only accounts out).
- **A forgotten password has no way around it** (decision t). An owner who
  forgot the password but still signs in with a passkey or Google can play,
  but cannot remove a way in, sign out other devices, or change or remove
  the password: each needs the password, and there is no reset, so a
  thief's passkey or session stays for good. After a wrong try the
  sign-in-again prompt says "That password isn't right. There's no reset,
  so this needs your password." Each wrong try counts toward the lock as
  any failed sign-in does. A way out, such as letting a passkey remove the
  password after a visible wait, would need its own decision (master-key
  review, X1).
- **A page from before decision t cannot remove the password.** It sends
  `DELETE /accounts/me/password` with no body, which now answers 415
  "Reload the page and try again." Its password change still works and
  keeps the old token, which the server has ended, so that page signs out
  and the player signs in again.
- **Accounts made with Google depend on the Google settings.** Their only way
  in is Google until they add a passkey, so emptying `GOOGLE_CLIENT_ID` (the
  routes answer 404), deleting the OAuth client, or rolling the Worker back
  to a version from before Google locks them out until it is undone.
  Sessions already signed in keep working.
- **Accounts without a password depend on the passkey settings.** For them a
  passkey is the only way in, so each of these locks them out until it is
  undone: moving the site to another domain (or changing `WEBAUTHN_RP_ID`)
  without WebAuthn related origins set up first, emptying `WEBAUTHN_RP_ID`
  or `WEBAUTHN_ORIGINS` (the routes answer 404), and deploying code from
  before passkeys. Sessions already signed in keep working through the last
  two; a domain move loses them as well, because the token lives in the old
  address's browser storage. (Cloudflare's own rollback cannot return to a
  version from before this release anyway: migration `v5` adds the
  `SignInPointer` class, and rollbacks across a Durable Object class change
  are refused. See `docs/operations/owner-setup.md`, "Rolling back".)

## Sources

- Google, "Verify the Google ID token on your server side"
  (developers.google.com/identity/gsi/web/guides/verify-google-id-token).
- SimpleWebAuthn server docs (simplewebauthn.dev/docs/packages/server).
- jose docs for `jwtVerify` and `createRemoteJWKSet` (github.com/panva/jose),
  read from the installed package's type declarations and source, v6.2.19.
- O'Reilly searches returned only titles, among them _Solving Identity
  Management in Modern Applications_ (Wilson and Hingnikar, Apress 2022) and
  _Threat-Driven Software Development_ (Howard et al., Microsoft Press 2026);
  no chapter was read for this record. The searches for decision t (account
  recovery, step-up authentication, session rotation after a password
  change) also returned only titles, among them _Security in Computing_
  (6th edition), _Building Secure and Reliable Systems_ and _Hacking
  Multifactor Authentication_; no chapter was read, so decision t rests on
  the three reviews' findings and the tests, not on a book. The search for
  the Show button (password masking, confirm-password fields) also returned
  only titles, among them _Designing UX: Forms_ (Enders, SitePoint 2016) and
  _Security and Usability_ (Cranor and Garfinkel, O'Reilly 2005); no chapter
  was read for it either. The searches for decision u and the third
  master-key review (remembered or known devices, step-up authentication,
  account recovery, session rotation after a password change) again returned
  only titles, among them _Zero Trust Networks_ (2nd edition, Rais et al.,
  O'Reilly 2024), _API Security in Action_ (Madden, Manning 2021) and
  _Security in Computing_ (6th edition); no chapter was read, so decision u
  rests on the review's finding and its test.
