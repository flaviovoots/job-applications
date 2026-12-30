# Decision log

Decisions made after the
[design](designs/job_applications_tracker_design.md) and, from Mobile Stage M0
on, the [mobile design](designs/mobile_app_design.md), newest first. Where an
entry differs from its design, the entry wins.

## 2026-12-30: Mobile Stage M3 results and changes to the mobile design

Results of Mobile Stage M3's deploy, builds and checklist run, the vendor
facts checked during the stage, and changes to the design made during it.

### Deploy and builds

- An export was taken on production before the deploy, as the design asks
  before a stage that changes server writes.
- `main` was fast-forwarded to `a2f68b4`, which brought Stage M2's results
  and this stage's commits. CI passed on `dev` and `main`, and `/healthz`
  showed `a2f68b4` with `"db":"up"`. No environment variable was added.
- The server part shipped first. Stage M2's APK, which sends no operations,
  signed in to the new server and listed the second account's applications.
- Two EAS builds on `@flaviovoots/jobs`: the development build
  `b00dc1e1-0e8d-4eff-a2d8-c856a6013d6a` from `e29925a` and the preview APK
  `7ffd39c6-d803-426a-8327-cf38b4ce8bd0` from `a2f68b4`. Each took about 3
  hours 25 minutes from start to finish, against 30 to 40 minutes in Stage
  M2. December has used nine of the Free plan's 15 builds.

### Versions

- New on the phone: `@react-native-community/datetimepicker` 9.2.1, the
  version Expo pins for SDK 58.
- `expo install --check` and expo-doctor asked for four patch versions, taken
  before the development build: `expo` 58.1.4, `expo-router` 58.1.1,
  `react-native-worklets` 0.13.3 and `jest-expo` 58.0.17.
- `pnpm-workspace.yaml` overrides `plist` and `parse5` with patched versions,
  since the packages that bring them still ask for ones with advisories.

### Vendor facts

- **Keyboard:** the app draws under the system bars, and Android doesn't
  shrink the window for the keyboard, so without a wrapper it hides the last
  field. React Native's `KeyboardAvoidingView`, with `behavior="padding"` and
  `keyboardVerticalOffset` set to the header's height, keeps the typed line
  in view and lets the form scroll to its end.
  `react-native-keyboard-controller` isn't needed.
- **Date dialog:** Android's own dialog has a "Clear" button. With
  `timeZoneName: "UTC"`, the day picked is the day stored.
- **Two connections writing at once:** on `expo-sqlite`, status changes saved
  while a sync ran all reached the server, in order, and none failed with
  "database is locked".
- **Android's backup:** `allowBackup: false` turns it off, but Android 12 and
  later still allow a transfer from phone to phone, so `expo-secure-store`'s
  backup option stays.

### Acceptance checklist

- The development build passed on a Pixel 9 Pro XL (Android 17) against
  `jobs_dev`: the forms, conflicts, Sync problems, the question on sign-out
  and changes sent after a 401.
- The local database's upgrade from version 1 to 2 kept its data in both
  apps. Each build was installed over Stage M2's and first opened with the
  server out of reach: the same applications, still signed in.
- S3.1, S3.2, S4a.2, S4a.3, S4a.4 and S4a.7, the web lines that go through
  the moved checks, passed on production on desktop with the second account
  before the preview APK was installed. Their three applications then served
  the phone's run.
- M3.1 to M3.6 passed in order in the preview APK on the same phone, with
  `pnpm mobile:start` stopped.
- The second account's applications were then deleted forever, and the phone's
  list was empty after a pull. With the account off `ALLOWED_EMAILS` again,
  "Jobs" opened on the sign-in screen (CUJ M8), and `jobs_prod`'s
  `mobiledevices` held no document with that account's email. It held none
  with the author's either, so Cancel in M3.6 had ended that sign-in.

### Changes to the Stage M3 table

- `shared/input.ts` is new: the checks of the server's `normalizeInput`, and
  for the phone the length, URL and option checks that the Mongoose schema
  makes. `parseDay` and `formatDay` moved from `server/src/lib/dates.ts` to
  `shared/dates.ts`, and `shared/fields.ts` gained `FIELD_LABELS`.
- The server also changed `repo.ts`, `routes.ts`, `devices.ts` and
  `http/errors.ts`, and the operations' tests are in `server/test/apply.test.ts`.
- The screens are in `mobile/src/app/` (Stage M0). `edits.ts` and
  `problems.ts` in `mobile/src/store/`, and the form's parts in
  `mobile/src/components/`, are new.
- The web's quick status changed too (see "Quick status" below).

### Other changes to the mobile design

- **Field checks:** the phone refuses a bad field with the server's own
  messages before queueing it. A server test compares the two for each rule,
  so the phone's copy can't drift from the schema.
- **Refused operations:** an operation the server doesn't know is `rejected`
  with "Unsupported change", since a 400 would block the queue behind it for
  good. Only a broken list of operations gets a 400.
- **Refused results are kept:** `mobiledevices` gains `refused`, the results
  of refused operations, until the phone's next request shows that it has
  them. In the design, an answer lost on the way would come back as
  `duplicate`, and the refused text would never reach Sync problems.
- **One sync per phone at a time on the server:** a request the phone gave up
  on can still arrive with its retry when Render wakes, and the two would
  record conflicts with each other. The wait is in the server's memory, which
  holds while Render runs one instance.
- **Status times:** when the phone's clock is behind the newest entry it
  shows, a status change is stamped just after that entry, so it always
  shows.
- **Local schema:** `sync_problems` gains `application` (company and role),
  since the phone has dropped its copy by the time the screen shows it.
- **Order in a sync:** the results are handled before copies missing from
  `ids` are deleted, so an application deleted forever elsewhere goes in the
  same sync as its refused edit.
- **Batches:** a sync also goes on with changes queued while its request was
  out, and sends only with the token of the account the queue belongs to.
- **Trigger after a change:** the 2-second sync runs only while the app is in
  the foreground. A change made just before leaving the app goes out when it
  opens again.
- **Android's backup** is off. A database restored from it would bring back a
  queue already sent, under a new device id that the server has no sequence
  number for.
- **Sync bar:** it counts operations, so a new application set to Applied is
  "3 changes waiting" (the application, its status and its applied date), not
  the 2 of CUJ M2 and the design's M3.1. "Sync problems (1)" sits at the
  bar's right end beside the count, so neither hides the other.
- **Erasing unsent changes:** signing out, or in with another account, asks
  when changes wait or Sync problems holds any, and not for the copies alone,
  which the server has too. "Sign out" doesn't ask when the phone's database
  can't be read, since that would leave no way to sign out.
- **Form:** status and work mode are rows of choices made from React Native's
  own parts. "Check the fields" also shows beside Save, since a field's
  message can be off the screen. Suggestions wait for Stage M6, as planned.
- **Detail page:** the quick status, Edit and Move to Trash sit between the
  fields and the timeline. Move to Trash asks nothing, as on the web, and a
  restore is done there until Stage M5.
- **Quick status:** a status chosen while the save before it was still being
  written was dropped when that save landed, on the phone and on the web. It
  no longer resets through a `key` on the page: it keeps a choice made during
  its own save, and still starts again when the stored values change from
  elsewhere. On the web, Save also stays disabled until the page shows the
  save before, since the PATCH and the reload are two requests.
- **Checklist:** it gains M3.6 for CUJ M7. Deleting the phone's device
  document in Atlas ends its access, which needs no deploy.

## 2026-12-17: Mobile Stage M2 results and changes to the mobile design

Results of Mobile Stage M2's deploy, builds and checklist run, the vendor
facts checked during the stage, and changes to the design made during it.

### Deploy and builds

- An export was taken on production before the deploy, although the design
  doesn't list Stage M2 for one: from this stage on, new documents are stored
  with `conflicts: []`. It held no applications, as expected.
- `main` was fast-forwarded to `e11bc99`, which brought Stage M1's results
  and this stage's commits. CI passed on `dev` and `main`, and `/healthz`
  showed `e11bc99` with `"db":"up"`. No environment variable was added.
- Two EAS builds on `@flaviovoots/jobs`: the development build
  `841d2aa2-352e-4c3c-99cf-0799ac97ea2e` from `f9c26b5` took about 30
  minutes from queued to finished, and the preview APK
  `6fe48340-3964-44cd-ad51-0a4415079690` from `e11bc99` about 38. December
  has used seven of the Free plan's 15 builds.

### Versions

- New on the phone: `expo-sqlite` 58.0.19, `expo-network` 58.0.6 and
  `@tanstack/react-query` 5.108.0, with `@types/node` 24.19.2 as a
  development dependency.
- `expo install --check` asked for Expo's patch release of 2026-12-12, taken
  before the development build, which carries its native code: `expo` 58.1.3,
  `expo-dev-client` 58.0.23, `expo-observe` 58.1.2 and `expo-router` 58.1.0.

### Vendor facts

- **`node:sqlite`:** Jest loads it with no warning on Node 24.22, so the
  tests run the app's SQL on it, through the same `Db` interface as the
  phone. `@types/node` is referenced only from `mobile/test/nodeSqlite.ts`,
  so `tsconfig.json`'s `types` stays `["jest"]`.
- **`expo-sqlite`'s exclusive transactions:** each runs on a connection of
  its own, and the docs say other writes meanwhile abort with "database is
  locked". Each connection sets a `busy_timeout` of 5 seconds, so they wait
  instead. The database uses a write-ahead log, since with the default
  journal a read in progress makes a transaction's commit fail. Even so, a
  transaction that reads before its first write fails at once if another
  connection wrote in between, so one that can overlap other writes (a sync,
  and Stage M3's local changes) writes first or is tried again.
- **`expo-sqlite`'s config plugin and agent skill:** the plugin goes in
  without options, which change nothing in the build. The package ships an
  agent skill, which pnpm 12 holds for approval; `pnpm-workspace.yaml` denies
  it under `permissions`, since the repository keeps no agent files.
- **Hermes's date formats:** `Intl.DateTimeFormat` with `dateStyle`, alone
  and with `timeStyle`, works on the phone. The runtime check gained a check
  of each, through `displayDay` and `formatTime`.
- **`expo-network`:** `isConnected` can turn true before requests work, so
  the network-back trigger waits for `isInternetReachable`. Android sends no
  event while there is no network, so the app counts the network as
  unreachable until the first one. M2.2 was the trigger's first run on a real
  phone.

### Acceptance checklist

- The development build passed on a Pixel 9 Pro XL (Android 17) against
  `jobs_dev`: every runtime check, `expo-sqlite`, and the offline, change and
  deletion checks. After sign-out, the first sync of the next sign-in sent
  `since: null`, so sign-out had erased the local copy.
- S3.1, S4a.3, S5.3 and S6.1 to S6.4, the web lines the move to `shared/`
  touches, passed on production on desktop with the second account before the
  preview APK was installed. Their seven applications then served the phone's
  run.
- M2.1 to M2.4 passed in order in the preview APK on the same phone, with
  `pnpm mobile:start` stopped. M2.1 starts signed in, since signing in wakes
  the server. In M2.2, airplane mode went off about 4 minutes after the app
  opened, between two of the sync's own retries, so the network-back trigger
  did that sync.
- The second account's applications were then deleted forever, and the phone's
  list was empty after a pull. With the account off `ALLOWED_EMAILS` again,
  "Jobs" opened on the sign-in screen (CUJ M8), and `jobs_prod`'s
  `mobiledevices` held no document with that account's email.

### Changes to the Stage M2 table

- `client/src/lib/dates.ts` and its test moved to `shared/` with the four
  listed files, since the detail screen shows days and times as the web's
  does. `buildSummary`, which the moved tests use, moved from
  `client/src/test/responses.ts` to `shared/testData.ts`, so nothing in
  `shared/` imports from `client/`.
- The move has one logic change: `sortApplications` sorts a copy with
  `[...list].sort(…)`, since Hermes has no `toSorted` (Stage M0).
- `Conflict` is in `shared/api.ts` beside `Note`, since `ApplicationDetail`
  holds it, and `shared/sync.ts` imports it from there.
- The server also changed `server/src/applications/repo.ts` (`changedSince`
  and `allIds`) and `server/src/app.ts` (mounts `/api/sync`).
- The screens are in `mobile/src/app/` (Stage M0). `mobile/src/theme.ts` and
  `mobile/src/components/StatusBadge.tsx` are new, `AuthProvider.tsx` and
  `session.ts` changed (see "Session" below), and `mobile/app.config.ts`
  gains the `expo-sqlite` plugin.

### Other changes to the mobile design

- **Sync endpoint:** until Stage M3, `SyncRequest.ops` is typed `never[]`,
  and the server answers 400 to a request carrying any operation.
  `/api/sync` answers 403 to a request signed in by a cookie.
- **Local schema:** version 1 holds only `server_copies` and `meta`. Stage M3
  adds `outbox` and `sync_problems` as version 2, so the in-place upgrade
  runs on a real phone before the Done check. `meta` holds `since`,
  `lastSyncAt` and `email`, without the design's `deviceId`, which Stage M1
  keeps in SecureStore.
- **Adapter:** `transaction(fn)` hands `fn` the database to use inside it, as
  exclusive transactions need. `mobile/src/db/expoSqlite.ts` has no Jest
  test, since it calls native code, like the Kotlin module.
- **Local queries:** they read SQLite, never the network, so they run offline
  (`networkMode: "always"`) and stay fresh until a sync, or from Stage M3 a
  local change, invalidates them (`staleTime: Infinity`).
- **Session:** at start, a stored session opens signed in at once, without
  `GET /api/me`, which the app no longer calls: on a sleeping server it held
  the splash screen for up to 90 seconds, hiding the local list and "Waking
  server…". A 401 from the sync signs out instead and keeps the local data,
  as in CUJ M7. This replaces Stage M1's check at start.
- **Erasing local data:** sign-out erases it, and signing in with another
  account erases it before the first sync without asking, since nothing is
  queued before Stage M3, which brings CUJ M7's question. Each sign-in also
  clears TanStack Query's cache, which outlives a 401's sign-out and would
  show the previous account's list.
- **Late answers:** a sync whose answer comes after sign-out or an account
  change writes nothing. Neither does one asked for before the same account
  signed out and in again, whose answer lacks the applications unchanged
  since the last sync.
- **Sync bar:** with no queue yet, its other texts are "Syncing…", "Offline ·
  synced 5 min ago" and "Sync failed · synced 5 min ago", the last two ending
  "· not synced yet" before the first sync that worked.
- **List and detail:** Stage M1's signed-in block ("Signed in as", "Sign
  out", "Runtime check") is the list's footer until Stage M5's menu takes
  Sign out, so the M0 and M1 lines read as before. Until the first sync ends,
  the list says "Loading applications…" rather than "No applications yet.".
  If the phone's copies can't be read, the screens say "Couldn't read the
  applications." and "Couldn't read the application.". Pull to refresh works
  on the detail screen too, and an id with no active copy there shows
  "Application not found." until Stage M5 brings Trash to the phone.
- **Offline check in development:** the development build loads its
  JavaScript from the computer over Wi-Fi, so its offline check stops
  `pnpm dev:server` instead of turning on airplane mode. Only M2.2 checks the
  network-back trigger.

## 2026-12-11: Mobile Stage M1 results and changes to the mobile design

Results of Mobile Stage M1's deploy, builds and checklist run, the vendor
facts checked during the stage, and changes to the design made during it.

### Deploy and builds

- An export was taken on production before the deploy, as the design asks
  before each stage that changes server writes.
- `main` was fast-forwarded to `0b74bde`, which brought Stage M0's results
  and this stage's commits. CI passed on `dev` and `main`. No environment
  variable was added.
- The first deploy of `0b74bde` failed before the install: `corepack enable`
  stopped with `EROFS: read-only file system, unlink '/usr/bin/pnpm'`. The
  build command hadn't changed since `e8448da`'s deploy on 2026-12-08, so
  Render's image had. The design's fallback, `npm install -g pnpm@12.18.0`,
  wasn't tried: Corepack ran from `/usr/lib/node_modules`, so npm's global
  folder is likely under the same read-only `/usr`. Render's build command
  is now
  `corepack pnpm install --frozen-lockfile --filter job-applications && corepack pnpm build`,
  which runs `packageManager`'s pnpm (12.18.0) from Corepack's cache without
  making links. The next deploy went live, and `/healthz` showed `0b74bde`
  with `"db":"up"`.
- "Clear build cache & deploy" installed 323 packages with pnpm 12.18.0 on
  Node 24.24.0. Render takes the newest 24.x for `.node-version`'s `24`, so
  Node moved from Stage 1's 24.22.3 by itself. The count is one below Stage
  M0's 324: `0b74bde` moved the server to `mongodb` 7.9.1 and
  `mongoose` 9.13.4, and `mongodb-memory-server` 12, which shares that
  `mongodb`, replaced 11.3, which brought its own 7.5.0. A fresh clone gave
  324 for `e8448da` and 323 for `0b74bde`, with no package whose name starts
  with `react-native`, `@react-native` or `expo`.
- `jobs_prod`'s `mobiledevices`, made by Mongoose at startup, has `_id_`,
  `tokenHash_1` (unique) and the TTL index `expiresAt_1`.
- Three EAS builds on `@flaviovoots/jobs`: the development build
  `eea96095-5d4f-4bac-835f-755273f14e9b` from `388a73c` failed (see "Kotlin
  metadata" below); the development build
  `27044aba-6f90-4688-92fc-cdc1ddf1790b` from `f770e6e` passed; and the
  preview APK `3482d702-a992-4c9c-b56c-fe48e76fafc9` from `0b74bde` took
  about 46 minutes from queued to finished. December has used five of the
  Free plan's 15 builds.

### Versions

- Credential Manager: `androidx.credentials:credentials` and
  `credentials-play-services-auth` 1.6.0 (2026-04-08), the newest stable
  releases on Google's Maven on 2026-12-09, skipping the 1.7.0 alphas; their
  notes name no `compileSdk` requirement. `googleid` is 1.2.0 (2026-01-21),
  not the newest, 1.2.1 (see "Kotlin metadata").
- Phone: `expo-secure-store` 58.0.4, `expo-crypto` 58.0.9 and
  `expo-observe` 58.1.1. Expo's patch release of 2026-12-08 moved `expo` to
  58.1.2, `react-native` to 0.88.2, `expo-router` to 58.0.35,
  `expo-status-bar` to 58.0.6 and `react-native-screens` to 4.31.0.
- Server: `mongodb` 7.9.1, `mongoose` 9.13.4 and `mongodb-memory-server`
  12.0.0. `pnpm-workspace.yaml` overrides `test-exclude`, `glob` and
  `minimatch`, which jest and `jest-expo` pull in at versions with
  advisories, until jest's own ranges reach the fixed ones.

### Vendor facts

- **ID token audience:** an ID token from Credential Manager's "Sign in with
  Google" flow, requested with the web client id as the server client id,
  carries the web client id as its audience, so the unchanged verifier
  accepts it: at step 5.2 (development build, `jobs_dev`) and in M1.1
  (preview APK, production). This was the design's last open vendor fact.
- **Android OAuth clients:** Google recognizes the app by its package name
  and signing key's SHA-1. The app never sends these clients' ids, only the
  web client id. There is one client per package: `com.voots.jobs.dev` with
  the development keystore's SHA-1, and `com.voots.jobs` with the preview
  keystore's.
- **Kotlin metadata:** the EAS build's Kotlin 2.2.0 compiler reads library
  metadata only up to 2.3. `googleid` 1.2.1 is built with Kotlin 2.4, so the
  first development build failed in "Run gradlew". 1.2.0's metadata is
  2.1.0, as in both 1.6.0 libraries.
- **EAS environment variables:** a profile's `"environment"` loads that EAS
  environment's variables into the build. Expo's Babel preset writes
  `EXPO_PUBLIC_*` values into the JavaScript at bundle time, so they're
  stored with plain-text visibility. `mobile/.env.local` is ignored by Git
  and isn't uploaded. M1.1 signing in on production from the preview APK
  shows both variables reached it.
- **pnpm's release age:** pnpm 12 refuses releases less than a day old, so
  `expo-secure-store` 58.0.4 and Expo's patch release needed
  `minimumReleaseAgeExclude` entries in `pnpm-workspace.yaml` for a day.
  They were removed once the versions were a day old.
- **`create-expo-module`** 58.0.5 loops forever on Windows under Node 24,
  whose recursive `mkdir` returns a `\\?\` path. Creating the module's
  folders first avoids it.
- **SecureStore and backup:** the `expo-secure-store` plugin's
  `configureAndroidBackup` (on by default) keeps SecureStore out of
  Android's backup, whose restored entries can't be decrypted. With backup
  rules of the app's own, the option would be `false`, and those rules would
  have to exclude the `sharedpref` domain's `SecureStore` themselves.
- **Expo Observe:** the Expo Router integration must be on before any screen
  mounts, so `Observe.configure` runs at the top of `_layout.tsx`. With the
  integration on, `useObserve()`'s `markInteractive` needs a screen's route
  and does nothing in a layout. `ObserveRoot.wrap()`'s return type is
  refused by Expo Router's `renderRouter`, so `ObserveRoot` is rendered as a
  component. Debug builds send nothing; release builds send when the app
  goes to the background. `jest-expo` 58.0.16 mocks Observe's native part
  without `setNetworkTracesConfig`, which `Observe.configure` calls in
  `expo-app-metrics` 58.1.1. On the Free plan, the dashboard has no
  per-route Navigation page, and `eas observe:routes` answers
  "Subscription to EAS is required for this feature".

### Acceptance checklist

- M1.5 passed on production on desktop (Brave 1.101.63, Chromium
  159.0.8154.59) before the preview APK was installed. The second account's
  test application was then deleted forever.
- M1.1 to M1.4 passed in order in the preview APK on a Pixel 9 Pro XL
  (Android 17), with `pnpm mobile:start` stopped. Observe showed version
  1.0.0 with time to first render and time to interactive.
- With the second account off `ALLOWED_EMAILS` again, "Jobs", left signed in
  by M1.4, opened on the sign-in screen (CUJ M8), and `jobs_prod`'s
  `mobiledevices` held no document with that account's email.
- M0.1 and M0.2 now open the runtime check from the "Runtime check" link.
  M1.1 to M1.5 each start where the line before leaves the app, so they run
  in order.

### Changes to the Stage M1 table

- `requireAuth.ts` doesn't try the bearer token and then the cookie: a
  request with any `Authorization` header is signed in by its token only.
  The write guard skips its `Origin` check only for `Bearer `, so a request
  that skips the check is never signed in by its cookie.
- The server also changed `server/src/auth/routes.ts` (the two sign-ins
  share `allowedIdentity()`), `server/src/app.ts` (mounts `/auth/mobile`),
  `server/src/types/express.d.ts` (`req.user.deviceId`) and
  `server/test/security.test.ts` (the write guard's cases). The new
  `server/test/devices.test.ts` covers the token helpers and the model.
- The routes are in `mobile/src/app/` (Stage M0). `index.tsx` is the
  signed-in screen ("Signed in as", the email and "Sign out") until Stage
  M2's list replaces it. The runtime check moved to `runtime-check.tsx`,
  linked from the sign-in and signed-in screens, with its test renamed to
  match.
- `mobile/src/auth/` holds `storage.ts`, `session.ts` and
  `AuthProvider.tsx`. `mobile/src/config.ts` and `mobile/.env.example` are
  new. `mobile/app.config.ts` gains the `expo-secure-store` and
  `expo-observe` plugins, and `mobile/eas.json`'s preview profile names its
  EAS environment.
- The module was generated with `--platform android --features AsyncFunction
  --barrel` and the Kotlin package `com.voots.jobs.googlesignin`, so the
  trim deleted only the template's `CHANGELOG.md`, `LICENSE` and a web stub.
  Its TypeScript is one `index.ts`, without `src/`.

### Other changes to the mobile design

- **Devices:** a device document's `_id` is the phone's device id, a
  lowercase UUID from `expo-crypto`'s `randomUUID()`. A sign-in by another
  account with the same device id replaces the document (the new `userId`
  and `email`, `lastAppliedSeq` back to 0), and the first account's token
  stops working. `mobiledevices` gains `deviceName`, trimmed and 1 to 100
  characters, from `Platform.constants.Model`, so no `expo-device`.
  `findDeviceByToken` skips a document whose `expiresAt` has passed, since
  MongoDB's TTL monitor runs only about once a minute.
- **Sign-out route:** `POST /auth/mobile/logout` checks the token through
  `requireAuth`, so a cookie without a token gets 401.
- **JSON bodies:** the write guard answers 415 to a POST without a JSON
  body, so the phone's `apiFetch` sends `{}` when there is nothing to send.
  An answer that isn't JSON (Render's loading page, a proxy's error page)
  counts as unreachable, as in the web app.
- **Config:** `app.config.ts` doesn't read `EXPO_PUBLIC_*`. `src/config.ts`
  reads them on each call, not once at import, so modules that import it
  load in tests without them.
- **Module:** it also exports `signOut()`, which clears Credential Manager's
  state, as Google's guide asks at sign-out. `signIn` sends no nonce, which
  Google marks optional and the verifier doesn't check, and calls
  `getCredential` on the UI thread, as Google's sample does. It rejects with
  `CANCELLED` when the sheet is closed and `FAILED` otherwise; `signOut`
  rejects with `FAILED`. The Kotlin has no automated test, like
  `googleVerifier.ts`; everything above it is tested with the module mocked.
- **Session:** the token and email are stored as one session,
  `{ token, email }`, and read as none unless both are there, so a save or
  an erase that failed halfway reads as signed out. The SecureStore keys
  `token`, `email` and `deviceId` are pinned by a test, since renaming one
  would sign phones out and give them a new device id. At start, only a 401
  from `GET /api/me` signs out: a network error or a 5xx keeps the stored
  email, and an unreadable SecureStore means signed out. Sign-out erases the
  token even when `POST /auth/mobile/logout` fails, skips the request when
  no session is stored, and only warns if the module's `signOut()` fails. A
  failed sign-in's reason goes to `console.warn`, for Metro's log and
  logcat.
- **Signed-in state:** an `AuthProvider` context, since TanStack Query comes
  with Stage M2's local queries. The splash screen stays up until the
  stored session is checked, so a signed-in phone never shows the sign-in
  screen first. "Sign out" is disabled while it waits for the server, like
  the sign-in button.
- **App metrics:** the design's Stage M1 decision expects per-route timings
  from Observe. They need a paid plan (see "Vendor facts"), so the stage
  checks only the version and startup timings. Network traces stay off,
  since they would send the API's address to Expo and count each request
  toward the Free plan's 100,000 events a month.
- **Builds:** the stage planned two EAS builds and needed a third (the
  Kotlin metadata failure). The development build from `f770e6e` lacks
  Observe's native module, so "Jobs (dev)" with `pnpm mobile:start` waits
  for Stage M2's development build, which `expo-sqlite` needs anyway.

## 2026-12-08: Mobile Stage M0 results and changes to the mobile design

Results of Mobile Stage M0's deploy, builds and checklist run, the vendor
facts the mobile design's "Open Questions" left to Stage M0, and changes to
the design made during the stage.

### Deploy and builds

- `main` was fast-forwarded to `e8448da`, which brought `mobile/`, the mobile
  design and the mobile checklist. CI passed on `dev` and `main`, and
  `/healthz` showed `e8448da` with `"db":"up"`. The server didn't change, and
  no environment variable was added.
- Render's build command is now
  `corepack enable && pnpm install --frozen-lockfile --filter job-applications && pnpm build`.
  It was changed before the merge and deployed once on `main`'s previous
  commit, `e144243`, which still had no `mobile/`.
- Two EAS builds, both on the personal account's project `@flaviovoots/jobs`:
  the development build `12044a3b-da8d-4228-aa45-2a7ea7b4e317` from
  `c08f1a9`, and the preview APK `350a1fa2-604c-4495-b053-03180c76c49f` from
  `e8448da`. The preview build took about 70 minutes from queued to
  finished.
- M0.1 and M0.2 passed on a Pixel 9 Pro XL (Android 17) on `e8448da`. M0.1
  first ran at step 6.3 on 2026-12-06 and failed only the `toSorted` check
  (see "Hermes" below), and it was run again on `e8448da` so both run log
  rows are from one run.

### Vendor facts

- **Workspace:** Expo SDK 58 (`expo` 58.1.1, React Native 0.88.1) runs from
  the pnpm workspace with pnpm's default isolated installs. The risk table's
  `node-linker=hoisted` fallback wasn't needed, and `shared/` isn't copied.
- **`.js` specifiers:** neither Jest nor Metro maps a relative `.js`
  specifier to a `.ts` file on its own. Under Jest, a `moduleNameMapper`
  entry in `mobile/jest.config.js` drops the `.js`. Under Metro,
  `mobile/metro.config.js` retries a relative `.js` import that fails
  without the `.js`: the risk table's resolver rule. It also adds `shared/`
  to `watchFolders`, so edits there reload the app while `expo start` runs.
  `cleanBullets`, imported from `shared/bullets.js`, runs under both.
- **Hermes:** `normalize("NFD")` with `\p{M}`, `localeCompare` with
  `sensitivity: "base"`, `Intl.DateTimeFormat` with `timeZone` and the
  lookbehind in `cleanBullets` work on the phone.
  `Array.prototype.toSorted` doesn't: "undefined is not a function". Hermes
  ships inside the app, so this follows React Native's version, not
  Android's. The runtime check dropped `toSorted` (`b5974a2`). Shared code
  sorts a copy with `[...list].sort(compare)`, and the stage that moves
  `listView.ts` to `shared/` rewrites its one `toSorted` call. No polyfill.
- **Render's filtered install:** a fresh clone of `dev`, installed with
  `--filter job-applications`, had 324 packages, no `mobile/node_modules` and
  no package whose name starts with `react-native`, `@react-native` or
  `expo`, and `pnpm build` passed. After the merge, Render's
  "Clear build cache & deploy" on `e8448da` also installed 324. CI installs
  the whole workspace: 998.
- **Render's build cache** keeps `node_modules`, so a cached install prints
  no `Packages: +N` (7.6's deploy printed only "Done in 29ms"). A count check
  on Render needs "Clear build cache & deploy".
- **Lockfile:** since `mobile/` joined the workspace, some root lockfile
  entries carry extra peer suffixes (`supports-color`, `terser`,
  `babel-plugin-react-compiler`). Render's count was compared with the fresh
  clone's, not with the previous deploy's.
- **EAS's allowance:** the Free plan gives 15 Android builds a month (pricing
  page, 2026-12-03), not about 30. Stage M0 used two. The Free plan's queue
  can take over an hour.

### Acceptance checklist

- `docs/mobile-acceptance-checklist.md` follows the web checklist, with one
  Android column. Its run log has one row per build, with the EAS build id
  in a Build column. The commit is that of the JavaScript the app ran, so a
  development build's row names the build's own commit in its notes.
- M0.1 names the app to open ("Jobs (dev)") and the screen's expected text.
  M0.2 runs with `pnpm mobile:start` stopped, so the APK's own JavaScript is
  what runs.

### Changes to the Stage M0 table

- The SDK 58 template keeps its routes in `mobile/src/app/`, not
  `mobile/app/`, and the app follows it. Expo Router allows only routes and
  layouts there, so screen tests live in `mobile/src/__tests__/`.
- `mobile/metro.config.js` is new (see "`.js` specifiers").
- `mobile/app.config.ts` doesn't read `EXPO_PUBLIC_*` yet, and the README has
  no `mobile/.env.local`: both move to Stage M1, since nothing reads them
  before sign-in.
- The template's `lint` script (ESLint through `expo lint`) is dropped, since
  the root's oxlint and Prettier read `mobile/` too.
- `react-native-reanimated`, `react-native-gesture-handler` and
  `react-native-worklets` stay, at SDK 58's versions: `expo-router` depends on
  `react-native-drawer-layout`, which needs them as peers, and without them
  pnpm installs newer ones itself.
- With SDK 58, `jest-expo` needs Jest 30 and React Native Testing Library 14
  or later (30.5 and 14.1 are installed).
- The root `.gitignore` gained the template's Expo, native and signing-key
  lines, not only the three the table names: `mobile/.expo/`,
  `mobile/expo-env.d.ts`, `mobile/android/`, `mobile/ios/`,
  `mobile/.kotlin/`, `.metro-health-check*`, `*.jks`, `*.p8`, `*.p12`,
  `*.key` and `*.pem`. `mobile/.gitignore` stays, since
  `expo start` writes it back (an `expo-env.d.ts` line) whenever it's
  missing.
- The README's Android section also says Windows must list the Wi-Fi as a
  private network, since a Node rule allowed on private networks only
  doesn't apply on a public one.

### Other changes to the mobile design

- **Versions:** the template pins React 19.3.0, not 19.2.3, and TypeScript
  6.0 in `mobile/`. The root keeps its own React (19.3.1) and TypeScript 7.
  `react-dom` 19.3.0 stays in `mobile/`, since without it pnpm fills an
  optional peer there with the root's React DOM 19.3.1.
- **Variants:** an unset `APP_VARIANT` means the development variant, so
  `pnpm mobile:start` works in Windows shells without `cross-env`. An
  unknown value stops the config with an error, so a typo in `eas.json`
  can't build the development package under the preview profile.
- **Names:** the Android package is `com.voots.jobs`, with `.dev` in the
  development variant. The schemes are `jobs` and `jobs-dev`, so the two
  apps don't both answer one link. Both variants share the slug `jobs` and
  build in one EAS project.
- **Plain HTTP** comes from the `expo-build-properties` plugin
  (`android.usesCleartextTraffic`), since the app config has no key of its
  own for it.
- **EAS profiles:** both pin Node (24.22.3) and pnpm (12.18.0), not only
  `preview`.
- **Look:** the app is light only (`userInterfaceStyle: "light"`), since the
  design has no dark theme. It keeps Expo's placeholder icons: no stage
  plans an icon of its own.

## 2026-12-03: Done check results and the start of real use

Results of the done check's full checklist run, its version check and the
wipe of `jobs_prod`, and changes to the "Done check" table in "Detailed
Implementation Plan", made during the check.

### Full run

- Stage 6 shipped before the 2027-01-24 checkpoint, so the run covered every
  line from S1.1 to S6.6. Every line ran on `e79d940`, the commit `/healthz`
  showed after `dev` was merged into `main`, with CI passing on both.
- Every line passed in the columns it names: on the desktop in Brave 1.100.59
  (Chromium 158.0.8127.92), in Safari 16.0 on an iPhone 14 Pro and in Chrome
  158.0.8127.92 on a Pixel 9 Pro XL (Android 17). The run log has one row per
  device and browser.
- S2.2 used the third account and S4a.6 the second. One Render "Deploy latest
  commit" covered S2.4 on all three devices.
- S3 to S5 ran on three new "Test" applications on each device, and the S6
  lines on the seven "Test" applications from Stage 6. On the desktop,
  S5.4's file contents were checked by eye, not by a script.

### Version check

- The Atlas cluster now runs MongoDB 8.0.39 (Stage 1 recorded 8.0.37). That
  is an Atlas build with no public download: MongoDB's download server
  answers 403 for it, so `mongodb-memory-server` can't fetch it. The test pin
  (`config.mongodbMemoryServer.version` in `package.json`) and the
  `mongodb-binaries` cache key in `ci.yml` moved from 8.0.37 to 8.0.38, the
  newest public 8.0 patch. `pnpm check` and CI passed on it.

### Wipe

- After the run, the `applications` and `sessions` collections in
  `jobs_prod` were dropped from Atlas's Data Explorer, with the seven
  applications from Stage 6 and the run's "Test" applications. `jobs_dev`
  was left as it was. Every device was signed out.
- The second account was removed from `ALLOWED_EMAILS` in Render with "Save
  and deploy". The third account was never on the list. That deploy was the
  restart after the drop, and `/healthz` then answered `"db":"up"` with
  `e79d940`.
- Atlas's Indexes tab showed `_id_` and `userId_1_deletedAt_1_appliedDate_-1`
  on `applications`, and `_id_` and the TTL index `expires_1` on `sessions`.
- On the desktop, the second account got the refusal message, and the
  author's account an empty list: "No job applications yet. Add one to get
  started."

### Real use

- Real use started on 2026-12-03 (the target was 2027-01-31). From here on,
  schema changes only add fields, updates never replace a whole document,
  and an export (`GET /api/export`) is taken once a week.

### Changes to the Done check table

- S1.2's expected result is now "The sign-in page, or the list when already
  signed in, with a valid certificate.", since Stage 2 replaced the
  placeholder page the design's line expects.
- The test pin's move changes `package.json` and `.github/workflows/ci.yml`,
  which the table doesn't list.
- One Render redeploy covers S2.4 on all three devices, as in Stage 4a's
  carried-over run.
- The S3 to S5 lines make their changes on new "Test" applications and leave
  the seven from Stage 6 as they are, for the S6 lines. The new ones keep
  `sao` and `acm` out of their company, role and location, and none is left
  as Offer, so the S6 lines' expected results still hold.
- The restart after the drop is the deploy that removing the second account
  from `ALLOWED_EMAILS` starts, so the app restarts once.
- The run log rows were committed on `dev` (`dccdf23`) before the wipe,
  outside the steps' commit points, so the run was on record before the
  steps that can't be undone.

## 2026-12-03: Stage 6 results and changes to the design

Results of Stage 6's production run and of the long-press check on both
phones, and changes to the Stage 6 table in "Detailed Implementation Plan",
made during the stage.

### Production run

- The design's Stage 6 has no manual setup and no new environment
  variables. The merge deployed `1b701e5`, and `/healthz` showed it. The same
  merge brought Stage 5's results to `main`.
- `jobs_prod` held no applications after Stage 5's cleanup, so seven were
  added from the desktop before the run, one per status, each with "Test" in
  the company: `Acme Test` (Saved), then `ACME Test` (Applied),
  `São Paulo Test` (Interviewing), `Birch Test` (Offer), `Cedar Test`
  (Rejected), `Maple Test` (Withdrawn) and `Willow Test` (No response). The
  Saved and Withdrawn ones have no applied date.
- S6.1 to S6.5 passed on the desktop in Brave, in Safari 16.0 on an iPhone
  14 Pro and in Chrome 158.0.8127.92 on a Pixel 9 Pro XL (Android 17). S6.6
  passed on the desktop.
- The seven "Test" applications stay in `jobs_prod` for the full run at
  done, which uses them again. The done check drops the collections after
  that run.

### Long-press check

- On the iPhone, a long-press on a row's company opened no menu: neither
  Safari's own link menu nor the row menu. This confirms the note under "The
  Problem" in the design: on iPhone Safari the row menu can't be reached, so
  on a phone a tap on the row, then the detail page's actions, is the way to
  every action.
- On Android, Chrome opened the row menu (View, Edit, Notes and Move to
  Trash), since it fires `contextmenu` on a long-press. Nothing relies on
  it: the menu stays a desktop shortcut, and S6.6 stays desktop only.

### Acceptance checklist

The S6 lines differ from the design's wording in six places:

- S6.1 uses `São Paulo Test`, not `São Paulo Tech`, since every company in
  a production run says "Test". It checks that only that row shows, and on
  the desktop that the URL ends with `?q=sao`.
- S6.2 clears Search first and names the rows each filter keeps. It also
  opens the Offer row and goes Back, checking that the list and the filter
  are as they were: the stage goal's URL check.
- S6.3 chooses All statuses first and checks the "↑" and "↓" on the sorted
  header.
- S6.4 runs with `Acme Test` and, added after it, `ACME Test`, so
  "suggested once" checks that spellings differing only in capitals merge
  into the newer one. It types `acm`, not the start of a company: every company says "Test", and
  a datalist matches anywhere in a value (the local run found Chrome
  suggesting `Berlin` for `li`). It leaves without saving.
- S6.5 names the seven colors.
- S6.6 names the four items and where the menu opens, and checks that each
  Escape leaves a blue outline around the row, the sign that focus went back
  to its link.

### Changes to the Stage 6 table

- `StatusBadge` goes in `ApplicationFields`' Status definition, which Stage
  5 moved out of `DetailPage.tsx`, so the trash detail page shows it too and
  `DetailPage.tsx` doesn't change. `StatusBadge.test.tsx` also checks that
  the seven statuses give seven different class strings, S6.5's check in
  code.
- `dir` is literal: `asc` is A to Z, the enum order or oldest first, and
  `desc` the reverse. A header's first click gives `asc`, except Applied,
  whose first click gives `desc` (newest first, the same rows as the default
  order).
- `sortApplications` takes one `Sort` (`{ key, dir }`) or `null`, not
  separate `sort` and `dir` arguments.
- Text compares go through `compareText`, `localeCompare` with the locale
  fixed to `en`, so the order doesn't depend on the machine's locale, CI's
  included.
- Reading and writing the URL query are pure functions in `listView.ts`
  (`readListQuery`, `listSearch` and `toggleSort`), tested like the rest.
- Both routers get `useTransitions={false}`. React Router 8 otherwise
  updates the location inside `startTransition`, and a search box bound to
  the URL would then be a controlled text input updated in a transition,
  which React doesn't support.
- The toolbar shows only when there is at least one application.
- `ApplicationForm` loads `['applications']` itself, so in edit mode it asks
  after the detail. While that load is pending, or after it fails, the
  suggestions are empty, with no message. With the form asking for the list,
  the tests' `renderLoaded` queues its answer, not `renderEdit`, whose 404
  and failure tests never open the form.
- `setup.ts` stubs `showPopover` and `hidePopover` in every test with
  stand-ins that show and hide the element with an inline `display`, since
  jsdom 31.0.1 has no Popover API and its default styles hide a popover that
  isn't `:popover-open`. The close test fires the `toggle` event a browser
  fires on Escape.
- Opened from the keyboard, the menu sits under the company link, and it
  moves left or up to stay inside the window.
- `RowMenu` gets a new `key` on each opening, so a late `toggle` from the
  menu it replaced can't close the new one. Its `<ul>` is named "Actions for
  <company>".
- Move to Trash in the menu closes it on success, is disabled while pending
  and shows a failure in the menu.
- The copy is "Search" (the search box's label, with the placeholder
  "Company, role or location"), "Status filter" (the select's label), "All
  statuses", "Open", "Closed", "No applications match your filters.", "↑"
  and "↓" on the sorted header, and "View", "Edit", "Notes" and "Move to
  Trash" in the menu.

## 2026-12-02: Stage 5 results and changes to the design

Results of Stage 5's production run and of the cleanup of the "Test"
applications, and changes to the Stage 5 table in "Detailed Implementation
Plan", made during the stage.

### Production run

- The design's Stage 5 has no manual setup and no new environment
  variables. The merge deployed `6a9ec2f`, and `/healthz` showed it. The same
  merge brought Stage 4b's results to `main`.
- S5.1 to S5.5 passed on the desktop in Brave, in Safari 16.0 on an iPhone
  14 Pro and in Chrome 158.0.8127.92 on a Pixel 9 Pro XL (Android 17). On
  each device, S5.1 to S5.3 used a new application with "Test" in the
  company, two notes and a status change, which S5.3 deleted forever, and
  S5.5 used a second one with a status change.

### Cleanup

- After the runs, every application in `jobs_prod` had "Test" in the
  company: those left from Stages 3 to 4b, with their notes, and the ones
  S5.5 added. Each was deleted forever through the app: moved to Trash if it
  was still active, then deleted forever from its Trash row. A production
  export then held no applications.

### Acceptance checklist

The S5 lines differ from the design's wording in five places:

- S5.1 runs on an application with a company that says "Test", two notes
  and a status change. It opens Trash from the header and taps the row on
  its role, not its company. It also checks "In Trash since", and on the
  desktop only the date under Deleted, since Trash hides that column below
  640 px.
- S5.2 restores from the trash detail page, which opens the application's
  detail page rather than the list, then checks that the list shows it
  again. S5.5 restores from the Trash row, so both Restore buttons run in
  all three browsers.
- S5.3 copies the application's URL first, then deletes it forever from the
  trash detail page: it cancels the confirmation once before confirming, and
  checks that the confirmation names the company and role. The Trash row's
  Delete forever was checked in the local run and used again by the
  cleanup.
- S5.4 on the desktop also checks that the file leaves out deleted notes and
  the application S5.3 deleted. It relies on the "Test" applications that
  S4a.5 moved to Trash and the notes that S4b.3 deleted, which were still in
  `jobs_prod`.
- S5.5 uses a "Test" application with a status change, and also checks that
  Restore on a Trash row stays on Trash and removes the row.

### Changes to the Stage 5 table

- `TrashSummary` and `TrashedDetail` type `deletedAt` as `string`, since a
  trashed application always has one. The export type is `ExportFile`
  (`{ exportedAt: string; applications: ApplicationDetail[] }`).
- `SUMMARY_KEYS` and `DETAIL_KEYS` move from `applications.test.ts` to
  `server/test/helpers.ts`, so the trash and export tests share them.
- The server sorts the trash list, and trash mode renders it in the order it
  gets it. `ListPage` splits into `ActiveList` and `TrashList`, which share
  a `ListBody<T>` for the loading, failure, empty and table states. Trash
  mode has its own `TrashTable`, with no sort.
- `application.purged`'s `notes` counts every stored note, the deleted ones
  included, since the purge removes them all.
- `exportAll` filters on `{ userId }` alone, the one repo function that uses
  neither `active()` nor `trashed()`.
- The export uses `date` only when `parseDay()` accepts it, so an impossible
  date, a date after tomorrow in UTC or a repeated `date` falls back to the
  server's UTC date. The file is indented with two spaces, so it reads in a
  text editor. The route sets `Content-Disposition` by hand, since
  `res.attachment()` leaves a plain filename unquoted and the design names
  the quoted form.
- Bob's export is checked in `crossUser.test.ts` only, with the other
  cross-user cases, rather than in `export.test.ts`.
- After a restore or a purge, the client invalidates `['trash']` and
  `['applications']`, and after a restore from the trash detail page also
  `['application', id]`. Move to Trash now also invalidates `['trash']`.
- On the trash detail page, `leftTrash()` removes `['trash', id]` before it
  invalidates `['trash']`, which would otherwise match it and load it again,
  getting a 404. Move to Trash does the same with `['application', id]`.
- On a Trash row and on the trash detail page, both actions are disabled
  while either request is pending, and starting one clears the other's
  failure, so the latest one shows.
- Beyond the listed cases, the Trash row and the trash detail page each test
  that a failure shows its message, and the trash detail page tests that both
  buttons are disabled while Delete forever is pending. Its Delete forever
  test waits for "Trash is empty." before it counts fetches, since the Trash
  heading renders before the list's GET goes out.
- The detail page's `<dl>` moves into `ApplicationFields`, which the trash
  detail page shares, so it takes `ApplicationDetail | TrashedDetail`.
- The trash detail page says "In Trash since" and the local date under the
  role, since nothing else tells it apart from the detail page.
- Trash rows show Company, Role, Status, Deleted (from `sm` up) and the two
  buttons, stacked below `sm`.
- The copy is "Trash" (the header link and the trash list's `<h1>`), "Trash
  is empty.", "Deleted", "Restore", "Delete forever", "In Trash since" and
  "Export".

## 2026-12-02: Stage 4b results and changes to the design

Results of Stage 4b's production run and of the phone confirm check, and
changes to the Stage 4b table in "Detailed Implementation Plan", made during
the stage.

### Production run

- The design's Stage 4b has no manual setup and no new environment
  variables. The merge deployed `40eeeca`, and `/healthz` showed it. The same
  merge brought Stage 4a's results and the test-only fix `c5b8b0c` to
  `main`.
- S4b.1 to S4b.3 passed on the desktop in Brave, in Safari 16.0 on an iPhone
  14 Pro and in Chrome 158.0.8127.92 on a Pixel 9 Pro XL (Android 17), on an
  application with "Test" in the company. Its notes, the deleted ones
  included, stay in `jobs_prod` with it until Delete forever arrives in
  Stage 5.

### Phone confirm check

- The design's rule that confirmations use `window.confirm()` depends on it
  working on both phones, which S4b.3 checks. In iPhone Safari and in
  Android Chrome, Delete opened the browser's own dialog with "Delete this
  note? It disappears from the app.", Cancel kept the note, and OK deleted
  it. The rule stands.

### Acceptance checklist

The S4b lines differ from the design's wording in three places:

- S4b.1 runs on an application with a company that says "Test", and also
  checks that each note shows its local time.
- S4b.2 checks the new text as well as "edited".
- S4b.3 first cancels the confirmation (the note stays), then confirms, so
  each phone checks both answers to `window.confirm()`.

### Changes to the Stage 4b table

- `disconnectTestDb()` waits for each model's `init()` before
  `dropDatabase()`. Mongoose creates each model's collection and indexes in
  the background on connect, and one that lands after the drop recreates the
  database. This is a test-only fix (`c5b8b0c`), after a `helpers.test.ts`
  failure in CI on `59e021f`, and it went on `dev` before the Stage 4b work.
- The note body checks live in `notesRoutes.ts` (`readNoteBody`), with
  `normalizeInput`'s shape and messages: 400 "Check the fields", with
  `fields.body` set to "Required" (missing, or empty after trimming), "Must
  be text" or "At most 2,000 characters" (counted after trimming). Any other
  key gets "Not allowed", and a body that isn't a JSON object gives "Invalid
  request body".
- The notes subschema keeps only `required` on `body`, since the note routes
  are the only way a note is written.
- A note id in upper-case hex is accepted, since the query casts any hex
  case, and `pickNote` compares ids in lower case. Before that, an upper-case
  id saved the edit and then answered 404.
- The server sorts the notes, and `NotesPanel` renders them in the order it
  gets them.
- Save on an unchanged edit compares the trimmed text with the stored body,
  as the server would store it.
- `setup.ts` stubs `window.confirm` before each test with
  `vi.fn(() => true)`, and a test that cancels sets its return to `false`.
- For `#notes`, `focus()` on the notes section also scrolls it into view, so
  there is no `scrollIntoView`. The section has `focus:outline-none`, since
  the browser drew a focus ring around the whole section (`4eb06cb`, after
  the local check).
- A note change bumps the application's `updatedAt`, so the detail page keys
  `QuickStatus` on the stored status and applied date instead of
  `updatedAt`. A note change no longer resets a status that was picked but
  not saved.
- The copy is "Notes" (the section's `<h2>`), "New note" and "Add note", "No
  notes yet.", "Edit" and "Delete" on each note, "Edit note", "Save" and
  "Cancel" in the inline editor, and "edited".

## 2026-11-28: Stage 4a results and changes to the design

Results of the phone runs carried over from Stages 2 and 3, Stage 4a's
production run, and changes to the Stage 4a table in "Detailed Implementation
Plan", made during the stage.

### Carried-over phone runs

- Before the merge, S2.1 to S2.4 and S3.1 to S3.3 passed on production
  `97f27d0` in Safari 16.0 on an iPhone 14 Pro and in Chrome
  158.0.8127.92 on a Pixel 9 Pro XL (Android 17). This closes the iPhone
  Safari and Android Chrome runs deferred from Stages 2 and 3.
- S2.2 used the third account. For S2.4, one Render "Deploy latest commit"
  (which redeployed `97f27d0`) covered both phones, and both stayed signed in.

### Production run

- The design's Stage 4a has no manual setup and no new environment
  variables. The merge deployed `fdee207`, and `/healthz` showed it.
- S4a.1 to S4a.7 passed on the desktop in Brave, and on the same iPhone
  Safari and Android Chrome. The applications S4a.4 adds stay in
  `jobs_prod`, with "Test" in the company, until Delete forever arrives in
  Stage 5.

### Acceptance checklist

The S4a lines differ from the design's wording in four places:

- S4a.1 taps the row on its role, not its company, so it checks that the
  company cell's link is stretched over the whole row.
- S4a.2 turns the phone sideways before checking the list, since the list
  hides Location below 640 px.
- S4a.4 and S4a.5 use a company that says "Test".
- S4a.6 first copies the URL of one of the author's applications, then signs
  in with the second account and opens it.

### Changes to the Stage 4a table

- The applied date rule also runs in the create form, since the form's
  status select has one change handler for both modes.
- The detail page shows every field, with "Not set" for an empty one.
- `formatTime(iso)` gives `Nov 14, 2026, 11:30 PM` (`en-US`,
  `dateStyle: "medium"`, `timeStyle: "short"`, in the browser's zone).
- The quick status control's Save is enabled only when the status or the
  date differs from the stored one, and its PATCH holds only what changed.
- A PATCH of `{}` gives 200 with the document unchanged, a test the design
  doesn't list.
- After a PATCH, the client invalidates `['applications']` and
  `['application', id]`. After Move to Trash, it removes
  `['application', id]` and invalidates `['applications']`. `['trash']`
  joins in Stage 5, the first stage that has it.
- The edit form shows a load failure other than a 404 with its message and
  "Try again", as the detail page does. Its change check compares against
  the values the form opened with, so a refetch while editing never adds an
  untouched field to the PATCH.
- The copy is "Edit application" (the edit form's `<h1>`), "Edit" and "Move
  to Trash" (the detail page's actions), "Save status" (the quick status
  control) and "Timeline" (its `<h2>`).
- Both `health.test.ts` cases wait for the session store's `expires_1` TTL
  index before they disconnect. connect-mongo builds that index in the
  background, and a disconnect that cuts it off leaves an unhandled
  rejection, which Vitest reports as an error. This is a test-only fix: the
  degraded case came first, then the db up case after the same failure in
  CI on `2062e47`. The other test files disconnect in `afterAll`, after the
  index is built.

### Known gaps

No change is planned for these:

- After a quick status save, Save is enabled for a moment, until the
  refetch lands.
- After an edit save, the detail page shows the old values for a moment,
  until the refetch lands.

## 2026-11-26: Stage 3 results and changes to the design

Results of Stage 3's production run, and changes to the Stage 3 table in
"Detailed Implementation Plan", made during the stage.

### Production run

- The design's Stage 3 has no manual setup and no new environment variables,
  so the only manual work was the local check and the checklist.
- The merge deployed `97f27d0`, and `/healthz` showed it.
- S3.1 to S3.3 passed on the desktop in Brave. The applications they added
  stay in `jobs_prod`, with "Test" in the company, until Delete forever
  arrives in Stage 5.
- No iPhone or Android device was available. The iPhone Safari and Android
  Chrome runs of S2.1 to S2.4 (carried over from Stage 2) and of S3.1 to S3.3
  move to before Stage 4a's merge to `main`, against the production commit
  `97f27d0`. Stage 3 merged after its desktop checks alone.

### Changes to the Stage 3 table

- The field messages in `MESSAGES` are "Required", "At most {n} characters",
  "Not allowed", "Must be text", "Must start with http:// or https://", "Not
  a valid option", "Use a real date (YYYY-MM-DD)" and "Can't be in the
  future".
- A 400 with `fields` has the `error` "Check the fields", which is
  `MESSAGES.checkFields`, since `input.ts` and `errors.ts` both send it. A
  body that isn't a JSON object gets "Invalid request body".
- `client/src/api.ts` uses the shared `ApiErrorBody` instead of its own
  `ErrorBody`.
- `normalizeInput` also refuses an empty or `null` status with "Required";
  an absent one keeps the schema's default.
- A history entry's `status` has no `enum` of its own, since it is always
  copied from a status that has just passed validation, and an `enum` there
  would also report a bad status as `statusHistory.0.status`.
- `trashed()` waits for Stage 5 and `formatTime()` for Stage 4a, the first
  stages that use them.
- Stage 3's closing docs commit stays on `dev` until Stage 4a's merge, so it
  doesn't trigger a deploy.

## 2026-11-24: Stage 2 results and changes to the design

Results of Stage 2's manual setup, header check and production run, and
changes to the Stage 2 table in "Detailed Implementation Plan", made during
the stage.

### Google Cloud

- Google publishes an External consent screen only with a homepage and a
  privacy policy URL, which the design's manual setup doesn't list. The
  homepage is `https://jobs.<domain>`. The privacy policy is a static
  `privacy.html` on the root domain, uploaded through cPanel outside the
  repository, and the root domain is an authorized domain. With only the
  `openid` and email scopes and no logo, publishing needed no verification.
- The OAuth client has a fourth authorized JavaScript origin,
  `http://localhost:3000`, so the built server's CSP and COOP can be checked
  locally before deploying.

### Security headers

- The CSP and COOP already matched Google Identity Services' setup guide:
  `https://accounts.google.com/gsi/` in `script-src`, `frame-src`,
  `connect-src` and `style-src` covers the library, its styles and FedCM's
  `fedcm.json`, and COOP is `same-origin-allow-popups`.
- `Referrer-Policy` is `strict-origin-when-cross-origin`, as the guide
  recommends, not helmet's default `no-referrer`, which hides the page's
  origin from Google's button.
- Google's library styles its placeholder button with a `<style>` tag and
  `style` attributes, which `style-src` blocks, so its logo flashed at full
  width before the button's iframe arrived. `GoogleButton` sizes any `svg`
  in its container to 18px, and `style-src` stays without
  `'unsafe-inline'`.
- The other console lines in the local check are harmless: a 401 from
  `GET /api/me` while signed out, Brave blocking `play.google.com/log`, and
  COOP's report-only "would block" from Google's popup.

### Production run

- `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `ALLOWED_EMAILS` and `APP_ORIGIN`
  were added in Render with "Save only" before the merge. The merge deployed
  `25b7557`, and `/healthz` showed it.
- S2.1 to S2.4 passed on the desktop and on a Pixel 9, both in Brave. The
  session survived a manual redeploy on both.
- No iPhone was available, and the Pixel 9 ran Brave, not Chrome. The
  iPhone Safari and Android Chrome runs of S2.1 to S2.4 come before Stage 3's
  merge to `main`, as a step in Stage 3's list.

### Changes to the Stage 2 table

- `createApp({ config, logger, verifyIdToken })` keeps Stage 1's logger
  input.
- Tests build the app with `makeTestApp()` after `connectTestDb()`, because
  the session store takes the connected client.
- Three tests the design doesn't list: an `app.test.ts` case where a POST
  with no `Origin` gets 403 (it proves the write guard is mounted),
  `SignedOutBanner.test.tsx`, and an `App.test.tsx` case for a failed
  `GET /api/me`.
- When `GET /api/me` fails with anything but a 401 and there is no session
  data yet, App shows "Couldn't reach the server." with a "Try again"
  button.
- `client/src/types/env.d.ts` types `import.meta.env.GOOGLE_CLIENT_ID`.
- A sign-in failure other than a 403 counts as `"failed"`, not only a 401.
- Neither `auth.signin` nor `auth.refused` logs the email.
- When a refetch of `['me']` gets a 401 after sign-in, the query function
  returns what `markSignedOut()` left, so a session that ends shows the
  banner, not the sign-in page.
- `signOut()` sets `['me']` to `null` and removes every other query, rather
  than clearing the cache: `clear()` would also remove `['me']` and leave the
  mounted hooks showing the email. A failed `POST /auth/logout` makes
  `signOut()` throw and change nothing, since the cookie may still be valid.
- From step 3.1 on, Claude writes the files the table marks "Typed", test
  first, and the author reviews each diff before its commit point.

### Tooling

- `pnpm why mongodb` shows a second driver, 7.5.0, used only by
  `mongodb-memory-server-core` (a dev dependency). connect-mongo, Mongoose
  and the app share 7.8.0.
- `client/vite.config.ts` sets port 5173 with `strictPort`. When 5173 was
  taken, Vite moved to 5174, and the write guard refused that `Origin` with
  a 403, which the sign-in page showed as "not allowed".
- Stage 2's closing docs commit stays on `dev` until Stage 3's merge, so it
  doesn't trigger a deploy.

## 2026-11-20: Stage 1 results and changes to the design

Results of Stage 1's manual setup and vendor checks, and changes to the
Stage 1 table in "Detailed Implementation Plan", made during the stage.

### Hosting

- Render web service on the Free plan in Virginia, set up as the design
  lists, with Atlas's Free cluster on AWS `us-east-1`. The cluster runs
  MongoDB 8.0.37, the version pinned in `package.json` and `ci.yml`.
- Render installs Node 24.22.3 from `.node-version`, and its Corepack runs
  pnpm 12.18.0, so the build needs no `npm install -g pnpm@12.18.0`
  fallback.
- Free instances get Render's health check: while the instance runs,
  `Render/1.0` requests `/healthz` every 5 seconds. Health checks don't keep
  the instance awake; it still spins down 15 minutes after the last request.
- The first deploy failed with `MongoServerError` "bad auth" (the
  `jobs-prod` password in `MONGODB_URI` didn't match Atlas). Startup exited
  with code 1 and Render marked the deploy failed, so connecting before
  listening kept the bad setting from going live. Resetting the `jobs-prod`
  password fixed it.

### Domain

- `jobs.<domain>` is a CNAME in cPanel's Zone Editor to
  `<service>.onrender.com`, with a Google Trust Services certificate. The
  domain has no `CAA` or `AAAA` records.
- The zone had a stray `A` record for `jobs`, removed before the CNAME was
  added. The first CNAME pointed to itself and was corrected.
- Windows' DNS cache kept serving the old `A` record for a while;
  `ipconfig /flushdns` cleared it.

### Idle write

Stage 1's manual step 5 gave the first outcome: the app's JSON 404, after a
delay. Render held the write until the app woke, so a Save after a sleep
only takes longer.

- On 2026-11-20 (UTC), the instance spun down at 13:49:02 (the last health
  check). The write left at 13:51:53, Render started the app at 13:52:03,
  the app logged `server started` at 13:52:08 and the request at 13:52:11,
  and curl got the 404 after 17.7 seconds. The wake took about 18 seconds,
  not the minute the design estimates.
- The write reached the app once and got JSON, not Render's loading page.
  curl sends `Accept: */*`, as `fetch()` does by default, so the sentence in
  "Client" about a Save getting the loading page doesn't apply. The rest of
  the failed-write rule stays: writes never retry, and Save stays disabled
  while its request is pending, which after a sleep is about 18 seconds.
- Two earlier tries (01:47 and 13:04 UTC) got an instant 404 because the
  instance was awake: scanner requests to `/` and `/auth` woke it 10 times
  overnight. Health checks run only while the instance is up, so it is
  asleep once `/healthz` lines stop in Render's live log. The third try
  waited for that.

### Changes to the Stage 1 table

- `createApp({ config, logger })` takes the logger as an input, so tests
  pass a silent one.
- Three tests the design doesn't list: `server/test/errors.test.ts` (the
  error handler), `server/test/helpers.test.ts` (`assertTestUri`) and
  `client/src/test/setup.guard.test.ts` (the shared query client's test
  setup: no retries, and an empty cache in each test).
- The error handler answers a 4xx error whose status is 404 with
  `"Not found"`, not `"Invalid request body"`.
- `index.html`'s `<title>` is the app's name, Job Applications Tracker.
- `mongodb` is a direct dependency on Mongoose's range (`~7.8.0`), so the
  app has one copy of the driver.

### Tooling

- A `check` script runs `lint`, `format`, `typecheck`, `test` and `build`
  in CI's order.
- `server/test/tsconfig.json` only extends `tsconfig.test.json`. VS Code
  finds only files named `tsconfig.json`, so this file makes the editor
  check test files with the same settings and files as the CLI.
- Stage 1's closing docs commit stays on `dev` until Stage 2's merge, so it
  doesn't trigger a deploy.

## 2026-11-17: soft target dates per stage

Each stage has a target date for being deployed with its checklist lines
passing. The targets are soft: missing one means re-planning the stages left,
not cutting scope. The two checkpoints under "Risks and Mitigations" in the
design (2027-01-17 and 2027-01-24) stay the only rules that cut scope.

| Stage | Target |
| --- | --- |
| 0 | 2026-11-19 (CI passing, merged into `main`) |
| 1 | 2026-11-28 |
| 2 | 2026-12-07 |
| 3 | 2026-12-15 |
| 4a | 2026-12-22 |
| 4b | 2026-12-30 |
| 5 | 2027-01-10 |
| 6 | 2027-01-22 |
| Full checklist run | 2027-01-24 to 2027-01-31 |

Stage 5's target leaves a week before the 2027-01-17 checkpoint.

## 2026-11-17: Stage 0 changes to the design

Changes to the Stage 0 table in "Detailed Implementation Plan", made during
the stage.

### Files

- The root `.gitignore` also ignores `*.local` (Vite's `.env.local` files).
  The template's `client/.gitignore` was merged into it and deleted.
- `client/public/` is gone, including the Vite-logo favicon and its `<link>`
  in `index.html`.
- `App.tsx` returns `null` in Stage 0, so Stage 1's test fails first.
- `package.json` has no `license` field (all rights reserved).

### Tooling

- pnpm 12.18.0 is installed globally with `npm i -g pnpm@12.18.0`, not with
  `npm install -g pnpm` and a switch to the `packageManager` version: on
  Windows, pnpm 10 downloads pnpm 12 without running its install script, and
  the result can't start. The README has the fix.
- Prettier is pinned to an exact version (`--save-exact`), as its install
  guide recommends, because patch releases can change formatting.
- `server/tsconfig.json` also sets `"lib": ["es2023"]`, so DOM globals don't
  type-check in server code (the template's `tsconfig.node.json` does the
  same). It keeps `tsc --init`'s `isolatedModules`,
  `noUncheckedSideEffectImports`, `moduleDetection: "force"` and
  `skipLibCheck`, and drops the rest of its extras (source maps,
  declarations, `jsx`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`), so `shared/` type-checks the same way on
  both sides.

### Moved to Stage 1

- `config.mongodbMemoryServer` in `package.json`, added when
  `mongodb-memory-server` is installed.
- The `~/.cache/mongodb-binaries` cache step in `ci.yml`, so its key can use
  the pinned mongod version.

### Acceptance checklist

- In the steps table, the device columns say where a step is run ("yes" or
  "—"). Results go only in the run log, one row per device and browser in
  each run.
