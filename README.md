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

### Development build

The development build, "Jobs (dev)" (`com.voots.jobs.dev`), loads the
JavaScript from the computer over Wi-Fi. It needs a new build only when the
native side changes: a package with native code, `mobile/app.config.ts`, or
the Expo SDK. EAS's Free plan gives 15 Android builds a month.

1. In `mobile/`, run `eas build --profile development --platform android`.
   The Free plan's queue can take over an hour.
2. On the phone, open the build's page (its link or QR code), download the APK
   and install it. Android asks once to let the browser install apps.

### Running the app

1. Connect the phone and the computer to the same Wi-Fi, and check that
   Windows lists that Wi-Fi as a private network.
2. From the root, run `pnpm mobile:start`. With `APP_VARIANT` unset, it runs
   the development variant. The first time, Windows asks about Node: allow
   private networks only.
3. Open "Jobs (dev)" and choose the computer's server, or scan the QR code in
   the terminal.

### Preview build

The preview build, "Jobs" (`com.voots.jobs`), carries its own JavaScript, so
it runs without the computer. It installs next to "Jobs (dev)". Build it from
`main`: in `mobile/`, run `eas build --profile preview --platform android`,
then install it from the build's page as above.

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
| `pnpm mobile:start`     | Starts Metro for the Android development build   |
| `pnpm mobile:test`      | Runs the Android app's tests (Jest)              |
| `pnpm mobile:typecheck` | Type-checks the Android app                      |
