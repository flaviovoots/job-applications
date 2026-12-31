# Work steps

The step list for the current stage, written at the start of the stage (see
"How to read this plan" in the
[design](designs/job_applications_tracker_design.md) and, from Mobile Stage
M0 on, in the [mobile design](designs/mobile_app_design.md)). Tick each step
when it is done, so a session on either computer starts where the last one
stopped.

## Stage 0: scaffold

Goal: a repository whose CI passes on `dev`, with the two time zone guard
tests green. Nothing is deployed.

### Machine

- [x] 0.1 Install Node 24 (the 24.x line, not the newest LTS), and check that
      `node -v` prints `v24.`.
- [x] 0.2 Install pnpm 12.18.0 globally, from outside the repository:
      `npm i -g pnpm@12.18.0`, then check that `pnpm -v` prints `12.18.0`.
      Don't rely on an older pnpm switching to the `packageManager` version:
      on Windows, pnpm 10 downloads pnpm 12 without running its install
      script, and the result can't start ("is not recognized"). If that
      happened, run `rm -rf "$LOCALAPPDATA/pnpm/.tools/pnpm/12.18.0"`.
      If `which -a pnpm` lists a standalone pnpm in `$LOCALAPPDATA/pnpm`
      before npm's copy, rename its `pnpm`, `pnpm.CMD`, `pnpx` and
      `pnpx.CMD` shims to `*.bak` so npm's pnpm 12.18.0 runs.

### Repository basics

- [x] 1.1 Create the `dev` branch from `main`. All Stage 0 work happens on it.
- [x] 1.2 Type `.gitignore`.
- [x] 1.3 Type `.gitattributes`.
- [x] 1.4 Type `.node-version`.
- [x] 1.5 Type `.env.example`.
- [x] Commit point: repository basics.

### Packages and the client template

- [x] 2.1 Generate the client with the Vite react-ts template, then review
      each generated file line by line.
- [x] 2.2 Delete the demo files (`src/App.css`, `src/assets/`, all of
      `public/`, including the Vite-logo favicon) and the template's
      `client/README.md` and `.oxlintrc.json`. Type `App.tsx` down to a
      component that returns `null` (Stage 1 writes its test first). Remove the
      favicon `<link>` from `index.html`. Merge `client/.gitignore` into the
      root one: only `*.local` is new (Vite's `.env.local` files), then
      delete `client/.gitignore`.
- [x] 2.3 Create the root `package.json`, merge in the template's
      `package.json`, then delete the template's copy. No `license` field.
      `config.mongodbMemoryServer` moves to Stage 1, when
      `mongodb-memory-server` is installed.
- [x] 2.4 Type `pnpm-workspace.yaml`.
- [x] 2.5 Run `pnpm install`, and approve or deny build scripts as they come up.
- [x] 2.6 Add Tailwind (typed from its install guide): the Vite plugin, and the
      one-line `client/src/index.css`. Add `envDir` and `envPrefix` to
      `client/vite.config.ts`.
- [x] Commit point: client template and packages.

### Tooling

- [x] 3.1 Type `.prettierrc` and `.prettierignore`.
- [x] 3.2 Generate `server/tsconfig.json` with `tsc --init`, review it,
      then edit it to the settings in the plan.
- [x] 3.3 Type `tsconfig.test.json`.
- [x] 3.4 Type the one-line `server/src/index.ts` placeholder.
- [x] 3.5 Run `pnpm format:write` once, so the generated files pass `format`.
- [x] Commit point: tooling.

### Tests

- [x] 4.0 Install the test packages, and `tsx` for `dev:server`:
      `pnpm add -D vitest jsdom @testing-library/react @testing-library/dom tsx`.
      Approve or deny build scripts as they come up.
- [x] 4.1 Type `vitest.config.ts` (two projects, `TZ` set at the top).
- [x] 4.2 Type `client/src/test/setup.ts`.
- [x] 4.3 Write `server/test/tz.guard.test.ts` and watch it pass, then
      temporarily remove the `TZ` line and run it with `TZ=UTC` to watch it
      fail (the red step). Without `TZ=UTC` it falls back to the machine's
      zone, which isn't UTC either, so it still passes.
- [x] 4.4 Write `client/src/tz.guard.test.ts` the same way.
- [x] Commit point: test runner and guard tests.

### CI and docs

- [x] 5.1 Type `.github/workflows/ci.yml`.
- [x] 5.2 Type `README.md`.
- [x] 5.3 Type `docs/acceptance-checklist.md` (the two tables, no lines yet).
- [x] 5.4 Type `docs/decision-log.md` (the first entry).
- [x] 5.5 Run `lint`, `format`, `typecheck`, `test` and `build` locally.
- [x] Commit point: CI and docs.

### Finish

- [x] 6.1 Push `dev` and check that CI passes on GitHub.
- [x] 6.2 Merge `dev` into `main` and push. (Render isn't set up yet, so
      nothing deploys.)

## Stage 1: walking skeleton on Render

Goal: `https://jobs.<domain>/healthz` answers `{"status":"ok","db":"up"}`
with the deployed commit, the placeholder page loads over HTTPS, and
S1.1 to S1.4 pass on production.

Decided during the stage (recorded in the decision log at 6.8):
Render region Virginia with Atlas AWS `us-east-1`; `createApp({ config,
logger })` takes the logger as an input; three tests the design doesn't list
(`errors.test.ts`, `helpers.test.ts`, and `client/src/test/setup.guard.test.ts`,
added at 4.4); the error handler answers a 4xx error whose status is 404 with
`"Not found"`; `index.html`'s title becomes the app's name; a `check` script
that runs `lint`, `format`, `typecheck`, `test` and `build` in CI's order
(added at 5.1); `server/test/tsconfig.json`, which only extends
`tsconfig.test.json`, so VS Code (which finds only files named
`tsconfig.json`) checks test files with the same settings and files as the
CLI (added after 5.3); the closing docs commit stays on `dev` until Stage 2's
merge.

### Start

- [x] 0.1 Tick Stage 0's 6.2 and write these steps.
- [x] Commit point: Stage 1 steps.

### Atlas

- [x] 1.1 Create the Free cluster on AWS `us-east-1` (matches Render's
      Virginia region).
- [x] 1.2 Create users `jobs-prod` and `jobs-dev`, each with `readWrite` on
      its own database only (`jobs_prod` or `jobs_dev`), with a random
      password of at least 24 characters from the password manager. Use
      letters and digits only, so the password needs no URL encoding in the
      URI. Set network access to `0.0.0.0/0`. Create no database or
      collection by hand.
- [x] 1.3 Note the cluster's exact MongoDB version (an 8.0 patch, for
      example `8.0.x`) → 8.0.37. If the dashboard shows only the major version, run
      `db.version()` in the Atlas shell or Compass.
- [x] 1.4 Set `MONGODB_URI` in the local `.env` to the `jobs-dev` URI, with
      `/jobs_dev` in its path:
      `mongodb+srv://jobs-dev:<password>@<cluster-host>/jobs_dev?retryWrites=true&w=majority`.
      Store both URIs in the password manager.

### Test database

- [x] 2.1 `pnpm add -D mongodb-memory-server` (its build script is already
      denied in `pnpm-workspace.yaml`). Add to `package.json`:
      `"config": { "mongodbMemoryServer": { "version": "<1.3's version>",
      "preferGlobalPath": true } }`.
- [x] 2.2 In `ci.yml`, add an `actions/cache` step (current major, checked
      in its README) before `pnpm test`, with path
      `~/.cache/mongodb-binaries` and key
      `mongodb-binaries-${{ runner.os }}-<1.3's version>`. The version
      appears in `package.json` and here; change both together.
- [x] 2.3 Type `server/test/setup/globalSetup.ts`: start one
      `MongoMemoryServer`, `provide('mongoUri', uri)`, and return a
      teardown that stops it. Declare `mongoUri: string` in Vitest's
      `ProvidedContext`. Add `globalSetup` to the `server` project in
      `vitest.config.ts`.
- [x] 2.4 `pnpm add mongoose mongodb`. Write `server/test/helpers.test.ts`,
      then `server/test/helpers.ts`:
      - `assertTestUri(uri)` throws unless the host is `127.0.0.1` and the
        database name starts with `test-`. Tested with an Atlas-style host,
        `localhost`, a name without the prefix, and a valid URI.
      - `connectTestDb()` builds `test-<crypto.randomUUID()>` into the path
        of `inject('mongoUri')`, calls `assertTestUri`, connects Mongoose,
        and returns the URI (connect-mongo uses it in Stage 2).
      - `disconnectTestDb()` drops that database and disconnects.
- [x] 2.5 Run `pnpm test`. The first run downloads mongod into
      `~/.cache/mongodb-binaries` (`%USERPROFILE%\.cache\mongodb-binaries`
      on Windows).
- [x] Commit point: test database.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 3.1 `server/test/config.test.ts`, then `server/src/config.ts`.
      `readConfig(env)` returns `{ mongodbUri, port, commit, clientDir }`.
      A missing or empty `MONGODB_URI` and a `PORT` that isn't a whole
      number from 1 to 65535 are each named in one error, joined with `; `,
      and no value appears in the message (the test uses a distinctive bad
      `PORT` value and checks it's absent). `commit` is `RENDER_GIT_COMMIT`
      or `"dev"`. A missing or empty `PORT` gives 3000.
- [x] Commit point: config.
- [x] 3.2 `pnpm add express pino pino-http helmet` and
      `pnpm add -D supertest @types/express @types/supertest`. Approve or
      deny build scripts as they come up. Type
      `server/test/fixtures/client/index.html` and
      `server/test/fixtures/client/assets/test.js`. Add `testConfig()` to
      `helpers.ts`, with `clientDir` set to the fixtures folder.
- [x] 3.3 `app.test.ts`: `GET /api/anything` and `GET /auth/anything` give
      a JSON 404 `{ error: "Not found", requestId }`. This brings in
      `apiNotFound` (`errors.ts`), `createApp({ config, logger })` with
      `trust proxy` set to 1 (`app.ts`), and `createLogger({ destination?,
      level? })` plus the pino-http options with `genReqId` (`logger.ts`).
      Tests pass `createLogger({ level: "silent" })`.
- [x] 3.4 `app.test.ts`: the 404 has an `X-Request-Id` header equal to its
      `requestId`. (3.6 and 3.7 add the same check to their responses.)
- [x] 3.5 `server/test/errors.test.ts`, then `errorHandler` in `errors.ts`,
      on a small Express app with throwing routes: `HttpError` gives its
      status, `error` and `fields`; an error with a 4xx `status` gives that
      status with `"Not found"` for 404 and `"Invalid request body"`
      otherwise; a `CastError` gives 404; anything else gives 500
      `"Something went wrong"`. Every body has the `requestId`.
- [x] 3.6 `app.test.ts`: `/assets/missing.js` gives 404, not `index.html`;
      `/assets/test.js` has `Cache-Control` with a one-year `max-age` and
      `immutable`; `/` and `/anything` give `index.html` with
      `Cache-Control: no-cache`.
- [x] 3.7 `app.test.ts`: the CSP header names `accounts.google.com/gsi/`
      and has `frame-ancestors 'none'`; COOP is `same-origin-allow-popups`.
      This brings in `securityHeaders()` (`security.ts`).
- [x] 3.8 `server/test/logger.test.ts`: a small Express app with the
      pino-http options and a capture stream as the destination, and one
      route that sets a cookie. A POST with `Cookie`, `Authorization` and a
      JSON body is logged with the cookie, authorization and `set-cookie`
      values redacted, and with no body.
- [x] Commit point: app pipeline.
- [x] 3.9 `server/test/health.test.ts`, then `server/src/http/health.ts`,
      mounted in the app: 200 `{ status: "ok", db: "up", commit }` after
      `connectTestDb()`; 503 `{ status: "degraded", db: "down", commit }`
      after `disconnectTestDb()`.
- [x] 3.10 Replace `server/src/index.ts`: `readConfig(process.env)`,
      `mongoose.set('bufferCommands', false)`, `await mongoose.connect()`,
      `createApp({ config, logger: createLogger() })`, `listen(port)`, and a
      startup log line with the commit. Any failure logs and exits with
      code 1. Check by hand: `pnpm dev:server`, then
      `http://localhost:3000/healthz` shows `"db":"up"` and
      `"commit":"dev"`; `pnpm exec tsx server/src/index.ts` (no `.env`)
      exits with code 1 and names `MONGODB_URI`.
- [x] Commit point: health check and startup.

### Client

- [x] 4.1 `client/vite.config.ts`: `server.proxy` sends `/api` and `/auth`
      to `http://localhost:3000` (no `changeOrigin`, so the browser's
      `Origin` reaches the server).
- [x] 4.2 `pnpm add @tanstack/react-query react-router`.
- [x] 4.3 `client/src/queryClient.test.ts`, then `client/src/queryClient.ts`.
      `shouldRetry(failureCount, error)`: TanStack Query's `failureCount`
      starts at 0, so 0 gives true and 1 gives false; a 4xx (400 to 499) gives
      false; an error without a numeric `status` counts as status 0.
      The exported `queryClient` uses it for queries and sets mutations'
      `retry` to false.
- [x] 4.4 `client/src/test/setup.ts`: before each test, set the shared
      client's default query `retry` to false; after each test,
      `queryClient.clear()`.
- [x] 4.5 `client/src/components/ErrorBoundary.test.tsx`, then
      `ErrorBoundary.tsx`: a child that throws shows "Something went wrong.
      Reload the page." The test silences `console.error` with a spy.
- [x] 4.6 `client/src/App.test.tsx`, then `App.tsx`: a heading "Job
      Applications Tracker". Change `index.html`'s `<title>` to the same
      name.
- [x] 4.7 `client/src/main.tsx`: `StrictMode` >
      `QueryClientProvider` > `BrowserRouter` > `ErrorBoundary` > `App`.
- [x] Commit point: client shell.

### Local check

- [x] 5.1 Run `lint`, `format`, `typecheck`, `test` and `build` locally.
- [x] 5.2 Run `node --env-file=.env dist/server/src/index.js`, then check
      `http://localhost:3000` (placeholder page), `/healthz`, and that
      `/assets/nope.js` gives 404.
- [x] 5.3 Push `dev` and check that CI passes. The mongod cache misses on
      the first run and hits on the next.

### Deploy

- [x] 6.1 Add S1.1 to S1.4 to `docs/acceptance-checklist.md` (desktop
      only).
- [x] Commit point: Stage 1 checklist lines.
- [x] 6.2 Merge `dev` into `main` and push.
- [x] 6.3 Create the Render web service from the GitHub repo: Free plan,
      Virginia, branch `main`; build
      `corepack enable && pnpm install --frozen-lockfile && pnpm build`;
      start `node dist/server/src/index.js`; health check path `/healthz`;
      Auto-Deploy "After CI Checks Pass"; environment variable
      `MONGODB_URI` with the `jobs-prod` URI (`/jobs_prod` in its path). If
      `corepack enable` fails, use `npm install -g pnpm@12.18.0` instead.
      Check that `https://<service>.onrender.com/healthz` shows `main`'s
      SHA.
- [x] 6.4 Confirm in Render's dashboard that the health check path is
      active on a free instance.
- [x] 6.5 Domain steps 2 to 6 under "Build, deploy and domain" in the
      design: nameservers, add `jobs.<domain>` in Render, the CNAME (and
      no `AAAA`; `CAA` allowing `letsencrypt.org` and `pki.goog` if any
      exist), wait for the certificate, disable the `onrender.com`
      subdomain.
- [x] 6.6 Run S1.1 to S1.4 and add a run log row.
- [x] 6.7 Leave the service idle for at least 20 minutes, then send the
      idle write (Stage 1, manual step 5 in the design) and note which of
      the three outcomes happened → the app's JSON 404, after a delay.
- [x] 6.8 Add a decision log entry: region, Atlas version, the health
      check result (6.4), the idle outcome (6.7), and the changes listed at
      the top of this stage. Tick the steps;
      mongodb uses Mongoose's range (~7.8), so the app has one driver.
- [x] Commit point: Stage 1 results (stays on `dev` until Stage 2's merge).

## Stage 2: Google sign-in end to end

Goal: on `https://jobs.<domain>`, the author's account signs in with Google
and out again, an account not on the list is refused with no cookie, a session
survives a redeploy, and S2.1 to S2.4 pass on desktop, iPhone Safari and
Android Chrome.

Decided during the stage (recorded in the decision log at 6.5):
Google publishes an External consent screen only with a homepage and a
privacy policy URL, so the privacy policy is a static page on the root domain,
hosted through cPanel outside the repository (1.1); `http://localhost:3000`
is a fourth authorized JavaScript origin, so the built server's CSP and COOP
are checked locally before deploying (5.3);
`createApp({ config, logger, verifyIdToken })` keeps Stage 1's logger input;
tests build the app with `makeTestApp()` after `connectTestDb()`, because the
session store takes the connected client; tests the design doesn't list: an
`app.test.ts` case where a POST with no `Origin` gets 403 (it proves the write
guard is mounted), `SignedOutBanner.test.tsx`, and an `App.test.tsx` case for a
failed `GET /api/me`; when `GET /api/me` fails with anything but a 401 and
there is no session data yet, App shows "Couldn't reach the server." with a
"Try again" button; `client/src/types/env.d.ts` types
`import.meta.env.GOOGLE_CLIENT_ID`; a sign-in failure other than a 403 counts
as `"failed"`; neither `auth.signin` nor `auth.refused` logs the email;
the CSP and COOP match Google Identity Services' setup guide (its parent
path `https://accounts.google.com/gsi/` covers `client`, `style` and FedCM's
`fedcm.json`), but `Referrer-Policy` is `strict-origin-when-cross-origin`, as
the guide recommends, not helmet's `no-referrer`, which hides the page's
origin from Google's button (1.4); `pnpm why mongodb` shows a second
driver, 7.5.0, used only by `mongodb-memory-server-core` (dev), while
connect-mongo, Mongoose and the app share 7.8.0 (2.1); from 3.1 on, Claude
writes the files the design marks "Typed", test first, and the author reviews
each diff before its commit point; when a refetch of `['me']` gets a 401
after sign-in, the query function returns what `markSignedOut()` left, so a
session that ends shows the banner, not the sign-in page (4.3); `signOut()`
sets `['me']` to `null` and removes every other query, because `clear()`
would also remove `['me']` and leave the mounted hooks showing the email; a
failed `POST /auth/logout` makes `signOut()` throw and change nothing, since
the cookie may still be valid (4.5); `client/vite.config.ts` sets port 5173
with `strictPort`, because when 5173 was taken Vite moved to 5174, and the
write guard refused that `Origin` with a 403, which the sign-in page shows as
"not allowed" (5.2); Google's library adds a `<style>` tag and `style`
attributes to its placeholder button, which `style-src` blocks, so its logo
flashed at full width before the iframe arrived: `GoogleButton` sizes any
`svg` in its container to 18px, and `style-src` stays without
`'unsafe-inline'`; the other console lines at 5.3 are harmless (a 401 from
`GET /api/me` while signed out, Brave blocking `play.google.com/log`, and
COOP's report-only "would block" from Google's popup) (5.3); no iPhone was at
hand, and the Pixel 9 ran S2.1 to S2.4 in Brave, so the iPhone Safari and
Android Chrome runs come before Stage 3's merge to `main`, as a step in
Stage 3's list (6.4).

### Start

- [x] 0.1 Tick Stage 1's last commit point and write these steps.
- [x] Commit point: Stage 2 steps.

### Google Cloud

- [x] 1.1 Create a Google Cloud project. In Google Auth Platform, set up the
      consent screen: app name Job Applications Tracker, the author's support
      and contact email, no logo; audience External; data access with only
      the `openid` and `.../auth/userinfo.email` scopes. Publishing ("In
      production") also needs a homepage and a privacy policy URL: the
      homepage is `https://jobs.<domain>`, and the privacy policy is a static
      `privacy.html` uploaded to the root domain through cPanel, outside the
      repository. Add the root domain under Authorized domains, then publish.
      With no sensitive scope and no logo, it needs no verification.
- [x] 1.2 Create one OAuth client of type Web application, with the
      authorized JavaScript origins `https://jobs.<domain>`,
      `http://localhost:5173`, `http://localhost:3000` and `http://localhost`,
      and no redirect URIs. Store the client id in the password manager.
      Sign-in uses only the id; the client secret is never stored or used.
- [x] 1.3 Generate two `SESSION_SECRET` values with the command in
      `.env.example`, one for development and one for production. Store both,
      the client id and the allowlist (the author's account and the second
      test account) in the password manager. Fill in `SESSION_SECRET` (the
      development one), `GOOGLE_CLIENT_ID` and `ALLOWED_EMAILS` in this
      computer's `.env`, and in the other computer's before working there.
      S2.2 needs a third account, not on the list.
- [x] 1.4 Compare `securityHeaders()` with what Google Identity Services'
      setup guide says about CSP, COOP and `Referrer-Policy` (helmet's
      default `Referrer-Policy` is `no-referrer`). Note the result for 6.5. If
      a header must change, change `app.test.ts` first, then `security.ts`,
      and add the change to the list at the top of this stage.

### Packages

- [x] 2.1 `pnpm add google-auth-library express-session connect-mongo` and
      `pnpm add -D @types/express-session`. Approve or deny build scripts as
      they come up. Check the majors against "Versions" in the design
      (google-auth-library 11, express-session 1, connect-mongo 6), and that
      `pnpm why mongodb` shows one version, so connect-mongo and Mongoose
      share one driver.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 3.1 `server/test/allowlist.test.ts`, then `server/src/auth/allowlist.ts`.
      `parseAllowlist(raw)` splits on commas, trims, lowercases and drops
      blanks: `" Alice@Example.com,, ,bob@example.com "` gives the two
      lowercased emails. `isAllowed(set, email)` lowercases the email first.
- [x] 3.2 `config.test.ts`, then `config.ts`. `readConfig` adds
      `sessionSecret`, `googleClientId`, `allowedEmails` (a `Set` from
      `parseAllowlist`) and `appOrigin`. The Stage 1 cases start from a full
      valid environment (`validEnv()` in the test), so only the variable under
      test is missing or changed. New problems, in the same joined error and
      without any value: `SESSION_SECRET is missing` or `SESSION_SECRET must
      be at least 32 characters` (31 refused, 32 accepted);
      `GOOGLE_CLIENT_ID is missing`; `ALLOWED_EMAILS is missing` (also when
      parsing leaves no email); `APP_ORIGIN is missing` or `APP_ORIGIN must
      be an origin, with no path or trailing slash` (the value must equal
      `new URL(value).origin`). Add the four fields to `testConfig()`:
      allowlist `alice@example.com` and `bob@example.com`, `appOrigin`
      `http://localhost:5173`, and a 32-character secret.
- [x] Commit point: allowlist and config.
- [x] 3.3 `server/test/security.test.ts`, then `writeGuard(appOrigin)` in
      `security.ts`, on a small Express app (pino-http, the guard, one route
      answering 204, the error handler). The `Origin` check runs first: on any
      method but GET and HEAD, a missing or foreign `Origin` gives 403
      `{ error: "Forbidden", requestId }`. Then, on POST and PATCH, a body
      that isn't `application/json` gives 415
      `{ error: "Send JSON", requestId }`. The guard passes both on as an
      `HttpError`. Cases: a form-encoded POST (415), a POST with a foreign
      `Origin` (403), a POST and a DELETE with no `Origin` (403), and a GET
      with no `Origin` (204).
- [x] 3.4 Type `server/src/auth/googleVerifier.ts` (no test: it calls
      Google's servers). It exports `GoogleIdentity`
      (`{ sub, email, emailVerified }`), the `VerifyIdToken` type, and
      `makeGoogleVerifier(clientId)`, which calls
      `OAuth2Client.verifyIdToken({ idToken, audience: clientId })` and maps
      `email_verified` to `emailVerified`. Any failure, or a payload without
      `sub` or `email`, throws `HttpError(401, "Invalid sign-in token")`.
- [x] 3.5 Refactor; the tests stay green. `createApp({ config, logger,
      verifyIdToken })`, and `index.ts` passes
      `makeGoogleVerifier(config.googleClientId)`. In `helpers.ts`, add
      `fakeVerifier` (`"valid:<email>"` gives
      `{ sub: "sub-<email>", email, emailVerified: true }`,
      `"unverified:<email>"` the same with `emailVerified: false`, anything
      else throws `HttpError(401, "Invalid sign-in token")`) and
      `makeTestApp({ logger? })`, which returns `{ app, config }` built from
      `testConfig()`, the fake verifier and a silent logger. `app.test.ts` and
      `health.test.ts` build their app with it after `connectTestDb()`.
- [x] 3.6 `app.test.ts`: on `POST /auth/google` with the test `Origin`,
      malformed JSON gives 400 and a body over 100 KB gives 413, both
      `{ error: "Invalid request body", requestId }`; a JSON POST with no
      `Origin` gives 403. This mounts `express.json()` and the write guard on
      `/auth` and `/api` (pipeline step 5, without the session yet).
- [x] 3.7 `server/test/auth.test.ts`: an allowed sign-in
      (`{ credential: "valid:alice@example.com" }`) gives 200 `{ email }` and
      sets `sid` with `HttpOnly` and `SameSite=Lax`, and with `Secure` only
      when `X-Forwarded-Proto: https` arrives; `readSession(agent)` shows
      `userId: "sub-alice@example.com"` and the email. This brings in
      `server/src/types/express.d.ts` (`SessionData`), `sessionMiddleware`
      (`session.ts`, mounted between `express.json()` and the write guard),
      and `authRouter`'s `POST /google` (`routes.ts`), which sets the
      session's `userId` and `email` and saves it. Add to `helpers.ts`:
      `signIn(agent, email)`, which sets the test `Origin` on the agent and
      posts the credential, and `readSession(agent)`, which reads the stored
      session for the agent's `sid` (the cookie value is
      `s:<id>.<signature>`, URL-encoded; connect-mongo stores `session` as a
      JSON string).
- [x] 3.8 `auth.test.ts`: a missing `credential` gives 400
      `"Missing credential"`; a bad token gives 401 `"Invalid sign-in token"`;
      `"unverified:alice@example.com"` and an unlisted account each give 403
      `"Not allowed"`. Each refusal sends no `Set-Cookie` and leaves the
      `sessions` collection empty.
- [x] 3.9 `auth.test.ts`: signing in again with the same agent gives a new
      `sid` value. This brings in `req.session.regenerate()` before the
      session's fields are set.
- [x] 3.10 `auth.test.ts`: after sign-in, `GET /api/me` gives `{ email }`;
      with no session it gives 401 `"Not signed in"` and no `Set-Cookie`;
      `POST /auth/logout` with `{}` gives 204 and clears `sid`, and the next
      `GET /api/me` gives 401. `app.test.ts`: an anonymous
      `GET /api/anything` now gives 401 (`requireAuth` comes before the JSON
      404), a signed-in one gives the JSON 404, and `GET /auth/anything`
      stays a JSON 404. This brings in `requireAuth` (`requireAuth.ts`),
      `Request.user` in `express.d.ts`, `meRouter`, `POST /logout`, and
      pipeline steps 6 to 8.
- [x] 3.11 `auth.test.ts`: after `config.allowedEmails.delete(...)`, the next
      `GET /api/me` gives 401 and `readSession` finds no session. This brings
      in `requireAuth(getAllowlist)`, with `() => config.allowedEmails` passed
      by `createApp`; `POST /auth/google` reads the same getter.
- [x] 3.12 `auth.test.ts`, with `makeTestApp({ logger })` writing to a
      capture stream (move `captureStream()` from `logger.test.ts` into
      `helpers.ts`): a sign-in logs the message `auth.signin`; a refusal logs
      `auth.refused` with `reason` `"email_unverified"` or `"not_allowed"`;
      no log line contains the email.
- [x] Commit point: sign-in routes.
- [x] 3.13 Check by hand: `pnpm dev:server` starts with the new `.env`, and a
      POST to `http://localhost:3000/auth/google` with
      `Origin: http://localhost:5173` and `{"credential":"x"}` gives 401
      `"Invalid sign-in token"` from the real verifier.

### Client

- [x] 4.1 `client/index.html` loads `https://accounts.google.com/gsi/client`
      with `async`. Type `client/src/types/gsi.d.ts`
      (`window.google.accounts.id.initialize` and `renderButton`, and
      `window.onGoogleLibraryLoad`) and `client/src/types/env.d.ts`
      (`GOOGLE_CLIENT_ID: string` in `ImportMetaEnv`).
- [x] 4.2 `client/src/api.test.ts`, then `client/src/api.ts`:
      `apiFetch<T>(path, { method, body })` and
      `ApiError { status, error, fields, requestId }`. One case per rule: a
      204 gives `undefined`; a JSON success is parsed; a JSON error throws
      with the server's `error`, `fields` and `requestId`; an HTML answer and
      a rejected fetch each throw status 0 with "Couldn't reach the server.
      Try again."; a POST without a body sends `{}`. Tests mock `fetch` with
      `vi.spyOn(globalThis, "fetch")`.
- [x] 4.3 `client/src/session.test.ts`, then `client/src/session.ts`: the
      `['me']` query function maps a 401 from `GET /api/me` to `null`;
      `useSession()` reads it. `apiFetch` calls `markSignedOut()` on a 401
      from `/api/*`, which turns `{ email }` into
      `{ email, signedOut: true }`; a 401 from `/auth/google` doesn't.
- [x] 4.4 `session.test.ts`: `signInWithCredential(credential)` posts to
      `/auth/google`. A 200 sets `['me']` to `{ email }` and refetches the
      other queries. A 403 stores `"refused"` under `['signInError']`, any
      other failure stores `"failed"`, and `['me']` stays as it was; the next
      attempt clears it. `useSignInError()` reads it.
- [x] 4.5 `session.test.ts`: `signOut()` posts `/auth/logout`, clears the
      cache and sets `['me']` to `null`.
- [x] Commit point: client session.
- [x] 4.6 Type `client/src/test/render.tsx`: `renderWithProviders(ui,
      { url = "/" })` renders inside `QueryClientProvider` with the shared
      `queryClient` and a `MemoryRouter` at `url`. In `setup.ts`, stub
      `window.google` (`initialize` and `renderButton` as `vi.fn()`) before
      each test and remove it after.
- [x] 4.7 `client/src/components/GoogleButton.test.tsx`, then
      `GoogleButton.tsx`. With the stub, it renders the button
      (`renderButton` gets its element); without it, it renders once
      `window.onGoogleLibraryLoad` fires; two mounts call `initialize` once
      and `renderButton` twice. `initialize` gets `client_id` from
      `import.meta.env.GOOGLE_CLIENT_ID` (set in the test with
      `vi.stubEnv`), `ux_mode: "popup"`, and a callback that calls
      `signInWithCredential`. The once-per-page-load flag is module state,
      so each case imports a fresh copy (`vi.resetModules()`, then
      `await import()`).
- [x] 4.8 `client/src/pages/SignInPage.test.tsx`, then `SignInPage.tsx`: the
      app's name as the `<h1>`, the Google button, and the message from
      `['signInError']`: "This Google account is not allowed to use this
      app." after a 403 from `POST /auth/google`, "Sign-in failed. Try
      again." after a 401. The tests call `signInWithCredential()` with
      `fetch` mocked. The message is a `SignInError` component exported from
      `SignInPage.tsx`, so the banner shows the same text.
- [x] 4.9 `client/src/components/SignedOutBanner.test.tsx`, then
      `SignedOutBanner.tsx`: "Signed out: sign in again" with the Google
      button; after a 403 from `POST /auth/google`, the refusal message shows
      inside the banner and the banner stays.
- [x] 4.10 `App.test.tsx`, then `App.tsx`, rendered with
      `renderWithProviders`: a 401 on `GET /api/me` shows the sign-in page; a
      200 shows the email and a "Sign out" button in a header above the
      placeholder heading; a rejected fetch shows "Couldn't reach the
      server." and a "Try again" button, which refetches `['me']` (a 200 then
      shows the email). While `['me']` loads, App shows nothing. When
      `['me']` is signed out mid-session, the banner shows above the page.
- [x] Commit point: client sign-in.

### Local check

- [x] 5.1 Run `pnpm check`.
- [x] 5.2 Run `pnpm dev:server` and `pnpm dev:client`. At
      `http://localhost:5173`: sign in with the author's account (the header
      shows the email; DevTools shows `sid` with `HttpOnly` and `Lax`, without
      `Secure`); restart `dev:server` and reload (still signed in: the session
      is in `jobs_dev`); Sign out (the sign-in page); sign in with the third
      account (the refusal message, and no `sid`).
- [x] 5.3 Run `pnpm build`, then the built server with `APP_ORIGIN` set to
      `http://localhost:3000` in the shell, which wins over `.env`
      (PowerShell: `$env:APP_ORIGIN = "http://localhost:3000"`, then
      `node --env-file=.env dist/server/src/index.js`). At
      `http://localhost:3000`, sign in and out: no CSP error in the console,
      and Google's popup closes after the account is picked.
- [x] 5.4 Push `dev` and check that CI passes.

### Deploy

- [x] 6.1 Add S2.1 to S2.4 to `docs/acceptance-checklist.md` (desktop,
      iPhone Safari and Android Chrome).
- [x] Commit point: Stage 2 checklist lines.
- [x] 6.2 In Render's environment, add `SESSION_SECRET` (the production one),
      `GOOGLE_CLIENT_ID`, `ALLOWED_EMAILS` and
      `APP_ORIGIN=https://jobs.<domain>`, with "Save only": the merge
      deploys. The build reads `GOOGLE_CLIENT_ID` too, so it must be set
      before 6.3.
- [x] 6.3 Merge `dev` into `main` and push. Check that `/healthz` shows
      `main`'s SHA.
- [x] 6.4 Run S2.1 to S2.4 on each device, and add one run log row per device
      and browser.
- [x] 6.5 Add a decision log entry: the setup guide check (1.4), anything
      Google's console or the phones did differently from the design, and the
      changes listed at the top of this stage. Tick the steps.
- [x] Commit point: Stage 2 results (stays on `dev` until Stage 3's merge).

## Stage 3: full schema, create and list

Goal: on `https://jobs.<domain>`, the signed-in account adds an application
with company and role only or with every field, sees it in the list in the
default order, gets a message under the field for bad input with the form
kept, and S3.1 to S3.3 pass on desktop. The phone runs (S2.1 to S2.4,
carried over from Stage 2's 6.4, and S3.1 to S3.3, in iPhone Safari and
Android Chrome) wait until the devices are available, and must pass before
Stage 4a's merge (5.2).

Decided during the stage (recorded in the decision log at 5.5):
the design's Stage 3 has no manual setup, so the only manual work is the
local check, the carried-over phone runs and the checklist; the field
messages in `MESSAGES` are "Required", "At most {n} characters", "Not
allowed", "Must be text", "Must start with http:// or https://", "Not a valid
option", "Use a real date (YYYY-MM-DD)" and "Can't be in the future"; a 400
with `fields` has the `error` "Check the fields", and a body that isn't a
JSON object gets "Invalid request body" (1.1); `"Check the fields"` is
`MESSAGES.checkFields`, since `input.ts` and `errors.ts` both send it (1.1);
`client/src/api.ts` uses the shared `ApiErrorBody` instead of its own
`ErrorBody` (1.3); `normalizeInput` also refuses an empty or `null` status
with "Required", and an absent one keeps the schema's default (2.2);
`trashed()` waits for Stage 5 and `formatTime()` for Stage 4a, the first
stages that use them (2.4, 3.1); a history entry's `status` has no `enum` of
its own, since it is always copied from a status that has just passed
validation, and an `enum` there would also report a bad status as
`statusHistory.0.status` (2.4); the Stage 2 phone runs sit just before the
merge, against the production commit `25b7557` (5.2); with no phones
available, those runs and Stage 3's own phone runs move to before Stage 4a's
merge, and Stage 3 merges after its desktop checks alone (5.2).

### Start

- [x] 0.1 Tick Stage 2's last commit point and write these steps.
- [x] Commit point: Stage 3 steps.

### Shared

- [x] 1.1 Type `shared/fields.ts` (data only, no test): `STATUSES`
      (`saved`, `applied`, `interviewing`, `offer`, `rejected`, `withdrawn`,
      `no_response`, `as const`), `STATUS_LABELS` (Saved, Applied,
      Interviewing, Offer, Rejected, Withdrawn, No response),
      `OPEN_STATUSES` (saved, applied, interviewing), `CLOSED_STATUSES` (the
      other four), `WORK_MODES` (`remote`, `hybrid`, `onsite`) and
      `WORK_MODE_LABELS` (Remote, Hybrid, On-site), `LIMITS` (company 150,
      role 150, jobUrl 2048, location 150, salaryRange 100, nextStep 1000,
      jobDescription 10000, coverLetter 10000, note 2000), `WRITABLE_FIELDS`
      (company, role, status, appliedDate, jobUrl, location, salaryRange,
      workMode, nextStep, jobDescription, coverLetter), `MESSAGES` (the texts
      in the list at the top of this stage; `tooLong(n)` builds "At most
      {n} characters" with the number formatted by `toLocaleString("en-US")`),
      and the types `Status`, `WorkMode` and `WritableField`. No `enum`.
- [x] 1.2 `shared/bullets.test.ts`, then `shared/bullets.ts`:
      `cleanBullets(text)` replaces `/(?<=\S)[ \t]*•/gu` with `"\n•"`.
      `a•b`, `a •b` and `a\t•b` each give `a\n•b`; `•a` and `a\n•b` are
      unchanged; running it twice gives the same result; text with no bullet
      is unchanged.
- [x] 1.3 Type `shared/api.ts`: `StatusHistoryEntry` (`{ status, changedAt }`,
      an ISO string), `ApplicationInput` (company and role `string`, status
      `Status`, workMode `WorkMode | null`, the other seven `string | null`,
      with `appliedDate` as `YYYY-MM-DD`), `ApplicationSummary` (`id, company,
      role, status, appliedDate, location, workMode, salaryRange, nextStep,
      createdAt`), `ApplicationDetail` (the summary plus `jobUrl,
      jobDescription, coverLetter, statusHistory, deletedAt, updatedAt`; no
      `notes` until Stage 4b) and `ApiErrorBody` (`{ error, fields?,
      requestId }`). `client/src/api.ts` imports `ApiErrorBody` in place of
      its local `ErrorBody`, which proves the client reaches `shared/`
      (imports use the `.js` extension, as on the server). Run
      `pnpm typecheck` and `pnpm test`; if `tsc -b client` reports TS6307,
      add `../shared` to `client/tsconfig.app.json`'s `include`.
- [x] Commit point: shared fields and types.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 2.1 `server/test/dates.test.ts`, then `server/src/lib/dates.ts`.
      `parseDay(s, now)` returns a UTC-midnight `Date`, or the message
      string: `2026-11-14` gives `Date.UTC(2026, 10, 14)`; `2026-02-30`,
      `2026-2-3` and `""` give "Use a real date (YYYY-MM-DD)". With `now` at
      `2026-11-14T23:30` New York time (`2026-11-15T04:30Z`), `2026-11-16` is
      accepted and `2026-11-17` gives "Can't be in the future".
      `formatDay(date)` gives `YYYY-MM-DD` in UTC: `Date.UTC(2026, 10, 14)`
      gives `2026-11-14` although New York is still on the 13th.
- [x] 2.2 `server/test/input.test.ts`, then
      `server/src/applications/input.ts`. `normalizeInput(body,
      { partial })` collects every field problem into one
      `HttpError(400, "Check the fields", fields)`; a body that isn't a plain
      object (an array, a string, `null`) gives
      `HttpError(400, "Invalid request body")`. Cases: `userId` and `notes`
      give "Not allowed"; a number, an array and an object each give "Must
      be text" for that field; strings are trimmed; an empty or `null`
      optional field, `appliedDate` included, becomes `null`; on create
      (`partial: false`) a missing, empty or `null` company or role gives
      "Required", and on PATCH (`partial: true`) only the fields sent are
      checked, so `{}` gives `{}`; `jobDescription` comes back with its
      bullets cleaned; a bad date gives the date message; `appliedDate`
      comes back as a `Date`.
- [x] Commit point: dates and input.
- [x] 2.3 `errors.test.ts`: a Mongoose `ValidationError` (from
      `validateSync()` on a small schema in the test, with two failing paths)
      gives 400 `{ error: "Check the fields", fields, requestId }` with one
      message per path. This brings in the mapping in `errors.ts`.
- [x] 2.4 Add `buildInput(overrides)` to `helpers.ts`: a valid
      `ApplicationInput` with every field filled.
      `server/test/applications.test.ts`: signed in as Alice, `POST /api/applications` with company and role only
      gives 201 with status `saved`, `statusHistory` of one
      `{ status: "saved", changedAt }`, `appliedDate: null`, `deletedAt: null`,
      and exactly the `ApplicationDetail` keys. This brings in `model.ts`
      (the schema with messages from `MESSAGES`, the `statusHistory`
      subschema with `_id: false`, the index, and the `toJSON` transform that
      maps `_id` to `id`, drops `__v` and `userId`, and formats `appliedDate`
      with `formatDay`), `repo.ts` (`active(userId)` and `create(userId,
      input)`, which writes the first history entry; `trashed()` comes in
      Stage 5) and `routes.ts`'s `POST /`, mounted by `createApp` on
      `/api/applications` after `requireAuth`.
- [x] 2.5 `applications.test.ts`: `buildInput()` round-trips every field,
      with `appliedDate` as `YYYY-MM-DD`; a create with status `applied` gives
      a first history entry of `applied`.
- [x] 2.6 `applications.test.ts`: each of these gives 400
      `{ error: "Check the fields", fields, requestId }` naming the field,
      and writes no document: no company ("Required"); a 151-character role
      ("At most 150 characters"); `jobUrl` `javascript:alert(1)` ("Must start
      with http:// or https://"); `workMode` `"office"` and `status` `"done"`
      ("Not a valid option"); `appliedDate` `2999-01-01` ("Can't be in the
      future"); `"ab•".repeat(3000)` as the description, 9,000 characters that
      cleanup turns into 12,000 ("At most 10,000 characters"); a posted
      `userId` ("Not allowed"). The length, URL and option rules live in the
      schema, with `runValidators` on later updates.
- [x] 2.7 `applications.test.ts`: `GET /api/applications` gives exactly the
      `ApplicationSummary` keys for each row, and leaves out a row whose
      `deletedAt` was set through the model. This brings in
      `listActive(userId)` with a projection, and `routes.ts`'s `GET /`.
- [x] 2.8 `server/test/crossUser.test.ts`: Alice creates an application;
      Bob's `GET /api/applications` doesn't include it.
- [x] Commit point: applications routes.

### Client

- [x] 3.1 `client/src/lib/dates.test.ts`, then `client/src/lib/dates.ts`.
      With `vi.useFakeTimers({ toFake: ["Date"] })` at `2026-11-14T23:30` New
      York time, `todayLocal()` gives `2026-11-14`. `displayDay("2026-11-14")`
      gives `Nov 14, 2026` (`en-US`, `dateStyle: "medium"`,
      `timeZone: "UTC"`), so the day doesn't shift. `formatTime()` comes in
      Stage 4a.
- [x] 3.2 `client/src/lib/listView.test.ts`, then `client/src/lib/listView.ts`:
      `sortApplications(list)` returns a new array: rows with no applied date
      first, then applied date newest first; ties (both empty, or the same
      date) by `createdAt` newest first.
- [x] 3.3 Type `client/src/components/CharCounter.tsx`: `n / limit` (numbers
      with `toLocaleString("en-US")`), red (`text-red-700`) only when `n` is
      over the limit.
- [x] Commit point: client helpers.
- [x] 3.4 `client/src/pages/ListPage.test.tsx`, then `ListPage.tsx`: loads
      `['applications']` and shows a `<h1>` "Applications", a "New
      application" link to `/applications/new`, and a table with Company,
      Role and Status on all widths, and Location, Applied (`displayDay`) and
      Work mode (its label) from `sm` (`hidden sm:table-cell`). Cases: rows in
      the default order from an unsorted response, each with company, role
      and status label; an empty list shows "No job applications yet. Add one
      to get started."; a failed load shows the `ApiError`'s message and a
      "Try again" button. While loading, it shows "Loading…".
- [x] 3.5 Type `client/src/pages/NotFoundPage.tsx`: a `<h1>` "Not found" and
      a "Back to the list" link to `/`.
- [x] 3.6 `client/src/pages/ApplicationFormPage.test.tsx`, then
      `ApplicationFormPage.tsx`: a `<h1>` "New application" and the eleven
      fields, labelled Company, Role, Status, Applied date, Job URL, Location,
      Salary range, Work mode, Next step, Job description and Cover letter.
      Status defaults to Saved; Work mode's empty option is "Not set" and
      sends `null`; Applied date is `<input type="date">`; job description
      and cover letter are textareas with a `CharCounter` (the description
      counts `cleanBullets(value).length`). The form has `noValidate`, and no
      `maxLength`, `required` or `pattern`. Each field message shows under its
      field (`aria-describedby`); any other error shows above Save. Save
      posts, then invalidates `['applications']` and goes to `/`; a "Cancel"
      link goes to `/`. Cases, rendered through `App` at `/applications/new`
      with `GET /api/me` answering 200: a 400 with `fields.company` shows
      "Required" under Company; a 401 keeps every typed value and shows the
      banner; an HTML answer keeps every typed value and shows "Couldn't
      reach the server. Try again."; a second click while the POST is pending
      sends no second request.
- [x] 3.7 `App.test.tsx`, then `App.tsx`: routes `/` (`ListPage`),
      `/applications/new` (`ApplicationFormPage`) and `*` (`NotFoundPage`).
      The header gains the app's name as a link to `/` and a "New" link to
      `/applications/new`; the placeholder heading goes. The Stage 2 cases
      that look for the placeholder heading look for the list's heading
      instead.
- [x] Commit point: list and create pages.

### Local check

- [x] 4.1 Run `pnpm check`.
- [x] 4.2 Run `pnpm dev:server` and `pnpm dev:client`. At
      `http://localhost:5173`: add one with company and role only (top of
      the list, Saved); add one with a 151-character company (the message
      under Company, every value kept); add one with every field, pasting a
      description with inline bullets (the counter counts the cleaned text,
      and the saved row sits in the default order). In DevTools' responsive
      mode at 360 px, the list shows company, role and status only, with no
      sideways scrolling.
- [x] 4.3 Push `dev` and check that CI passes.

### Deploy

- [x] 5.1 Add S3.1 to S3.3 to `docs/acceptance-checklist.md` (desktop,
      iPhone Safari and Android Chrome).
- [x] Commit point: Stage 3 checklist lines.
- [x] 5.2 Phone runs deferred: no iPhone or Android device is available.
      S2.1 to S2.4 and S3.1 to S3.3 in iPhone Safari and in Android Chrome
      move to Stage 4a, before its merge. S2.2 needs the third account; S2.4
      needs a manual redeploy from Render.
- [x] 5.3 Merge `dev` into `main` and push. Check that `/healthz` shows
      `main`'s SHA. No new environment variables.
- [x] 5.4 Run S3.1 to S3.3 on desktop, and add one run log row. The
      applications they add stay in `jobs_prod` until Delete forever arrives
      in Stage 5, so give them a company that says "Test".
- [x] 5.5 Add a decision log entry: the deferred phone runs (5.2) and the
      changes listed at the top of this stage. Tick the steps.
- [x] Commit point: Stage 3 results (stays on `dev` until Stage 4a's merge).

## Stage 4a: detail, edit, status change, timeline and Move to Trash

Goal: on `https://jobs.<domain>`, the signed-in account opens an application
from the list, edits it, changes its status in the quick status control (with
the applied date rule), sees the timeline oldest first in local time, and
moves it to Trash; another account's URL shows "Not found"; and S4a.1 to S4a.7
pass on desktop, iPhone Safari and Android Chrome. Before the merge, the phone
runs carried over from Stages 2 and 3 pass on production `97f27d0`.

Decided during the stage (recorded in the decision log at 4.5):
the applied date rule also runs in the create form, since the form's status
select has one change handler for both modes; the detail page shows every
field, with "Not set" for an empty one; `formatTime(iso)` gives
`Nov 14, 2026, 11:30 PM` (`en-US`, `dateStyle: "medium"`,
`timeStyle: "short"`, the browser's zone); the quick status control's Save is
enabled only when the status or the date differs from the stored one, and its
PATCH holds only what changed; a PATCH of `{}` gives 200 with the document
unchanged (a test the design doesn't list); after a PATCH the client
invalidates `['applications']` and `['application', id]`, and after Move to
Trash it removes `['application', id]` and invalidates `['applications']`
(`['trash']` joins in Stage 5, the first stage that has it); the edit form
shows a load failure other than a 404 with its message and "Try again", as
the detail page does (a case step 2.8 didn't list), and its change check
compares against the values the form opened with, so a refetch while editing
never adds an untouched field to the PATCH; the copy is "Edit
application" (the edit form's `<h1>`), "Edit" and "Move to Trash" (the detail
page's actions), "Save status" (the quick status control) and "Timeline" (its
`<h2>`); both `health.test.ts` cases wait for the session store's
`expires_1` TTL index before they disconnect, since connect-mongo creates that
index in the background and a disconnect that cuts it off leaves an unhandled
rejection, which Vitest reports as an error (a test-only fix: the degraded
case first, then the db up case after the same failure in CI on `2062e47`;
the other test files disconnect in `afterAll`, after the index is built);
and on phones, S4a.2 turns the phone sideways before checking the list,
since the list hides Location below 640 px.

### Start

- [x] 0.1 Tick Stage 3's last commit point and write these steps.
- [x] Commit point: Stage 4a steps.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 1.1 `applications.test.ts`: `GET /api/applications/:id` on Alice's
      application gives 200 with exactly the `ApplicationDetail` keys and
      `deletedAt: null`; an id that matches nothing
      (`new mongoose.Types.ObjectId()`) and a malformed id (`nope`) each give
      404 `{ error: "Not found", requestId }`. This brings in
      `getActive(userId, id)` (`findOne` on `active(userId)` plus `_id`) and
      `routes.ts`'s `GET /:id`, which turns `null` into
      `HttpError(404, "Not found")`. The malformed id reaches the error
      handler as a `CastError`.
- [x] 1.2 `applications.test.ts`, PATCH without a status:
      `{ location: "Lisbon" }` gives 200 with the new location, and every
      other field and `statusHistory` as before; `{ location: null }` clears
      it; `{ company: null }` gives 400 with `fields.company` "Required";
      `{ company: 5 }` gives 400 "Must be text"; a 151-character role gives
      400 "At most 150 characters" (the schema's check, so it proves
      `runValidators`); `{}` gives 200 with the document unchanged; an id that
      matches nothing and a malformed id each give 404. This brings in
      `updateActive(userId, id, fields, nextStatus?)`'s fields-only update
      (`findOneAndUpdate` with `returnDocument: "after"` and
      `runValidators: true`) and `PATCH /:id`, which calls
      `normalizeInput(body, { partial: true })` and passes `status` apart
      from the other fields.
- [x] 1.3 `applications.test.ts`, status changes, with
      `vi.useFakeTimers({ toFake: ["Date"] })` and `vi.setSystemTime()`:
      `{ status: "applied" }` on a Saved application appends one
      `{ status: "applied", changedAt }` with the faked time; sending it again
      adds no entry; two PATCHes of `interviewing` sent at once
      (`Promise.all`) add exactly one entry; the current status sent with
      `location: "Porto"` changes the location and adds no entry;
      `{ status: "done" }` gives 400 "Not a valid option". This brings in the
      `nextStatus` path from "Main flows" in the design: one atomic
      status-and-history update filtered on `status: { $ne: next }`, then the
      fields-only update when it matched nothing.
- [x] 1.4 `applications.test.ts`: `DELETE /api/applications/:id` gives 204;
      after it, the detail gives 404, the list leaves the row out, and the
      document (read through the model) has `deletedAt` set and the same
      `statusHistory`; a second DELETE gives 404, and so does a malformed id.
      This brings in `trash(userId, id)` (`updateOne` on `active(userId)` plus
      `_id`, with `$set: { deletedAt: new Date() }`; the route turns a
      `matchedCount` of 0 into a 404) and `DELETE /:id`.
- [x] 1.5 `crossUser.test.ts`: Bob gets 404 on Alice's `GET`, `PATCH` and
      `DELETE /api/applications/:id`, and her document is unchanged after
      them.
- [x] Commit point: application id routes.

### Client

- [x] 2.1 `client/src/lib/dates.test.ts`, then `dates.ts`: in New York,
      `formatTime("2026-11-15T04:30:00.000Z")` gives `Nov 14, 2026, 11:30 PM`
      (`en-US`, `dateStyle: "medium"`, `timeStyle: "short"`, no `timeZone`,
      so the browser's zone).
- [x] 2.2 `client/src/lib/appliedDateRule.test.ts`, then `appliedDateRule.ts`:
      `nextAppliedDate(nextStatus: Status, currentDate: string, today:
      string): string`, with `""` for an empty date. `applied` with `""`
      gives `today`; `applied` with `2026-11-01` keeps it; `interviewing`
      with `""` gives `""`; `saved` with `2026-11-14` (applied back to saved)
      keeps the date.
- [x] 2.3 `ApplicationFormPage.test.tsx`, then `ApplicationFormPage.tsx`, in
      create mode, with `Date` faked as in `dates.test.ts`: choosing
      Applied with an empty Applied date fills in `todayLocal()`; choosing
      Applied with a date keeps it; the filled date can still be changed. The
      status select's change handler calls `nextAppliedDate`.
- [x] Commit point: time format and applied date rule.
- [x] 2.4 `client/src/components/Timeline.test.tsx`, then `Timeline.tsx`:
      `Timeline({ history }: { history: StatusHistoryEntry[] })` shows a
      `<h2>` "Timeline" and an `<ol>`, one item per entry with its status
      label and `formatTime(changedAt)`. Entries out of order in the data
      render oldest first (a sorted copy; the ISO strings from the server
      compare correctly as text), in New York time. The label shows alone
      until Stage 6 adds `StatusBadge`.
- [x] 2.5 Add `buildDetail(overrides)` to `client/src/test/responses.ts`: an
      `ApplicationDetail` with company and role, status `saved`, a one-entry
      history and every optional field `null`.
      `client/src/components/QuickStatus.test.tsx`, then `QuickStatus.tsx`:
      `QuickStatus({ application }: { application: ApplicationDetail })`,
      with a Status select and an Applied date input. Cases, with the faked
      `Date`: on a Saved application with no date, choosing Applied fills in
      today's local date, and the user can change it; "Save status" sends one
      PATCH holding only the changed values
      (`{ status: "applied", appliedDate: "2026-11-14" }`); Save is disabled
      with no changes, and while the PATCH is pending (a second click sends
      nothing); a 400 shows the field message under its control, and any
      other error shows next to Save, with the chosen values kept. On success
      it invalidates `['applications']` and `['application', id]`. The
      detail page renders it with `key={application.updatedAt}`, so a saved
      change resets its state from the new data.
- [x] 2.6 `client/src/pages/DetailPage.test.tsx`, then `DetailPage.tsx`,
      rendered through `App` at `/applications/:id` with `GET /api/me`
      answering 200; `App.tsx` gains the route. It loads `['application', id]`
      from `GET /api/applications/:id`, and shows the company as the `<h1>`
      with the role under it, then a `<dl>`: Status (its label), Applied date
      (`displayDay`), Job URL (a safe link: `target="_blank"
      rel="noopener noreferrer"`), Location, Salary range, Work mode (its
      label), Next step, Job description and Cover letter (both with
      `whitespace-pre-wrap`), with "Not set" for an empty field. Below it:
      `QuickStatus`, `Timeline`, an "Edit" link to `/applications/:id/edit`
      and a "Move to Trash" button (no confirmation), which sends the DELETE,
      removes `['application', id]`, invalidates `['applications']` and goes
      to `/`; it is disabled while pending, and a failure shows the error's
      message and stays. While loading it shows "Loading…"; a 404 shows
      `NotFoundPage`; any other failure shows the message and "Try again", as
      on the list. Cases: the fields and the timeline render, with "Not set"
      for an empty field and the job URL's `target` and `rel`; a 404 shows
      "Not found"; Move to Trash sends a DELETE and shows the list's heading.
- [x] 2.7 `ListPage.test.tsx`, then `ListPage.tsx`: each row's company cell
      holds the row's one link, to `/applications/<id>`. Its hit area is
      stretched over the row (`relative` on the `<tr>`; `after:absolute
      after:inset-0` on the link), with a visible focus ring, so a tap
      anywhere on the row opens the detail page and Tab stops once per row.
      The stretch is browser-only: S4a.1 is its check.
- [x] Commit point: detail page.
- [x] 2.8 `ApplicationFormPage.test.tsx`, then `ApplicationFormPage.tsx`, in
      edit mode at `/applications/:id/edit` (`App.tsx` gains the route). It
      loads `['application', id]`, shows "Loading…" meanwhile, `NotFoundPage`
      on a 404 and any other failure's message with "Try again", as on the
      detail page, then renders the form with a `<h1>` "Edit application"
      and the stored values (`null` as `""`). The form moves into an inner
      component that takes its initial values, so its state starts from the
      loaded detail. Save sends only the fields that differ from the values
      the form opened with as a PATCH, then invalidates `['applications']`
      and `['application', id]` and goes to `/applications/:id`; with no
      changes it sends nothing and goes there too. "Cancel" links to
      `/applications/:id`. Cases: the stored values show, with `null` as
      empty, and Cancel's link; changing the location sends a PATCH holding
      only `{ location }` and the detail page shows the new value; saving
      with no changes sends no PATCH (the detail page's refetch is the only
      request) and shows the detail page; a 401 on Save keeps every typed
      value and shows the banner (CUJ 11 in the design); a 404 on load shows
      "Not found"; another load failure shows its message, and "Try again"
      loads the form.
- [x] Commit point: edit form.

### Local check

- [x] 3.1 Run `pnpm check`.
- [x] 3.2 Run `pnpm dev:server` and `pnpm dev:client`. At
      `http://localhost:5173`: open an application by clicking its role cell,
      not the company (the stretched link); Tab through the list (one stop
      per row, with a visible focus ring); edit the location (the detail page
      and the list show it); on a Saved one with no date, choose Applied in
      the quick status control (today's local date fills in), then Save
      status (the timeline gains an entry in local time, and the row moves
      into date order); change the status again (the timeline reads oldest
      first); add one with the job description `Skills: • A • B` (each bullet
      starts a line on the detail page); Move to Trash (back on the list,
      without it). In DevTools' responsive mode at 360 px, the detail page
      has no sideways scrolling.
- [x] 3.3 Push `dev` and check that CI passes.

### Deploy

- [x] 4.1 Add S4a.1 to S4a.7 to `docs/acceptance-checklist.md` (desktop,
      iPhone Safari and Android Chrome).
- [x] Commit point: Stage 4a checklist lines.
- [x] 4.2 Before the merge, run the phone runs carried over from Stages 2 and
      3 on production `97f27d0`: S2.1 to S2.4 and S3.1 to S3.3, in iPhone
      Safari and in Android Chrome, with one run log row per device and
      browser. S2.2 needs the third account. S2.4 needs a manual redeploy
      from Render ("Deploy latest commit", which redeploys `97f27d0`). A
      failure is fixed on `dev` before the merge.
- [x] 4.3 Merge `dev` into `main` and push. Check that `/healthz` shows
      `main`'s SHA. No new environment variables.
- [x] 4.4 Run S4a.1 to S4a.7 on desktop, iPhone Safari and Android Chrome,
      with one run log row per device and browser. S4a.6 uses the second
      account. The applications the runs add stay in `jobs_prod` until
      Stage 5, so give them a company that says "Test".
- [x] 4.5 Add a decision log entry: the phone runs (4.2) and the changes
      listed at the top of this stage. Tick the steps.
- [x] Commit point: Stage 4a results (stays on `dev` until Stage 4b's merge).

## Stage 4b: notes

Goal: on `https://jobs.<domain>`, the signed-in account adds, edits and
deletes notes on an application; notes show newest first in local time, an
edited note says "edited", a deleted note doesn't come back after a reload,
and the delete confirmation works on both phones; and S4b.1 to S4b.3 pass on
desktop, iPhone Safari and Android Chrome.

Decided during the stage (recorded in the decision log at 5.4):
`disconnectTestDb()` waits for each model's `init()` before
`dropDatabase()`, since Mongoose creates each model's collection and indexes
in the background on connect, and one that lands after the drop recreates the
database (a test-only fix, `c5b8b0c`, after a `helpers.test.ts` failure in CI
on `59e021f`; it went on `dev` before these steps); the note body checks live
in `notesRoutes.ts` (`readNoteBody`), with `normalizeInput`'s shape and
messages: 400 "Check the fields" with `fields.body` "Required" (missing, or
empty after trimming), "Must be text" or "At most 2,000 characters" (counted
after trimming), any other key "Not allowed", and a body that isn't a JSON
object "Invalid request body"; the notes subschema keeps only `required` on
`body`, since the note routes are the only way a note is written (2.3); a
note id in upper-case hex is accepted, since the query casts any hex case,
and `pickNote` compares it in lower case (an upper-case id had saved the edit
and then answered 404) (2.4); the server sorts notes, and `NotesPanel` renders them in the order it gets them
(3.2); Save on an unchanged edit compares the trimmed text with the stored
body, as the server would store it (3.3); `window.confirm` is stubbed before
each test with `vi.fn(() => true)`, and a test that cancels sets its return
to `false` (3.1); `focus()` on the notes section also scrolls it into view,
so there is no `scrollIntoView` (3.5); the notes section has
`focus:outline-none`, since the browser drew a focus ring around the whole
section at `#notes` (4.2); a note change bumps the application's
`updatedAt`, so the detail page keys `QuickStatus` on the stored status and
applied date instead, and a note change no longer resets a status picked but
not saved (3.6); the copy is "Notes" (the section's `<h2>`), "New note" and
"Add note", "No notes yet.", "Edit" and "Delete" on each note, "Edit note",
"Save" and "Cancel" in the inline editor, and "edited".

### Start

- [x] 0.1 Tick Stage 4a's last commit point and write these steps.
- [x] Commit point: Stage 4b steps.

### Shared

- [x] 1.1 Type `shared/api.ts`: `Note` (`{ id, body, createdAt, editedAt? }`,
      with ISO strings) and `notes: Note[]` in `ApplicationDetail` (its
      "Notes join in Stage 4b" comment goes). In
      `client/src/test/responses.ts`, `buildDetail()` gains `notes: []`, and
      `buildNote(overrides)` gives `{ id: "note-1", body: "Called the
      recruiter", createdAt: "2026-11-01T12:00:00.000Z" }`. Run
      `pnpm typecheck`.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 2.1 `applications.test.ts`: the expected `ApplicationDetail` key set
      gains `notes`, and a new application has `notes: []`. This brings in
      the notes subschema in `model.ts` (`body` a required string, `editedAt`
      and `deletedAt` dates, `timestamps: true`, and the default `_id`) and
      the notes part of the `toJSON` transform: it leaves out notes with
      `deletedAt` set, sorts the rest by `createdAt`, newest first, and maps
      each to `{ id, body, createdAt }`, plus `editedAt` once it is set.
- [x] 2.2 `server/test/notes.test.ts` (signed in as Alice, with one
      application created before each test), with
      `vi.useFakeTimers({ toFake: ["Date"] })` and `vi.setSystemTime()`:
      `POST /api/applications/:id/notes` with `{ body: "  Called  " }` gives
      201 with exactly the `Note` keys (`id`, `body`, `createdAt`; no
      `editedAt`), the body trimmed and `createdAt` the faked time; two notes
      added at different faked times come back newest first in
      `GET /api/applications/:id`; an application id that matches nothing
      and a malformed one each give 404. This brings in
      `addNote(userId, id, body)` in `repo.ts` (`findOneAndUpdate` on
      `active(userId)` plus `_id`, with `$push` of `{ _id, body }` and a new
      `ObjectId`, and `returnDocument: "after"`; the subschema's timestamps
      fill in `createdAt` and `updatedAt`), which returns the note with that
      id from `doc.toJSON()`, or `null` when nothing matched; and
      `notesRouter()` in `server/src/applications/notesRoutes.ts`
      (`Router({ mergeParams: true })`) with `POST /`, mounted by
      `createApp` on `/api/applications/:id/notes` after `requireAuth`.
- [x] 2.3 `notes.test.ts`, the body checks. Each of these gives 400
      `{ error: "Check the fields", fields, requestId }` and adds no note:
      2,001 characters (`fields.body` "At most 2,000 characters");
      `{ body: 5 }` ("Must be text"); `{ body: "   " }` and `{}`
      ("Required"); `{ body: "x", extra: "y" }` (`fields.extra` "Not
      allowed"). A JSON array gives 400 "Invalid request body". 2,000
      characters with spaces around them is accepted. This brings in
      `readNoteBody(body)` in `notesRoutes.ts`, with `MESSAGES` and
      `LIMITS.note`; PATCH uses it too.
- [x] 2.4 `notes.test.ts`: `PATCH /api/applications/:id/notes/:noteId` with
      `{ body }` gives 200 with exactly the `Note` keys, the new trimmed body
      and `editedAt` the faked time, and the detail shows the same; a bad body
      gives 2.3's 400; a note id that matches nothing, a malformed note id,
      and the id of a note on another of Alice's applications each give 404.
      This brings in `editNote(userId, id, noteId, body)` (the filter adds
      `notes: { $elemMatch: { _id: noteId, deletedAt: null } }`, and the
      update `$set`s `notes.$.body` and `notes.$.editedAt`) and
      `PATCH /:noteId`.
- [x] 2.5 `notes.test.ts`: `DELETE /api/applications/:id/notes/:noteId`
      gives 204; after it, the detail leaves the note out, and the document
      read through the model still holds it, with `deletedAt` set; a second
      DELETE gives 404, and so do a PATCH of the deleted note and a malformed
      note id. This brings in `deleteNote(userId, id, noteId)` (`updateOne`
      with 2.4's filter, `$set` of `notes.$.deletedAt`; it returns whether
      `matchedCount` is 1) and `DELETE /:noteId`.
- [x] 2.6 `notes.test.ts`: with the application in Trash
      (`DELETE /api/applications/:id`), POST, PATCH and DELETE on its notes
      each give 404; after `deletedAt` is cleared through the model, the
      detail shows its notes unchanged. `active()` already covers this, so
      the test passes at once.
- [x] 2.7 `crossUser.test.ts`: Bob gets 404 on Alice's POST, PATCH and
      DELETE note routes, and her notes are unchanged after them.
- [x] Commit point: note routes.

### Client

- [x] 3.1 Type `client/src/test/setup.ts`: before each test, set
      `window.confirm` to `vi.fn(() => true)`, since jsdom doesn't implement
      it.
- [x] 3.2 `client/src/components/NotesPanel.test.tsx`, then `NotesPanel.tsx`:
      `NotesPanel({ applicationId, notes }: { applicationId: string; notes:
      Note[] })`, rendered with `renderWithProviders`. A "New note" textarea
      with a `CharCounter` (`draft.length` against `LIMITS.note`) and an "Add
      note" button, then a `<ul>` of the notes in the order given, each with
      its body (`whitespace-pre-wrap wrap-anywhere`), `formatTime(createdAt)`,
      "edited" when `editedAt` is set, and "Edit" and "Delete" buttons; with
      no notes, "No notes yet.". Cases: two notes render in the given order,
      and only the edited one says "edited"; Add posts `{ body }` to
      `/api/applications/:id/notes`, then clears the textarea and invalidates
      `['application', id]` and `['applications']`; a 400 shows `fields.body`
      under the textarea (`aria-describedby`) and keeps the text; any other
      error shows next to Add; Add is disabled while the POST is pending.
- [x] 3.3 `NotesPanel.test.tsx`, then `NotesPanel.tsx`, inline edit: Edit
      swaps the note's text for an "Edit note" textarea holding its body,
      with a `CharCounter`, "Save" and "Cancel". Save sends
      `PATCH /api/applications/:id/notes/:noteId` with `{ body }`, then closes
      the editor, with 3.2's invalidations; Save with text whose trimmed value
      equals the stored body sends nothing and closes; Cancel closes with no
      request; a 400 shows its message under the textarea and keeps the text.
- [x] 3.4 `NotesPanel.test.tsx`, then `NotesPanel.tsx`: Delete asks
      `confirm("Delete this note? It disappears from the app.")`. A cancelled
      confirm sends no request; a confirmed one sends
      `DELETE /api/applications/:id/notes/:noteId`, with 3.2's invalidations.
      Delete is disabled while pending, and a failure shows its message next
      to it.
- [x] Commit point: notes panel.
- [x] 3.5 `DetailPage.test.tsx`, then `DetailPage.tsx`: between
      `QuickStatus` and `Timeline`, a
      `<section id="notes" tabIndex={-1} aria-labelledby="notes-heading">`
      with an `<h2 id="notes-heading">` "Notes" and `NotesPanel`. When
      `useLocation().hash` is `#notes`, an effect in `Detail` (which renders
      only once the data has loaded) focuses the section. Cases: at
      `/applications/app-1#notes`, the section has focus once the detail
      shows; without the hash, it doesn't.
- [x] 3.6 `DetailPage.test.tsx`, then `DetailPage.tsx`: `QuickStatus` is
      keyed on `` `${status}|${appliedDate}` `` instead of `updatedAt` (its
      comment in `QuickStatus.tsx` changes to match). Case: choose
      Interviewing in the quick status control, then add a note; the
      detail's refetch answers with the note and a new `updatedAt`, and the
      select still shows Interviewing.
- [x] Commit point: notes on the detail page.

### Local check

- [x] 4.1 Run `pnpm check`.
- [x] 4.2 Run `pnpm dev:server` and `pnpm dev:client`. At
      `http://localhost:5173`, on one application: add two notes (the newer
      one first, with local times), one of them on two lines (the line break
      stays); edit one (it says "edited"); open Edit and Save with no change
      (no PATCH in DevTools' Network tab); Delete and cancel (the note stays),
      then Delete and confirm (it goes, and stays gone after a reload); paste
      2,001 characters (the counter turns red, and Add shows "At most 2,000
      characters" under the textarea); choose a status in the quick status
      control without saving, then add a note (the choice stays); open
      `/applications/<id>#notes` (the page scrolls to the notes section, which
      has focus). In DevTools' responsive mode at 360 px, the notes have no
      sideways scrolling.
- [x] 4.3 Push `dev` and check that CI passes.

### Deploy

- [x] 5.1 Add S4b.1 to S4b.3 to `docs/acceptance-checklist.md` (desktop,
      iPhone Safari and Android Chrome).
- [x] Commit point: Stage 4b checklist lines.
- [x] 5.2 Merge `dev` into `main` and push (this also brings Stage 4a's
      results and `c5b8b0c`). Check that `/healthz` shows `main`'s SHA. No
      new environment variables.
- [x] 5.3 Run S4b.1 to S4b.3 on desktop, iPhone Safari and Android Chrome,
      with one run log row per device and browser, on an application whose
      company says "Test". S4b.3 is the check, named in the design, that
      `window.confirm()` works on both phones.
- [x] 5.4 Add a decision log entry: the phone confirm check (5.3) and the
      changes listed at the top of this stage. Tick the steps.
- [x] Commit point: Stage 4b results (stays on `dev` until Stage 5's merge).

## Stage 5: Trash, Restore, Delete forever and Export

Goal: on `https://jobs.<domain>`, the signed-in account opens Trash from the
header and sees each trashed application with the local date it was deleted;
opens one read-only, with its fields and timeline but no notes; restores one,
with its notes and history unchanged; deletes one forever after a
confirmation that names its company and role, after which its old URLs show
"Not found"; and downloads an export named with today's local date that holds
every application, active and trashed, with live notes and history. S5.1 to
S5.5 pass on desktop, iPhone Safari and Android Chrome, and the "Test"
applications from Stages 3 to 5 are deleted forever.

Decided during the stage (recorded in the decision log at 5.5):
`TrashSummary` and `TrashedDetail` type `deletedAt` as `string`, since a
trashed application always has one, and the export type is `ExportFile`
(1.1); `SUMMARY_KEYS` and `DETAIL_KEYS` move from `applications.test.ts` to
`server/test/helpers.ts`, so the trash and export tests share them (2.1); the
server sorts the trash list, and trash mode renders it in the order it gets
it (2.1, 3.3); `ListPage` splits into `ActiveList` and `TrashList`, which
share a `ListBody<T>` for the loading, failure, empty and table states, and
trash mode has its own `TrashTable`, with no sort (3.3);
`application.purged`'s `notes` counts every stored note,
deleted ones included, since the purge removes them all (2.4); `exportAll`
filters on `{ userId }` alone, the one repo function that uses neither
`active()` nor `trashed()` (2.5); the export uses `date` when `parseDay()`
accepts it, so an impossible date, a date after tomorrow in UTC or a repeated
`date` falls back to the server's UTC date (2.5); the export file is indented
with two spaces, so it reads in a text editor (2.5); the export route sets
`Content-Disposition` by hand, since `res.attachment()` leaves a plain
filename unquoted and the design names the quoted form (2.5); Bob's export
is checked in `crossUser.test.ts` only, with the other cross-user cases
(2.6); after a restore or a purge, the client invalidates `['trash']` and
`['applications']` (plus `['application', id]` after a restore from the
trash detail page, which first removes `['trash', id]`, as Move to Trash
does with `['application', id]`), and Move to Trash now also invalidates
`['trash']` (3.2, 3.4, 3.6); after either action, the trash detail page's
`leftTrash()` removes `['trash', id]` before it invalidates `['trash']`,
which would otherwise match it and load it again, getting a 404 (3.6); both
Trash actions are disabled while either request is pending (3.4, 3.6); on a
Trash row and on the trash detail page, starting Restore or Delete forever
clears the other's failure, so the latest one shows (3.4, 3.6); beyond the
listed cases, 3.4 and 3.6 each test that a failure shows its message, and
3.6 tests that both buttons are disabled while Delete forever is pending;
the trash detail page's Delete forever test waits for "Trash is empty."
before it counts fetches, since the Trash heading renders before the list's
GET goes out (3.6); the detail page's `<dl>` moves into `ApplicationFields`,
which the trash detail page shares, so it takes
`ApplicationDetail | TrashedDetail` (3.5); the trash detail page says "In
Trash since <date>" under the role, since nothing else tells it apart from
the detail page (3.6); trash rows show Company, Role,
Status, Deleted (from `sm` up) and the two buttons, stacked below `sm` (3.3,
3.4); the copy is "Trash" (the header link and the trash list's `<h1>`),
"Trash is empty.", "Deleted", "Restore", "Delete forever", "In Trash since"
and "Export".

### Start

- [x] 0.1 Tick Stage 4b's last commit point and write these steps.
- [x] Commit point: Stage 5 steps.

### Shared

- [x] 1.1 Type `shared/api.ts`: `TrashSummary` (`ApplicationSummary` plus
      `deletedAt: string`), `TrashedDetail` (`ApplicationDetail` without
      `notes`, with `deletedAt: string`) and `ExportFile`
      (`{ exportedAt: string; applications: ApplicationDetail[] }`). In
      `client/src/test/responses.ts`, `buildTrashSummary(overrides)` gives
      `buildSummary()` plus `deletedAt: "2026-11-02T12:00:00.000Z"`, and
      `buildTrashedDetail(overrides)` gives `buildDetail()` without `notes`,
      with the same `deletedAt`. Run `pnpm typecheck`.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 2.1 First move `SUMMARY_KEYS` and `DETAIL_KEYS` from
      `applications.test.ts` to `server/test/helpers.ts` (`pnpm test` stays
      green). Then `server/test/trash.test.ts` (signed in as Alice, with
      `Date` faked as in `notes.test.ts`): with three applications, two of
      them moved to Trash (`DELETE /api/applications/:id`) at different faked
      times, `GET /api/trash` gives 200 with only those two, newest
      `deletedAt` first, each with exactly `SUMMARY_KEYS` plus `deletedAt`,
      which holds the faked time it was trashed; with none in Trash, it
      gives `[]`. This brings in `trashed(userId)` in `repo.ts` (its top
      comment changes to match), `listTrashed(userId)` (`find` on
      `trashed(userId)`, the summary fields plus `deletedAt`, sorted by
      `deletedAt` newest first) and `trashRouter()` in
      `server/src/applications/trashRoutes.ts` with `GET /`, mounted by
      `createApp` on `/api/trash` after `requireAuth`.
- [x] 2.2 `trash.test.ts`: `GET /api/trash/:id` on a trashed application with
      a note gives 200 with exactly `DETAIL_KEYS` without `notes`, and
      `deletedAt` set; an active id, an id that matches nothing and a
      malformed id each give 404. This brings in `getTrashed(userId, id)`
      (`findOne` on `trashed(userId)` plus `_id`, with a projection that
      leaves out `notes`; the `toJSON` transform already skips notes it
      doesn't get) and `GET /:id`.
- [x] 2.3 `trash.test.ts`: `POST /api/trash/:id/restore` with `{}` gives 204;
      after it, the application is back in `GET /api/applications` and gone
      from `GET /api/trash`, and its detail has `deletedAt: null` and the
      same notes and `statusHistory` as before it went to Trash (no new
      entry). A second restore, an active id, an id that matches nothing and
      a malformed id each give 404. This brings in `restore(userId, id)`
      (`updateOne` on `trashed(userId)` plus `_id`, with
      `$set: { deletedAt: null }`; the route turns a `matchedCount` of 0 into
      a 404) and `POST /:id/restore`.
- [x] 2.4 `trash.test.ts`, in a `describe` whose app logs to
      `captureStream()`, as in `auth.test.ts`'s sign-in logs:
      `DELETE /api/trash/:id` on a trashed application with two notes, one of
      them deleted, gives 204; after it, no document has that id (read
      through the model), `GET /api/trash/:id` and
      `GET /api/applications/:id` give 404, and one log line has
      `msg: "application.purged"` and `notes: 2`, with no line holding the
      company. A second DELETE gives 404. DELETE on an active id gives 404
      and leaves the document unchanged; an id that matches nothing and a
      malformed id each give 404. This brings in `purge(userId, id)`
      (`findOneAndDelete` on `trashed(userId)` plus `_id`; it returns the
      deleted document, or `null`) and `DELETE /:id`, which logs
      `req.log.info({ notes: doc.notes.length }, "application.purged")`.
- [x] Commit point: trash routes.
- [x] 2.5 `server/test/export.test.ts` (signed in as Alice, with `Date`
      faked): with two applications created at different faked times, the
      older with two notes (one deleted) and the newer in Trash,
      `GET /api/export?date=2026-11-14` gives 200 with a JSON `Content-Type`,
      `Content-Disposition: attachment;
      filename="job-applications-2026-11-14.json"` and a body of exactly
      `{ exportedAt, applications }`: `exportedAt` is the faked time, and the
      two applications come newest created first, each with exactly
      `DETAIL_KEYS`, the trashed one with `deletedAt` set, the other with
      only its live note, and both with their `statusHistory`. The body's
      text is indented with two spaces. With the clock at
      `2026-11-15T03:00:00.000Z` (still Nov 14 in New York),
      `date=2026-11-14` names the file `job-applications-2026-11-14.json`,
      while no `date`, `date=2026-02-30`, `date=nope`, `date=2026-11-17`
      (after tomorrow in UTC) and `date` given twice each name it
      `job-applications-2026-11-15.json`. This brings in `exportAll(userId)`
      (`find` on `{ userId }`, sorted by `createdAt` newest first) and
      `exportRouter()` in `server/src/applications/exportRoute.ts` with
      `GET /`, mounted by `createApp` on `/api/export` after `requireAuth`:
      it uses `date` when it is a string that `parseDay()` accepts, and
      `formatDay(new Date())` otherwise, sets `Content-Disposition` by hand
      (`res.attachment()` leaves a plain filename unquoted) and sends
      `JSON.stringify({ exportedAt, applications }, null, 2)` as JSON.
- [x] 2.6 `crossUser.test.ts`: with one application of Bob's, and two of
      Alice's, one of them in Trash, Bob's `GET /api/trash` and his export
      hold none of Alice's data, and Bob gets 404 on her
      `GET /api/trash/:id`, `POST /api/trash/:id/restore` and
      `DELETE /api/trash/:id`, after which her application is still in
      Trash, unchanged. That completes the cross-user cases under "Tests" in
      the design. `trashed()` and `exportAll` already filter on `userId`, so
      the test passes at once; with `userId` taken out of both, each case
      fails.
- [x] Commit point: export route and cross-user cases.

### Client

- [x] 3.1 `client/src/lib/dates.test.ts`, then `dates.ts`: in New York,
      `localDay("2026-11-15T04:30:00.000Z")` gives `Nov 14, 2026` (`en-US`,
      `dateStyle: "medium"`, no `timeZone`, so the browser's zone).
- [x] 3.2 `DetailPage.test.tsx`, then `DetailPage.tsx`: Move to Trash also
      invalidates `['trash']`, now that `/trash` loads it, and the "(Stage
      5)" in its comment goes. Case: Move to Trash invalidates
      `['applications']` and `['trash']`.
- [x] 3.3 `ListPage.test.tsx`, then `ListPage.tsx`, trash mode:
      `ListPage({ mode = "active" }: { mode?: "active" | "trash" })`, and
      `App.tsx` gains `/trash` with `<ListPage mode="trash" />`. Trash mode
      loads `['trash']` from `GET /api/trash` and shows a `<h1>` "Trash" with
      no "New application" link, "Loading…" and the failure handling as in
      active mode, and "Trash is empty." when there are none. Rows come in
      the order given. The columns are Company (the row's one link, to
      `/trash/<id>`, stretched as in active mode), Role, Status, Deleted
      (`localDay(deletedAt)`, from `sm` up, like Location) and a last column
      with an `sr-only` header "Actions", which 3.4 fills. Cases: a
      `deletedAt` of `2026-11-15T04:30:00.000Z` shows `Nov 14, 2026`; two
      rows render in the given order, each linking to `/trash/<id>`; an
      empty Trash shows "Trash is empty.".
- [x] 3.4 `ListPage.test.tsx`, then `ListPage.tsx`: each trash row is a
      `TrashRow` with its own two mutations and "Restore" and "Delete
      forever" buttons, stacked below `sm`, each with `relative` so it sits
      above the link's stretched box. Restore sends
      `POST /api/trash/:id/restore`. Delete forever asks
      `confirm(purgeMessage(row))`, and once confirmed sends
      `DELETE /api/trash/:id`. Each, on success, invalidates `['trash']` and
      `['applications']` and stays on `/trash`. Both buttons are disabled
      while either request is pending, and a failure shows its message in
      the row. This brings in `purgeMessage({ company, role })` in
      `client/src/lib/confirmText.ts`, which gives
      `Delete "<company> – <role>" forever? This can't be undone.` (an en
      dash). Cases: Restore sends the POST and invalidates both keys; a
      cancelled Delete forever sends no request, and the confirm text is
      `Delete "Acme – Engineer" forever? This can't be undone.`; a confirmed
      one sends the DELETE and invalidates both keys; both buttons are
      disabled while the POST is pending.
- [x] Commit point: trash list.
- [x] 3.5 Move the detail page's `<dl>` and its `Field` into
      `client/src/components/ApplicationFields.tsx`:
      `ApplicationFields({ application })`, typed so that both
      `ApplicationDetail` and `TrashedDetail` fit. `DetailPage.tsx` renders
      it in the same place, and `DetailPage.test.tsx` passes unchanged.
- [x] 3.6 `client/src/pages/TrashDetailPage.test.tsx`, then
      `TrashDetailPage.tsx`, rendered through `App` at `/trash/:id` with
      `GET /api/me` answering 200; `App.tsx` gains the route. It loads
      `['trash', id]` from `GET /api/trash/:id` and shows the company as the
      `<h1>`, the role under it, "In Trash since `localDay(deletedAt)`.",
      `ApplicationFields`, `Timeline`, and "Restore" and "Delete forever"
      buttons; no notes, no Edit link and no quick status control.
      "Loading…", a 404 and any other failure are handled as on the detail
      page. Restore sends `POST /api/trash/:id/restore`, then removes
      `['trash', id]`, invalidates `['trash']`, `['applications']` and
      `['application', id]`, and goes to `/applications/:id`. Delete forever
      asks `confirm(purgeMessage(application))`; once confirmed it sends
      `DELETE /api/trash/:id`, then removes `['trash', id]`, invalidates
      `['trash']` and `['applications']`, and goes to `/trash`. Both buttons
      are disabled while either request is pending, and a failure shows its
      message next to them. Cases: the fields, the timeline and "In Trash
      since Nov 14, 2026." render, with no "Notes" heading, "Edit" link or
      "Save status" button; Restore shows the detail page; a cancelled
      Delete forever sends no request, and the confirm text names the
      company and role; a confirmed one shows the Trash heading; a 404 shows
      "Not found".
- [x] 3.7 `App.test.tsx`, then `App.tsx`: between New and the email, the
      header gains a "Trash" link to `/trash` and an "Export" link, a plain
      `<a href="/api/export?date=<todayLocal()>" download>`. The header
      re-renders whenever `['me']` refetches on window focus, so a tab left
      open overnight gets the new date. Cases, with `Date` faked at
      `2026-11-15T03:00:00.000Z`: the Export link's `href` is
      `/api/export?date=2026-11-14`, and it has `download`; the Trash link
      shows the Trash heading.
- [x] Commit point: trash detail page and header links.

### Local check

- [x] 4.1 Run `pnpm check`.
- [x] 4.2 Run `pnpm dev:server` and `pnpm dev:client`. At
      `http://localhost:5173`, on an application with two notes and a status
      change: Move to Trash, then open Trash from the header (the row shows
      today's local date under Deleted); click the row on its role, not the
      company (the read-only page, with "In Trash since", the fields and the
      timeline, and no notes, Edit or status control); Restore (its detail
      page, with both notes and the same timeline); trash it again, then
      Restore from its Trash row (the page stays on `/trash` and the row
      goes); trash it again, then Delete forever and cancel (it stays), then
      Delete forever and confirm (it goes); open its old
      `/applications/<id>` and `/trash/<id>` URLs ("Not found" for both);
      Export (the file is named with today's local date, and holds the active
      and trashed applications with their history and live notes, and no
      deleted note). Tab through Trash (the row's link, then Restore and
      Delete forever). In DevTools' responsive mode at 360 px, Trash has no
      sideways scrolling.
- [x] 4.3 Push `dev` and check that CI passes.

### Deploy

- [x] 5.1 Add S5.1 to S5.5 to `docs/acceptance-checklist.md` (desktop,
      iPhone Safari and Android Chrome).
- [x] Commit point: Stage 5 checklist lines.
- [x] 5.2 Merge `dev` into `main` and push (this also brings Stage 4b's
      results). Check that `/healthz` shows `main`'s SHA. No new environment
      variables.
- [x] 5.3 Run S5.1 to S5.5 on desktop, iPhone Safari and Android Chrome, with
      one run log row per device and browser, on applications whose company
      says "Test". On phones, S5.4 checks the file's name; on desktop, it
      also checks what the file holds.
- [x] 5.4 Delete forever the "Test" applications left from Stages 3 to 5:
      Move each to Trash, then Delete forever from Trash. An export then
      holds none of them.
- [x] 5.5 Add a decision log entry: the cleanup (5.4) and the changes listed
      at the top of this stage. Tick the steps.
- [x] Commit point: Stage 5 results (stays on `dev` until Stage 6's merge).

## Stage 6: search, filter, sort, autocomplete, badges and the row menu

Goal: on `https://jobs.<domain>`, the list has a search box (company, role
and location, ignoring case and accents), a status filter (all, Open, Closed
or one status) and sortable Company, Role, Status and Applied headers, all
kept in the URL, so Back from a detail page shows the list as it was; each
status shows as one of seven badge colors in the list, in Trash, on both
detail pages and in the timeline; the form suggests existing companies, roles
and locations; and on desktop, a right-click on a row, or Shift+F10 on its
link, opens a menu with View, Edit, Notes and Move to Trash. S6.1 to S6.5
pass on desktop, iPhone Safari and Android Chrome, S6.6 passes on desktop,
and a long-press on a row is checked on both phones (the iPhone check named
under "The Problem" in the design).

Decided during the stage (recorded in the decision log at 6.5):
`StatusBadge` goes in `ApplicationFields`' Status definition, which Stage 5
moved out of `DetailPage.tsx`, so the trash detail page shows it too and
`DetailPage.tsx` doesn't change (1.4); `StatusBadge.test.tsx` also checks that
the seven statuses give seven different class strings, S6.5's check in code
(1.2); `dir` is literal: `asc` is A to Z, the enum order or oldest first, and
`desc` the reverse; a header's first click gives `asc`, except Applied, whose
first click gives `desc` (newest first, the same rows as the default order)
(2.3, 2.4); `sortApplications` takes one `Sort` (`{ key, dir }`) or `null`,
not separate `sort` and `dir` arguments (2.3); text compares go through
`compareText`, `localeCompare` with the locale fixed to `en`, so the order
doesn't depend on the machine's locale, CI's included (2.3, 3.1); reading and
writing the URL query are pure functions in `listView.ts` (`readListQuery`,
`listSearch` and `toggleSort`), tested like the rest (2.4); both routers get
`useTransitions={false}`: React Router 8 otherwise updates the location inside
`startTransition`, and a search box bound to the URL would then be a
controlled text input updated in a transition, which React doesn't support
(2.5); the toolbar shows only when there is at least one application (2.6);
`ApplicationForm` loads `['applications']` itself, so in edit mode it asks
after the detail, and while that load is pending or after it fails the
suggestions are empty, with no message (3.2); with the form asking for the
list, `renderLoaded` queues its answer, not `renderEdit`, whose 404 and
failure tests never open the form (3.2); `setup.ts` stubs `showPopover` and
`hidePopover` in every test with stand-ins that show and hide the element
with an inline `display`, since jsdom 31.0.1 has no Popover API and its
default styles hide a popover that isn't `:popover-open`, and the close test
fires the `toggle` event a browser fires on Escape (4.1, 4.2); opened from
the keyboard, the menu sits under the company link, and it moves left or up
to stay inside the window (4.2); `RowMenu` gets a new `key` on each opening,
so a late `toggle` from the menu it replaced can't close the new one, and its
`<ul>` is named "Actions for <company>" (4.2); Move to Trash in the menu closes
it on success, is disabled while pending and shows a failure in the menu
(4.3); the S6 lines name their companies, `São Paulo Test` for S6.1 and
`Acme Test`, then `ACME Test` for S6.4, so S6.4's "suggested once" checks
that spellings differing only in capitals merge, and S6.4 types `acm`, since
every company says "Test" and a datalist matches anywhere in a value (5.3
found Chrome suggesting Berlin for `li`) (6.1, 6.3); S6.2 also goes Back from
a detail page, the stage goal's URL check (6.1); the copy is "Search" (the
search box's label, with the placeholder
"Company, role or location"), "Status filter" (the select's label), "All
statuses", "Open", "Closed", "No applications match your filters.", "↑" and
"↓" on the sorted header, and "View", "Edit", "Notes" and "Move to Trash" in
the menu.

### Start

- [x] 0.1 Tick Stage 5's last commit point and write these steps.
- [x] Commit point: Stage 6 steps.

### Status badges

- [x] 1.1 Type `client/src/lib/badges.ts`: `STATUS_BADGES: Record<Status,
      string>` with the design's seven class strings (saved `bg-slate-100
      text-slate-800`, applied `bg-blue-100 text-blue-800`, interviewing
      `bg-amber-100 text-amber-900`, offer `bg-green-100 text-green-800`,
      rejected `bg-red-100 text-red-800`, withdrawn `bg-zinc-200
      text-zinc-700`, no_response `bg-purple-100 text-purple-800`), each
      written out in full so Tailwind finds it. Run `pnpm typecheck`.
- [x] 1.2 `client/src/components/StatusBadge.test.tsx`, then
      `StatusBadge.tsx`: `StatusBadge({ status }: { status: Status })` gives
      a `<span>` holding `STATUS_LABELS[status]`, with `inline-block rounded
      px-2 py-0.5 text-xs font-medium whitespace-nowrap` and
      `STATUS_BADGES[status]`. Cases: `no_response` shows "No response" with
      `bg-purple-100 text-purple-800`; the seven statuses give seven different
      class strings.
- [x] 1.3 `ListPage.test.tsx`, then `ListPage.tsx`: the Status cell in both
      tables shows `StatusBadge`. Cases: in active mode, a No response row's
      status is a badge with `bg-purple-100`; in trash mode, an Applied row's
      is a badge with `bg-blue-100`.
- [x] 1.4 `DetailPage.test.tsx`, then `ApplicationFields.tsx`: the Status
      definition shows `StatusBadge` in place of the label, so the detail page
      and the trash detail page both get it. Case: on the detail page, the
      Status definition holds a badge with its status's classes.
      `TrashDetailPage.test.tsx` passes unchanged.
- [x] 1.5 `Timeline.test.tsx`, then `Timeline.tsx`: each entry shows
      `StatusBadge` in place of its label, and the comment's "until Stage 6
      adds StatusBadge" goes. Case: each entry's label is a badge with its
      status's classes, and the entries' text stays as it is.
- [x] Commit point: status badges.

### Search, filter and sort

- [x] 2.1 `listView.test.ts`, then `listView.ts`: `normalizeText(text)`
      (`normalize("NFD")`, strip `\p{M}`, lower case) and
      `searchApplications(list, q)`, which keeps, in the given order, the rows
      whose company, role or location holds `normalizeText(q.trim())`; a
      blank `q` keeps every row. Cases: `sao` finds `São Paulo Tech`; `ACME`
      finds `Acme`; a role and a location each match; a row with no location
      is still searched on company and role; `"  "` keeps every row.
- [x] 2.2 `listView.test.ts`, then `listView.ts`: `StatusFilter` (`"all" |
      "open" | "closed" | Status`) and `filterApplications(list, filter)`,
      with `OPEN_STATUSES` and `CLOSED_STATUSES` from `shared/fields.ts`.
      Cases, on one row per status: `all` keeps all seven; `open` keeps only
      saved, applied and interviewing; `closed` keeps only offer, rejected,
      withdrawn and no response; `offer` keeps only offer.
- [x] 2.3 `listView.test.ts`, then `listView.ts`: `SortKey` (`"company" |
      "role" | "status" | "appliedDate"`), `SortDir` (`"asc" | "desc"`),
      `Sort` (`{ key: SortKey; dir: SortDir }`), `compareText(a, b)`
      (`a.localeCompare(b, "en", { sensitivity: "base" })`) and
      `sortApplications(list, sort: Sort | null = null)`. With `null` it gives
      the default order, as now, and the existing cases stay. `asc` is A to Z
      for company and role (`compareText`), the enum order for status, and
      oldest first for applied date; `desc` is the reverse. Rows with no
      applied date stay at the top in both directions, and ties sort by
      created date, newest first, in both directions. Cases: each key in both
      directions; `Ácme` and `acme` tie and fall back to created date; rows
      with no applied date on top for `appliedDate` in both directions.
- [x] 2.4 `listView.test.ts`, then `listView.ts`: `ListQuery` (`{ q: string;
      status: StatusFilter; sort: Sort | null }`),
      `readListQuery(params: URLSearchParams)`, `listSearch(query)` and
      `toggleSort(sort, key)`. `readListQuery` falls back to the default for
      each missing or invalid value: `q` gives `""`, `status` gives `all`,
      `sort` gives `null`, and a valid `sort` with no valid `dir` gets its
      first-click direction (`desc` for `appliedDate`, `asc` otherwise).
      `listSearch` gives the `URLSearchParams` for a query, leaving out the
      defaults (an empty `q`, `status` `all` and a `null` sort), with `dir`
      whenever `sort` is there. `toggleSort` reverses the direction when `key`
      is the sorted key, and otherwise gives `key` with its first-click
      direction. Cases: `?q=sao&status=open&sort=company&dir=desc` reads as
      written and writes back the same; `status=nope`, `sort=salary`,
      `sort=company&dir=up` and `sort=appliedDate` read with the fallbacks;
      the defaults write as an empty string; from `null`, `toggleSort` on
      `company` gives `asc`, then `desc`, then `asc`; on `appliedDate` it
      gives `desc` first; switching keys starts at the new key's first-click
      direction.
- [x] Commit point: list view functions.
- [x] 2.5 Type `client/src/main.tsx`'s `BrowserRouter` and
      `renderWithProviders`' `MemoryRouter` with `useTransitions={false}`, so
      a location change renders at once and the search box can take its value
      from the URL. Run `pnpm test`.
- [x] 2.6 `ListPage.test.tsx`, then `ListPage.tsx`: in active mode, the rows
      come from `readListQuery(searchParams)`: searched, filtered, then
      sorted. Above the table, a toolbar (`flex flex-wrap gap-2`) holds
      `<input type="search" aria-label="Search" placeholder="Company, role or
      location">` and `<select aria-label="Status filter">` with "All
      statuses", "Open", "Closed" and the seven status labels, both showing
      the query's values. The Company, Role, Status and Applied headers each
      hold a `<button>` with the column's name; the sorted one also shows an
      `aria-hidden` "↑" (`asc`) or "↓" (`desc`), and its `<th>` has
      `aria-sort` `ascending` or `descending`. The toolbar shows once there is
      at least one application; when no row matches, "No applications match
      your filters." shows in place of the table. Trash mode reads no query
      and has no toolbar. Cases: at `/?q=sao&status=open&sort=company&dir=desc`,
      only the open rows matching `sao` show, Z to A, the search box holds
      `sao`, the filter shows Open, and Company has
      `aria-sort="descending"`; a query that matches nothing shows the
      no-match text with the toolbar; trash mode at `/?q=zzz` shows every row
      and no search box.
- [x] 2.7 `ListPage.test.tsx`, then `ListPage.tsx`: each control writes the
      URL with `setSearchParams(listSearch(next), { replace: true })`, so Back
      leaves the list instead of undoing each change. In the test, a probe
      next to `ListPage` shows `useNavigationType()` and
      `useLocation().search`. Cases: typing `acme` in Search shows only
      Acme's row, and the probe shows `REPLACE` and `?q=acme`; choosing Closed
      shows only closed rows (`?status=closed`); clicking Company sorts A to Z
      (`?sort=company&dir=asc`), and clicking it again Z to A; clicking
      Applied first sorts newest first (`dir=desc`).
- [x] Commit point: search, filter and sort.

### Autocomplete

- [x] 3.1 `client/src/lib/distinctValues.test.ts`, then `distinctValues.ts`:
      `distinctValues(list: readonly ApplicationSummary[], field: "company" |
      "role" | "location"): string[]`. It trims each value, drops blanks and
      `null`, keeps one value per lower-cased spelling (the one from the row
      with the newest `createdAt`), and sorts with `compareText`. Cases:
      `Google` (oldest), `google ` and `GOOGLE` (newest) give one entry,
      `GOOGLE`; blanks and `null` locations are dropped; `Zeta`, `Örsted` and
      `acme` come out as `acme`, `Örsted`, `Zeta`.
- [x] 3.2 `ApplicationFormPage.test.tsx`, then `ApplicationFormPage.tsx`:
      `ApplicationForm` loads `['applications']` from `GET /api/applications`,
      as the list does, so in edit mode it asks after the detail has loaded.
      Company, Role and Location get `list="company-options"`,
      `"role-options"` and `"location-options"`, each with a `<datalist>` of
      `distinctValues` over the loaded rows. With the form asking for the
      list, `renderForm`, `renderLoaded` (not `renderEdit`, whose 404 and
      failure tests never open the form) and the test whose Try again opens
      the form queue `jsonResponse(200, [])` for it; a saved edit refetches
      it before the detail, so that test queues `[]` between its two
      answers; and the indexes into `fetchSpy.mock.calls` and the call counts
      after it move up by one.
      Case: with the list answering `Google` (older) and `GOOGLE` (newer),
      both with role `Engineer` and location `Lisbon`, and `Acme`, the
      company input's `list` names a `<datalist>` holding `Acme` and
      `GOOGLE`, and the role and location datalists hold `Engineer` and
      `Lisbon` once each.
- [x] Commit point: autocomplete.

### Row menu

- [x] 4.1 Type `client/src/test/setup.ts`: before each test, set
      `HTMLElement.prototype.showPopover` and `hidePopover` to `vi.fn()`s
      that show and hide the element with an inline `display`, since jsdom
      31.0.1 has no Popover API, and its default styles hide a popover that
      isn't `:popover-open`, so the menu's buttons could be neither found by
      role nor focused (found at 4.2).
- [x] 4.2 `ListPage.test.tsx`, then `client/src/components/RowMenu.tsx` and
      `ListPage.tsx`: in active mode, each row's link gets `onContextMenu`,
      which calls `preventDefault()` and opens one `RowMenu` for that row,
      rendered after the table, at the pointer (`clientX`, `clientY`) or, when
      both are 0 (opened from the keyboard), at the link's bottom left
      (`getBoundingClientRect()`). `RowMenu({ row, x, y, onClose })` is a
      `<div popover="auto">` holding a `<ul>` of four buttons: "View", "Edit",
      "Notes" and "Move to Trash". It sets `inset: auto`, `margin: 0`, `left`
      and `top`, since a popover's default style centers it. On mount it calls
      `showPopover()`, moves left or up by any overflow past the window's
      right or bottom edge, and focuses View. Its `onToggle` calls `onClose`
      when `newState` is `"closed"` (after Escape or a click outside), and
      `onClose` removes the menu and focuses the row's link. Trash rows get no
      handler. Cases: a right-click on a row's link is prevented, calls
      `showPopover` once and shows the four buttons in that order, with focus
      on View; a `toggle` event with `newState: "closed"` (what a browser
      fires when Escape closes the menu; jsdom can't) removes the menu and
      puts focus on the row's link; in trash mode, a right-click isn't
      prevented and opens no menu (this case passes at once).
- [x] 4.3 `ListPage.test.tsx`, then `RowMenu.tsx`: View, Edit and Notes go to
      `/applications/:id`, `/applications/:id/edit` and
      `/applications/:id#notes`. Move to Trash acts as on the detail page
      without leaving the list: it sends `DELETE /api/applications/:id`, then
      removes `['application', id]`, invalidates `['applications']` and
      `['trash']`, and calls `onClose`. It is disabled while pending, and a
      failure shows its message in the menu. Cases: View, Edit and Notes each
      land on their path (a route in the test shows the path and hash); Move
      to Trash sends the DELETE, invalidates both keys and closes the menu,
      and the Applications heading stays; a failure shows its message in the
      menu.
- [x] Commit point: row menu.

### Local check

- [x] 5.1 Run `pnpm check`.
- [x] 5.2 Run `pnpm dev:server` and `pnpm dev:client`. At
      `http://localhost:5173`, with one application per status (seven), one
      company named `São Paulo Tech`, one company saved twice in different
      capitals, and some applications with no applied date: search `sao`
      and `ACME`; filter Open, Closed and Offer; sort each column both ways
      (rows with no applied date stay on top both ways for Applied); open a
      row, then go Back (the list as it was); type in Search, then go Back
      (it leaves the list instead of undoing the typing); reload (the query
      stays); click the app's name in the header (the query and the search
      box clear); open `/?status=nope&sort=salary` (the default list); filter
      to nothing (the no-match text); open `/trash?q=zzz` (every trashed row,
      no toolbar). Check the seven badge colors in the list, and the badge on
      a Trash row, both detail pages and the timeline.
- [x] 5.3 In New and in Edit, type the start of a company, a role and a
      location (each suggested once, in its most recent spelling). Right-click
      a row (the menu at the pointer, with focus on View), then press Escape
      (focus back on the row's link); right-click and click outside (it
      closes); right-click near the window's right and bottom edges (the menu
      stays inside); right-click a second row while the menu is open; Tab to
      a row and press Shift+F10 (the menu under the company). Use View, Edit,
      Notes (the notes section has focus) and Move to Trash (the row goes,
      and the page stays on the list). Right-click a Trash row (the browser's
      own menu). In DevTools' responsive mode at 360 px, the list and its
      toolbar have no sideways scrolling.
- [x] 5.4 Push `dev` and check that CI passes.

### Deploy

- [x] 6.1 Add S6.1 to S6.6 to `docs/acceptance-checklist.md` (S6.1 to S6.5 on
      desktop, iPhone Safari and Android Chrome; S6.6 on desktop only).
- [x] Commit point: Stage 6 checklist lines.
- [x] 6.2 Merge `dev` into `main` and push (this also brings Stage 5's
      results). Check that `/healthz` shows `main`'s SHA. No new environment
      variables.
- [x] 6.3 On desktop, add the applications the S6 lines need, since
      `jobs_prod` has held none since Stage 5's cleanup: one per status
      (seven), each with "Test" in the company, one of them `São Paulo Test`
      (S6.1), two of them `Acme Test` and, added after it, `ACME Test` (S6.4),
      and some with an applied date and some without.
- [x] 6.4 Run S6.1 to S6.5 on desktop, iPhone Safari and Android Chrome, and
      S6.6 on desktop, with one run log row per device and browser. On both
      phones, also long-press a row and note what opens (the browser's own
      link menu or the row menu).
- [x] 6.5 Add a decision log entry: the run and the long-press check (6.4),
      the "Test" applications, which stay for the full run (the done check
      drops the collections after it), and the changes listed at the top of
      this stage. Tick the steps.
- [x] Commit point: Stage 6 results (stays on `dev` until the next merge to
      `main`).

## Done check

Goal: every checklist line from S1.1 to S6.6 passes on `https://jobs.<domain>`
in one logged run, in the columns each line names (S1.1 to S1.4 and S6.6 on
desktop, the rest on desktop, iPhone Safari and Android Chrome), on a commit
whose CI passed, with the test pin as close to the Atlas cluster's MongoDB
version as a public download allows. Then `jobs_prod` starts empty with its
indexes rebuilt, the second account leaves `ALLOWED_EMAILS`, and real use
starts, from which point schema changes only add fields.

Decided during the check (recorded in the decision log at 3.5): S1.2's
expected result becomes the sign-in page, or the list when already signed in,
since Stage 2 replaced the placeholder page (1.1); the Atlas cluster runs
MongoDB 8.0.39, an Atlas build with no public download (MongoDB's download
server answers 403 for it), so the test pin moves from 8.0.37 to 8.0.38, the
newest public 8.0 patch (1.2); one Render redeploy covers S2.4 on all three
devices, as in Stage 4a's carried-over run (2.2); the S3 to S5 lines make
their changes on new "Test" applications and leave the seven from Stage 6 as
they are, for the S6 lines (2.3); the restart after the drop is the deploy
that removing the second account from `ALLOWED_EMAILS` starts, so the app
restarts once (3.2).

### Start

- [x] 0.1 Tick Stage 6's last commit point and write these steps.
- [x] Commit point: Done check steps.

### Before the run

- [x] 1.1 In `docs/acceptance-checklist.md`, change S1.2's expected result to
      "The sign-in page, or the list when already signed in, with a valid
      certificate."
- [x] Commit point: S1.2 expected result.
- [x] 1.2 Compare the Atlas cluster's MongoDB version with the test pin. The
      cluster runs 8.0.39, which has no public download, so set
      `config.mongodbMemoryServer.version` in `package.json` and the
      `mongodb-binaries` cache key in `.github/workflows/ci.yml` to `8.0.38`.
      Run `pnpm check`; its first test run downloads 8.0.38.
- [x] Commit point: test pin.
- [x] 1.3 Push `dev` and check that CI passes (the new cache key makes it
      download 8.0.38 once).
- [x] 1.4 Merge `dev` into `main` and push (this also brings Stage 6's
      results). Check that CI passes on `main` and that `/healthz` shows
      `main`'s SHA. No new environment variables.
- [x] 1.5 Check what the run needs: in Render, `ALLOWED_EMAILS` holds the
      author's account and the second account (S4a.6) but not the third
      (S2.2), and the list shows the seven "Test" applications from Stage 6.

### Full run

Every line runs on the commit from 1.4.

- [x] 2.1 On desktop, run S1.1 to S1.4.
- [x] 2.2 Run S2.1 to S2.4 on desktop, iPhone Safari and Android Chrome. S2.2
      uses the third account. For S2.4, sign in on all three, choose "Deploy
      latest commit" in Render once, wait for the deploy, then reload each.
- [x] 2.3 Run S3.1 to S5.5 on desktop, then iPhone Safari, then Android
      Chrome. Make every change on new applications with "Test" in the
      company, never on the seven from Stage 6. Keep `sao` and `acm` out of
      the new applications' company, role and location, and leave none of
      them as Offer, so the S6 lines' expected results still hold. S4a.6 uses
      the second account. On phones, S5.4 checks the file's name; on desktop,
      it also checks what the file holds.
- [x] 2.4 Run S6.1 to S6.5 on desktop, iPhone Safari and Android Chrome, and
      S6.6 on desktop, on the seven "Test" applications from Stage 6. The
      applications from 2.3 show too, and the filters keep them by status.
- [x] 2.5 Add the run to the run log in `docs/acceptance-checklist.md`: one row
      per device and browser, with the commit from 1.4, the browser's version
      and every line run.

### After the run

3.1 and 3.2 can't be undone: they delete every application and session in
`jobs_prod`, and take the second account's access away.

- [x] 3.1 In Atlas's Data Explorer, in `jobs_prod` (not `jobs_dev`), drop the
      `applications` and `sessions` collections. Every device is now signed
      out.
- [x] 3.2 In Render's environment variables, remove the second account from
      `ALLOWED_EMAILS` and choose "Save and deploy". The deploy restarts the
      app, and Mongoose and connect-mongo build their indexes only at
      startup. Wait until `/healthz` answers `"db":"up"` with the same commit.
- [x] 3.3 In Atlas's Indexes tab for `jobs_prod`, check that `applications`
      has `userId_1_deletedAt_1_appliedDate_-1` and `sessions` has the TTL
      index `expires_1`, each next to `_id_`.
- [x] 3.4 On desktop, sign in with the second account: the refusal message.
      Then sign in with the author's account: "No job applications yet. Add
      one to get started." Real use starts.
- [x] 3.5 Add a decision log entry: the run (2.1 to 2.5), the version check
      (1.2), the wipe and the second account's removal (3.1 to 3.4), the
      start of real use, from which point schema changes only add fields and
      an export is taken once a week, and the changes listed at the top of
      this check. Tick the steps, and the commit point below, since no later
      commit follows it.
- [x] Commit point: Done check results. Then merge `dev` into `main` and push,
      and check that CI passes and that `/healthz` shows `main`'s SHA.

## Mobile Stage M0: workspace, Expo app and runtime check

Goal: `mobile/` is a pnpm workspace package holding an Expo SDK 58 app with
one screen, which runs the runtime checks listed under "Open Questions" in the
[mobile design](designs/mobile_app_design.md) and shows pass or fail for each;
`pnpm mobile:typecheck` and `pnpm mobile:test` pass locally and in CI;
Render's build installs the root package only; and M0.1 (the development build
over Wi-Fi) and M0.2 (the preview APK) pass on the author's Android phone.

Decided during the stage (recorded in the decision log at 8.4): the SDK 58
template keeps its routes in `mobile/src/app/`, not `mobile/app/`, and the
app follows it; the template pins React 19.3.0 (not 19.2.3) and TypeScript
6.0 in `mobile/`, while the root keeps its own React and TypeScript 7; the
template's `lint` script (ESLint through `expo lint`) is dropped, since the
root's oxlint and Prettier read `mobile/` too; `react-native-reanimated`,
`react-native-gesture-handler` and `react-native-worklets` stay, at SDK 58's
versions, since `expo-router` depends on `react-native-drawer-layout`, which
needs them as peers, and without them pnpm installs newer ones itself;
`react-dom` stays at 19.3.0, since without it pnpm fills an optional peer in
`mobile/` with the root's React DOM 19.3.1; Metro doesn't map `.js`
specifiers to `.ts` files, so `mobile/metro.config.js` retries a relative
`.js` import that fails without the `.js`, and watches `shared/`; with SDK 58,
`jest-expo` needs
Jest 30 and React Native Testing Library 14 or later; Expo Router allows only
routes and layouts in `src/app/`, so screen tests live in
`mobile/src/__tests__/`; `EXPO_PUBLIC_*` and `mobile/.env.local` move to
Stage M1, since nothing reads them before sign-in; an unset `APP_VARIANT`
means the development variant, so `pnpm mobile:start` works in Windows shells
without `cross-env`; both EAS profiles pin Node and pnpm; EAS's Free plan
gives 15 Android builds a month (pricing page, 2026-12-03), not about 30; the
Android package name is `com.voots.jobs`, with `.dev` added in the
development variant; the variants' schemes are `jobs` and `jobs-dev`, so the
two apps don't both answer one link, and both share the slug `jobs`; the app
is light only (`userInterfaceStyle: "light"`), since the design has no dark
theme; plain HTTP comes from the `expo-build-properties` plugin
(`android.usesCleartextTraffic`), since the app config has no key of its own
for it; an unknown `APP_VARIANT` stops the config with an error, so a typo in
`eas.json` can't build the development package under the preview profile;
both variants build in one EAS project, `@flaviovoots/jobs`, on the personal
account; Hermes on the phone (Android 17) has no `Array.prototype.toSorted`
("undefined is not a function"; the other checks pass), so the runtime check
drops it, shared code sorts a copy with `[...list].sort(compare)`, and the
stage that moves `listView.ts` to `shared/` rewrites its one `toSorted` call;
`expo start` writes `mobile/.gitignore` (an `expo-env.d.ts` line) back
whenever it's missing, so it's kept, unlike in 2.3; the app keeps Expo's
placeholder icons, since no stage plans an icon of its own; with `mobile/` in
the workspace, some root lockfile entries carry extra peer suffixes
(`supports-color`, `terser`, `babel-plugin-react-compiler`), so Render's
filtered install may count a few more packages than before without any React
Native one: 7.5 checks the package names, and 8.1 compares Render's count with
7.5's, not with the previous deploy's; Render's build cache keeps
`node_modules`, so a cached install prints no `Packages: +N` (7.6's printed
only "Done in 29ms"), and 8.1 clears the cache for one deploy to get the
count.

### Start

- [x] 0.1 Write these steps, and point the top of this file at the mobile
      design too.
- [x] Commit point: Mobile Stage M0 steps.

### Machine and accounts

- [x] 1.1 On each computer used, check that `node -v` prints `v24.3` or later
      (Expo SDK 58 needs 24.3+). `.node-version` stays `24`.
- [x] 1.2 Create a free Expo account at expo.dev, with two-factor
      authentication on (the account holds the app's signing key).
- [x] 1.3 From outside the repository, install EAS CLI: `npm i -g eas-cli`.
      Run `eas login`, then check that `eas whoami` prints the account.

### Expo app in the workspace

- [x] 2.1 From the repository root, generate the app without installing:
      `pnpm create expo-app mobile --template default@sdk-58 --no-install`.
      Review each generated file line by line.
- [x] 2.2 In `mobile/`, run `node scripts/reset-project.js` and answer `n`. It
      deletes the demo screens, components and images and `scripts/`, and
      writes a blank `src/app/index.tsx` and `src/app/_layout.tsx`.
- [x] 2.3 Delete the template's `README.md`, `LICENSE`, `.vscode/` (the root
      has its own), and the agent files `create-expo-app` adds (`AGENTS.md`,
      `.claude/`). Merge `mobile/.gitignore` into the
      root one: only the Expo, native and signing-key lines are new
      (`.expo/`, `expo-env.d.ts`, `android/`, `ios/`, `.kotlin/`,
      `.metro-health-check*`, `*.jks`, `*.p8`, `*.p12`, `*.key`, `*.pem`),
      with folders written as `mobile/<folder>/`. Then delete
      `mobile/.gitignore`.
- [x] 2.4 Edit `mobile/package.json` and `mobile/app.json` for an Android
      app: name `mobile`, `"private": true`; a `typecheck` script
      (`tsc --noEmit`); drop the `reset-project`, `android`, `ios`, `web`
      and `lint` scripts; drop the dependencies only the demo or the web
      build used; drop the `ios` and `web` blocks from `app.json`.
- [x] 2.5 Type `pnpm-workspace.yaml`: `packages: [mobile]`.
- [x] 2.6 From the root, run `pnpm install`, and approve or deny build scripts
      as they come up. Check that `mobile/node_modules` exists and that
      `pnpm --filter mobile ls react` shows 19.3.0, while the root keeps its
      own React.
- [x] 2.7 In `mobile/`, run `pnpm expo install --check` (every package on SDK
      58's version) and `pnpm dlx expo-doctor` (no failed checks). Fix what
      they report.
- [x] 2.8 Add the root scripts `mobile:start` and `mobile:typecheck`, each
      `pnpm --filter mobile <script>`. Run `pnpm mobile:typecheck`.
- [x] 2.9 Run `pnpm format:write` once, so the generated files pass `format`,
      then `pnpm check` (oxlint and Prettier now read `mobile/` too).
- [x] Commit point: Expo app in the workspace.

### Jest

- [x] 3.1 In `mobile/`, run
      `pnpm expo install jest-expo jest @types/jest @testing-library/react-native --dev`.
      Check that Jest is 30.x and the testing library 14 or later.
- [x] 3.2 Type `mobile/jest.config.js`: the `jest-expo` preset, and a
      `moduleNameMapper` entry that drops `.js` from relative imports, so
      `shared/`'s specifiers find its `.ts` files. Add `"jest"` to `types` in
      `mobile/tsconfig.json`, a `test` script (`jest`), and the root
      `mobile:test` script.

### Runtime check

Each step: write the test, watch it fail, then make it pass.

- [x] 4.1 `mobile/src/runtimeCheck.test.ts`: `runRuntimeChecks()` gives one
      `{ name, pass, detail }` per check, all passing under Node:
      `normalize("NFD")` with `\p{M}` turns `São Paulo` into `Sao Paulo`;
      `localeCompare` with `sensitivity: "base"` finds `a` and `Á` equal;
      `Intl.DateTimeFormat` with `timeZone: "America/New_York"` shows an
      instant just after midnight UTC on the previous day; `toSorted` sorts
      a copy and leaves the original as it was; and `cleanBullets`, imported
      from `shared/bullets.js` with its `.js` specifier as the server does,
      puts each bullet on its own line (a lookbehind regular expression). A
      check that throws (a missing function, say) fails with the error's
      message as its `detail`, and the other checks still run. This brings
      in `mobile/src/runtimeCheck.ts`.
- [x] 4.2 `mobile/src/__tests__/index.test.tsx`: the screen in
      `src/app/index.tsx` shows each check's name with "Pass"; with a check
      mocked to fail, it shows "Fail" and the check's detail. This brings in
      the screen, styled with `StyleSheet`, and the title "Runtime check" in
      `src/app/_layout.tsx`.
- [x] 4.3 In `mobile/`, run `pnpm expo export --platform android`, which
      bundles the app with Metro as a build does. If Metro can't resolve
      `shared/bullets.js`, add the resolver rule from the design's risk table
      to `mobile/metro.config.js`. Delete the exported `mobile/dist/`.
- [x] 4.4 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: Jest and the runtime check screen.

### App config and EAS

- [x] 5.1 Choose the Android package name (for example `com.<owner>.jobs`).
      The development variant adds `.dev`. It can't change once Stage M1
      registers it with Google.
- [x] 5.2 Write `mobile/app.config.test.ts` first: with `APP_VARIANT` set to
      `preview`, the config has the package name, the name "Jobs" and no
      plain HTTP; unset or `development`, it has the `.dev` package name,
      "Jobs (dev)" and plain HTTP allowed. Then type `mobile/app.config.ts`
      from `app.json`, and delete `app.json`.
- [x] 5.3 In `mobile/`, run
      `pnpm expo install expo-dev-client expo-build-properties`.
- [x] 5.4 In `mobile/`, run `eas init` to create the project on expo.dev. Since
      `app.config.ts` is code, add the `owner` and `extra.eas.projectId` it
      gives by hand (neither is a secret).
- [x] 5.5 In `mobile/`, run `eas build:configure` for Android, and review the
      generated `eas.json`. Then edit it to two profiles: `development`
      (`developmentClient: true`, `distribution: "internal"`,
      `android.buildType: "apk"`, `env.APP_VARIANT: "development"`) and
      `preview` (the same without `developmentClient`, with
      `env.APP_VARIANT: "preview"`). Both pin `node` to the version
      `node -v` prints and `pnpm` to `12.18.0`.
- [x] 5.6 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: app config and EAS profiles.

###  Development build

- [x] 6.1 In `mobile/`, run `eas build --profile development --platform android`,
      and let EAS make the Android signing key. The Free plan's queue can
      take over an hour. If the build fails, read its install log first:
      pnpm 12 and the workspace are the likely causes.
- [x] 6.2 On the phone, open the build's page (its link or QR code), download
      the APK and install "Jobs (dev)". Android asks once to let the browser
      install apps.
- [x] 6.3 With the phone and the computer on the same Wi-Fi, run
      `pnpm mobile:start`. When Windows asks, allow Node on private networks
      only. Open "Jobs (dev)" and choose the computer's server (or scan the
      QR code in the terminal). M0.1's expected result: every runtime check
      says "Pass".

### CI, Render and docs

- [x] 7.1 In `.github/workflows/ci.yml`, type two steps after `pnpm build`:
      `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] 7.2 Type the README's mobile section: EAS CLI and login, the
      development build, `pnpm mobile:start` with the Wi-Fi and firewall
      notes, `mobile:test`, `mobile:typecheck`, and the preview build.
- [x] 7.3 Type `docs/mobile-acceptance-checklist.md`, laid out like the web
      checklist: a steps table with one Android column, the lines M0.1 and
      M0.2, and an empty run log.
- [x] Commit point: CI, README and mobile checklist.
- [x] 7.4 Push `dev` and check that CI passes.
- [x] 7.5 Check the filtered install in a fresh clone outside the repository:
      `git clone -b dev <repository> <folder>`, then, in the clone,
      `pnpm install --frozen-lockfile --filter job-applications` and
      `pnpm build`. The build passes, `mobile/node_modules` doesn't exist,
      and no folder in `node_modules/.pnpm` starts with `react-native`,
      `@react-native` or `expo`. Note the install's package count
      (`Packages: +N`), then delete the clone.
- [x] 7.6 In Render's build command, add `--filter job-applications` after
      `--frozen-lockfile`. Choose "Deploy latest commit" (`main`, still
      without `mobile/`) and check that `/healthz` answers `"db":"up"`.

### Deploy

- [x] 8.1 Merge `dev` into `main` and push (this also brings the mobile
      design). When that deploy is live, choose Manual Deploy → "Clear build
      cache & deploy", since a cached install prints no package count. In
      that deploy's log, the build command shows `--filter job-applications`,
      and the install's package count (`Packages: +N`) matches 7.5's (324),
      so no React Native package came in. Check that `/healthz` shows
      `main`'s SHA. No new environment variables.
- [x] 8.2 On `main`, in `mobile/`, run
      `eas build --profile preview --platform android`, and install "Jobs"
      next to "Jobs (dev)". M0.2's expected result: every runtime check says
      "Pass", with the computer's server stopped.
- [x] 8.3 Add the run to the mobile checklist's run log: M0.1 and M0.2, with
      the commit, the phone's model and Android version, and both build ids.
- [x] 8.4 Add a decision log entry: the changes listed at the top of this
      stage, and the vendor facts checked (the workspace, `.js` specifiers
      under Jest and Metro, Hermes, Render's filtered install, EAS's
      allowance). Tick the steps.
- [x] Commit point: Mobile Stage M0 results (stays on `dev` until Stage M1's
      merge).

## Mobile Stage M1: Google sign-in on Android and bearer tokens

Goal: the Android app signs in with Google through a local Expo module that
calls Android's Credential Manager, trades the ID token for a bearer token
from `POST /auth/mobile/google`, keeps the token in SecureStore, shows the
signed-in email and signs out; every `/api` route accepts the token, while the
web app's cookie sessions and write guard work as before; the server part runs
on `https://jobs.<domain>` with CI passing; and, on production with the second
account, M1.5 passes on desktop before the preview APK is installed, then M1.1
to M1.4 pass in that APK on the author's phone. Target: 2026-12-20.

Decided during the stage (recorded in the decision log at 8.5): the runtime
check moves from `src/app/index.tsx` to `src/app/runtime-check.tsx`, opened
from a "Runtime check" link on the sign-in and signed-in screens, so M0.1 and
M0.2 still run, and their step text says how to open it (4.8, 6.2);
`index.tsx` becomes the signed-in screen (the email and "Sign out") until
Stage M2's list replaces it (4.8); a device document's `_id` is the phone's
device id, as in the design's table, so a sign-in by another account with the
same device id replaces the document (the new `userId` and `email`,
`lastAppliedSeq` back to 0) instead of adding one, and the first account's
token stops working (2.3); `mobiledevices` gains `deviceName`, which the
design's sign-in body sends but its table leaves out, so Atlas shows which
phone a document belongs to; the phone sends `Platform.constants.Model`, so
no `expo-device` (2.1, 4.5); the device id comes from `expo-crypto`'s
`randomUUID()`, not from a global `crypto` (3.1, 4.4); any `Authorization`
header makes `requireAuth` use the token only, while the write guard skips
its `Origin` check only for `Bearer `, so a request that skips the check is
never signed in by its cookie (2.2, 2.4); `POST /auth/mobile/logout` checks
the token through `requireAuth`, and a cookie without a token gets 401 (2.5);
the token helpers and the model get their own `server/test/devices.test.ts`
(2.1); `app.config.ts` doesn't read `EXPO_PUBLIC_*`: Expo's Babel preset
writes them into the JavaScript at bundle time, `src/config.ts` reads them,
`mobile/.env.example` lists them, and the preview profile names its EAS
environment (4.1, 4.2, 6.3); the module also exports `signOut()`, which
clears Credential Manager's state, and its Kotlin has no automated test (it
calls Google, like `googleVerifier.ts`), while everything above it is tested
with the module mocked (3.3); the signed-in state lives in an `AuthProvider`
context, since TanStack Query comes with Stage M2's local queries (4.6); at
start, a network error or a 5xx from `GET /api/me` keeps the stored email
signed in, and only a 401 signs out (4.5); sign-out erases the token even
when `POST /auth/mobile/logout` fails, as the design's offline sign-out does
(4.5); the stage plans two EAS builds, the development build (3.5) and the
preview APK (7.7), and the development build starts once the native parts are
in, so its queue runs while the JavaScript is written; the M1 lines run in
order, each starting where the one before leaves the app (6.2); the
Credential Manager libraries are `androidx.credentials:credentials` and
`credentials-play-services-auth` 1.6.0 (2026-04-08) and `googleid` 1.2.1
(1.2.0 from 3.6), the newest stable releases on Google's Maven on
2026-12-09, skipping the 1.7.0 alphas; 1.6.0's notes name no `compileSdk`
requirement (1.4); the two
sign-ins share `allowedIdentity()` in `server/src/auth/routes.ts`, the device
id must be a lowercase UUID, and `deviceName` is trimmed (2.3);
`findDeviceByToken` skips a document whose `expiresAt` has passed, since
MongoDB's TTL monitor runs only about once a minute (2.4); the write guard
answers 415 to a POST without a JSON body, so `apiFetch` sends a JSON body on
every POST, `{}` when there is nothing to send, as at sign-out (4.3); the
`expo-secure-store` plugin sets `configureAndroidBackup: true`, its default,
so the test pins it: the plugin's rules keep SecureStore out of Android's
backup, whose restored entries can't be decrypted, and with backup rules of
our own the option would be `false` and those rules would exclude the
`sharedpref` domain's `SecureStore` by hand (3.1); pnpm 12 refuses releases
less than a day old, so installing `expo-secure-store` 58.0.4 and moving to
Expo's patch release of 2026-12-08, which `expo install --check` asked for
(`expo` 58.1.2, `react-native` 0.88.2, `expo-router` 58.0.35,
`expo-status-bar` 58.0.6, `react-native-screens` 4.31.0), added
`minimumReleaseAgeExclude` entries to `pnpm-workspace.yaml`, removed in the
next commit once the versions are a day old (3.1, 3.4); the module is
generated with `--platform android --features AsyncFunction --barrel` and the
Kotlin package `com.voots.jobs.googlesignin`, so the trim deleted only the
template's own `CHANGELOG.md` and `LICENSE` and a web stub (3.2);
`create-expo-module` 58.0.5 loops forever on Windows under Node 24, whose
recursive `mkdir` returns a `\\?\` path, so the module's folders were created
before running it (3.2); the module's TypeScript is one `index.ts`, without
`src/` (3.3); `signIn` sends no nonce, which Google's guide marks optional and
the server's verifier doesn't check, and calls `getCredential` on the UI
thread, as Google's sample does; `signOut` also rejects with `FAILED` (3.3);
`getConfig()` reads the variables on each call instead of once at import, so
modules that import it load in tests without them (4.2); an answer that isn't
JSON (Render's loading page, a proxy's error page) throws a `NetworkError`,
as the web app's `apiFetch` treats it as unreachable (4.3); `storage.ts`
keeps the token and email as one session, `{ token, email }`, the shape of
the sign-in's answer, and gives none unless both are stored, so a save or
an erase that failed halfway reads as signed out; its test pins the
SecureStore keys `token`, `email` and `deviceId`, since renaming one would
sign phones out and give them a new device id (4.4); `checkSession()`
keeps the stored email on any error but a 401, and an unreadable
SecureStore means signed out, so the app never stays on its loading
screen; `signIn()` writes the reason for `failed` with `console.warn`, for
Metro's log and logcat; `signOut()` without a stored session skips the
request and still erases, and a failing module `signOut()` only warns,
since the app is signed out by then; the session tests mock `./storage`,
which its own tests cover against SecureStore (4.5); `useAuth()` gives
`{ state, signIn, signOut }`, `signIn` hands back its result for the
sign-in screen's message, and a failing `checkSession()` or `signOut()`
leaves the state signed out with a warning instead of stuck (4.6); the
runtime check moves at the start of 4.7 instead of in 4.8, since with
typed routes `tsc` rejects a `Link` to a route missing from
`.expo/types/router.d.ts`, which `expo start` writes, while CI, without
that file, accepts any path (4.7); the splash screen stays up until the
stored session is checked (`expo-splash-screen`'s `preventAutoHideAsync()`
in `_layout.tsx`, then `hide()`), so a signed-in phone never flashes the
sign-in screen, which sits under the splash screen while loading, as in
Expo's guide to `Stack.Protected`; "Sign out" is disabled while it waits
for the server, like the sign-in button (4.8); the development build at 3.5
(`eea96095-5d4f-4bac-835f-755273f14e9b`) failed in "Run gradlew":
`googleid` 1.2.1 is built with Kotlin 2.4, and the build's Kotlin 2.2.0
compiler reads metadata only up to 2.3, so `googleid` goes back to 1.2.0
(2026-01-21, metadata 2.1.0, as in both 1.6.0 libraries), and 3.7 builds
again, December's fourth, which makes the preview APK the fifth (3.6, 3.7).
Expo Observe comes in after 6.5, so the preview APK at 7.7 carries it (6.6
to 6.9): `expo-observe` 58.1.1, with its plugin and the default consent
(granted); the Expo Router integration is on, from `Observe.configure` at
the top of `_layout.tsx`, since it must be on before any screen mounts;
`ObserveRoot` is rendered around the app as a component rather than through
`ObserveRoot.wrap()`, whose return type `renderRouter` refuses; with the
integration on, `useObserve()`'s `markInteractive` needs a screen's route
and does nothing in a layout, so the sign-in and signed-in screens each call
`useMarkInteractive()` once the session is checked (the sign-in screen sits
under the splash screen until then), and the runtime check, opened only from
a link, doesn't; network traces stay off, since they would send the API's
address to Expo and each request would count toward the Free plan's 100,000
events a month; debug builds send nothing (Observe's default), so only the
preview APK reports; `jest-expo` 58.0.16, the newest, mocks Observe's native
part without `setNetworkTracesConfig`, which `Observe.configure` calls in
`expo-app-metrics` 58.1.1, so the layout test replaces `expo-observe` whole,
while the sign-in test runs its JavaScript on `jest-expo`'s mock; the
development build from 3.7 lacks Observe's native module, so "Jobs (dev)"
with `pnpm mobile:start` waits for Stage M2's development build, which
`expo-sqlite` needs anyway, and the stage still plans two EAS builds.
`0b74bde` moved the server to `mongodb` 7.9.1 and `mongoose` 9.13.4 (and
`mongodb-memory-server` 12, with `overrides` for jest's `glob` and
`minimatch`), so the filtered install holds one `mongodb` where it held two
(7.8.0 and 7.5.0) and counts 323 packages instead of 324 (7.3). Its first
deploy failed before the install: `corepack enable` couldn't replace
`/usr/bin/pnpm`, now on a read-only filesystem in Render's image, and the
design's fallback, `npm install -g pnpm@12.18.0`, likely writes under the
same `/usr`. Render's build command became
`corepack pnpm install --frozen-lockfile --filter job-applications && corepack pnpm build`,
which runs `packageManager`'s pnpm without making links (7.2). Observe's
per-route timings need a paid plan: the dashboard shows no Navigation page
on the Free plan, and `eas observe:routes` answers "Subscription to EAS is
required for this feature", so 8.2 checks only the Observe tab's version and
startup timings (8.2).

### Start

- [x] 0.1 Write these steps.
- [x] Commit point: Mobile Stage M1 steps.

### Machine and Google Cloud

- [x] 1.1 On each computer used, from outside the repository, upgrade EAS
      CLI: `npm i -g eas-cli`. Check that `eas --version` prints 28.2.0 or
      later.
- [x] 1.2 In `mobile/`, run `eas credentials --platform android` and choose
      the `development` profile. Check that it names `com.voots.jobs.dev`,
      and note its keystore's SHA-1 fingerprint. Run it again with the
      `preview` profile: it names `com.voots.jobs` and shows the keystore
      EAS made at Stage M0's preview build (8.2). Note that SHA-1 too, then
      exit without changing anything. Fingerprints aren't secret; keep both
      next to the client id in the password manager.
- [x] 1.3 In the Google Cloud project from Stage 2, under Google Auth
      Platform → Clients, create two OAuth clients of type Android: package
      `com.voots.jobs.dev` with the development SHA-1, and `com.voots.jobs`
      with the preview SHA-1. The app never uses their ids: it asks for the
      web client id, and Google recognizes the app by its package name and
      signing key. The web client and the consent screen don't change. A
      new client can take from minutes to a few hours to start working.
- [x] 1.4 Pick the versions of `androidx.credentials:credentials`,
      `androidx.credentials:credentials-play-services-auth` and
      `com.google.android.libraries.identity.googleid:googleid`: the newest
      stable release of each, from Android's Jetpack release notes and
      Google's Maven repository. If a release asks for a newer `compileSdk`
      than Expo SDK 58 builds with, take the newest one that doesn't. Note
      them for 3.3 and the decision log (the design's "Versions" table
      leaves them to this stage).

### Server

Each step: write the test, watch it fail, then make it pass. The tests send
requests as the phone does: JSON, with no `Origin` and no cookie.

- [x] 2.1 `server/test/devices.test.ts`, then `server/src/auth/devices.ts`.
      `makeToken()` gives `jat_` followed by 43 base64url characters (32
      random bytes), different on each call; `hashToken(token)` gives the
      token's SHA-256 in hex. The `MobileDevice` model (collection
      `mobiledevices`) has the design's fields plus `deviceName`: `_id` (the
      phone's device id, a string), `userId`, `email`, `deviceName`,
      `tokenHash` with a unique index, `lastAppliedSeq` (default 0),
      `createdAt`, `lastSeenAt`, and `expiresAt` with a TTL index that
      removes a document at that time.
- [x] 2.2 `server/test/security.test.ts`, then `writeGuard` in
      `security.ts`. Two kinds of request skip the `Origin` check but must
      still send JSON: one with an `Authorization` header starting
      `Bearer `, and `POST /auth/mobile/google`. Cases: a JSON POST with
      `Authorization: Bearer x` and no `Origin` passes (204), and the same
      with a form body gets 415; a JSON POST to `/auth/mobile/google` with
      no `Origin` passes; a POST with only a cookie, and one with
      `Authorization: Basic x`, still get 403 without `Origin`. The small
      test app gains a route at `/auth/mobile/google`.
- [x] 2.3 `server/test/mobileAuth.test.ts`, then `server/src/auth/mobile.ts`,
      mounted at `/auth/mobile` (route M1 in the design).
      `POST /auth/mobile/google` with
      `{ idToken: "valid:alice@example.com", deviceId, deviceName }` gives
      200 `{ token, email }`, sets no cookie and stores no session; the
      device document holds `hashToken(token)`, never the token, and
      `expiresAt` is 90 days after `lastSeenAt`. With `/auth/google`'s
      messages and log lines: a missing or empty `idToken` gives 400
      "Missing credential", a bad ID token 401 "Invalid sign-in token", and
      an unverified email or one not on the list 403 "Not allowed". A
      `deviceId` that isn't a UUID, or a `deviceName` that isn't a string of
      1 to 100 characters, gives 400 "Invalid device". Signing in again with
      the same `deviceId` and account replaces the hash and keeps
      `lastAppliedSeq` (set to 5 first); with the same `deviceId` and
      another account, the document is replaced: the new `userId` and
      `email`, and `lastAppliedSeq` 0.
- [x] Commit point: mobile sign-in route.
- [x] 2.4 `mobileAuth.test.ts`, then `requireAuth.ts`. A request with an
      `Authorization` header is signed in by its token only. With a token
      from `/auth/mobile/google`, `GET /api/me` gives `{ email }`,
      `GET /api/applications` and `GET /api/export` answer 200, and
      `POST /api/applications` with no `Origin` creates an application. A
      wrong token, `Bearer` with nothing after it, or `Basic x` gives 401
      "Not signed in", even with a valid cookie from `/auth/google`. A
      replaced token (both cases in 2.3) gives 401. Once the email leaves
      the allowlist, the token gives 401 and the device document is gone.
      `req.user` gains `deviceId` (`server/src/types/express.d.ts`).
      `lastSeenAt` and `expiresAt` move only when `lastSeenAt` is more than
      an hour old (with a fake `Date`). `auth.test.ts`'s cookie cases pass
      unchanged.
- [x] 2.5 `mobileAuth.test.ts`, then route M2 in `mobile.ts`.
      `POST /auth/mobile/logout` with the token gives 204 and deletes the
      device document, after which the token gives 401. With no token, or
      with only a cookie, it gives 401.
- [x] 2.6 `mobileAuth.test.ts`: with the logs going to an array, sign in at
      `/auth/mobile/google`, then call `GET /api/me` with the token. No log
      line holds the token or the email.
- [x] 2.7 Run `pnpm check`.
- [x] Commit point: bearer tokens and mobile sign-out.

### Native parts

The development build (3.5) carries every native part of this stage, so they
all come before it. A Kotlin compile error shows only in an EAS build, and
each build is one of the Free plan's 15 a month.

- [x] 3.1 In `mobile/`, run `pnpm expo install expo-secure-store expo-crypto`.
      `expo install` can't edit `app.config.ts`, so add the
      `expo-secure-store` plugin by hand, test first in `app.config.test.ts`
      (both variants have it). Check in its docs that its Android backup
      option (`configureAndroidBackup`, on by default) keeps SecureStore out
      of Android's backup, since a restored entry can't be decrypted on
      another phone.
- [x] 3.2 In `mobile/`, generate the local module with
      `pnpm create expo-module --local`, named `google-sign-in`, with the
      native module name `GoogleSignIn`. It lands in
      `mobile/modules/google-sign-in/`, where Expo's autolinking finds it.
      Review each generated file line by line, then trim it to Android:
      delete `ios/`, the web files and the example view.
- [x] 3.3 Type the module (see "Decided after the draft" in the design). In
      `android/build.gradle`, the three libraries at 1.4's versions. In
      `GoogleSignInModule.kt`, `signIn(serverClientId)`, an async function
      on a coroutine that asks Credential Manager with
      `GetSignInWithGoogleOption` (the "Sign in with Google" flow, which
      lists the Google accounts on the phone) and resolves with the ID token
      from `GoogleIdTokenCredential`, rejecting with the code `CANCELLED`
      when the user closes the sheet and `FAILED` otherwise; and
      `signOut()`, which calls `clearCredentialState`, as Google's guide
      asks at sign-out. `index.ts` types both functions over
      `requireNativeModule("GoogleSignIn")`. Compare the Kotlin with the
      sample in Google's Credential Manager guide before the build.
- [x] 3.4 In `mobile/`, run `pnpm expo install --check` and
      `pnpm dlx expo-doctor`. Then, from the root, run `pnpm check`,
      `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: native parts of sign-in.
- [x] 3.5 Push `dev` and check that CI passes. In `mobile/`, run
      `eas build --profile development --platform android` (December's
      third build). The queue can take over an hour; section 4 needs no
      phone, so write it meanwhile. If the build fails, its Gradle log
      names the Kotlin line.
- [x] 3.6 3.5's build failed: the build's Kotlin 2.2.0 compiler can't read
      `googleid` 1.2.1's metadata (2.4.0). In
      `mobile/modules/google-sign-in/android/build.gradle`, pin `googleid`
      to 1.2.0, whose metadata is 2.1.0. Run `pnpm check`.
- [x] Commit point: googleid 1.2.0.
- [x] 3.7 Push `dev` and check that CI passes. In `mobile/`, run
      `eas build --profile development --platform android` (December's
      fourth build), and note its id for 8.4 and 8.5. If it fails, its
      Gradle log names the Kotlin line.

### Sign-in in the app

From 4.2 on, each step: write the test, watch it fail, then make it pass. The
tests mock the sign-in module, SecureStore, `expo-crypto` and `fetch`.

- [x] 4.1 Type `mobile/.env.example`, listing `EXPO_PUBLIC_API_URL` and
      `EXPO_PUBLIC_GOOGLE_CLIENT_ID` with a comment each. Then create
      `mobile/.env.local` (ignored by `*.local`: check that `git status`
      doesn't list it) with `EXPO_PUBLIC_API_URL=http://<LAN address>:3000`,
      the IPv4 address of the adapter that has a default gateway in
      `ipconfig` (Ethernet on this computer; never a `vEthernet` adapter,
      which WSL and Hyper-V add and the phone can't reach), and
      `EXPO_PUBLIC_GOOGLE_CLIENT_ID` set to the web client id, the value of
      `GOOGLE_CLIENT_ID` in `.env`.
- [x] 4.2 `mobile/src/config.test.ts`, then `config.ts`: reads both
      variables as `process.env.EXPO_PUBLIC_…` (the form Expo's Babel
      preset replaces at bundle time), drops a trailing slash from the URL,
      and throws an error naming any variable that is missing.
- [x] 4.3 `mobile/src/api.test.ts`, then `api.ts`:
      `apiFetch(path, { method, body, token })` sends JSON, with
      `Authorization: Bearer <token>` when a token is given, waits up to 90
      seconds (Render's cold start), and returns the parsed body (nothing on
      204). A non-2xx answer throws an `ApiError` with the status and the
      server's `error` message; a network failure, the timeout or an answer
      that isn't JSON throws a `NetworkError`.
- [x] Commit point: app config and API client.
- [x] 4.4 `mobile/src/auth/storage.test.ts`, then `storage.ts`: get, save
      and erase the token and the email in SecureStore. `getDeviceId()`
      makes a UUID with `expo-crypto`'s `randomUUID()` on its first call,
      stores it, and returns the same one after.
- [x] 4.5 `mobile/src/auth/session.test.ts`, then `session.ts`. `signIn()`
      gets an ID token from the module with the web client id, sends
      `POST /auth/mobile/google` with `{ idToken, deviceId, deviceName }`
      (`Platform.constants.Model`), stores the token and email, and gives
      `{ kind: "signedIn", email }`; a closed sheet gives `"cancelled"`, a
      403 `"refused"`, anything else `"failed"`. `checkSession()`: no token
      means signed out; `GET /api/me` answering 200 means signed in with its
      email (stored again); a 401 erases the token and email and means
      signed out; a network error or a 5xx means signed in with the stored
      email, so the app opens offline. `signOut()` sends
      `POST /auth/mobile/logout` with the token, then erases the token and
      email and calls the module's `signOut()`, even when the request
      fails. The device id stays.
- [x] 4.6 `mobile/src/auth/AuthProvider.test.tsx`, then `AuthProvider.tsx`: a
      context holding `loading`, `signedOut`, or `signedIn` with the email,
      which runs `checkSession()` once at start and gives the screens
      `signIn` and `signOut`.
- [x] 4.7 First the runtime check moves: `git mv` `src/app/index.tsx` to
      `src/app/runtime-check.tsx` and `src/__tests__/index.test.tsx` to
      `runtime-check.test.tsx`, then rename the test's import and
      `_layout.tsx`'s screen. Then `mobile/src/__tests__/sign-in.test.tsx`,
      then `src/app/sign-in.tsx`: a "Sign in with Google" button, disabled
      while signing in; `refused` shows "This Google account is not
      allowed to use this app." and `failed` "Sign-in failed. Try again."
      (the web app's messages); `cancelled` shows nothing. Below the
      button, a "Runtime check" link. Last, run `pnpm mobile:start` until
      Metro is ready and stop it, so Expo Router writes the new routes
      into `.expo/types`.
- [x] 4.8 `mobile/src/__tests__/layout.test.tsx` (Expo Router's
      `renderRouter`), then `src/app/_layout.tsx` and `index.tsx`. Signed
      out, the app shows the sign-in screen. Signed in, `index.tsx` shows
      "Signed in as <email>", a "Sign out" button and a "Runtime check"
      link, and Sign out leads back to the sign-in screen. `_layout.tsx`
      wraps the stack in `AuthProvider` and guards the two screens with
      `Stack.Protected`, while the runtime check stays open signed in or
      not.
- [x] 4.9 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: sign-in in the app.

### On the phone

- [x] 5.1 When 3.7's build has finished, install it from its page over the
      old "Jobs (dev)" (same package and signing key, so it updates in
      place).
- [x] 5.2 With the phone on the Wi-Fi of the router the computer is
      plugged into, run
      `pnpm dev:server` and `pnpm mobile:start` (Stage M0's firewall rule
      allows Node itself, on any port). Open "Jobs (dev)" and sign in with
      the author's account (`.env`'s allowlist, `jobs_dev`). "Signed in as"
      and the email show: the ID token from Credential Manager passed the
      unchanged verifier, the design's last open question. The server's log
      has `auth.signin`, and in Atlas, `jobs_dev`'s `mobiledevices` holds
      one document, with a `tokenHash` and the phone's model as
      `deviceName`.
- [x] 5.3 Close the app (swipe it out of the recent apps) and open it: still
      signed in. Open the runtime check: every check says "Pass". Sign out:
      the sign-in screen, and the document is gone from `jobs_dev`'s
      `mobiledevices`.

### Docs, checklist and EAS environment

- [x] 6.1 Type the README's mobile additions: `mobile/.env.local` and its two
      variables (the LAN address, and that sign-in needs `pnpm dev:server`
      running), the two Android OAuth clients (package name and SHA-1 from
      `eas credentials`, needed again if EAS's signing key ever changes),
      and the preview build's EAS environment variables (6.3).
- [x] 6.2 In `docs/mobile-acceptance-checklist.md`, change M0.1 and M0.2 to
      open the runtime check from the sign-in screen's "Runtime check"
      link, and add M1.1 to M1.5 from the design's Stage M1 lines, each
      starting where the line before leaves the app, so they run in order.
      M1.1 signs in with the second account ("Signed in as" and its email).
      M1.2 signs out, then tries the third account (the refusal message, on
      the sign-in screen). M1.3 signs in with the second account and signs
      out (the sign-in screen). M1.4 signs in, redeploys on Render, then
      closes and reopens the app (still signed in, with no account sheet).
      M1.5, on desktop, with "—" in the Android column, signs in to the web
      app with the second account, adds an application and signs out (the
      header shows the email, the list the application, then the sign-in
      page).
- [x] 6.3 In `mobile/eas.json`, give the preview profile
      `"environment": "preview"`. Then, in `mobile/`, create its two
      variables in EAS, with plain-text visibility since both end up in the
      APK:
      `eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://jobs.<domain> --visibility plaintext`,
      and the same for `EXPO_PUBLIC_GOOGLE_CLIENT_ID` with the web client
      id. Check them with `eas env:list --environment preview`. EAS doesn't
      upload `mobile/.env.local`, which Git ignores, so the LAN address
      can't reach the preview build.
- [x] 6.4 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: README, mobile checklist and EAS environment.
- [x] 6.5 Push `dev` and check that CI passes.

### Expo Observe

Added before the deploy, so the preview APK at 7.7 ships with it. Until
Stage M2's development build, "Jobs (dev)" can't run the new JavaScript (see
the top of this stage).

- [x] 6.6 In `mobile/`, run `pnpm expo install expo-observe` (58.1.1), then
      add its plugin, `"expo-observe"`, to `mobile/app.config.ts`, which the
      install asks for but can't write into a config written in TypeScript.
      `pnpm expo install --check` says the dependencies are up to date.
- [x] 6.7 Tests first, in `mobile/src/__tests__/layout.test.tsx`: the
      layout's file turns on Observe's Expo Router integration, and the first
      screen marks itself interactive only once the session is checked,
      signed in and signed out. The three new tests fail.
- [x] 6.8 Add `mobile/src/useMarkInteractive.ts`. In `_layout.tsx`, call
      `Observe.configure({ integrations: { "expo-router": true } })` at the
      top and render `ObserveRoot` around the app. In `sign-in.tsx` and
      `index.tsx`, call `useMarkInteractive(state.kind !== "loading")`.
- [x] 6.9 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`
      (90 tests).
- [x] Commit point: Expo Observe.
- [x] 6.10 Push `dev` and check that CI passes.

### Deploy

The server part ships first: it is deployed, and the web line M1.5 passes,
before the preview APK that uses it is installed ("Data safety, rollout and
rollback" in the design).

- [x] 7.1 On `https://jobs.<domain>`, with the author's account, take an
      export, since this stage changes what the server writes.
- [x] 7.2 Merge `dev` into `main` and push (this also brings Stage M0's
      results). Check that CI passes on `main` and that `/healthz` shows
      `main`'s SHA with `"db":"up"`. No new environment variables.
- [x] 7.3 Choose Manual Deploy → "Clear build cache & deploy", since a cached
      install prints no package count. The log shows the build command
      with `corepack pnpm` and the install ending `using pnpm v12.18.0`.
      The install's `Packages: +N` is 323, one `mongodb` fewer than Stage
      M0's 324 (see the top of this stage). If it isn't, check the package
      names as in Stage M0's 7.5 before going on.
- [x] 7.4 In Atlas's Indexes tab for `jobs_prod`, check that
      `mobiledevices`, made by Mongoose at startup, has `tokenHash_1`
      (unique) and the TTL index `expiresAt_1`, next to `_id_`.
- [x] 7.5 In Render's environment variables, add the second account to
      `ALLOWED_EMAILS` and choose "Save and deploy". Wait until `/healthz`
      answers `"db":"up"` with the same commit.
- [x] 7.6 On desktop, run M1.5. Then, still with the second account, move
      its application to Trash and delete it forever, so the account holds
      nothing.
- [x] 7.7 On `main`, in `mobile/`, run
      `eas build --profile preview --platform android` (December's fifth
      build). Install "Jobs" over Stage M0's (same package and signing
      key).

### Checklist run

- [x] 8.1 On the phone, in Settings → Passwords & accounts, check that the
      second and third accounts are there, and add any that isn't, so
      Google's sheet offers them (M1.2 uses the third, which isn't on the
      list).
- [x] 8.2 With `pnpm mobile:start` stopped, run M1.1 to M1.4 in order in
      "Jobs". M1.4's redeploy is one "Deploy latest commit" in Render; wait
      for `/healthz` before reopening the app. Then, in the Expo dashboard,
      the project's Observe tab shows version 1.0.0 with time to first
      render and time to interactive (the app sends when it goes to the
      background). Its per-route Navigation page needs a paid plan (see the
      top of this stage).
- [x] 8.3 In Render's environment variables, remove the second account from
      `ALLOWED_EMAILS` and choose "Save and deploy". When `/healthz` answers
      `"db":"up"`, open "Jobs", which M1.4 left signed in: the sign-in
      screen (CUJ M8). In Atlas, `jobs_prod`'s `mobiledevices` holds no
      document with the second account's email.
- [x] 8.4 Add the run to the mobile checklist's run log: a row for the
      preview APK (M1.1 to M1.4, with its build id) and one for the desktop
      browser (M1.5, with the browser's version, and "—" as the build).
- [x] 8.5 Add a decision log entry: the changes listed at the top of this
      stage, the deploy (7.2 to 7.4), the build ids (3.5's failed one,
      3.7's and 7.7's), 1.4's versions (with 3.6's `googleid`), the
      vendor facts checked (the ID token's audience at 5.2, EAS's
      environment variables, Expo Observe's at 6.6 to 6.8) and the run (7.6, 8.2, 8.3). Tick the steps.
- [x] Commit point: Mobile Stage M1 results (stays on `dev` until Stage M2's
      merge).

## Mobile Stage M2: local database, pull sync, read-only screens

Goal: the Android app keeps the signed-in user's applications in a SQLite
database on the phone, filled and refreshed by `POST /api/sync` (pull only;
operations come in Stage M3), and shows a read-only list (company, role and
badge) and detail page (fields, timeline and notes) from it, online or not,
under a sync bar; the web client's list logic and dates move to `shared/`,
and both clients import them from there; the server part runs on
`https://jobs.<domain>` with CI passing, and the web lines the move touches
pass on desktop; then, on production with the second account, M2.1 to M2.4
pass in the preview APK on the author's phone. Target: 2027-01-03.

Decided during the stage (recorded in the decision log at 10.4):
`client/src/lib/dates.ts` and its test move to `shared/` with the design's
four files, since the detail screen shows days and times as the web's detail
page does (`displayDay`, `formatTime`), and the runtime check gains a check
of their `dateStyle` and `timeStyle` formats, which Stage M0 didn't run on
Hermes (1.1, 1.2); `sortApplications` sorts a copy with
`[...list].sort(compare)`, since Hermes has no `toSorted` (Stage M0) (1.1);
`buildSummary`, which the moved tests use, moves from
`client/src/test/responses.ts` to `shared/testData.ts`, and `responses.ts`
re-exports it, so nothing in `shared/` imports from `client/` (1.1);
`Conflict` sits in `shared/api.ts` beside `Note`, since `ApplicationDetail`
holds it, and `shared/sync.ts` imports it from there (2.1); until Stage M3,
`SyncRequest.ops` is typed `never[]` and the server answers 400 to a request
carrying any operation (2.1, 2.3); `/api/sync` answers 403 to a request signed
in by a cookie (2.3); in `sync.test.ts` the two users' phones sign in with
different device ids, since a device id signed in by another account replaces
the first one's document (2.3); the local schema's version 1 holds only
`server_copies` and `meta`, and Stage M3 adds `outbox` and `sync_problems` as
version 2, so the in-place upgrade runs on a real phone before the Done check
(4.2); `meta` holds `since`, `lastSyncAt` and `email`, without the design's
`deviceId`, which Stage M1 keeps in SecureStore (4.4); the adapter's
`transaction(fn)` hands `fn` the database to use inside it, as
`expo-sqlite`'s exclusive transactions need (4.1); Jest loads `node:sqlite`
with no warning on Node 24.22, and `mobile/` gains `@types/node` 24 as a
development dependency (the root's version) for it, referenced only from
`mobile/test/nodeSqlite.ts`, so `tsconfig.json`'s `types` stays `["jest"]`
(4.1); the `expo-sqlite` adapter
has no Jest test, since it calls native code, like the Kotlin module, while
every SQL statement runs in the tests on `node:sqlite` through the same
interface, and on the phone at 7.2 (4.3); an exclusive transaction runs on
its own connection, and `expo-sqlite`'s docs say other writes meanwhile abort
with "database is locked", so each connection sets a `busy_timeout` of 5
seconds and they wait instead, and the database uses a write-ahead log, since
with the default journal a read in progress makes a transaction's commit fail
(4.3); even so, a transaction that reads before its first write fails at once
if another connection wrote in between, so one that can overlap other writes
(a sync at 5.2, Stage M3's local changes) writes first or is tried again
(4.3); `expo-network`, for the
network-back trigger, comes in this stage's development build with
`expo-sqlite`, and TanStack Query comes in with the local queries (3.1);
`expo install --check` then asked for Expo's patch release of 2026-12-12
(`expo` 58.1.3, `expo-dev-client` 58.0.23, `expo-observe` 58.1.2,
`expo-router` 58.1.0), taken before the development build, which carries
their native code (3.1); the `expo-sqlite` plugin goes in without options,
which change nothing in the build (3.1); `expo-sqlite` ships an agent skill
(`skills/expo-sqlite/SKILL.md`), which pnpm 12 holds for approval, and
`pnpm-workspace.yaml` denies it (`permissions`), since the repository keeps
no agent files (3.1); those queries read SQLite, never the network, so they run offline
(`networkMode: "always"`) and stay fresh until a sync, or from Stage M3 a
local change, invalidates them (`staleTime: Infinity`) (4.8); at start, a
stored session opens signed in at once, without `GET /api/me`: on a sleeping
server that check held the splash screen for up to 90 seconds, hiding the
local list and "Waking server…", so a 401 from the sync signs out instead,
keeping the local data as in CUJ M7, and the app no longer calls
`GET /api/me` (5.1); sign-out erases the local data, and signing in with
another account erases it before the first sync without asking, since
nothing is queued before Stage M3, which brings CUJ M7's question (4.6, 5.1);
each sign-in also clears TanStack Query's cache, which outlives a 401's
sign-out and would show the account before's list (5.1); the layout gets the
database and query providers at 5.1, not 6.4, since `AuthProvider` needs them;
a sync whose answer comes after sign-out or an account change writes nothing,
and neither does one asked for before the same account signed out and in again,
whose answer lacks the applications unchanged since the last sync (5.2); the
network-back trigger waits for `isInternetReachable`, not `isConnected`, which
can turn true before requests work, and counts the network as unreachable until
`expo-network`'s first event, since Android sends none while there's no network
and M2.2 opens the app in airplane mode (5.4); with no queue yet, the sync
bar's other texts are "Syncing…",
"Offline · synced 5 min ago", "Sync failed · synced 5 min ago", and "… · not
synced yet" before the first sync (5.5); Stage M1's signed-in block ("Signed
in as", "Sign out", "Runtime check") becomes the list's footer until Stage
M5's menu takes Sign out, so the M0 and M1 lines read as before (6.2); until
the first sync ends, the list says "Loading applications…", not "No
applications yet.", and if the phone's copies can't be read, "Couldn't read the
applications.", as the detail does with "Couldn't read the application." (6.2,
6.3); pull to refresh works on the detail screen too, and an id with no active
copy there (moved to Trash or deleted elsewhere) shows
"Application not found." until Stage M5 brings Trash to the phone (6.3); the
development build loads its JavaScript from the computer over Wi-Fi, so its
offline check stops `pnpm dev:server` instead of turning on airplane mode,
and only M2.2 checks the network-back trigger (7.3); M2.1 starts signed in,
since signing in wakes the server: the list shows at once from the phone,
then "Waking server…", then "All changes synced" (8.1); the deploy runs the
web lines the move touches (S3.1, S4a.3, S5.3, S6.1 to S6.4) on desktop with
the second account, as the design's rollout rule asks, and their applications
serve the phone's run (9.4); an export comes before the deploy, although the
design doesn't list Stage M2, since new documents are now stored with
`conflicts: []` (9.1).

### Start

- [x] 0.1 Write these steps.
- [x] Commit point: Mobile Stage M2 steps.

### List logic and dates in shared/

- [x] 1.1 Before the move, run `pnpm test` and note Vitest's "Tests" line.
      Then `git mv` `listView.ts`, `distinctValues.ts`, `appliedDateRule.ts`,
      `confirmText.ts` and `dates.ts` from `client/src/lib/` to `shared/`,
      with their tests (`confirmText.ts` has none). The moved files import
      from `./api.js`, `./fields.js` and `./listView.js`; the client imports
      them from `../../../shared/<file>.js` (`../../shared/` in `App.tsx`).
      No logic changes, except that `sortApplications` sorts a copy with
      `[...list].sort(…)` instead of `toSorted`. `badges.ts` stays: its
      Tailwind classes are the web's own. Run `pnpm check`: Vitest's total is
      the same, with the moved tests now in the `server` project (Node, in
      the same time zone).
- [x] 1.2 `mobile/src/runtimeCheck.test.ts`, then `runtimeCheck.ts`: two more
      checks, importing `shared/dates.js` as the screens will.
      `displayDay("2026-11-10")` gives `Nov 10, 2026` (`dateStyle` in UTC),
      and `formatTime("2026-11-10T15:00:00.000Z")` gives a text holding
      `Nov`, `2026` and a time such as `10:00 AM` (`dateStyle` with
      `timeStyle`, in the phone's zone). Both pass under Node; the phone runs
      them at 7.2.
- [x] 1.3 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: list logic and dates in shared/.

### Server

From 2.2 on, each step: write the test, watch it fail, then make it pass.

- [x] 2.1 Type the shapes. In `shared/api.ts`, `Conflict` beside `Note`:
      `{ id, field, noteId?, kept, other, at }`, where `field` is one of the
      eleven writable fields except `status`, or `"note"` with `noteId`, and
      `kept` and `other` are strings or null; `ApplicationDetail` gains
      `conflicts: Conflict[]`. Type `shared/sync.ts` from the design's "Sync
      endpoint": `SyncRequest` (with `ops: never[]` until Stage M3),
      `SyncResponse`, `OpResult`, and `SyncApplication`, which is
      `ApplicationDetail`. The client's test data typed as a detail
      (`client/src/test/responses.ts`, `DetailPage.test.tsx`,
      `TrashDetailPage.test.tsx`) gains `conflicts: []`. Run
      `pnpm typecheck`.
- [x] 2.2 `server/test/applications.test.ts`, then `model.ts`. `DETAIL_KEYS`
      in `helpers.ts` gains `conflicts`, so the detail, trashed detail and
      export tests now expect it. An application written straight into the
      collection without `conflicts`, as every document stored before this
      stage is, gives `conflicts: []` in its detail and in the export. A
      conflict written straight into the collection
      (`{ _id, field: "location", kept: "Remote", other: "Lisbon", at }`)
      comes back as `{ id, field, kept, other, at }`. List rows don't gain
      the field. In the model, a `conflicts` subschema (`field`, `noteId`,
      `kept`, `other`, `at`) with the default `[]`, and the `toJSON`
      transform gives each conflict `id` in place of `_id`.
- [x] Commit point: conflicts on applications.
- [x] 2.3 `server/test/sync.test.ts`, then `server/src/sync/routes.ts`,
      mounted at `/api/sync` after `requireAuth` (route M3 in the design,
      without operations). Alice and Bob sign in at `/auth/mobile/google`
      with different device ids. With Alice's token, `POST /api/sync` with
      `{ since: null, ops: [] }` gives 200 with `serverNow` (an ISO time
      between the request's start and end), `results: []`, every one of
      Alice's applications, active and trashed, each with the detail's keys
      and its notes (a trashed one's too, deleted notes left out), and `ids`
      holding each id. Without a token it gives 401; signed in by a cookie
      (with `Origin`), 403 "Only the mobile app can sync"; with a `since`
      that is neither null nor a date string, or an `ops` that isn't an empty
      array, 400 "Invalid sync request". The route reads through two new
      functions in `repo.ts`, the only module that calls the model:
      `changedSince(userId, since)` and `allIds(userId)`.
- [x] 2.4 `sync.test.ts`, then the route. With `since`, the answer holds only
      the applications updated two minutes before it or later: with
      `updatedAt` written straight into the collection, one updated 1 minute
      before `since` comes back, one updated 3 minutes before doesn't, and
      `ids` holds both. An application whose `updatedAt` is set 10 minutes
      back doesn't come back with a `since` of now, and does after each web
      write through the cookie routes: an edit, a status change, a note
      added, edited and deleted, Move to Trash, and Restore. Delete forever
      takes its id out of `ids`. Bob's applications never show in Alice's
      `applications` or `ids`, with `since` or without.
- [x] 2.5 Run `pnpm check`.
- [x] Commit point: pull sync endpoint.

### Native parts

The development build (3.3) carries this stage's native modules, so they come
first, and its queue runs while sections 4 to 6 are written. Until it's
installed, "Jobs (dev)" can't run the current JavaScript (see the top of
Stage M1), so the phone waits for 7.1.

- [x] 3.1 In `mobile/`, run
      `pnpm expo install expo-sqlite expo-network @tanstack/react-query`.
      TanStack Query isn't an Expo package, so `expo install` takes its
      newest release: check that it's 5.x, like the web's. If the install
      asks for a plugin, add it to `app.config.ts` by hand, test first in
      `app.config.test.ts`, as in Stage M1's 3.1. Then run
      `pnpm expo install --check` and `pnpm dlx expo-doctor`, and note the
      three versions for 10.4.
- [x] 3.2 From the root, run `pnpm check`, `pnpm mobile:typecheck` and
      `pnpm mobile:test`.
- [x] Commit point: native modules for the local database.
- [x] 3.3 Push `dev` and check that CI passes. In `mobile/`, run
      `eas build --profile development --platform android` (December's
      sixth build), and note its id for 10.4. If it fails, its Gradle log
      names the cause.

### Local database and store

Each step: write the test, watch it fail, then make it pass. The tests run the
SQL on Node's `node:sqlite`, through the adapter in `mobile/test/`.

- [x] 4.1 `mobile/test/nodeSqlite.test.ts`, then `mobile/src/db/adapter.ts`
      and `mobile/test/nodeSqlite.ts`. The interface `Db`, all async:
      `exec(sql)` for statements without parameters, `run(sql, params)`,
      `all<T>(sql, params)` giving the rows, and `transaction(fn)`, which
      hands `fn` the `Db` to use inside it and gives back its result. The
      Node adapter opens an in-memory database with `DatabaseSync`. Cases:
      rows written with `run` come back from `all`, with parameters bound by
      position; a `transaction` whose `fn` resolves commits; one whose `fn`
      throws rolls back everything it wrote, and the error reaches the
      caller.
- [x] 4.2 `mobile/src/db/schema.test.ts`, then `schema.ts`. `migrate(db)` reads
      `PRAGMA user_version` and runs each later step in order, each with its
      version bump in one transaction. Version 1 creates `server_copies` and
      `meta` as in the design's "Local database"; `outbox` and
      `sync_problems` come with Stage M3 as version 2. Cases: a new database
      ends at version 1 with both tables; a second `migrate` changes nothing
      (a row written in between is still there); a database at version 1,
      given a list of two steps, runs only the second and keeps its rows;
      given a list of steps whose second one throws, the database stays at
      version 1 without the second step's table, and the error reaches the
      caller.
- [x] 4.3 Type `mobile/src/db/expoSqlite.ts`: `openDatabase()` opens `jobs.db`
      with `expo-sqlite`'s `openDatabaseAsync`, runs `migrate`, and gives
      the `Db` over it, with `transaction` on `withExclusiveTransactionAsync`.
      It turns on the write-ahead log before `migrate`, and sets
      `busy_timeout` on the main connection and on each transaction's.
      It calls native code, so it has no Jest test, like the Kotlin module;
      7.2 runs it on the phone. Check it against `expo-sqlite`'s SDK 58 docs,
      and note what they say happens to other writes while an exclusive
      transaction runs, for Stage M3, whose local changes can write during a
      sync.
- [x] 4.4 `mobile/src/store/meta.test.ts`, then `meta.ts`: `getMeta(db, key)`
      and `setMeta(db, key, value)` for `since`, `lastSyncAt` and `email`; a
      key never set gives null.
- [x] 4.5 `mobile/src/store/serverCopies.test.ts`, then `serverCopies.ts`.
      `saveCopies(db, applications)` writes each `SyncApplication` as JSON,
      replacing a copy with the same id; `dropMissing(db, ids)` deletes the
      copies whose id isn't in `ids` (Stage M3 adds "and has no queued
      operation"); `listCopies(db)` and `getCopy(db, id)` give them back
      parsed, and `getCopy` gives null for an unknown id. The test data
      comes from `buildApplication(overrides)` in
      `mobile/test/applications.ts`, typed `SyncApplication`.
- [x] 4.6 `mobile/src/store/account.test.ts`, then `account.ts`.
      `claimLocalData(db, email)`: when `meta`'s email is another one, or
      none, it erases the server copies and `meta`, then stores `email`; with
      the same email it changes nothing. `eraseLocalData(db)` empties both
      tables and keeps the schema.
- [x] 4.7 `mobile/src/db/DatabaseProvider.test.tsx`, then
      `DatabaseProvider.tsx`, with `openDatabase` mocked to the Node adapter.
      It renders nothing until the database is open, so the splash screen
      stays up, then its children, and `useDatabase()` gives them the `Db`.
      A failed open hides the splash screen and shows "Couldn't open the
      local database." with the error's message, so the app never stays on
      the splash screen.
- [x] 4.8 `mobile/src/store/queries.test.tsx`, then `queries.ts`.
      `readList(db)` gives the active copies (`deletedAt` null) in the web
      list's default order (`sortApplications` from `shared/listView.js`:
      no applied date first, then the newest applied); `readDetail(db, id)`
      gives the active copy, or null when it's missing or in Trash.
      `makeQueryClient()` sets `networkMode: "always"`,
      `staleTime: Infinity` and `retry: false` as defaults, and
      `useApplicationList()` and `useApplication(id)` read through
      `useQuery` with the keys `["applications"]` and
      `["applications", id]`, so invalidating `["applications"]` refreshes
      both.
- [x] 4.9 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: local database and store.

### Sync

Each step: write the test, watch it fail, then make it pass. The tests mock
`expo-network`, SecureStore and the API as each step needs.

- [x] 5.1 `mobile/src/auth/session.test.ts`, then `session.ts`; then
      `AuthProvider.test.tsx`, then `AuthProvider.tsx`. `checkSession()` no
      longer calls the server: a stored session means signed in with its
      email, none means signed out (its `GET /api/me` tests go). A new
      `expireSession()` erases the token and email, for a sync's 401. In
      `AuthProvider`, which now sits under the database provider: becoming
      signed in, at start or at sign-in, first claims the local data for the
      email (4.6) and clears TanStack Query's cache; `signOut` also erases
      the local data and clears the cache; and a new `expire()` signs out
      through `expireSession()` and keeps the local data (CUJ M7).
      `_layout.tsx` gets the database provider and TanStack Query's around
      `AuthProvider`, which needs both, and `layout.test.tsx` the Node
      adapter.
- [x] 5.2 `mobile/src/sync/engine.test.ts`, then `engine.ts`.
      `syncOnce(db, { email, send, onSlow })`, where `send(body)` posts to
      `/api/sync` (the tests pass a fake server), sends `{ since, ops: [] }`
      with `meta`'s `since` (null at first). Then, in one transaction, it
      saves the copies it got, drops the ones missing from `ids`, and stores
      `serverNow` as `since` and the phone's time as `lastSyncAt`. It gives
      `synced`; a `NetworkError` gives `offline`, a 401 `signedOut`, and any
      other error `failed`, each leaving the database as it was. `onSlow` is
      called once when the answer takes more than 5 seconds (fake timers),
      and not at all when it's faster. An answer that arrives once `meta`'s
      email is no longer `email` (signed out, or another account), or its
      `since` no longer the one sent (signed out, then in again), writes
      nothing and gives `failed`. The transaction starts with a write that
      changes nothing, then reads both. A write that fails halfway leaves
      the copies and `since` as they were.
- [x] 5.3 `mobile/src/sync/scheduler.test.ts`, then `scheduler.ts`, with fake
      timers. `createScheduler(run, lastSyncAt)`, where `run(onSlow)` does
      one sync and `lastSyncAt` is `meta`'s, runs one sync at a time: a
      `request()` during a sync gets that sync's promise. `start()` syncs at
      once. After `offline` or `failed`, it tries again after 30 s, 1 min,
      2 min, 4 min and 8 min, then every 15 min, and a `synced` or a new
      `start()` starts the steps over; while started, it syncs again
      5 minutes after each sync that worked. `stop()` clears its timers
      (signed out, or the app in the background), and a `signedOut` result
      stops it.
      Its state, for the sync bar: whether a sync runs and is slow, the last
      result and `lastSyncAt`, with `subscribe()` for
      `useSyncExternalStore`.
- [x] 5.4 `mobile/src/sync/SyncProvider.test.tsx`, then `SyncProvider.tsx`.
      Signed in, it starts the scheduler with `syncOnce` and the stored token
      and syncs at once; it syncs when the app comes back to the foreground
      (`AppState`) and when `expo-network` reports the internet reachable
      again, and stops while the app is in the background; after a sync that
      worked it invalidates `["applications"]`, and the state says `synced`
      once the screens have read it again; a `signedOut` result calls
      `expire()`; signed out, it stops, and a `signedOut` result that comes
      after that doesn't call `expire()`, which would erase the session of a
      new sign-in. `useSync()` gives the scheduler's state and `syncNow()`,
      which pull to refresh waits for.
- [x] 5.5 `mobile/src/sync/SyncBar.test.tsx`, then `SyncBar.tsx`: one line,
      tested with a fake clock. "Syncing…" during the first sync, and
      "Waking server…" while any sync is slow. After a sync, "All changes
      synced · just now", then "· 1 min ago", "· 5 min ago", "· 2 h ago", and
      the day (`localDay`) from a day on; after `offline`, "Offline · synced
      5 min ago", and after `failed`, "Sync failed · synced 5 min ago", each
      ending "· not synced yet" before any sync has worked. A later sync that
      isn't slow leaves the text as it was. The text moves on at each full
      minute since the last sync.
- [x] 5.6 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: pull sync in the app.

### Screens

Each step: write the test, watch it fail, then make it pass. The screen tests
live in `mobile/src/__tests__/` and render with the Node database holding
test copies, a fresh query client, and `useAuth` and `useSync` mocked.

- [x] 6.1 `mobile/src/components/StatusBadge.test.tsx`, then
      `mobile/src/theme.ts` and `StatusBadge.tsx`: each status shows its
      label from `STATUS_LABELS` in its own colors. `theme.ts` holds the
      screens' spacing and text colors, and the seven badges' colors as the
      hex values of the web's Tailwind colors in `client/src/lib/badges.ts`
      (Saved slate, Applied blue, Interviewing amber, Offer green, Rejected
      red, Withdrawn zinc, No response purple).
- [x] 6.2 `mobile/src/__tests__/index.test.tsx`, then `src/app/index.tsx`, the
      list. The sync bar on top, then one row per active application in the
      default order, with company, role and badge; a tap opens
      `/applications/<id>`. Pulling down calls `syncNow()` and shows the
      spinner until it ends. Until the first sync ends, "Loading
      applications…"; after it, with no rows, "No applications yet.". Stage
      M1's block ("Signed in as", "Sign out", "Runtime check") is the list's
      footer, and the screen marks itself interactive once the list is read.
- [x] 6.3 `mobile/src/__tests__/detail.test.tsx`, then
      `src/app/applications/[id]/index.tsx`, the read-only detail. The sync
      bar; company and role; the fields in the web's order, each "Not set"
      when empty: Status with its badge, Applied date (`displayDay`), Job URL
      (a tap opens it in the browser), Location, Salary range, Work mode,
      Next step, Job description and Cover letter. Then "Timeline", oldest
      first, each entry with its badge and `formatTime`; and "Notes", newest
      first, each with `formatTime` and "edited" once edited, or "No notes
      yet.". Pull to refresh as on the list. An id with no active copy:
      "Application not found.". Last, run `pnpm mobile:start` until Metro is
      ready and stop it, so Expo Router writes the new route into
      `.expo/types` (no phone needed).
- [x] 6.4 `mobile/src/__tests__/layout.test.tsx`, then `src/app/_layout.tsx`.
      Since 5.1, the test runs on the Node adapter in place of
      `src/db/expoSqlite`. `SyncProvider` goes inside `AuthProvider`, so the
      providers are, outside in: `ObserveRoot`, the database provider,
      TanStack Query's (`makeQueryClient()`), `AuthProvider`, then
      `SyncProvider`. The route `applications/[id]/index`, titled
      "Application", joins `index` behind the signed-in guard. Signed out, the
      detail route leads to the sign-in screen; the existing cases still pass.
- [x] 6.5 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: list and detail screens.
- [x] 6.6 Push `dev` and check that CI passes.

### On the phone

- [x] 7.1 When 3.3's build has finished, install it from its page over the
      old "Jobs (dev)" (same package and signing key, so it updates in
      place).
- [x] 7.2 With the phone on the Wi-Fi of the router the computer is plugged
      into, run `pnpm dev:server` and `pnpm mobile:start`. Open "Jobs (dev)"
      and sign in with the author's account (`jobs_dev`). The bar shows
      "Syncing…", then "All changes synced · just now", and the list holds
      the same applications as the web app on `localhost`, in the same
      order. Open one with notes and status changes: its fields, timeline
      and notes match the web's detail page, dates and times included. From
      the list's footer, open "Runtime check": every check says "Pass", the
      two date checks included.
- [x] 7.3 Stop `pnpm dev:server` (airplane mode would also cut the phone off
      from Metro). Close "Jobs (dev)" (swipe it out of the recent apps) and
      open it again: the list and that detail page show at once, and the bar
      says "Offline · synced N min ago". Start `pnpm dev:server` again and
      pull down on the list: "All changes synced · just now".
- [x] 7.4 In the web app on `localhost`, change an application's location,
      then pull down on the phone's list: its detail page shows the new
      location. Add an application on the web, pull down (it shows), then
      move it to Trash and delete it forever on the web, and pull down again:
      its row is gone. Last, tap "Sign out" (the sign-in screen), and sign in
      again ("Loading applications…", then the list).

### Docs and checklist

- [x] 8.1 In `docs/mobile-acceptance-checklist.md`, add M2.1 to M2.4 from the
      design's Stage M2 lines, each starting where the line before leaves the
      app, so they run in order. M2.1 starts with "Jobs" signed in with the
      second account, which holds at least two applications, one with a note
      and a status change, but closed, and with no request to the server for
      20 minutes (Render's free service sleeps after 15); it opens "Jobs"
      (the list at once, then "Waking server…" under the header, then "All
      changes synced · just now"). M2.2 turns on airplane mode, closes and
      opens "Jobs" again, and opens the application with the note (the list,
      then the detail page with every field, the timeline and the note; the
      bar says "Offline · synced …"), then turns airplane mode off ("All
      changes synced · just now" within seconds). M2.3 changes that
      application's location on desktop, then pulls down on the phone's list
      and opens it (the new location). M2.4 moves another of its
      applications to Trash on desktop and deletes it forever, then pulls
      down on the phone's list (its row is gone).
- [x] 8.2 Type the README's mobile additions: the app keeps a copy of the
      signed-in user's applications in SQLite (`jobs.db`), which
      `POST /api/sync` fills and refreshes at start, back in the foreground,
      when the network returns, on pull to refresh and every 5 minutes;
      sign-out erases it; and clearing the app's storage in Android's
      settings resets it, after which the next sign-in fills it again.
- [x] 8.3 Run `pnpm check`.
- [x] Commit point: README and mobile checklist.
- [x] 8.4 Push `dev` and check that CI passes.

### Deploy

The server part ships first: it is deployed, and the web lines it touches
pass, before the preview APK that uses it is installed ("Data safety, rollout
and rollback" in the design).

- [x] 9.1 On `https://jobs.<domain>`, with the author's account, take an
      export: from this stage on, new documents are stored with
      `conflicts: []`.
- [x] 9.2 Merge `dev` into `main` and push (this also brings Stage M1's
      results). Check that CI passes on `main` and that `/healthz` shows
      `main`'s SHA with `"db":"up"`. No new environment variables.
- [x] 9.3 In Render's environment variables, add the second account to
      `ALLOWED_EMAILS` and choose "Save and deploy". Wait until `/healthz`
      answers `"db":"up"` with the same commit.
- [x] 9.4 On desktop, signed in to the web app with the second account, run
      the web lines the move to `shared/` touches, adding the applications
      each one names: S3.1 (the list's order), S4a.3 (the applied date rule),
      S5.3 (the Delete forever question, on a new "Test" application), and
      S6.1 to S6.4 (search, filter, sort and suggestions). Then add a note to
      the application S4a.3 changed, so one application has a note and a
      status change for M2.1 and M2.2. Leave the applications in place for
      the phone's run.
- [x] 9.5 On `main`, in `mobile/`, run
      `eas build --profile preview --platform android` (December's seventh
      build, or January's first). Install "Jobs" over Stage M1's (same
      package and signing key).

### Checklist run

- [x] 10.1 With `pnpm mobile:start` stopped, open "Jobs" and sign in with the
      second account: the list shows its applications. Swipe "Jobs" out of
      the recent apps, close the web app's tab, and wait 20 minutes with
      nothing polling `/healthz`. Then run M2.1 to M2.4 in order.
- [x] 10.2 On desktop, move every remaining application of the second account
      to Trash and delete it forever, so the account holds nothing; on the
      phone, pull down on the list: "No applications yet.". Then, in
      Render's environment variables, remove the second account from
      `ALLOWED_EMAILS` and choose "Save and deploy". When `/healthz` answers
      `"db":"up"`, open "Jobs": its sync gets a 401, and the sign-in screen
      shows (CUJ M8). In Atlas, `jobs_prod`'s `mobiledevices` holds no
      document with the second account's email.
- [x] 10.3 Add the run to the mobile checklist's run log: a row for the
      preview APK (M2.1 to M2.4, with its build id). Add 9.4's lines to the
      web checklist's run log: a desktop row with the browser's version and
      the commit.
- [x] 10.4 Add a decision log entry: the changes listed at the top of this
      stage, the deploy (9.2), the build ids (3.3's and 9.5's), 3.1's
      versions, the vendor facts checked (`node:sqlite` under Jest at 4.1,
      `expo-sqlite`'s exclusive transactions at 4.3, Hermes's date formats
      at 7.2) and the run (9.4, 10.1, 10.2). Tick the steps.
- [x] Commit point: Mobile Stage M2 results (stays on `dev` until Stage M3's
      merge).

## Mobile Stage M3: operation queue

Goal: the Android app adds and edits applications, changes their status and
moves them to Trash, online or not; each change shows at once, waits in a
queue in the phone's database, and reaches the server through
`POST /api/sync`, which merges it field by field; a field changed on both
sides shows a notice with the other value, and a change the server refuses
goes to "Sync problems" with the text that was typed; signing out, or signing
in with another account, asks first when changes are waiting; the server part
runs on `https://jobs.<domain>` with CI passing, and the web lines it touches
pass on desktop; then, on production with the second account, M3.1 to M3.6
pass in the preview APK on the author's phone, installed over Stage M2's.
Target: 2027-01-17.

Decided during the stage (recorded in the decision log at 10.4):
the date picker is `@react-native-community/datetimepicker` 9.2.1, the version
Expo pins for SDK 58: it opens Android's own dialog, which has a "Clear"
button, and it is native, so the development build comes first (1.2, 1.4);
`@expo/ui`'s picker is native too and brings a whole component library, and a
typed date with no package isn't the picker the design asks for; status and
work mode are rows of choices made from React Native's own parts, so they need
no package (6.1); the app draws under the system bars, where Android may no
longer shrink the window for the keyboard, so a check in Stage M2's
development build comes before the new one, and
`react-native-keyboard-controller` joins it only if React Native's
`KeyboardAvoidingView` leaves a field hidden (1.1); Android's backup is turned
off (`android.allowBackup`), since a database restored from it would bring
back a queue already sent, under a new device id that the server has no
sequence number for (1.2); the checks of `normalizeInput` move to
`shared/input.ts`, and the phone adds the length, URL and option checks the
Mongoose schema makes, so it refuses a bad field with the same messages before
queueing it, while the web routes answer exactly as before (2.2, 2.3);
`FIELD_LABELS` joins `shared/fields.ts` for the phone's form, notices and Sync
problems (2.2); an operation the server doesn't know is `rejected`, not a 400,
since a 400 would block the queue behind it for good, and only a broken list
of operations gets the 400 (3.1, 3.5); the device document also keeps the
results of refused operations until the phone's next request shows it has them:
in the design, an answer lost on the way would come back as `duplicate`, and
the refused text would vanish without reaching Sync problems (3.5); syncs of
one phone run one at a time on the server, since a request the phone gave up
on can still arrive with its retry when Render wakes, and the two would record
conflicts with each other (3.5); a status change is stamped just after the
newest entry the phone shows when its clock is behind that entry, so the
change the user just made always shows (4.5); `sync_problems` gains an
`application` column (company and role), since the phone has dropped the copy
by the time the screen shows it (4.1); the results are handled before
`dropMissing` runs, not after as the design lists it, so an application
deleted forever elsewhere goes in the same sync as its refused edit (5.1);
the sync bar counts operations, so a new application set to Applied is "3
changes waiting" (the application, its status and its applied date), not the 2
of CUJ M2 and the design's M3.1 (5.4, 8.1); "Sync problems (1)" sits at the
bar's right end beside the count, so neither hides the other (5.4); signing
out, or in with another account, asks when changes wait or Sync problems holds
any, and not for the copies alone, which the server has too (5.5); the first
sync after a change comes 2 seconds later, and only while the app is in the
foreground, so a change made just before leaving the app goes out when it
opens again (5.2); Move to Trash asks nothing, as on the web, and until Stage
M5 a restore is done there (6.4); suggestions for company, role and location
wait for Stage M6, as in the design (6.2); the checklist gains M3.6 for CUJ
M7, with the phone's access ended by deleting its device document in Atlas,
which needs no deploy (8.1); the deploy runs the web lines that go through
the moved checks (S3.1, S3.2, S4a.2, S4a.3, S4a.4, S4a.7) on desktop with the
second account, and their applications serve the phone's run (9.4).

### Start

- [x] 0.1 Write these steps.
- [x] Commit point: Mobile Stage M3 steps (brings Stage M2's last tick).

### Native parts

The development build (1.4) carries this stage's native module, so it comes
first, and its queue runs while sections 2 to 6 are written. Until it's
installed (7.1), "Jobs (dev)" can't open the screens that use the date picker.

- [x] 1.1 Keyboard check, in Stage M2's development build; nothing of it is
      committed. With `pnpm mobile:start` running, turn `runtime-check.tsx`
      into eleven `TextInput`s in a `ScrollView`, the last two multiline, and
      open it on the phone. Tap the last one and type ten lines: is the line
      being typed above the keyboard, and can the page scroll to its end?
      Check it without a wrapper, then inside a `KeyboardAvoidingView` with
      `behavior="padding"`. If neither works,
      `react-native-keyboard-controller` (1.22.7, Expo's version for SDK 58)
      joins 1.2's install. Then run
      `git restore mobile/src/app/runtime-check.tsx`, and note the result
      for 6.2 and 10.4 → without a wrapper the keyboard hides the last field
      and the page can't scroll past it; a `KeyboardAvoidingView` with
      `behavior="padding"` and `keyboardVerticalOffset` set to
      `useHeaderHeight()` (from `expo-router/react-navigation`) around the
      `ScrollView` keeps the typed line above the keyboard and scrolls to the
      end, with no gap or hidden strip. No
      `react-native-keyboard-controller`.
- [x] 1.2 `mobile/app.config.test.ts`, then `app.config.ts`:
      `android.allowBackup` is false in both variants. The `expo-secure-store`
      plugin's option stays: its rules also cover a transfer from phone to
      phone, which Android 12 and later allow even with backup off. Then, in
      `mobile/`, run
      `pnpm expo install @react-native-community/datetimepicker`. Its config
      plugin only changes the dialog's colors, so it stays out of
      `app.config.ts`. Run `pnpm expo install --check` and
      `pnpm dlx expo-doctor`, and note the versions for 10.4 →
      datetimepicker 9.2.1; `--check` and expo-doctor 1.21.9 flagged four
      patch versions, taken with `pnpm expo install --fix`: `expo` 58.1.4,
      `expo-router` 58.1.1, `react-native-worklets` 0.13.3 and `jest-expo`
      58.0.17; then "Dependencies are up to date" and 20/20 checks passed.
- [x] 1.3 From the root, run `pnpm check`, `pnpm mobile:typecheck` and
      `pnpm mobile:test`.
- [x] Commit point: date picker and no Android backup.
- [x] 1.4 Push `dev` and check that CI passes. In `mobile/`, run
      `eas build --profile development --platform android` (December's
      eighth build), and note its id for 10.4. If it fails, its Gradle log
      names the cause → CI passed on `e29925a`; build
      `b00dc1e1-0e8d-4eff-a2d8-c856a6013d6a`, from `e29925a`, finished
      2026-12-19.

### Operations and field checks in shared/

Each step: write the test, watch it fail, then make it pass.

- [x] 2.1 `shared/sync.test.ts`, then `shared/sync.ts`. `Op` has `v: 1`,
      `seq`, `appId`, `occurredAt` and one of five types: `create`
      (`fields`, an `ApplicationInput`), `set` (`field`, any writable field
      but `status`, with `from` and `to`, each text or null), `status`
      (`to`), `trash`, and `dismissConflict` (`conflictId`). `SyncRequest.ops`
      becomes `Op[]`. `applyOp(app, op)` gives the application the phone
      shows after the operation, and never changes the one it's given:
      `create` on null makes one with that id, a one-entry history, empty
      notes and conflicts, and `createdAt` from `occurredAt`; on an existing
      one it changes nothing; `set` writes the field; `status` puts an entry
      in time order, after any with the same time, unless the entry just
      before or after it has that status, and the current status is the
      newest entry's; `trash` sets `deletedAt` unless it's set;
      `dismissConflict` drops that conflict. Any type but `create` on null
      gives null. Every operation applied twice gives the same as once →
      the test's `buildApplication` moved from `mobile/test/applications.ts`
      to `shared/testData.ts`, so `shared/` imports nothing from `mobile/`.
- [x] 2.2 `shared/dates.test.ts` and `shared/input.test.ts`, then `dates.ts`,
      `input.ts` and `fields.ts`. `parseDay` and `formatDay` move from
      `server/src/lib/dates.ts` to `shared/dates.ts` with their tests
      (`server/test/dates.test.ts`), and the server's files import them from
      there. `normalizeFields(values, { partial, now })` takes over
      `normalizeInput`'s loop and gives `{ values, errors }`, with the
      applied date as text. `checkFields`, for the phone, also checks what
      the schema does: each text's length from `LIMITS`, the URL's start, and
      the status and work mode options. `normalizeInput` wraps
      `normalizeFields`: it throws the 400 and turns the applied date into a
      `Date`. `server/test/input.test.ts` passes unchanged. `FIELD_LABELS`
      names the eleven fields as the web's form does → `server/src/lib/`
      held only `dates.ts`, so it's gone; `checkFields` checks a length
      before the URL, which 2.3 compares with the schema.
- [x] 2.3 `server/test/applications.test.ts`: a table of one bad value per
      rule (an empty company, 151 characters, a URL without `http`, an
      unknown status and work mode, a bad and a future date, a text over its
      limit in each field that has one) gives the same `fields` from
      `POST /api/applications` as from `checkFields`, so the phone's copy of
      the schema's rules can't drift → 14 rows, plus a long URL without
      `http`: Mongoose gives the length message, as `checkFields` does; with
      the URL check moved first, that row fails.
- [x] 2.4 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: operation types and shared field checks.

### Server

Each step: write the test, watch it fail, then make it pass.

- [x] 3.1 `server/test/apply.test.ts`, then `server/src/sync/apply.ts` and
      `repo.ts`, still the only module that calls the model.
      `runOp(userId, op, now)` gives an `OpResult` without its `seq`. First
      `create`: the fields go through `normalizeInput` and the schema;
      `_id` is `appId`, and `createdAt` and the first history entry have the
      operation's time, or `now` if that is earlier. A bad field gives
      `rejected` with "Check the fields" and `fields`, as a 400 does; an id
      this user already holds `duplicate`, and another user's `rejected`. An
      unknown type, another `v`, a missing payload, an `occurredAt` that is
      no time, or an `appId` for `create` that isn't 24 lowercase hex digits
      gives `rejected` with "Unsupported change" → another user's id gets
      "Unsupported change" too; `repo.create` takes the phone's id and time,
      and `repo.holds` tells the two duplicates apart; the schema's field
      messages come from `validationFields`, now exported by
      `http/errors.ts` for both.
- [x] 3.2 `apply.test.ts`, then `set`. The stored value is compared as the
      API sends it (the applied date as text). Equal to `to`: `duplicate`,
      with `updatedAt` unchanged. Equal to `from`: `applied`. Anything else:
      `to` is stored, `{ field, kept: to, other: stored, at: now }` goes in
      `conflicts`, and the outcome is `conflict`. `to` is checked like a
      PATCH (`rejected` with `fields`). The update is filtered on the value
      that was read, and reads again if it changed in between: two phones
      setting one field at once from the same `from` end with one value
      stored and the other in `conflicts`. It works on a trashed application
      too; a missing or malformed id gives `notFound` → `status`, a field the
      phone can't write, or a `from` or `to` that isn't text or null gives
      "Unsupported change"; with the filter on the value read taken out, the
      two-phone test fails; `repo.getHeld` and `repo.setField` are new.
- [x] 3.3 `apply.test.ts`, then `status`. The time is kept between the
      application's `createdAt` and `now`. The entry goes in time order, and
      the application's status is the newest entry's, so a change older than
      the web's last one shows in the timeline only. An entry just before or
      after with the same status: `duplicate`. An unknown status:
      `rejected`. The update is filtered on the history's length, which only
      grows, and reads again if it changed → the place comes from
      `statusSlot`, now exported by `shared/sync.ts` and used by `applyOp`
      too; an unknown status gets "Check the fields" with `status` "Not a
      valid option", from `checkFields`; with the length filter taken out,
      the test of two changes at once fails; `repo.insertStatus` is new.
- [x] 3.4 `apply.test.ts`, then `trash` (`deletedAt` from the operation's
      time, kept in the same bounds; already trashed: `duplicate`) and
      `dismissConflict` (the entry goes; a missing one: `duplicate`). Then
      the two tests that cover every type: with no other change, the detail
      stored equals `applyOp` on the detail before it, `updatedAt` aside; and
      each type run by Bob on Alice's application gives what a missing id
      gives (`create`: `rejected`), with Alice's document unchanged →
      `repo.trash` takes the phone's time, and the new
      `repo.dismissConflict` is filtered on the conflict being there, since
      `updatedAt` would make any update count as a change; a malformed
      conflict id is `duplicate`, and one with no `conflictId` "Unsupported
      change".
- [x] Commit point: operations on the server.
- [x] 3.5 `server/test/sync.test.ts` and `devices.test.ts`, then `routes.ts`
      and `devices.ts`. A request's operations run in order, then
      `serverNow`, the applications and `ids` are read, so the answer holds
      what they changed. Cases: one result per operation, in order; a request
      sent again gives `duplicate` for each and changes nothing; with
      `lastAppliedSeq` set back by hand (a crash before it was stored), each
      type run again changes nothing; a refused operation still moves
      `lastAppliedSeq` on, and sent again gives its first result, message
      included, from the device document's new `refused` list, which each
      request clears of entries below its first `seq` (all of them, when it
      carries none); the same two operations (A to B, B to C) sent in two
      requests at once end with C and no conflict; an unexpected error on the
      second of two operations gives a 500, and the retry skips the first; an
      `ops` that isn't a list, or an entry without a whole `seq` above the
      one before it, gives 400 "Invalid sync request"; Stage M2's
      `{ since, ops: [] }` still works. Signing in again with the same
      account keeps `lastAppliedSeq` and `refused`, and with another starts
      both over → `refused` holds `rejected` and `notFound` results, the two
      the phone moves to Sync problems; the first `seq` must be 1 or more,
      so a `seq` of 0 gets the 400 too, and a refused request runs none of
      its operations; `lastAppliedSeq` and a refused result go in one update
      after each operation; one phone's syncs wait on each other in the
      server's memory, which holds while Render runs one instance (a
      `ponytail:` comment names the upgrade: a lock in the device
      document); the two-requests test holds back the first
      `Application.updateOne` for 200 ms, and without the wait it fails with
      a conflict; the sign-in cases join the two `lastAppliedSeq` tests in
      `mobileAuth.test.ts`, and `devices.test.ts` checks the empty default,
      including for a document stored before `refused` existed; a device
      deleted during the request (signed out) gives 401.
- [x] 3.6 Run `pnpm check`.
- [x] Commit point: operations in the sync endpoint.

### Queue and visible state

Each step: write the test, watch it fail, then make it pass, on
`node:sqlite` as in Stage M2.

- [x] 4.1 `mobile/src/db/schema.test.ts`, then `schema.ts`. Version 2 creates
      `outbox` and `sync_problems` as in the design's "Local database", and
      `sync_problems` also has `application TEXT NOT NULL`. A new database
      ends at version 2 with the four tables; one at version 1 with Stage
      M2's rows keeps its copies and `meta` → `STEPS` is exported, so the
      test builds Stage M2's database with its first step only; `outbox.op`
      holds the operation without its `seq`, which is the row's key; the
      test also checks each column and both `AUTOINCREMENT`s.
- [x] 4.2 `mobile/src/store/outbox.test.ts`, then `outbox.ts`.
      `queueOps(db, ops)` inserts the operations in one transaction, all or
      none, with nothing read inside it, so it waits for a sync's write
      instead of failing with "database is locked". `listOps(db)` gives them
      in order with their `seq`; `deleteOps(db, seqs)` and `countOps(db)`.
      A `seq` is never used twice, even once the queue is emptied: the server
      would skip the new operation as a duplicate. `newId()` gives 24
      lowercase hex digits, the time then random bytes from `expo-crypto` →
      `queueOps` takes `NewOp`s, operations without their `seq`, and an
      empty list starts no transaction; `newId()` is 4 bytes of seconds then
      8 random bytes (`getRandomBytes`), as a MongoDB id is laid out; "nothing
      read" is tested with a spy on `all`.
- [x] 4.3 `mobile/src/store/problems.test.ts`, then `problems.ts`:
      `addProblem`, `listProblems` (newest first), `dismissProblem(db, id)`
      and `countProblems` → `addProblem` takes the operation, its outcome,
      the reason as one text, the application as the web writes it ("Acme –
      Engineer") and the time, and the row's `app_id` is the operation's;
      newest first is by `id`, not by `at`, so a clock set back can't
      reorder them.
- [x] 4.4 `mobile/src/store/visible.test.ts` and `queries.test.tsx`, then
      `visible.ts` and `queries.ts`. `listVisible(db)` and
      `getVisible(db, id)` replay each application's operations on its copy
      with `applyOp`, reading copies and queue in one statement, so a sync
      that commits meanwhile can't show a copy without its change. Cases: a
      waiting edit to one field over a newer copy of the others; an
      application that exists only in the queue; one waiting for Trash, gone
      from the list and the detail. `readList` and `readDetail` read through
      them. `useQueueCounts()` gives the changes waiting and the open
      problems, and `refreshLocalData(queryClient)` refreshes it with the
      list and the details → the one statement is a `UNION ALL` of the copies
      and the queue, ordered by `seq` with the copies at 0, and an operation
      `applyOp` gives null for (no copy, not `create`) is skipped; the counts
      have their own key, `queue`, beside `applications`; `SyncProvider`
      already calls `refreshLocalData` after a stored sync, so the counts
      follow it before 5.3.
- [x] 4.5 `mobile/src/store/edits.test.ts`, then `edits.ts`, which turns what
      a screen holds into operations, or into the messages of `checkFields`.
      A new application gives one `create`. An edit gives one operation per
      field whose checked value differs from the one the form opened with, so
      a space added at the end queues nothing. `from` is the value the form
      opened with, so a web change that arrived since is recorded as a
      conflict instead of overwritten unseen. One bad field queues nothing. A
      `status` is stamped with the phone's time, or a millisecond after the
      newest entry shown, if that is later. "Use <value>" gives a `set` and a
      `dismissConflict` → `newApplication(values, now)` and
      `editApplication(opened, values, now)` give `{ ok: true, ops }` or
      `{ ok: false, errors }`, the operations in the fields' order; the form
      holds `FormValues`, each field as text with "" for empty, and
      `toFormValues(app)` starts the Edit form and 6.4's quick status, which
      can go through `editApplication` too; "Use <value>" is
      `takeOtherValue(app, conflict, now)`, since a name starting with `use`
      reads as a React hook, and takes a `FieldConflict`, one that isn't on a
      note (Stage M4); its `from` is the value shown when it's tapped.
- [x] 4.6 `account.test.ts` and `serverCopies.test.ts`, then `account.ts` and
      `serverCopies.ts`. Erasing also empties `outbox` and `sync_problems`,
      and the next operation's `seq` still goes on from the last.
      `unsentChanges(db)` gives both counts and the email they belong to.
      `dropMissing` keeps a copy that has a queued operation →
      `unsentChanges` gives `{ waiting, problems, email }` from one
      statement, so an erase that commits in between can't pair one
      account's counts with another's email; the queue and problems are
      erased before
      `meta`, so the failing-halfway test covers them too; `useQueueCounts`
      takes its two counts from `unsentChanges`.
- [x] 4.7 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: local queue and visible state.

### Sync

Each step: write the test, watch it fail, then make it pass.

- [x] 5.1 `mobile/src/sync/engine.test.ts`, then `engine.ts`. `syncOnce`
      sends the queued operations in order, as many as fit in 90 KB of JSON
      counted in UTF-8 bytes, and always at least one. With the answer, in
      the transaction that stores it: refused operations (`rejected`,
      `notFound`) move to `sync_problems` with the application's company and
      role as the phone shows them, and the reason (the field messages, the
      error, or "It was deleted forever on another device."); every
      operation with a result leaves the queue; then the copies are saved and
      `dropMissing` runs, so CUJ M5's application goes at once. An operation
      queued while the request was out stays. A result for an operation no
      longer queued is ignored. An answer without a result for each
      operation sent stores nothing and gives `failed`. Offline, a 5xx and a
      401 leave the queue as it was → a field message carries its field's
      label ("Next step: At most 1,000 characters"), one per line; a refused
      change to an application the phone no longer has, from a form left open
      while a sync removed it, is named "Unknown application".
- [x] 5.2 `scheduler.test.ts`, then `scheduler.ts`: `requestSoon()` syncs 2
      seconds after its last call. `stop()` cancels it, and a sync that
      starts meanwhile takes its place → while stopped it does nothing, and
      it has a timer of its own, so a sync already running when it's called
      doesn't cancel it.
- [x] 5.3 `SyncProvider.test.tsx`, then `SyncProvider.tsx`. A sync goes on
      with the next batch while operations are queued, so one queued during a
      request goes out right after it, and the screens read again after each
      batch stored. `useSync()` also gives `syncSoon()`. `useQueueChange()`
      (`mobile/src/sync/useQueueChange.ts`, with its test) gives the screens
      one call: queue the operations, refresh the local queries, and ask for
      a sync → the batches stop at a sign-out, and a request goes out only
      with the token of the account the queue belongs to, so changes can't
      reach another account.
- [x] 5.4 `SyncBar.test.tsx`, then `SyncBar.tsx`. With changes waiting: "1
      change waiting" or "3 changes waiting", ending "· offline" or "· sync
      failed" after such a sync; "Waking server…" still comes first. With
      problems, "Sync problems (2)" at the right end opens
      `/sync-problems`. With neither, the bar reads as before → the link's
      `href` is cast to `Href` until 6.6 adds the route's file, which then
      removes the cast; nothing can show the link before that.
- [x] 5.5 `session.test.ts` and `AuthProvider.test.tsx`, then `session.ts`
      and `AuthProvider.tsx`. When another account signs in while the phone
      holds unsent changes or problems, `signIn` asks before it saves the
      session: on no, it sends the new token to `POST /auth/mobile/logout`,
      gives `cancelled`, and the queue stays; on yes, the data is erased as
      before. The same account, or a phone with nothing unsent, isn't asked.
      The question is an `Alert` from `mobile/src/auth/confirmErase.ts`,
      naming the counts: "2 changes are waiting and will be lost." →
      `session.signIn` takes the question as a function of the new account's
      email, and `AuthProvider`, which has the database, gives it; the title
      is "Erase unsent changes?", with "Cancel" and "Erase", and closing it
      is a no; refused changes read "1 sync problem will be lost.".
- [x] 5.6 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: push sync in the app.

### Screens

Each step: write the test, watch it fail, then make it pass, set up as in
Stage M2, with the date picker mocked. `tsc` refuses a link to a route that
isn't in `.expo/types` yet, so after adding a route file, run
`pnpm mobile:start` until Metro is ready and stop it.

- [x] 6.1 Tests, then the form's parts in `mobile/src/components/`.
      `Choices.tsx`: a label over a wrapping row of choices, one of them
      checked (role `radio`), for status and for work mode with "Not set".
      `DateField.tsx`: the day (`displayDay`) or "Not set"; a tap opens
      Android's dialog on that day or today, with "Clear" and no day after
      today; the dialog runs in UTC (`timeZoneName`), as the stored days do,
      so no time zone moves the day. `CharCounter.tsx`, as on the web →
      `FormField.tsx` puts the label over each control and the field's
      message under it, and `Button.tsx` and `ErrorText.tsx` serve every
      screen.
- [x] 6.2 `mobile/src/__tests__/new.test.tsx`, then
      `components/ApplicationForm.tsx` and `src/app/new.tsx`: the eleven
      fields in the web's order, the counters under the two long texts, and
      the keyboard handling 1.1 found. Choosing Applied with no date fills in
      today. Save queues one `create` and goes back to the list, which shows
      the row; a field message shows under its field, with the form's values
      kept and nothing queued; if the queue can't be written, "Couldn't save
      on this phone. Try again." and the form stays → "Check the fields" also
      shows beside Save, since a message above can be off the screen;
      `sync/useSave.ts` gives every button that queues a change its disabled
      state and that message.
- [x] 6.3 `edit.test.tsx`, then `src/app/applications/[id]/edit.tsx`: the
      form starts from what the phone shows, Save queues the changed fields
      and goes back to the detail page, and with none it queues nothing. A
      sync that changes or removes the application meanwhile leaves the open
      form as it is → Save on an application a sync removed still queues the
      fields, so the refused text reaches Sync problems.
- [x] Commit point: add and edit on the phone.
- [x] 6.4 `detail.test.tsx`, then `components/QuickStatus.tsx` and the detail
      screen: status, applied date and "Save status", which is disabled until
      something changes; a link to Edit; and "Move to Trash", which queues
      `trash` and goes back to the list. A new stored status or applied date
      resets the quick status, as on the web → the three sit between the
      fields and the timeline, under "Change status", so the notes stay last;
      the page keeps showing the application while it closes, since it reads
      that it's in Trash before that.
- [x] 6.5 `detail.test.tsx`, then `components/ConflictNotice.tsx`, one above
      the fields per conflict: "Location was also changed elsewhere to
      Lisbon." with "Use Lisbon" and "Dismiss"; for an empty value, "Location
      was also cleared elsewhere." with "Clear it"; for the next step and the
      two long texts, the other text below the notice, selectable, with "Use
      that text". Days and work modes show as on the page. A tap queues 4.5's
      operations, and the notice goes at once → `edits.ts` gains
      `dismissNotice` and `moveToTrash`; a conflict on a note's text isn't
      shown until Stage M4.
- [x] 6.6 `sync-problems.test.tsx`, then `src/app/sync-problems.tsx`: newest
      first, each with the application, what was tried ("Change next step",
      "Add application"), the reason, every text typed (selectable, so it can
      be copied) and "Dismiss"; with none, "No sync problems." → a field that
      was emptied reads "Clear location"; a new application shows each field
      that was filled in, with its label.
- [x] 6.7 `index.test.tsx` and `sign-in.test.tsx`, then both screens. "New"
      in the list's header opens the form. "Sign out" asks first when
      changes wait or problems are open. After a 401, the sign-in screen says
      "Signed out. 3 changes are waiting; sign in to send them.", and nothing
      more when none wait → "Sign out" counts the changes when it's tapped,
      and signs out without asking when the database can't be read.
- [x] 6.8 `layout.test.tsx`, then `_layout.tsx`: `new`,
      `applications/[id]/edit` and `sync-problems` behind the signed-in
      guard, with their titles.
- [x] 6.9 Run `pnpm check`, `pnpm mobile:typecheck` and `pnpm mobile:test`.
- [x] Commit point: status, Trash, conflicts and Sync problems on the phone.
- [x] 6.10 Push `dev` and check that CI passes.

### On the phone

From 7.4 on, the phone goes offline with airplane mode: "Jobs (dev)" keeps
running on the JavaScript it has loaded, as long as it isn't closed. 7.2 and
7.3 close it, so they stop `pnpm dev:server` instead.

- [x] 7.1 Install 1.4's build from its page over the old "Jobs (dev)", without
      uninstalling it: its database at version 1 must stay.
- [x] 7.2 Run `pnpm mobile:start`, with `pnpm dev:server` stopped. Open "Jobs
      (dev)", signed in since Stage M2: the list and a detail page show Stage
      M2's data under "Offline · synced …", so the upgrade to version 2 kept
      it.
- [x] 7.3 Still without the server, tap New. A 151-character company gives
      "At most 150 characters" and the bar stays as it was. Fix it, type ten
      lines in Cover letter (the keyboard hides none of them), pick an
      applied date, clear it, and save: the row shows, under "1 change
      waiting · offline". Open it, choose Applied (today fills in) and tap
      "Save status": "3 changes waiting · offline". Close the app and open
      it: nothing is lost. Start `pnpm dev:server` and pull down: "All
      changes synced", and the web app on `localhost` shows the same fields,
      date and timeline.
- [x] 7.4 Turn on airplane mode. On the web, change that application's
      location to Lisbon, and on the phone to Remote. Turn airplane mode off:
      both show Remote, and the phone the notice. Tap "Use Lisbon", and after
      the sync the web shows Lisbon. Make another conflict the same way, and
      tap "Dismiss": the notice goes and the phone's value stays.
- [x] 7.5 In airplane mode again, edit its next step on the phone, and on the
      web move it to Trash and delete it forever. Back online, its row is
      gone and "Sync problems (1)" holds the text. Dismiss it. Then move
      another application to Trash on the phone: the web's Trash shows it →
      with the application's own page open, that page says "Application not
      found." once it's deleted forever; the row's absence shows on the list.
- [x] 7.6 In airplane mode, change a status, then tap "Sign out": the question
      says 1 change is waiting (2 with a new applied date). Cancel. In Atlas,
      delete this phone's document from `jobs_dev`'s `mobiledevices`, and
      turn airplane mode off: the sign-in screen says the change is waiting.
      Sign in with the same account: it reaches the web.
- [x] 7.7 Pull down on the list and, while it syncs, save a status change; ten
      times, with no "Couldn't save on this phone." and every change on the
      web after. This is the one check of two connections writing at once on
      `expo-sqlite` → done from the detail page, whose pull runs the same
      sync. In the second run, all 15 changes the phone queued reached the
      server, the ten saves in the order asked, with no "Couldn't save on
      this phone.". It found a bug, fixed in `1b11743`: a status chosen while
      a save was still being written was dropped when the save landed, and
      the pale button made it look saved. The quick status now keeps a choice
      made during its own save, and no longer resets through a `key` on the
      page (6.4). After the fix, four saves in quick succession all reached
      the server.

### Docs and checklist

- [x] 8.1 In `docs/mobile-acceptance-checklist.md`, add M3.1 to M3.6, each
      starting where the line before leaves the app, with "Jobs" signed in
      with the second account, which holds at least three applications.
      M3.1, M3.2, M3.3 and M3.5 turn on airplane mode, make their change and
      turn it off. M3.1 adds an application, opens it and sets it to Applied
      (today fills in; "3 changes waiting · offline"; back online, the web
      shows it). M3.2 changes one application's location on desktop and on
      the phone (the phone's value on both, the notice, then "Use <value>"
      puts the desktop's on both). M3.3 moves one to Trash (gone from the
      list; in the web's Trash after the sync). M3.4 tries a 151-character
      company (the message; the bar still says "All changes synced"). M3.5
      edits the next step of one deleted forever on desktop (gone; "Sync
      problems (1)" shows the text; Dismiss). M3.6 queues an edit in airplane
      mode, deletes the phone's document from `jobs_prod`'s `mobiledevices`
      and goes online (the sign-in screen with "1 change is waiting"), signs
      in with the author's account (the question; Cancel stays signed out),
      then with the second account (the edit reaches the web) → M3.2 and M3.3
      use the application M3.1 adds; M3.5 goes back to the list before it
      looks, since the deleted application's own page only says "Application
      not found." (7.5).
- [x] 8.2 Type the README's mobile additions: changes made on the phone wait
      in `jobs.db` and go out with the next sync, 2 seconds after a change
      when online; what a conflict notice and "Sync problems" mean; signing
      out or clearing the app's storage loses changes not sent yet; and
      Android's backup is off.
- [x] 8.3 Run `pnpm check`.
- [x] Commit point: README and mobile checklist.
- [x] 8.4 Push `dev` and check that CI passes.

### Deploy

The server part ships first, as in Stage M2. Stage M2's APK keeps working with
it: it sends no operations.

- [x] 9.1 On `https://jobs.<domain>`, with the author's account, take an
      export, as the design asks before a stage that changes server writes.
- [x] 9.2 Merge `dev` into `main` and push (this also brings Stage M2's
      results). Check that CI passes on `main` and that `/healthz` shows
      `main`'s SHA with `"db":"up"`. No new environment variables.
- [x] 9.3 In Render's environment variables, add the second account to
      `ALLOWED_EMAILS` and choose "Save and deploy". Wait until `/healthz`
      answers `"db":"up"` with the same commit.
- [x] 9.4 On desktop, signed in to the web app with the second account, run
      the web lines that go through the moved checks: S3.1, S3.2, S4a.2,
      S4a.3, S4a.4 and S4a.7. Leave at least three applications in place for
      the phone's run.
- [x] 9.5 On the phone, open Stage M2's "Jobs", sign in with the second
      account and pull down: the list shows those applications, so the old
      APK works with the new server, and its database holds copies for 9.6.
- [x] 9.6 On `main`, in `mobile/`, run
      `eas build --profile preview --platform android` (December's ninth
      build, or January's first). Install "Jobs" over Stage M2's, turn on
      airplane mode and open it: the same list, still signed in, so the
      upgrade kept the data. Turn airplane mode off.

### Checklist run

- [x] 10.1 With `pnpm mobile:start` stopped, run M3.1 to M3.6 in order.
- [x] 10.2 On desktop, delete every application of the second account forever,
      those in Trash too; on the phone, pull down: "No applications yet.".
      In Render's environment variables, remove the second account from
      `ALLOWED_EMAILS` and choose "Save and deploy". When `/healthz` answers
      `"db":"up"`, open "Jobs": the sign-in screen, with nothing waiting. In
      Atlas, `jobs_prod`'s `mobiledevices` holds no document with the second
      account's email, nor one with the author's from M3.6.
- [x] 10.3 Add the run to the mobile checklist's run log (M3.1 to M3.6, with
      the preview APK's build id), and 9.4's lines to the web checklist's,
      with the browser's version and the commit.
- [x] 10.4 Add a decision log entry: the changes listed at the top of this
      stage, the deploy (9.2), the build ids (1.4's and 9.6's), 1.2's
      versions, the vendor facts checked (the keyboard at 1.1, the date
      dialog's time zone at 7.3, two connections writing at once at 7.7), the
      upgrade from version 1 (7.2, 9.6) and the run (9.4, 10.1, 10.2). Tick
      the steps.
- [x] Commit point: Mobile Stage M3 results (stays on `dev` until Stage M4's
      merge).

## Mobile Stage M4: notes

Goal: the Android app adds, edits and deletes an application's notes, online
or not; each change shows at once, newest note first and "edited" on an edited
one, waits in the queue, and reaches the server through `POST /api/sync`; a
note edited on both sides shows a notice with the other text, and an edit to
a note deleted elsewhere goes to "Sync problems" with the text that was typed;
the server part runs on `https://jobs.<domain>` with CI passing, and the web's
note lines pass on desktop; then, on production with the second account, M4.1
to M4.3 pass in the preview APK on the author's phone, installed over Stage
M3's.
Target: 2027-01-24.

Decided during the stage (recorded in the decision log at 8.4):
nothing native is added, so Stage M3's development build runs this stage's
JavaScript and only the preview APK is built (7.3); a note is typed on a
screen of its own, opened from the detail page, not inside that page as on the
web: a sync that removes the note or the application would take the text being
typed with it, and the forms already keep theirs, with the keyboard handling
Stage M3 found (4.1); the check of a note's text moves from the note routes to
`shared/input.ts`, so the phone refuses a bad one with the same messages
before queueing it (1.1); a new note is saved through the document, since
Mongoose writes its own time over the `createdAt` of a note added with `$push`
in an update, with `timestamps: false` too (checked on 9.13.4), and the
phone's time would be lost (2.1); an edit's `editedAt` is the phone's time,
kept between the note's `createdAt` and now (2.2); a new note is stamped just
after the newest one shown when the phone's clock is behind it, as a status
change is, so it always shows first (3.1); `notFound` for an edit means either
that the note is gone or that the application is, and the phone tells them
apart by the answer's `ids`, with no change to the server's answer (3.2); a
conflict shows inside its note, so one whose note was deleted stays in the
document and shows nowhere (4.3); the deploy runs S4b.1 to S4b.3, the web
lines that go through the moved check, on desktop with the second account, and
their application serves the phone's run (7.4); the preview APK is built while
those lines run, since a build can take over three hours, and installed only
once they pass (7.3).

### Start

- [x] 0.1 Write these steps.
- [x] Commit point: Mobile Stage M4 steps.

### Operations and note check in shared/

Each step: write the test, watch it fail, then make it pass.

- [x] 1.1 `shared/input.test.ts`, then `input.ts`. `checkNote(raw)` gives the
      trimmed text or its message: "Required" (missing, null, or empty after
      trimming), "Must be text", or "At most 2,000 characters" (counted after
      trimming). `readNoteBody` in `server/src/applications/notesRoutes.ts`
      calls it, and keeps its own checks of the body's shape and of other
      keys. `server/test/notes.test.ts` passes unchanged.
- [x] 1.2 `shared/sync.test.ts`, then `sync.ts`. `Op` gains `noteAdd`
      (`noteId`, `body`), `noteEdit` (`noteId`, with `from` and `to` as text)
      and `noteDelete` (`noteId`). In `applyOp`, `noteAdd` puts the note in
      the list, kept newest first, below any with the same time, with
      `createdAt` from `occurredAt`; a `noteId` already there changes nothing.
      `noteEdit` writes the text and sets `editedAt` to `occurredAt`; with
      that text there already, or no such note, it changes nothing.
      `noteDelete` drops the note. The tests that run every type (null stays
      null, twice gives the same as once, the application given isn't
      changed) gain the three.
- [x] 1.3 `mobile/src/__tests__/sync-problems.test.tsx`, then `describeOp` in
      `src/app/sync-problems.tsx`, which doesn't compile without the new
      types: "Add note" and "Edit note" with the text that was typed, and
      "Delete note".
- [x] 1.4 Run `pnpm check:all`.
- [x] Commit point: note operation types and shared note check.

### Server

Each step: write the test, watch it fail, then make it pass. The operations
apply to active and trashed applications alike, so they don't use the note
routes' functions in `repo.ts`, which filter with `active()`.

- [ ] 2.1 `server/test/apply.test.ts`, then `noteAdd` in
      `server/src/sync/apply.ts` and `repo.ts`. The body goes through
      `checkNote`: a bad one gives `rejected` with "Check the fields" and
      `fields.body`. `createdAt` is the operation's time, kept between the
      application's `createdAt` and `now`. A `noteId` the application already
      holds, deleted or not, gives `duplicate`, so a note sent twice doesn't
      come back after the web deleted it; one that isn't 24 lowercase hex
      digits gives "Unsupported change"; a missing application gives
      `notFound`. The note is pushed on the document that was read, then
      saved: Mongoose sends that as one `$push`, so a note or a field the web
      changed in between stays, and it keeps the `createdAt` given. Cases for
      both, and for `updatedAt`, which must move: otherwise the answer leaves
      the application out, and the note vanishes from the phone that sent it.
      An application deleted forever between the read and the save gives
      `notFound`, not a 500.
- [ ] 2.2 `apply.test.ts`, then `noteEdit`. The stored text equal to `to`:
      `duplicate`, with `updatedAt` unchanged. Equal to `from`: `applied`.
      Anything else: `to` is stored, `{ field: "note", noteId, kept: to,
      other: stored, at: now }` goes in `conflicts`, and the outcome is
      `conflict`. `editedAt` is the operation's time, kept between the note's
      `createdAt` and `now`. `to` is checked as in 2.1. A deleted, missing or
      malformed note gives `notFound`, and its text stays as it was. The
      update is filtered on the text that was read and on the note not being
      deleted, and reads again if either changed: two phones editing one note
      at once from the same text end with one text stored and the other in
      `conflicts`.
- [ ] 2.3 `apply.test.ts` and `sync.test.ts`, then `noteDelete`: `deletedAt`
      on the note, at the operation's time, in the same bounds as 2.2, with
      its text kept. A note already deleted, missing or malformed:
      `duplicate`; a missing application: `notFound`. The tests that cover
      every type gain the three: what's stored equals `applyOp` on the detail
      before, Bob's on Alice's application gives what a missing id gives, and
      a run repeated after a crash changes nothing.
- [ ] 2.4 Run `pnpm check:all`.
- [ ] Commit point: note operations on the server.

### Edits and sync on the phone

Each step: write the test, watch it fail, then make it pass. The queue, the
visible state and the batches take any operation, so they don't change.

- [ ] 3.1 `mobile/src/store/edits.test.ts`, then `edits.ts`.
      `addNote(app, text, now)` gives one `noteAdd` with a new id, or
      `checkNote`'s message, stamped with the phone's time, or a millisecond
      after the newest note shown, if that is later.
      `editNote(app, note, text, now)` gives one `noteEdit` whose `from` is
      the text the form opened with, and nothing when the checked text is the
      same. `deleteNote(app, note, now)` gives one `noteDelete`.
      `takeOtherValue` and `dismissNotice` also take a conflict on a note:
      "Use that text" gives a `noteEdit`, from the text shown to the other,
      and a `dismissConflict`.
- [ ] 3.2 `mobile/src/sync/engine.test.ts`, then `engine.ts`. A `noteEdit`
      that gets `notFound` while its application is in the answer's `ids`
      goes to Sync problems with "The note was deleted on another device.";
      with the application gone too, the reason stays "It was deleted forever
      on another device.".
- [ ] 3.3 Run `pnpm check:all`.
- [ ] Commit point: note edits and their sync problems.

### Screens

Each step: write the test, watch it fail, then make it pass. After adding the
route file, run `pnpm mobile:start` until Metro is ready and stop it, as in
Stage M3.

- [ ] 4.1 `mobile/src/__tests__/note.test.tsx` and `layout.test.tsx`, then
      `src/app/applications/[id]/note.tsx` and `_layout.tsx`: one screen,
      behind the signed-in guard, titled "New note", or "Edit note" when it's
      opened with a `noteId`. It has one multiline field, focused when the
      screen opens, its `CharCounter`, and Save. The sync bar, the keyboard
      handling and the scrolling around `ApplicationForm`'s fields move to
      `components/FormScreen.tsx`, and both forms use it. Save queues 3.1's
      operation and goes back to the detail page; a message shows under the
      field, with the text kept and nothing queued; if the queue can't be
      written, "Couldn't save on this phone. Try again.". An unchanged text
      goes back with nothing queued. A sync that changes or removes the note
      or the application leaves the open form as it is, and Save still queues
      the text, so a refused one reaches Sync problems. Opened for an
      application or a note the phone doesn't have: "Application not found."
      or "Note not found.".
- [ ] 4.2 `detail.test.tsx`, then `components/Notes.tsx`, which takes the
      notes over from the detail screen: "Add note" under the heading, and
      "Edit" and "Delete" on each note. Delete asks in an `Alert`, with the
      web's words: "Delete this note? It disappears from the app."; Cancel, or
      closing the question, queues nothing. The question's promise comes out
      of `auth/confirmErase.ts` into `src/confirm.ts`, for both;
      `confirmErase.test.ts` passes unchanged. A delete that can't be queued
      says so by the note, which stays.
- [ ] 4.3 `detail.test.tsx`, then `ConflictNotice.tsx` and `Notes.tsx`: a
      conflict on a note shows inside that note, above its text: "This note
      was also changed elsewhere to:", the other text, selectable, then "Use
      that text" and "Dismiss". One whose note isn't shown doesn't show. The
      detail screen's comment about Stage M4 goes.
- [ ] 4.4 Run `pnpm check:all`.
- [ ] Commit point: notes on the phone.
- [ ] 4.5 Push `dev` and check that CI passes.

### On the phone

In "Jobs (dev)", Stage M3's development build, against `jobs_dev`, with
`pnpm mobile:start` running. As in Stage M3, a step that closes the app stops
`pnpm dev:server` instead of using airplane mode.

- [ ] 5.1 With `pnpm dev:server` stopped, open an application and tap "Add
      note": the keyboard opens by itself. Type ten lines: the line being
      typed stays above the keyboard, and Save can be reached. Save: the note
      shows first, with its line breaks and the phone's time, under "1 change
      waiting · offline". Tap Save on an empty note ("Required"), then go
      back.
- [ ] 5.2 Add a second note: it shows above the first. Edit the first
      ("edited"). Open Edit again and save with no change: the count stays at
      3. Tap Delete on the second and Cancel (it stays), then Delete and
      confirm: "4 changes waiting · offline". Close the app and open it:
      nothing is lost. After a few minutes, start `pnpm dev:server` and pull
      down: "All changes synced", and the web app on `localhost` shows the
      same notes, with the time each was written, not the time of the sync.
- [ ] 5.3 In airplane mode, edit a note on the phone and the same note on the
      web, to different texts. Back online, both show the phone's text, and
      the phone the notice inside the note. Tap "Use that text": after the
      sync, the web shows its own text again. Make another conflict the same
      way and tap "Dismiss": the phone's text stays.
- [ ] 5.4 In airplane mode, edit a note on the phone, and delete it on the
      web. Back online, the note is gone, and "Sync problems (1)" shows "Edit
      note", "The note was deleted on another device." and the text. Dismiss
      it.
- [ ] 5.5 Online, open Edit on another note and type, without saving. Delete
      that note on the web, then leave the app and come back, which syncs:
      the form still holds the text. Save: "Sync problems (1)" shows it after
      the sync. Dismiss it.

### Docs and checklist

- [ ] 6.1 In `docs/mobile-acceptance-checklist.md`, add M4.1 to M4.3, each
      starting where the line before leaves the app, with "Jobs" signed in
      with the second account, which holds an application with a note. Each
      turns on airplane mode, makes its change and turns it off. M4.1 adds two
      notes, edits the first, deletes the second (Cancel, then confirm), and
      closes and opens "Jobs" ("4 changes waiting · offline"; newest first,
      "edited", nothing lost; back online, desktop shows the same). M4.2 edits
      one note on desktop and on the phone (the phone's text on both, the
      notice, then "Use that text" puts the desktop's on both). M4.3 edits a
      note deleted on desktop (gone; "Sync problems (1)" shows the text;
      Dismiss).
- [ ] 6.2 Type the README's mobile additions, under "Local data": a notice can
      also be about a note's text, and shows inside that note; and an edit to
      a note deleted elsewhere goes to "Sync problems".
- [ ] 6.3 Run `pnpm check:all`.
- [ ] Commit point: README and mobile checklist.
- [ ] 6.4 Push `dev` and check that CI passes.

### Deploy

The server part ships first, as in Stage M3: an older server answers a note
operation with "Unsupported change", which would send the note to Sync
problems.

- [ ] 7.1 On `https://jobs.<domain>`, with the author's account, take an
      export, as the design asks before a stage that changes server writes.
- [ ] 7.2 Merge `dev` into `main` and push (this also brings Stage M3's
      results). Check that CI passes on `main` and that `/healthz` shows
      `main`'s SHA with `"db":"up"`. No new environment variables.
- [ ] 7.3 On `main`, in `mobile/`, run
      `eas build --profile preview --platform android` (January's first
      build), and note its id for 8.3. Go on while it runs.
- [ ] 7.4 In Render's environment variables, add the second account to
      `ALLOWED_EMAILS` and choose "Save and deploy". Wait until `/healthz`
      answers `"db":"up"` with the same commit. On desktop, signed in to the
      web app with the second account, add an application with a company that
      says "Test", run S4b.1 to S4b.3 on it, and leave it in place with its
      last note for the phone's run.
- [ ] 7.5 On the phone, open Stage M3's "Jobs", sign in with the second
      account and pull down: the application shows with its note. Change its
      status: desktop shows it after the sync, so the old APK works with the
      new server.
- [ ] 7.6 Once S4b.1 to S4b.3 have passed, install 7.3's "Jobs" over Stage
      M3's, turn on airplane mode and open it: the same application, still
      signed in. Turn airplane mode off.

### Checklist run

- [ ] 8.1 With `pnpm mobile:start` stopped, run M4.1 to M4.3 in order.
- [ ] 8.2 On desktop, delete every application of the second account forever,
      those in Trash too; on the phone, pull down: "No applications yet.".
      In Render's environment variables, remove the second account from
      `ALLOWED_EMAILS` and choose "Save and deploy". When `/healthz` answers
      `"db":"up"`, open "Jobs": the sign-in screen, with nothing waiting. In
      Atlas, `jobs_prod`'s `mobiledevices` holds no document with the second
      account's email.
- [ ] 8.3 Add the run to the mobile checklist's run log (M4.1 to M4.3, with
      the preview APK's build id), and 7.4's lines to the web checklist's,
      with the browser's version and the commit.
- [ ] 8.4 Add a decision log entry: the changes listed at the top of this
      stage, the deploy (7.2), the build id and how long it took (7.3), the
      vendor fact checked (Mongoose's time on a `$push`, 2.1), the runs on
      the phone (5.1 to 5.5) and the checklist run (7.4, 8.1, 8.2). Tick the
      steps.
- [ ] Commit point: Mobile Stage M4 results (stays on `dev` until Stage M5's
      merge).
