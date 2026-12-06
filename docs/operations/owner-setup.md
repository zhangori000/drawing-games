# Owner setup: the steps only you can do

Everything below needs your Cloudflare, Vercel or Google login, a payment, or a
phone, so the code cannot do it for you. Each step says what it turns on.
Until a step is done, that feature stays off and nothing breaks.

Run every command from the repository root. The commands, variable names and
messages are read from the code. The Cloudflare, Vercel and Google
menu names are from memory of those consoles, not re-read on 2026-12-06, so
a label may differ slightly.

## Order at a glance

0. Set a developer key of 32 or more characters before deploying (section 1,
   step 1). One key opens all three developer pages.
1. Deploy the Worker, then the web app (section 1).
2. Turnstile: site key in Vercel first, then the secret on the Worker
   (section 2).
3. Google sign-in: one client ID in two places (section 3).
4. Phone alerts (section 4).
5. Decide between a custom domain and the paid plan (section 5).
6. Housekeeping (section 6).

## 1. Deploy order: Worker first, then web

Every release in this repository goes out in this order.

1. Check the developer key. The developer pages need the `ADMIN_KEY` secret,
   **32 characters or more**; the minimum was 16 before, and a shorter key
   locks the pages (the server answers as if no key were set). If yours is
   shorter, make one with `openssl rand -base64 32` (44 characters), then
   run `pnpm --filter @drawing-games/realtime exec wrangler secret put ADMIN_KEY`
   and paste it. One key opens `/admin/load`, `/admin/community` and
   `/admin/ideas`; type the new one there after the deploy. If you type a
   shorter key, those pages say it is too short and show the same two
   commands, without sending it.
2. If you have not since the passkey and Google work landed, run
   `pnpm install` (it brings `@simplewebauthn/*` and `jose`).
3. Deploy the Worker:
   `pnpm --filter @drawing-games/realtime exec wrangler deploy`
   (not `pnpm --filter @drawing-games/realtime deploy`, which runs pnpm's own
   `deploy` command instead of the package script).
4. Deploy the web app: from the repository root run `vercel deploy --prod`
   (this folder is already linked to the Vercel project). Redeploy in the
   Vercel dashboard rebuilds the same old code; it only picks up changed
   environment variables, so it never ships a release.

Why this order: the web app reads the Worker's answers strictly. Between the
two deploys the developer page `/admin/community` cannot read the reports
list (it gained `reportCount` and `editedAfterRestore`). Players' pages are
not affected. If the web went first, its new pages would call routes the old
Worker does not have yet.

What it turns on: all of the 2026-12-05 and 2026-12-06 fixes (security review
findings 2 to 8, see `docs/security/2026-12-05-review.md`), passkeys, the
load gauge on the community library, idea board and usage meter, and
`/admin/load`.

Rolling back:

- **Cloudflare will not roll the Worker back across this release.** This
  release adds a Durable Object class (`SignInPointer`, migration `v5` in
  `apps/realtime/wrangler.jsonc`). Cloudflare's rollback refuses to return to
  a version from before a Durable Object class change, so neither the
  dashboard's Rollback button nor `wrangler rollback` can go back to the
  Worker that is live today (checked against Cloudflare's Workers rollback
  page by the 2026-12-06 review).
- If something goes wrong after the deploy, fix forward: deploy a fix. While
  you make it, `--var COMMUNITY_WRITES_PAUSED:on` pauses posting, likes and
  reports (`docs/runbooks/library-scaling.md`, step 4).
- Deploying old code by hand also fails: its migrations end at `v4` and it
  does not export `SignInPointer`. To run old code you would have to keep
  migration `v5` and add a `SignInPointer` stub class to it.
- Rollbacks to versions after this release work again, as long as no later
  release adds or removes a Durable Object class.
- Once any player has removed their password, never deploy code from before
  passkeys, and never empty `WEBAUTHN_RP_ID` or `WEBAUTHN_ORIGINS`. That
  player could not sign in (ADR 0015, Consequences).

## 2. Turnstile, the quick human check

Turns on the check on sign-up (password and Google), on sign-in after three
failures from one network, on sharing and reporting a pack, and on posting an
idea. Until both
keys are set, the forms send no token and the server lets them through
("not configured").

Do these in this order. The site key must reach players before the secret,
because once the secret is set every sign-up needs a token. With the secret
but no site key, every sign-up is refused with "Finish the quick human check"
and no check shows.

1. Cloudflare dashboard, Turnstile, Add widget. Name it `drawing-games`. Add
   the hostnames `drawing-games.vercel.app`, `localhost` and `127.0.0.1`.
   Keep the widget mode Managed. Copy the site key and the secret key.
2. Vercel, the web project, Settings, Environment Variables: add
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY` with the site key, for Production and
   Preview. Deploy the web app again (section 1, step 4). Next.js builds the
   value into the page, so it does nothing until that deploy.
3. Only after that deploy is live (https://drawing-games.vercel.app/admin/load
   opens, which shows the new build is up):
   `pnpm --filter @drawing-games/realtime exec wrangler secret put TURNSTILE_SECRET`
   and paste the secret key.
4. Check: sign up a throwaway account on your phone. It should succeed.
   Usually no box appears, because the check only asks when Cloudflare is
   unsure. If it says "Finish the quick human check", run
   `pnpm --filter @drawing-games/realtime exec wrangler secret delete TURNSTILE_SECRET`,
   deploy the web app again (section 1, step 4) and repeat steps 2 and 3.

For local use, put the same site key in `apps/web/.env.local` as
`NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Local runs without it skip the check.

## 3. Sign in with Google

Turns on the "Sign in with Google" button on the sign-in and sign-up forms,
and linking Google on the account page. Set both values together. With only
the web value, the button shows but the server answers that Google is off.

1. Google Cloud Console, APIs & Services, OAuth consent screen. Fill in the
   app name, a support email and a link to the privacy note. Keep the
   default `openid` scope. Publish the app so anyone can sign in.
2. APIs & Services, Credentials, Create credentials, OAuth client ID, type
   Web application, named `Dual Draw`. Authorized JavaScript origins:
   only `https://drawing-games.vercel.app`. No redirect URI is needed.
   Do not add localhost here: any page on a player's own computer at that
   address could then get sign-in tokens the live Worker accepts.
3. Copy the client ID (it ends in `.apps.googleusercontent.com`). It is
   public, not a secret.
4. Put it in `apps/realtime/wrangler.jsonc` as `vars.GOOGLE_CLIENT_ID`, then
   deploy the Worker (section 1, step 3). Commit and push the wrangler.jsonc
   change so every later deploy keeps it. The client ID is public, so
   committing it is safe.
5. Vercel, Settings, Environment Variables: add
   `NEXT_PUBLIC_GOOGLE_CLIENT_ID` with the same value, for Production and
   Preview. Deploy the web app again (section 1, step 4).
6. Check: sign in with Google on your phone, then link and unlink Google on
   the account page.

For local use, make a second OAuth client, so the live one never trusts
localhost:

1. Credentials, Create credentials, OAuth client ID, type Web application,
   named `Dual Draw (local)`. Authorized JavaScript origins:
   `http://localhost` and `http://localhost:3000` (Google wants both for
   local testing; ADR 0015 lists the same two).
2. Put its client ID in `apps/web/.env.local` as
   `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, and in `apps/realtime/.dev.vars` as
   `GOOGLE_CLIENT_ID=<the local client ID>`. Both files are ignored by git;
   `wrangler dev` reads `.dev.vars` over the values in `wrangler.jsonc`.

If you add a custom domain later, add its https origin to the OAuth client's
Authorized JavaScript origins as well (ADR 0015 lists the other settings a
domain move needs).

## 4. Phone alerts

Turns on push alerts when the community library, idea board or usage meter
gets busy (10%, 25%, 50% and 80% of what one object can handle), and when a
free-plan daily cap passes 50% and 80%. Without it nothing is sent and
nothing breaks.

1. Install the ntfy app on your phone.
2. Subscribe to a long random topic: use the topic `/admin/load` suggests
   (`dd-alerts-` plus 16 random characters). Anyone who knows the topic can
   read the alerts, so keep it long.
3. `pnpm --filter @drawing-games/realtime exec wrangler secret put ALERT_WEBHOOK_URL`
   and paste `https://ntfy.sh/<your topic>`. A Discord webhook or a Slack
   incoming webhook address works too.
4. Open https://drawing-games.vercel.app/admin/load, enter the developer
   key, and press Send a test alert. It should arrive on your phone within
   a few seconds. If the page says the service did not take it, ntfy.sh may
   be limiting Cloudflare's shared addresses; try a Discord webhook.

Read `docs/runbooks/library-scaling.md` once, so its steps are familiar
before a real alert arrives.

## 5. Decide: custom domain or paid plan (security review finding 1)

Today a script can use up a free-plan daily cap (100,000 Worker requests or
100,000 rows written) and stop the site until midnight UTC. The Worker's own
limits cannot prevent that, because refused requests still count. The alerts
from section 4 tell you when it is happening; only one of these stops it.

- **Workers Paid, $5 a month.** The caps become billed usage instead of an
  outage. Turn it on in the Cloudflare dashboard (Workers & Pages, Plans).
  Add a billing notification for a monthly amount you are comfortable with.
  Then set `"CLOUDFLARE_PLAN": "paid"` in `apps/realtime/wrangler.jsonc` and
  deploy the Worker, which stops the free-plan alerts. Commit and push the
  wrangler.jsonc change so every later deploy keeps it. The home page's
  "matches left today" line still uses the free caps; that needs its own
  change.
- **A custom domain in front of the Worker.** Add a domain to Cloudflare,
  attach it to the Worker (Workers & Pages, the Worker, Settings, Domains &
  Routes), and add a rate limiting rule and Bot Fight Mode under the
  domain's Security settings. Blocked requests never reach the Worker, so
  they do not count. Then set `NEXT_PUBLIC_REALTIME_URL` in Vercel to the new
  address and deploy the web app again (section 1, step 4). This also lets `LIST_EDGE_CACHE` work
  (runbook step 2). The Worker's address is separate from the web app's, so
  passkeys are not affected.

Both can be combined. Until you pick one, finding 1 stays open.

### Turning passkeys on (only after the site has its own domain)

Passkeys are off on purpose: a passkey works only on the domain it was made
on, so passkeys made on drawing-games.vercel.app would stop working after a
move. Once the web app lives on your own domain:

1. In `apps/realtime/wrangler.jsonc`, set `WEBAUTHN_RP_ID` to the domain (for
   example `example.com`) and `WEBAUTHN_ORIGINS` to `https://example.com`.
   Add the same address to `ALLOWED_ORIGINS`. Commit, push and deploy the
   Worker.
2. Vercel, Settings, Environment Variables: add `NEXT_PUBLIC_PASSKEYS` with
   the value `on`, then deploy the web app again (section 1, step 4).
3. Run the master-key checks in section 6 on a real phone.

## 6. Housekeeping

- **Try the new account screens on real devices** after the deploy: add a
  passkey, sign out, sign in with it, rename it, remove it; change the
  password and sign out other devices, and read the line naming the ways in
  that still work (remove a passkey and check that the line changes); on an
  account with no password, add one; sign in with a short password and read
  the warning on /me and on the account page, then change it and check that
  the warning goes away; type a short key on a developer page. None of these
  screens has run in a real browser yet; only their logic is tested.
- **Try the master key on real devices** (ADR 0015, decision t), with two
  browsers, A for the owner and B for the "thief":
  1. Sign in with the password on both. On B, add a passkey. On A, read the
     line under Security: "Your password can remove every other way in.
     Nothing else can remove your password."
  2. On B, sign out and sign in with that passkey. Try Remove on any passkey
     and Sign out other devices: each should ask to sign in again with your
     password, offering only the password field, with the cursor already in
     it (with VoiceOver on, the reason should be read out). Type a wrong
     password once: the error should add "There's no reset, so this needs
     your password." Remove password should ask for the password itself.
  3. On A, open Change password. Tap Show beside the new password while
     typing on a phone: the typed text should appear, the keyboard should
     stay open with the cursor where it was, and Hide should hide it again
     the same way; the current password has no Show. With VoiceOver or
     TalkBack on, the button should be read as "Show new password". Tick
     "Also remove every passkey…": the line "Your new password will be your
     only way in. There's no reset." should appear
     under it, and go when unticked. Change the password with the box
     ticked. A should stay signed in without a reload, B should be signed
     out, and the passkey should be gone from the list. The note should add
     that your devices may still offer the passkeys. Signing in on B with the
     old password or the passkey should fail. Then sign out on A and sign in
     with the new password, from the password manager if it offered to save
     it, to check that it saved the right one after Show was used.
  4. Change the password on A again with the box unticked: A stays signed in,
     every other device is signed out, and the passkeys stay.
  5. On an account made with Google that has two passkeys, sign in with a
     passkey: Remove, Remove every passkey, Unlink and Add a password should
     each ask for Google, with Google's button above Cancel. Sign in with
     Google, then Remove every passkey: the page should stay signed in and
     the list should be empty. With only one passkey, Remove every passkey
     should not show; the passkey's own Remove does it.
  6. On an account made with Google, add a passkey, then add a password. The
     form should say the password will be the only thing that can remove
     your other ways in, and Show should reveal what you typed. Remove on
     that passkey should work straight away, with no second sign-in.
  7. On an account with only passkeys, read the nudge to add a password.
     Whoever first adds a password or links Google there keeps it for good
     (ADR 0015, "Known limit"), so on a real passkey-only account add the
     password yourself.
  8. With the browser's network throttled to a slow connection, open the
     account page: no passkey row should show Remove, and Add a passkey
     should not show, until "Signed in on…" appears.
  9. Sign out and open Sign up on a phone. Tap Show beside the password: the
     typed text should appear and the keyboard should stay open. Log in has
     no Show.
  10. On an account with a password and a passkey, open the account page in
      two tabs of one browser. Remove the password in the first, then send
      Change password in the second: it should say "Your account has no
      password now. Reload the page to add one." and change nothing.
