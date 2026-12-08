# Decision log

Decisions made after the
[design](designs/job_applications_tracker_design.md) and, from Mobile Stage M0
on, the [mobile design](designs/mobile_app_design.md), newest first. Where an
entry differs from its design, the entry wins.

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
