# Job Applications Tracker: Android app with offline sync

*   **Author:** Flavio Pereira
*   **Status:** Proposed
*   **Date:** 2026-12-03
*   **Builds on:** `docs/designs/job_applications_tracker_design.md` (the web
    app, its API and its data model), which stays the source of truth for
    everything this design does not change. `docs/decision-log.md` records
    changes made after this design.

--------------------------------------------------------------------------------

## Overview

The job applications tracker runs as a web app at `https://jobs.<domain>`,
with real data since 2026-12-03. This design adds a second client: an Android
app built with React Native and Expo. It does everything the web app does, and
it keeps working with no network connection.

The phone keeps its own copy of the user's applications in a SQLite database.
Every screen reads that copy, so the app opens and works at once, with or
without a signal and while Render's free instance wakes up. Every change the
user makes is written to the local copy and to a queue of operations. A sync
engine sends the queue to the server and brings back what changed elsewhere,
in one request.

The server stays one Express service on Render, serving the web app and the
API from one origin. It gains three things, all additive:

1.  **Phone sign-in:** the phone gets a Google ID token on the device and
    trades it for a long random bearer token. The server checks the ID token
    exactly as it does for the web app.
2.  **A sync endpoint:** `POST /api/sync` applies a batch of queued operations,
    then returns every application changed since the phone's last sync.
3.  **Merge rules:** each operation changes one thing (one field, one status,
    one note), so edits made on the web and on the phone combine field by
    field. When both sides changed the same field, the change the server gets
    last wins, and the other value is kept on the application and shown on
    the phone.

The web app keeps its cookie sessions, its write guard and its behavior. The
iPhone keeps using the web app (see "Non-Goals").

**Proposed solution, in short:** an Expo app in `mobile/`, sharing `shared/`
with the server and the web client; a local SQLite database holding the last
server copy of each application plus an operation queue, with the screen state
computed from both; one sync request that pushes the queue and pulls changes;
and a build order that puts the risky parts (the Expo workspace, Google
sign-in on Android, the first sync) in the first three stages.

## The Problem

The web app works on a phone browser, but it needs a connection for every
screen and every save. Job search work happens away from a desk: on a train,
in a waiting room, right after a call. There, the signal is weak or missing,
and Render's free instance can take about a minute to wake up. A note typed
after an interview can be lost if the save fails.

The author also wants a native Android app, built with the same care as the web
app, as part of the project.

Fixed constraints:

*   **Real data.** `jobs_prod` holds real applications. Every server change
    only adds fields, collections and routes. Nothing is renamed or removed,
    and the web app keeps passing its tests and its checklist.
*   **Free hosting and tools.** Render's free tier (sleeps after 15 minutes,
    about a minute to wake), Atlas's free cluster, EAS Build's free plan, and
    no paid developer accounts.
*   **A Windows computer.** iOS builds for a device need either a Mac with
    Xcode or the paid Apple Developer Program. Neither is available, so the
    app targets Android only.
*   **Small scale.** One user plus one test account, a few hundred
    applications, one or two phones.
*   **A fixed date.** Done by 2027-02-28, with a checkpoint on 2027-02-14 (see
    "Risks and Mitigations").

## Goals

Each goal has a check that decides whether it is met.

1.  **Done by 2027-02-28.** The server changes run on Render with CI passing
    on the commit `/healthz` reports. A preview APK built by EAS from that
    commit is installed on the author's Android phone. The whole mobile
    checklist (`docs/mobile-acceptance-checklist.md`) passes on production,
    and the web regression lines pass on desktop. The run is logged with its
    date, commit, APK build id and a result per step.
2.  **Parity with the web app.** Every action the web app offers works in the
    Android app: sign in and out; list with search, status filter and sort;
    badges; detail with timeline; add and edit with the same field rules,
    autocomplete and bullet cleanup; quick status change with the applied
    date rule; notes; Move to Trash; Trash with Restore and Delete forever;
    Export; and a row menu (long-press on the phone). Each has a checklist
    line.
3.  **Works offline.** With the phone in airplane mode, every action except
    sign-in and Export works, and its result shows at once. Once the phone is
    back online, the changes reach the server without the user doing
    anything. A checklist line covers each kind of change.
4.  **No change is lost without a trace.**
    *   A queued change stays on the phone until the server confirms it,
        through app restarts, phone restarts and an expired sign-in.
    *   Sending a change twice has the same effect as sending it once.
    *   When the web and the phone change the same field, the losing value is
        kept on the application and shown on the phone, with a way to switch
        to it.
    *   A change the server refuses (for example, an edit to an application
        deleted forever on the web) moves to a "Sync problems" list that shows
        what was refused and why.
5.  **The web app does not change for the user.** Its tests pass unchanged,
    except where an added response field is asserted, and the web regression
    lines listed in "Done check" pass on desktop at done.
6.  **Same access rules as the web app.** Only accounts on `ALLOWED_EMAILS` get
    a token. The allowlist is checked on every request, so removing an email
    ends that account's phone access too. Another user's id, a missing id and a
    malformed id give the same result. Every sync operation has an automated
    cross-user test.
7.  **The code is written test first.** Generated files (the Expo template,
    `eas.json`) are reviewed line by line. Every feature starts with a failing
    test. The sync engine and the merge rules have the most tests, because they
    protect real data.

## Non-Goals

*   **iOS.** No iOS build and no iPhone install. The iPhone keeps the web app.
    The code stays cross-platform where it costs nothing, so iOS can be added
    later.
*   **App stores.** No Play Store listing. The APK is installed by hand.
*   **Expo Go.** The app needs a development build (Google sign-in is a native
    module).
*   **Sync while the app is closed.** Sync runs while the app is open. No
    background tasks and no push notifications.
*   **Real-time updates.** No websockets. A change on the web reaches the phone
    at the phone's next sync.
*   **Offline web app.** The web app stays online only. No service worker.
*   **Showing conflicts on the web.** The web app ignores the new `conflicts`
    field; the phone shows and resolves them.
*   **A list of signed-in phones with revoke.** A lost phone is cut off by
    deleting its device document in Atlas or by removing the email from
    `ALLOWED_EMAILS` (see "Security and privacy").
*   **Encrypting the local database.** Android's app sandbox and file-based
    encryption protect it (see "Security and privacy").
*   **End-to-end device tests** (Maestro, Detox). The manual checklist covers
    the device; automated tests cover the logic.
*   **Over-the-air updates** (EAS Update). Each stage ships as a new APK.
*   **Queue compaction.** Operations are sent as queued, even when a later one
    makes an earlier one pointless.
*   **Tablet layouts and a dark theme.**

## Future Improvements

*   **iOS**, once an Apple developer account is worth paying for: an EAS iOS
    build, TestFlight, and an iOS client in the sign-in module.
*   **Conflicts on the web:** show and resolve `conflicts` on the web detail
    page too.
*   **Base values on web edits:** the web form already sends only the changed
    fields. Sending the value each field had when the form opened would let
    the server record a conflict when a web save overwrites a phone change, as
    it does the other way round.
*   **A devices page** listing signed-in phones, with a revoke button.
*   **EAS Update** for JavaScript-only fixes without a new APK.

## Open Questions

No design questions are open. The four questions raised in the draft were
decided by the author on 2026-12-03 (see "Decided after the draft" under
"Decisions").

Vendor facts checked during the build:

*   That Expo SDK 58 runs from a pnpm workspace with isolated installs and
    resolves `shared/`'s `.js` import specifiers to `.ts` files, under Metro
    and under Jest (Stage M0).
*   That Hermes on Android supports what the shared code uses:
    `String.prototype.normalize`, `\p{M}` in regular expressions,
    `localeCompare` with `sensitivity`, `Intl.DateTimeFormat` with
    `timeZone`, and `Array.prototype.toSorted` (Stage M0's runtime check).
*   That Render's build can install the root package without `mobile/`'s
    dependencies (Stage M0).
*   That an ID token from Credential Manager, requested with the web client
    id as server client id, carries the web client id as its audience, so the
    current verifier accepts it unchanged (Stage M1).
*   EAS's free plan build allowance (Stage M0; sources disagree, about 30 a
    month).

## Decisions

### Made before this draft (2026-12-03)

| Topic | Decision |
| --- | --- |
| Scope | Full parity with the web app, including Trash, Restore, Delete forever and Export. |
| Platform | Android only. The iPhone keeps the web app. |
| Offline | Full offline use with sync, not online only and not a read-only cache. |
| Code location | An Expo app in `mobile/`, a pnpm workspace package in this repository, importing `shared/`. |
| Conflicts | Per-field merge. The phone queues one operation per change; the same field changed on both sides is a clash, the change the server gets last wins, and the losing value is kept and shown on the phone. |
| Local store | `expo-sqlite`, with a sync protocol written for this app. |
| Phone auth | A long random bearer token after Google sign-in; the server stores only its hash; the phone keeps it in SecureStore. The web cookie and write guard stay. |
| Build order | Risky parts first: workspace and runtime, then sign-in, then pull sync, then the operation queue, then one feature per stage, each working offline from its first day. |
| Target | Done by 2027-02-28. |
| Tests | Jest through `jest-expo` with React Native Testing Library in `mobile/`; Vitest stays for the server, the web client and `shared/`. |
| Builds | EAS cloud builds; the APK is installed by hand; day-to-day work runs a development build on the phone against the computer over Wi-Fi. |
| Process | This design document only, without a separate brief or review round. |

### Decided after the draft (2026-12-03)

| Topic | Options | Decision | Reason |
| --- | --- | --- | --- |
| Google sign-in on Android | The free `@react-native-google-signin` module ("Original"), its paid Credential Manager version ("Universal"), or a local module | **A local Expo module** in `mobile/modules/google-sign-in/`, about 80 lines of Kotlin, calling Android's Credential Manager ("Sign in with Google") with the web client id as the server client id, and returning the ID token | The Original module is built on Google's legacy Android sign-in SDK, which Google has deprecated and may remove from Play Services. The local module needs no paid package and no deprecated SDK. |
| Status changed on both sides | The general rule (the change the server gets last wins), or the timeline | **The newest action wins.** Each status change carries the time the user made it, the history stays in time order, and the current status is the newest entry's | Under the general rule, an old offline status change synced late would replace a newer one made on the web. Here nothing is lost: the older change still shows in the timeline. |
| Styling | NativeWind (Tailwind classes on React Native), or `StyleSheet` | **React Native's `StyleSheet`**, with the badge colors and spacing in one theme file | No build-time dependency to keep in step with Expo. |
| The web client's list logic | Copy it into `mobile/`, or share it | **Move** `client/src/lib/listView.ts`, `distinctValues.ts`, `appliedDateRule.ts` and `confirmText.ts`, with their tests, **to `shared/`**, and import them from both clients | One copy of each rule, as `shared/bullets.ts` already is. The files are pure TypeScript and covered by tests. |

### Decided during Stage M1 (2026-12-10)

| Topic | Options | Decision | Reason |
| --- | --- | --- | --- |
| App metrics | None, or Expo Observe | **Expo Observe** (`expo-observe`): time to first render and time to interactive at start, and per-route timings through its Expo Router integration. No network traces. Only release builds (the preview APK) send. | Measures the open-time target under "Performance and limits" on the author's phone, with no server of our own. The Free plan covers 100,000 events a month. |

### Choices made in this draft

*   **One sync request.** `POST /api/sync` pushes queued operations and pulls
    changes in one round trip. A cold start costs one wait, not two, and the
    phone never sees its own pushed change missing from the pulled copy.
*   **The phone stores the server's copy and the queue, not a merged row.** The
    screen state is the last server copy with the queued operations replayed
    on top. A pull replaces server copies; queued operations are never lost or
    rewritten by a pull.
*   **One operation per field.** A form save that changes three fields queues
    three operations. Merging is per field anyway, and the largest operation
    (a 10,000-character field, with its old and new value) stays under the
    server's existing 100 KB JSON body limit, so the body parser doesn't
    change.
*   **Duplicate detection by sequence number.** Each operation gets the next
    number from a SQLite `AUTOINCREMENT` column, which never reuses a number.
    The server keeps the highest number it has applied for each phone and
    skips anything at or below it. Every operation is also written so that
    applying it twice changes nothing, which covers a crash between applying
    an operation and recording its number.
*   **Ids made on the phone.** New applications and notes get a MongoDB
    ObjectId generated on the phone, so later queued operations can refer to
    them before the server has seen them.
*   **Deleted-forever detection without tombstones.** Each sync response lists
    the ids of all the user's applications (a few hundred at most, about 10 KB).
    The phone drops any server copy whose id is missing and has no queued
    operation. No tombstone collection, and no retention window to get wrong.
*   **Pull with an overlap.** The phone sends back the server time from its
    last sync; the server returns every application updated in the two minutes
    before that time or later. A write that started before one sync and
    finished after it is caught by the next. Getting a document twice is
    harmless.
*   **Operations apply to trashed applications too.** An edit made offline to
    an application that was meanwhile moved to Trash on the web is kept; it
    shows when the application is restored.
*   **Times from the phone are clamped.** An operation carries the time the user
    made it. The server clamps it between the application's `createdAt` and
    the server's current time, so a wrong phone clock can't write a future
    date or a date before the application existed.
*   **Expo Router** for screens, as the Expo template sets it up; file-based
    routes, like the web app's route table.
*   **TanStack Query over the local database.** Screens read through
    `useQuery` hooks whose query functions read SQLite. A local write or a
    finished sync invalidates them. The web app uses the same library against
    the API.
*   **Two app variants.** A development variant (its own package name, allowed
    to call the computer over plain HTTP) and a preview variant (HTTPS to
    production only). Both can be installed side by side.
*   **The API address is not in the repository.** It comes from
    `EXPO_PUBLIC_API_URL`, set in `mobile/.env.local` for development and in
    EAS's environment variables for the preview build, as the web design keeps
    the real host out of committed files.

## Critical User Journeys (CUJs)

### CUJ M1: First sign-in on the phone

*   **Given**: the APK is installed, the phone is online, Render is asleep.
*   **When**: the user taps "Sign in with Google" and picks their account.
*   **Then**: the app shows "Waking server…", then the list, filled by the
    first sync. An account not on the list sees the same refusal message as
    the web app and no data.

### CUJ M2: Add an application on a train

*   **Given**: the phone is offline.
*   **When**: the user adds an application, then changes its status to
    Applied.
*   **Then**: it shows at once in the list with today's date, and the sync bar
    says "2 changes waiting". When the phone is online again and the app is
    open, the bar shows "All changes synced" within a few seconds (or after
    the server wakes), and the application shows on the web.

### CUJ M3: A note right after an interview

*   **Given**: the phone has no signal.
*   **When**: the user opens an application and adds a note.
*   **Then**: the note shows at once, newest first. Closing the app and
    restarting the phone don't lose it; it reaches the server at the next sync.

### CUJ M4: The same field on both sides

*   **Given**: the phone is offline. On the web, the user changes an
    application's location to "Lisbon".
*   **When**: on the phone, they change the same location to "Remote", then go
    online.
*   **Then**: the location is "Remote" everywhere. The phone's detail page
    shows a notice: "Location was also changed elsewhere to Lisbon", with "Use
    Lisbon" and "Dismiss".

### CUJ M5: Deleted forever on the web while edited on the phone

*   **Given**: the phone is offline and the user edits an application's next
    step.
*   **When**: on the web, the same application is moved to Trash and deleted
    forever; then the phone goes online.
*   **Then**: the application disappears from the phone. "Sync problems (1)"
    shows the refused edit with the text that was typed, so nothing vanishes
    silently.

### CUJ M6: Trash and Export on the phone

*   **Given**: the phone is online.
*   **When**: the user restores an application from Trash, deletes another
    forever after confirming, then taps Export.
*   **Then**: the restored one is back in the list with its notes and history,
    the other is gone everywhere, and Android's share sheet offers the file
    `job-applications-<today>.json` (to save to Files or Drive).

### CUJ M7: Sign-in expired while offline changes wait

*   **Given**: the phone holds queued changes, and its token has expired.
*   **When**: the phone syncs.
*   **Then**: the app shows "Signed out. 3 changes are waiting; sign in to send
    them." The data and queue stay. After signing in with the same account,
    the changes are sent. Signing in with another account asks first, because
    it erases the local copy and the waiting changes.

### CUJ M8: Access removed

*   **Given**: the second account is signed in on a phone.
*   **When**: its email is removed from `ALLOWED_EMAILS`.
*   **Then**: the next sync gets a 401, and the app shows the sign-in screen.
    The token no longer works.

## Technical Plan (Architecture)

### System overview

```
 Android phone (Expo app, Hermes)                 Desktop / iPhone browser
 +------------------------------------+           +----------------------+
 | screens (Expo Router)              |           | React web app        |
 |   | useQuery / mutations           |           | (unchanged)          |
 | local store (expo-sqlite)          |           +----------+-----------+
 |   server_copies | outbox | problems|                      | cookie `sid`
 | sync engine ---- POST /api/sync ---+---+                  | + Origin check
 | sign-in module (Credential Manager)|   | Authorization:   |
 +------------------------------------+   | Bearer <token>   |
                                          v                  v
                    https://jobs.<domain>  (Render free web service, Node 24)
                    Express 5: /auth (web + mobile), /api (cookie or bearer),
                               /api/sync (bearer only), static web app
                                          |
                                MongoDB Atlas (jobs_prod)
                    applications (+ conflicts) | sessions | mobiledevices
```

### Repository layout

```
mobile/                      Expo app, pnpm workspace package "mobile"
  app/                       Expo Router screens
    _layout.tsx              providers, sync bar, signed-in gate
    sign-in.tsx
    index.tsx                list
    new.tsx
    applications/[id]/index.tsx   detail
    applications/[id]/edit.tsx
    trash/index.tsx
    trash/[id].tsx
    sync-problems.tsx
  src/
    api.ts                   fetch with bearer token and timeout
    auth/                    token storage, sign-in flow
    db/                      SQLite adapter interface, expo adapter, schema
    store/                   server copies, outbox, visible state, queries
    sync/                    sync engine, scheduler, status
    components/              rows, badge, quick status, notes, timeline, menus
    theme.ts
  modules/google-sign-in/    local Expo module (Kotlin): Credential Manager
  test/                      Node SQLite adapter, fakes
  app.config.ts  eas.json  jest.config.js  tsconfig.json  package.json
shared/
  sync.ts                    operation and sync types, applyOp (new)
  listView.ts  distinctValues.ts  appliedDateRule.ts  confirmText.ts
                             (moved from client/src/lib)
server/src/
  auth/mobile.ts             POST /auth/mobile/google, /auth/mobile/logout
  auth/devices.ts            mobiledevices model and token helpers
  sync/routes.ts             POST /api/sync
  sync/apply.ts              one function per operation type
docs/mobile-acceptance-checklist.md
```

The root package stays as it is: the server and the web client keep sharing the
root `package.json`. `pnpm-workspace.yaml` gains `packages: [mobile]`, so
`mobile/` has its own `package.json` with the React and React Native versions
Expo pins, installed in `mobile/node_modules`.

### Server changes

All changes add fields, a collection and routes. No field is renamed or
removed, and no existing document needs a migration.

#### Data model

*   **`applications.conflicts`** (new, default `[]`):
    `[{ _id, field, noteId?, kept, other, at }]`. `field` is one of the eleven
    writable fields except `status`, or `"note"` with `noteId`. `kept` is the
    value that won, `other` the value it replaced. Old documents have no
    `conflicts`; the schema default and the `toJSON` transform give `[]`.
*   **`statusHistory` stays sorted by `changedAt`.** The web app's PATCH still
    appends an entry with the server's time, which is always the newest. A
    phone's status operation may insert an entry earlier in the list (see
    "Decided after the draft").
*   **`createdAt` and note `createdAt`** may come from a phone operation (its
    clamped time) instead of the server's clock.
*   **`mobiledevices`** (new collection):

    | Field | Meaning |
    | --- | --- |
    | `_id` | The device id, a random UUID the phone makes at sign-in |
    | `userId`, `email` | The verified Google `sub` and email |
    | `tokenHash` | SHA-256 of the bearer token, hex; unique index |
    | `lastAppliedSeq` | Highest operation number applied from this device |
    | `createdAt`, `lastSeenAt` | For the logs and for Atlas |
    | `expiresAt` | 90 days after the last use; TTL index |

    `lastSeenAt` and `expiresAt` are written at most once an hour per device,
    so a sync doesn't always cost an extra write.

`ApplicationDetail` in `shared/api.ts` gains `conflicts: Conflict[]`. The web
detail response and the export include it; the web app ignores it.

#### Mobile sign-in and bearer tokens

| # | Method | Path | Body | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| M1 | POST | `/auth/mobile/google` | `{ idToken, deviceId, deviceName }` | 200 `{ token, email }` | 400, 401, 403 (same messages as `/auth/google`) |
| M2 | POST | `/auth/mobile/logout` | none (bearer) | 204 | 401 |
| M3 | POST | `/api/sync` | `SyncRequest` (bearer) | 200 `SyncResponse` | 400, 401, 403 for a cookie session |

*   **M1** runs the same `verifyIdToken`, the same verified-email and allowlist
    checks and the same log lines as `/auth/google`. It then makes a token of
    32 random bytes, base64url, prefixed `jat_` (so secret scanners can spot
    it), stores only its SHA-256 hash in a new `mobiledevices` document, and
    returns the token once. A repeat sign-in with the same `deviceId` and the
    same `sub` replaces the hash and keeps `lastAppliedSeq`. A `deviceId` that
    belongs to another `sub` gets a new document instead (the phone erased its
    data when the account changed). No session and no cookie are created.
*   **`requireAuth`** looks at the `Authorization` header first. A request with
    `Bearer <token>` is signed in by the token only, never by a cookie: the
    hash must match a device document, and its email must still be on the
    allowlist. If the email was removed, the device document is deleted and
    the answer is 401, as a session is destroyed today. `req.user` gets
    `{ id, email, deviceId }`. Without the header, the cookie session works as
    today.
*   **M2** deletes the device document.
*   **Every existing `/api` route accepts the bearer token.** The phone uses
    `GET /api/me` to check its token and `GET /api/export` for Export; all
    other phone reads and writes go through `/api/sync`.

#### Write guard

The write guard stops cross-site writes from a browser. A phone request has no
`Origin`. Two cases skip the `Origin` check; both still must send JSON:

*   **Requests with `Authorization: Bearer`.** A browser never attaches that
    header by itself, and a cross-site page can't add it without a CORS
    preflight, which the server never approves. Such a request is signed in by
    its token only (see above), so the cookie can't be used through it.
*   **`POST /auth/mobile/google`.** It needs a valid Google ID token, sets no
    cookie, and returns the token in the body, which a cross-site page can't
    read.

#### Sync endpoint

```ts
// shared/sync.ts
interface SyncRequest {
  since: string | null;     // serverNow from the last sync; null = first sync
  ops: Op[];                // in seq order; the phone keeps the body < 90 KB
}

interface SyncResponse {
  serverNow: string;        // taken before the query below
  results: OpResult[];      // one per op, in order
  applications: SyncApplication[]; // updatedAt >= since - 2 min, or all
  ids: string[];            // every application id of the user
}

type OpResult = {
  seq: number;
  outcome: "applied" | "duplicate" | "conflict" | "rejected" | "notFound";
  error?: string;
  fields?: Record<string, string>; // as in a 400 from the web routes
};
```

`SyncApplication` is `ApplicationDetail`: every field, `statusHistory`, live
notes, `conflicts`, `deletedAt`, `createdAt` and `updatedAt`. Trashed
applications come with their notes, so a restore on the phone shows them.

The server handles a request in this order:

1.  Read the device document (for `lastAppliedSeq`).
2.  For each operation in order: skip it as `duplicate` if `seq <=
    lastAppliedSeq`; otherwise apply it (next section), then set
    `lastAppliedSeq` to its `seq`. A refused operation still advances
    `lastAppliedSeq`: its result is final.
3.  Take `serverNow`, then read the changed applications and all ids.

An unexpected error stops the request with a 500. The operations applied
before it are recorded, so the retry skips them.

#### Operations and merge rules

Every operation has `v: 1`, `seq`, `appId` and `occurredAt` (ISO time on the
phone). The server keeps accepting `v: 1` after any later format change,
because an older APK may still be sending it. All look-ups are scoped by
`userId`, so another user's id is `notFound`, like a missing or malformed one.
Unless a rule says otherwise, operations apply to active and trashed
applications alike.

| Type | Payload | Rule |
| --- | --- | --- |
| `create` | `fields` (the eleven writable fields; `status` included) | Checked with `normalizeInput` (same messages as `POST /api/applications`). `_id` is `appId`; `createdAt` and the first history entry use the clamped time. An id already held by this user: `duplicate`. Held by another user: `rejected`. |
| `set` | `field`, `from`, `to` | `field` is a writable field other than `status`. `to` is checked with `normalizeInput` (partial). If the stored value equals `to`: `duplicate`. If it equals `from`: set it, `applied`. Otherwise both sides changed it: set `to`, push `{ field, kept: to, other: stored }` to `conflicts`, `conflict`. |
| `status` | `to` | Inserts `{ status: to, changedAt: clamped time }` in time order, unless the entry just before or after it already has status `to` (`duplicate`). The current status becomes the newest entry's. |
| `trash` | none | Active: set `deletedAt` to the clamped time. Already trashed: `duplicate`. |
| `restore` | none | Trashed: set `deletedAt` to `null`. Active: `duplicate`. |
| `purge` | none | Trashed: delete the document, logged as today. Active (restored elsewhere): `rejected`, "Restored on another device, so it was not deleted". Missing: `duplicate`. |
| `noteAdd` | `noteId`, `body` | Body checked as in the note routes. A `noteId` already present: `duplicate`. `createdAt` is the clamped time. |
| `noteEdit` | `noteId`, `from`, `to` | Like `set`, on the note's body, setting `editedAt`. A deleted or missing note: `notFound`, so the typed text goes to Sync problems. |
| `noteDelete` | `noteId` | Sets `deletedAt` on the note. Already deleted or missing: `duplicate`. |
| `dismissConflict` | `conflictId` | Pulls the entry from `conflicts`. Missing: `duplicate`. |

`shared/sync.ts` also exports `applyOp(app, op)`, a pure function giving the
application the phone shows after an operation. It follows the same table,
except that it can't see the server's state, so it never records a conflict.
Server tests use it as an oracle: with no concurrent change, the document the
server stores matches `applyOp` on the previous document.

### Phone app

#### Local database

SQLite through `expo-sqlite`, behind a small adapter interface
(`exec`, `run`, `all`, `transaction`), so tests run the same SQL on Node's
built-in `node:sqlite`.

```sql
CREATE TABLE server_copies (id TEXT PRIMARY KEY, doc TEXT NOT NULL); -- SyncApplication JSON
CREATE TABLE outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT,
                     app_id TEXT NOT NULL, op TEXT NOT NULL);       -- Op JSON
CREATE TABLE sync_problems (id INTEGER PRIMARY KEY AUTOINCREMENT,
                     app_id TEXT NOT NULL, op TEXT NOT NULL,
                     outcome TEXT NOT NULL, message TEXT NOT NULL,
                     at TEXT NOT NULL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  -- since, lastSyncAt, email, deviceId
```

Schema changes run in order, numbered with `PRAGMA user_version`. Documents
are stored as JSON because the app reads them all into memory: a few hundred
rows, searched, filtered and sorted in JavaScript, as the web app does.

#### Visible state

What the screens show is computed, never stored:

```
visible = applyOp(... applyOp(server copy, op1) ..., opN)   for that app's queued ops
```

A local change appends one or more operations to `outbox` in one transaction,
invalidates the queries, and asks the scheduler for a sync. A sync replaces
server copies; the queued operations then replay on the new copies. So a web
change to field A and a waiting phone change to field B both show at once.

#### Sync engine

One sync at a time. A sync:

1.  Reads `since` and the queued operations, packed in `seq` order up to 90 KB
    of JSON (always at least one).
2.  Sends `POST /api/sync` with a 90-second timeout (Render's cold start), and
    shows "Waking server…" after 5 seconds.
3.  In one transaction: replaces the server copies it got back; deletes
    copies whose id is not in `ids` and has no queued operation; deletes the
    operations with `applied`, `duplicate` or `conflict`; moves `rejected` and
    `notFound` ones to `sync_problems` with their message; stores `serverNow`
    as `since` and the time as `lastSyncAt`.
4.  Runs again at once if operations are still queued (a batch was full).

A network error or a 5xx keeps everything as it was and retries with back-off
(30 s, 1 min, 2 min, up to 15 min). A 401 stops syncing and shows the
signed-out state from CUJ M7, keeping the data and queue.

**Triggers:** app start, app back to the foreground, a local change (after 2
seconds without another), the network coming back (`expo-network`), pull to
refresh, and every 5 minutes while the app is open.

**Sync bar** (one line under the header): "All changes synced · 2 min ago",
"3 changes waiting · offline", "Waking server…", or "Sync problems (2)",
which opens the problems screen.

#### Sign-in and sign-out

*   **Sign-in:** the Google sign-in module returns an ID token; the app calls
    M1 with a `deviceId` kept in SecureStore, stores the token in SecureStore,
    and runs a first sync. If the local data belongs to another email, the app
    asks before erasing it and its queue.
*   **Sign-out:** if operations are waiting, the app says how many and asks
    first. It calls M2 when online, then erases the database and the token.
    Offline, it erases locally; the token then expires after 90 days unused,
    or is removed in Atlas.

#### Screens

| Screen | Content | Web equivalent |
| --- | --- | --- |
| Sign-in | "Sign in with Google", refusal message | Sign-in page |
| List | Search box, status filter (All, Open, Closed, each status), sort menu, rows with company, role and badge; tap opens detail; long-press opens View, Edit, Notes, Move to Trash; "New" button; menu with Trash, Export, Sync problems, Sign out | List page, row menu |
| New, Edit | The eleven fields with character counters, suggestions for company, role and location, a date picker for applied date, bullet cleanup on save; field errors with the shared messages | Form page |
| Detail | Fields ("Not set" when empty), quick status with the applied date rule, timeline, notes (add, edit, delete after a confirm), Edit, Move to Trash; conflict notices with "Use <value>" and "Dismiss" | Detail page |
| Trash | Rows with Restore and Delete forever (confirm naming company and role) | Trash page |
| Trashed detail | Read-only fields and timeline, Restore, Delete forever | Trash detail page |
| Sync problems | Each refused change: application, what it tried, the reason, the text typed; "Dismiss" | none |

Confirms use React Native's `Alert`. Export calls `GET /api/export?date=<local
day>` with the token, writes the file to the cache with `expo-file-system`,
and opens the share sheet with `expo-sharing`; offline, it says it needs a
connection.

### Tests

*   **Server (Vitest, supertest, mongodb-memory-server):** M1 (valid,
    unverified, not on the list, missing fields, repeat sign-in with the same
    and another `sub`); bearer auth on `/api/me`, a data route and export;
    a wrong token is 401 even with a valid cookie; allowlist removal deletes
    the device; the write guard's two skips and that a cookie request without
    `Origin` is still refused; every operation type and outcome in the table;
    sequence skipping and crash replay (an operation applied but its number
    not recorded); status ordering and clamping; pull with `since`, the
    overlap and `ids`; cross-user cases for every operation type and for the
    pull; `applyOp` as an oracle. Existing web tests keep passing; the ones
    asserting a detail's exact keys gain `conflicts`.
*   **`shared/` (Vitest):** `applyOp` for every operation type; the moved list
    logic tests.
*   **Mobile (Jest via `jest-expo`):** schema creation and upgrades on
    `node:sqlite`; outbox writes; visible state; the sync engine against a
    fake server (each outcome, partial batches, size packing, retries and
    back-off, 401, id drops, account change); the scheduler's triggers with
    fake timers; screens with React Native Testing Library, with the sign-in
    module, SecureStore and network status mocked.
*   **Manual:** `docs/mobile-acceptance-checklist.md`, run on production with
    the second account (re-added to `ALLOWED_EMAILS` for each run, then
    removed), so checks never write to the author's data.

Jest runs on Node, not Hermes, so Stage M0's runtime check covers what only
the phone can show.

### Build, release and configuration

*   **Workspace:** `pnpm-workspace.yaml` gains `packages: [mobile]`. Root
    scripts don't change. New root scripts: `mobile:test`, `mobile:typecheck`
    and `mobile:start` (each `pnpm --filter mobile <script>`).
*   **CI:** after the current steps, `pnpm --filter mobile typecheck` and
    `pnpm --filter mobile test`. CI doesn't build the APK.
*   **Render:** the build installs only the root package (for example `pnpm
    install --frozen-lockfile --filter job-applications`), so React Native
    isn't downloaded on Render. Checked in Stage M0.
*   **EAS:** `eas.json` with two profiles. `development`: a development client,
    APK, development variant. `preview`: APK, preview variant, Node 24 and pnpm
    12.18.0 pinned. EAS manages the signing key.
*   **Variants** (`app.config.ts`, from `APP_VARIANT`): package name
    `<package>.dev` or `<package>`, app name "Jobs (dev)" or "Jobs", and plain
    HTTP allowed only in the development variant.
*   **Environment:** `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_GOOGLE_CLIENT_ID`
    (the existing web client id, which is public). For development they live
    in `mobile/.env.local` (ignored by `*.local`), with the computer's LAN
    address; for preview, in EAS environment variables.
*   **Google Cloud:** two Android OAuth clients in the existing project, one
    per package name, each with the SHA-1 of EAS's signing key. The web client
    and the consent screen don't change.
*   **Day-to-day:** `pnpm dev:server` on the computer (reachable on the LAN;
    Windows asks once to allow Node through the firewall), `pnpm mobile:start`,
    and the development build on the phone over the same Wi-Fi. A new
    development build is needed only when a native module changes.
*   **Release of a stage:** merge to `main` (Render deploys the server), then
    `eas build --profile preview`, then install the APK.

### Versions (checked on 2026-12-03)

| Item | Version | Note |
| --- | --- | --- |
| Expo SDK | 58 | React Native 0.88, React 19.2.3, Node 22.13+ or 24.3+. Stays on 58 until done, even if SDK 59 ships. |
| React in `mobile/` | 19.2.3 | As Expo pins it; the web client keeps its own React. |
| Node | 24 (`.node-version`) | Meets Expo's 24.3+ once 24.3 or later is installed. `node:sqlite` is still experimental in Node 24 and prints a warning in tests. |
| Google sign-in | Credential Manager (`androidx.credentials`) | Versions picked in Stage M1. The free `@react-native-google-signin` module is built on the deprecated legacy SDK; its Credential Manager version is paid. |
| EAS Build | Free plan | About 30 builds a month by the sources found; checked on the pricing page in Stage M0. |

## Alternatives Considered

### Product scope and behavior

| Alternative | Upside | Why not |
| --- | --- | --- |
| Core phone flows only (Trash and Export stay on the web) | A smaller first release | The author wants full parity. |
| Online only, with a "waking server" state | No sync code at all | Doesn't solve the problem: no signal, no app. |
| A read-only offline cache | Little code (a persisted query cache) | Writes, the main need away from a desk, still fail offline. |
| An installable web app (PWA) with a service worker | One codebase, works on the iPhone | Offline writes would need the same queue and merge rules in a browser, with weaker storage on iOS, and the author wants a native app. |
| iOS too, with the $99 developer program | Both phones | A yearly cost; the iPhone already has the web app. |
| Expo Go only, with sign-in through the server | No paid account, runs on the iPhone too | A browser-based sign-in flow on the server is more server code, and the app would never get its own icon on the iPhone. |
| Ask the user at every same-field clash | Safest | Most UI to build; the losing value is kept anyway. |
| Last write wins for the whole application | Simplest | An offline edit could silently erase a web edit to another field. |

### Architecture

| Alternative | Upside | Why not |
| --- | --- | --- |
| WatermelonDB with its sync protocol | Less sync code | Its model, native setup and protocol to follow; the merge rules here are specific anyway. |
| TanStack Query persister plus paused mutations | Least code | No local queries, no conflict handling, and replays whole requests. |
| A hosted sync service | No sync code | Another service and account; the sync logic is the core of this work. |
| Reusing the cookie session on the phone | Least server code | Depends on React Native's cookie jar and on faking an `Origin` header. |
| JWT access and refresh tokens | Common in industry | Signing keys, rotation and reuse detection, for one user; a stored hash is revoked at once. |
| Tombstones for deleted applications | Standard sync design | Needs a retention window; listing all ids costs about 10 KB at this scale. |
| Pull by a change counter instead of time | Exact | A counter has the same in-flight write gap as time, and needs a counter document per user. |
| Separate push and pull requests | Simpler handlers | Two cold-start waits, and a window where the pushed change is missing from the copy. |
| A separate repository | Clean split | `shared/` would be copied or published, and CI doubled. |
| Bare React Native CLI | No Expo | Native projects by hand; Expo is what React Native's docs recommend. |
| Building on the computer with Android Studio | Faster rebuilds, an emulator | About 10 GB of tools; EAS builds are needed only when native code changes. |

## Non-Functional Requirements

### Security and privacy

*   **Tokens:** 256 bits of randomness; only the SHA-256 hash is stored, so a
    database leak doesn't give working tokens. The phone keeps the token in
    SecureStore (Android Keystore). The token never appears in logs: the
    logger already redacts `req.headers.authorization`, and a test signs in
    with a token and checks the log lines for it.
*   **Revocation:** sign-out deletes the device document; removing an email
    from `ALLOWED_EMAILS` cuts every token of that email at its next request;
    deleting a document in Atlas cuts one phone; 90 days unused ends a token.
*   **Lost phone:** the token stays valid until one of the above. The data on
    the phone is protected by the screen lock, the app sandbox and Android's
    file-based encryption; the local database isn't encrypted on top.
*   **Write guard:** see "Write guard". Cookie requests keep the full check.
*   **Input:** every operation goes through the same checks as the web routes,
    with the same messages. The phone can't write `userId`, `deletedAt`
    directly (only through `trash` and `restore`), `statusHistory` directly
    (only through `status`), `conflicts` (only through `dismissConflict`), or
    `updatedAt`. Phone times are clamped.
*   **No new secrets in the repository:** the API address and client id come
    from environment variables; `mobile/.env.local` is ignored by Git.
*   **App metrics:** Expo Observe sends Expo the preview APK's launch and
    screen timings, route names, app and device details, and unhandled
    JavaScript errors with their messages. Network traces stay off, so no
    request address or body leaves for Expo. Expo deletes the data after
    about 90 days. Debug builds send nothing.

### Performance and limits

*   **Open time:** the list reads SQLite; target under 1 second on the
    author's phone with 300 applications, online or not.
*   **First sync:** every application with its long text fields; about 2 MB for
    300 applications with typical descriptions, one request. Later syncs carry
    only changes and the id list.
*   **Request size:** batches stay under 90 KB; one operation is at most about
    60 KB, under the 100 KB body limit.
*   **Server load:** one request per sync, a sync at most every 5 minutes
    while the app is open, plus one per local change.

### Data safety, rollout and rollback

*   **Before each stage that changes server writes** (M1, M3, M4, M5), take an
    export from the web app, as the weekly export routine already does.
*   **Server changes ship first and alone:** each stage's server part is
    merged and deployed, and the web checklist's affected lines pass, before
    the APK that uses it is installed.
*   **Rollback:** revert the server commit on `main` (Render redeploys); the
    phone keeps its queue and retries until the server is back. An APK is
    rolled back by installing the previous one; its queue format is the same
    `v: 1`.
*   **Schema:** the local database upgrades in place with `user_version`; it
    never needs to be wiped to upgrade, since it may hold queued changes.

## Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| The sync loses or corrupts real data | Test-first with the most tests on merge rules; `applyOp` oracle tests; operations that are safe to repeat; refused changes kept in Sync problems; checklist runs only on the second account; an export before every stage that changes writes. |
| The Expo workspace fights pnpm, `shared/` or TypeScript 7 | Stage M0 is a spike: if isolated installs or `.js` imports fail, use Expo's documented `node-linker=hoisted` for `mobile/` or a Metro resolver rule; if neither works by 2026-12-11, copy `shared/` into `mobile/` with a CI check that the copies match. |
| Hermes lacks something the shared code uses | Stage M0's runtime check on the phone; a fallback in `shared/` for any missing function. |
| Google sign-in setup (SHA-1, client ids, Credential Manager) eats days | It is Stage M1, early; the web client id and verifier stay the same; the Original module is the fallback if the local module stalls. |
| Render's build starts downloading React Native | The filtered install in Stage M0, checked on the first deploy after the workspace exists. |
| EAS free builds run out | Development builds only when native code changes; one preview build per stage; local builds with Android Studio as a fallback. |
| A wrong phone clock skews history | Clamping on the server; Android sets the clock from the network. |
| The scope doesn't fit by 2027-02-28 | Checkpoint on 2027-02-14: if Stage M6 isn't deployed, done is Stages M0 to M5 with a full run of their lines, and M6 ships after; it adds no server write. Skipping tests-first is not the fallback. |
| Expo SDK 59 ships mid-build | Stay on SDK 58 until done. |

## Detailed Implementation Plan

### How to read this plan

Each stage lists its files, its tests and its checklist lines. "Generated" files
come from a tool and are reviewed line by line; "Typed" files are written test
first. A stage is finished when its server part is deployed with CI passing,
its preview APK is installed, and its checklist lines pass on production. Work
happens on `dev`; a merge into `main` deploys. The steps for each stage go in
`docs/steps.md` when the stage starts.

| Stage | Content | Target |
| --- | --- | --- |
| M0 | Workspace, Expo app, Jest, runtime check, first builds | 2026-12-11 |
| M1 | Google sign-in on Android, bearer tokens | 2026-12-20 |
| M2 | Local database, pull sync, read-only list and detail offline | 2027-01-03 |
| M3 | Operation queue: add, edit, status, Move to Trash, conflicts, Sync problems | 2027-01-17 |
| M4 | Notes | 2027-01-24 |
| M5 | Trash, Restore, Delete forever, Export | 2027-02-02 |
| M6 | Search, filter, sort, suggestions, long-press menu | 2027-02-12 |
| Checkpoint | Scope rule (see "Risks and Mitigations") | 2027-02-14 |
| Done check | Full mobile run and web regression | 2027-02-15 to 2027-02-28 |

### Stage M0: workspace, Expo app and runtime check

| File | Action | How | Content |
| --- | --- | --- | --- |
| `mobile/` (template) | Create | Generated | `create-expo-app` with the default template on SDK 58, trimmed to one screen. |
| `pnpm-workspace.yaml` | Modify | Typed | `packages: [mobile]`; `allowBuilds` entries for any new package with a build script. |
| `package.json` | Modify | Typed | `mobile:start`, `mobile:test`, `mobile:typecheck`. |
| `mobile/app.config.ts` | Create | Typed | Variants from `APP_VARIANT`; reads `EXPO_PUBLIC_*`. |
| `mobile/eas.json` | Create | Generated | `eas build:configure`, then the two profiles. |
| `mobile/jest.config.js` | Create | Typed | `jest-expo` preset; maps `shared/`'s `.js` specifiers to `.ts`. |
| `mobile/app/index.tsx` | Create | Typed | A runtime check screen: runs the Hermes checks listed under "Open Questions" and shows pass or fail for each. |
| `mobile/src/runtimeCheck.ts` (+ test) | Create | Typed | The checks, also run under Jest. |
| `.github/workflows/ci.yml` | Modify | Typed | Mobile typecheck and test. |
| `.gitignore` | Modify | Typed | `mobile/.expo/`, `mobile/android/`, `mobile/ios/`. |
| `README.md` | Modify | Typed | Mobile setup: EAS login, `.env.local`, development build, LAN and firewall. |

**Manual:** an Expo account and `eas init`; the first development build
installed on the phone; Render's build command changed to the filtered install,
and its next deploy checked for no React Native download; the EAS pricing
page checked.

**Checklist lines:** M0.1 the development build opens over Wi-Fi and every
runtime check passes; M0.2 the preview APK installs and every runtime check
passes.

### Stage M1: Google sign-in on Android and bearer tokens

| File | Action | How | Content |
| --- | --- | --- | --- |
| `server/src/auth/devices.ts` | Create | Typed | `MobileDevice` model, token making and hashing, look-up by hash. |
| `server/src/auth/mobile.ts` | Create | Typed | Routes M1 and M2. |
| `server/src/auth/requireAuth.ts` | Modify | Typed | Bearer first, then cookie. |
| `server/src/http/security.ts` | Modify | Typed | The write guard's two skips. |
| `server/test/mobileAuth.test.ts` | Create | Typed | Cases under "Tests". |
| `mobile/modules/google-sign-in/` | Create | Typed | Credential Manager call returning the ID token. |
| `mobile/src/api.ts`, `src/auth/*` | Create | Typed | Token storage, sign-in, `GET /api/me`, sign-out. |
| `mobile/app/sign-in.tsx`, `_layout.tsx` | Create | Typed | Sign-in screen and signed-in gate. |
| `mobile/src/useMarkInteractive.ts`, `app/_layout.tsx`, `sign-in.tsx`, `index.tsx` | Create, Modify | Typed | Expo Observe: `ObserveRoot`, the Expo Router integration, and each first screen marked interactive once the session is checked. |

**Manual:** two Android OAuth clients with EAS's SHA-1; a new development build
and preview APK.

**Checklist lines:** M1.1 sign in with the second account: its email shows;
M1.2 an account not on the list: the refusal message; M1.3 sign out: the
sign-in screen; M1.4 sign in, redeploy on Render, reopen: still signed in;
M1.5 desktop, web: sign in, sign out and add an application still work (web
regression).

### Stage M2: local database, pull sync, read-only screens

| File | Action | How | Content |
| --- | --- | --- | --- |
| `shared/sync.ts` | Create | Typed | Request, response, `SyncApplication`, `Conflict` types. |
| `shared/api.ts` | Modify | Typed | `conflicts` on `ApplicationDetail`. |
| `server/src/applications/model.ts` | Modify | Typed | `conflicts` subschema. |
| `server/src/sync/routes.ts` | Create | Typed | `POST /api/sync` with pull only (operations come in M3). |
| `server/test/sync.test.ts` | Create | Typed | Pull, `since`, overlap, `ids`, cross-user. |
| `mobile/src/db/*`, `test/nodeSqlite.ts` | Create | Typed | Adapter, schema, upgrades. |
| `mobile/src/store/*` | Create | Typed | Server copies, queries. |
| `mobile/src/sync/*` | Create | Typed | Engine (pull part), scheduler, sync bar. |
| `mobile/app/index.tsx`, `applications/[id]/index.tsx` | Create | Typed | List (company, role, badge) and read-only detail with timeline and notes. |
| `client/src/lib/{listView,distinctValues,appliedDateRule,confirmText}.ts` (+ tests) | Move to `shared/` | Typed | No logic change; the web imports updated. |

**Checklist lines:** M2.1 first sync on a sleeping server: "Waking server…",
then the list; M2.2 airplane mode, close and reopen the app: list and detail
still show; M2.3 a change on the web shows on the phone after pull to refresh;
M2.4 Delete forever on the web removes it from the phone.

### Stage M3: operation queue

| File | Action | How | Content |
| --- | --- | --- | --- |
| `shared/sync.ts` | Modify | Typed | `Op` types and `applyOp` for `create`, `set`, `status`, `trash`, `dismissConflict`. |
| `server/src/sync/apply.ts` | Create | Typed | Those operations, sequence handling. |
| `server/test/sync.test.ts` | Modify | Typed | Every outcome, replay, clamping, status order, cross-user. |
| `mobile/src/store/outbox.ts`, `visible.ts` | Create | Typed | Queue writes and visible state. |
| `mobile/src/sync/engine.ts` | Modify | Typed | Push, results, Sync problems. |
| `mobile/app/new.tsx`, `applications/[id]/edit.tsx` | Create | Typed | Forms with the shared field rules. |
| detail screen | Modify | Typed | Quick status, Move to Trash, conflict notices. |
| `mobile/app/sync-problems.tsx` | Create | Typed | The list and Dismiss. |

**Checklist lines:** M3.1 offline: add an application and set it to Applied:
today's date fills in, "2 changes waiting"; online: it shows on the web; M3.2
offline edit of the location while the web changes it: CUJ M4's notice, then
"Use Lisbon"; M3.3 offline Move to Trash: gone from the list, in the web's
Trash after sync; M3.4 a 151-character company: the shared message, nothing
queued; M3.5 CUJ M5: Sync problems shows the refused edit.

### Stage M4: notes

`noteAdd`, `noteEdit`, `noteDelete` in `shared/sync.ts`, `server/src/sync/apply.ts`
and their tests; the notes panel on the detail screen.

**Checklist lines:** M4.1 offline: add, edit and delete notes: newest first,
"edited" shown; online: same on the web; M4.2 the same note edited on both
sides: the notice with the other text; M4.3 a note edited on the phone and
deleted on the web: Sync problems keeps the text.

### Stage M5: Trash, Restore, Delete forever, Export

`restore` and `purge` operations and tests; Trash and trashed detail screens;
Export through the share sheet.

**Checklist lines:** M5.1 offline: restore from Trash: back with notes and
history; M5.2 Delete forever after the confirm: gone on the web after sync;
M5.3 restored on the web while Delete forever waits on the phone: Sync
problems says it was restored; M5.4 Export online: the share sheet offers
`job-applications-<today>.json`; offline: a message that it needs a connection.

### Stage M6: search, filter, sort, suggestions, long-press menu

Screens only; no server change.

**Checklist lines:** M6.1 search `sao` finds `São Paulo Test`; M6.2 Open,
Closed and one status; M6.3 sort by company and by applied date, with no-date
rows on top; M6.4 suggestions keep the newest spelling; M6.5 seven badge
colors; M6.6 long-press a row: View, Edit, Notes, Move to Trash.

### Done check

1.  Merge to `main`; CI passes; `/healthz` shows the commit; build the preview
    APK from it and install it.
2.  Re-add the second account to `ALLOWED_EMAILS`; run every mobile line on the
    Android app and the web regression lines (S2.1 to S2.3, S3.1, S4a.2,
    S4b lines, S5.4) on desktop with the second account.
3.  Delete the second account's test applications forever through the app,
    remove it from `ALLOWED_EMAILS`, and check that its device document is
    gone at its next request.
4.  Log the run in `docs/mobile-acceptance-checklist.md` and add a decision
    log entry.

### Verification Plan

*   **Every push:** CI runs the server, web, shared and mobile tests and
    typechecks.
*   **Every stage:** its server part deployed and checked, its APK installed,
    its checklist lines run on production with the second account.
*   **Done:** the whole mobile checklist and the web regression lines, logged
    with date, commit, APK build id and a result per step.
