# Job Applications Tracker

A web app for tracking job applications: each application's details, its
status and status history, notes, and a Trash with Restore. Users sign in with
Google, and only allowlisted accounts get in.

One Express 5 service (TypeScript, Mongoose) serves both the JSON API and the
React client (Vite, Tailwind CSS) from one origin. It runs on Render, with the
data in MongoDB Atlas.

- Design (the source of truth):
  [docs/designs/job_applications_tracker_design.md](docs/designs/job_applications_tracker_design.md)
- Android app design:
  [docs/designs/mobile_app_design.md](docs/designs/mobile_app_design.md)
- Changes since the design: [docs/decision-log.md](docs/decision-log.md)
- Steps for the current stage: [docs/steps.md](docs/steps.md)

## Setting up a computer

1. Install Node 24 (the 24.x line, not the newest LTS). `node -v` should
   print `v24.`.
2. From outside the repository, install pnpm with npm:
   `npm i -g pnpm@12.18.0`. `pnpm -v` should print `12.18.0`. If it doesn't
   on Windows, see "pnpm on Windows" below.
3. Clone the repository and switch to `dev`:

   ```sh
   git clone https://github.com/flaviovoots/job-applications.git
   cd job-applications
   git switch dev
   ```

4. Set this repository's commit email to the GitHub noreply address, so no
   personal email lands in the public history:

   ```sh
   git config user.email "20058311+flaviovoots@users.noreply.github.com"
   ```

5. Run `pnpm install`. Build scripts are already approved or denied in
   `pnpm-workspace.yaml`.
6. Copy `.env.example` to `.env` and fill in the secrets from the password
   manager.
7. Run `pnpm test`. When the time zone guard tests pass, the computer is
   ready.

### pnpm on Windows

Don't let an older pnpm switch to 12.18.0 itself: on Windows it downloads
pnpm 12 without running its install script, and the result "is not
recognized". To fix it, in Git Bash:

- Delete the broken download:
  `rm -rf "$LOCALAPPDATA/pnpm/.tools/pnpm/12.18.0"`.
- If `which -a pnpm` lists a standalone pnpm in `$LOCALAPPDATA/pnpm` before
  npm's copy, rename its `pnpm`, `pnpm.CMD`, `pnpx` and `pnpx.CMD` shims to
  `*.bak`.

## Branches and deploys

- Work happens on `dev`, pushed from either computer. CI runs on every push.
- `dev` is merged into `main` at the end of each stage, and for fixes. Each
  merge into `main` deploys to Render once CI passes on it.
- Nothing is committed to `main` directly.

## Backups

Export the data once a week (`GET /api/export`, from Stage 5 on) and keep the
file somewhere safe. The export is the only backup.

## Android app

`mobile/` holds the Android app, an Expo SDK 58 (React Native) app and a pnpm
workspace package. Render's build installs only the root package
(`--filter job-applications`), so nothing from `mobile/` reaches the web
deploy. `pnpm mobile:typecheck` and `pnpm mobile:test` run in CI after the
web checks.

### Setting up EAS

EAS builds the app in the cloud and keeps its signing key.

1. Check that `node -v` prints `v24.3` or later (Expo SDK 58 needs it).
2. From outside the repository, install EAS CLI: `npm i -g eas-cli`.
3. Run `eas login` with the Expo account (two-factor authentication on, since
   the account holds the signing key). `eas whoami` should print the account.

### Google sign-in

The app signs in through Android's Credential Manager and trades Google's ID
token for a token of its own at `POST /auth/mobile/google`. It asks for the
web client's id, the server's `GOOGLE_CLIENT_ID`, so the ID token passes the
server's usual check. Google recognizes the app by its package name and
signing key, through two OAuth clients of type Android in the Google Cloud
project (Google Auth Platform → Clients):

| Build       | Package              | SHA-1                                    |
| ----------- | -------------------- | ---------------------------------------- |
| Development | `com.voots.jobs.dev` | `eas credentials`, `development` profile |
| Preview     | `com.voots.jobs`     | `eas credentials`, `preview` profile     |

To read a SHA-1, run `eas credentials --platform android` in `mobile/`, choose
the profile, and exit without changing anything. Both fingerprints are kept
next to the client id in the password manager. If EAS's signing key for a
profile ever changes, that client needs the new SHA-1, or sign-in fails in
that build. A new or changed client can take from minutes to a few hours to
start working.

### Local data

The app keeps a copy of the signed-in user's applications on the phone, in a
SQLite database (`jobs.db`), so the list and the detail pages show offline
too. A change made on the phone shows at once and waits in the same database
for the next sync. `POST /api/sync` sends the waiting changes, then fills and
refreshes the copy:

- when the app starts or comes back to the foreground
- when the network returns
- 2 seconds after a change made on the phone
- on pull to refresh
- every 5 minutes while the app is open

Two things can need an answer after a sync:

- A notice on the detail page, such as "Location was also changed elsewhere to
  Lisbon.", means that the field changed both on the phone and elsewhere. The
  phone's value was kept. "Use Lisbon" takes the other one, and "Dismiss"
  keeps the phone's.
- "Sync problems (1)" in the bar under the header means that the server
  refused a change, for example to an application deleted forever on the web.
  It opens a screen with the reason and the text that was typed, which can be
  copied until "Dismiss" removes it.

Signing out erases the copy, and so does signing in with another account.
Changes not sent yet and open sync problems are lost with it, so the app asks
first when there are any.

To reset the copy by hand, clear the app's storage in Android's settings
(Storage & cache → Clear storage). That also signs the app out, and it loses
changes not sent yet without asking. The next sign-in fills the copy again.

Android's backup is off (`allowBackup` in `mobile/app.config.ts`), since a
restored database would bring back changes already sent.

### Development build

The development build, "Jobs (dev)" (`com.voots.jobs.dev`), loads the
JavaScript from the computer over Wi-Fi. It needs a new build only when the
native side changes: a package with native code, `mobile/app.config.ts`, or
the Expo SDK. EAS's Free plan gives 15 Android builds a month.

A native library built with a newer Kotlin than the build's compiler (Kotlin
2.2.0 with Expo SDK 58, which reads metadata up to 2.3) fails in "Run
gradlew" with "was compiled with an incompatible version of Kotlin". Take the
newest release the compiler can read, as `googleid` 1.2.0 is.

1. In `mobile/`, run `eas build --profile development --platform android`.
   The Free plan's queue can take over an hour.
2. On the phone, open the build's page (its link or QR code), download the APK
   and install it. Android asks once to let the browser install apps.

### Running the app

1. Connect the phone to the Wi-Fi of the router the computer is on (by Wi-Fi
   or Ethernet), and check that Windows lists that network as a private
   network.
2. In `mobile/`, copy `.env.example` to `.env.local`, which Git ignores, and
   set its two variables:
   - `EXPO_PUBLIC_API_URL`: `http://<LAN address>:3000`, where the LAN
     address is the IPv4 address, in `ipconfig`, of the adapter that has a
     default gateway. Never a `vEthernet` adapter: WSL and Hyper-V add those,
     and the phone can't reach them.
   - `EXPO_PUBLIC_GOOGLE_CLIENT_ID`: the web client id, `GOOGLE_CLIENT_ID` in
     the root `.env`.
3. From the root, run `pnpm dev:server`. The app signs in and reads its data
   there, so the account must be on `.env`'s allowlist.
4. From the root, run `pnpm mobile:start`. With `APP_VARIANT` unset, it runs
   the development variant. The first time, Windows asks about Node: allow
   private networks only. If port 8081 is taken (by Docker, for example), run
   `pnpm mobile:start --port 8082` instead.
5. Open "Jobs (dev)" and choose the computer's server, or scan the QR code in
   the terminal.

### Preview build

The preview build, "Jobs" (`com.voots.jobs`), carries its own JavaScript, so
it runs without the computer. It installs next to "Jobs (dev)". Build it from
`main`: in `mobile/`, run `eas build --profile preview --platform android`,
then install it from the build's page as above.

EAS doesn't upload `mobile/.env.local`, since Git ignores it. The preview
build reads its two variables from EAS's `preview` environment instead
(`"environment": "preview"` in `mobile/eas.json`): `EXPO_PUBLIC_API_URL` is
`https://jobs.<domain>`, and `EXPO_PUBLIC_GOOGLE_CLIENT_ID` is the web client
id. Both are plain text, since both end up in the APK.
`eas env:list --environment preview` shows them. After changing one, build
again.

The preview build sends its launch and per-screen timings to Expo Observe:
the project's Observe tab on expo.dev shows them. Development builds send
nothing.

## Scripts

| Script                  | What it does                                     |
| ----------------------- | ------------------------------------------------ |
| `pnpm dev:server`       | Runs the API with `tsx`, restarting on changes   |
| `pnpm dev:client`       | Runs the Vite dev server for the client          |
| `pnpm build`            | Builds the client, then compiles the server      |
| `pnpm start`            | Runs the built server from `dist/`               |
| `pnpm test`             | Runs all tests once                              |
| `pnpm test:watch`       | Runs the tests in watch mode                     |
| `pnpm lint`             | Lints with oxlint                                |
| `pnpm format`           | Checks formatting with Prettier                  |
| `pnpm format:write`     | Formats every file with Prettier                 |
| `pnpm typecheck`        | Type-checks the client, the server and the tests |
| `pnpm check`            | Runs lint, format, types, tests and the build    |
| `pnpm check:all`        | Runs `check`, then the Android app's checks      |
| `pnpm mobile:start`     | Starts Metro for the Android development build   |
| `pnpm mobile:test`      | Runs the Android app's tests (Jest)              |
| `pnpm mobile:typecheck` | Type-checks the Android app                      |
