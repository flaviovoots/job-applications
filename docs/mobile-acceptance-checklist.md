# Mobile acceptance checklist

Manual checks of the Android app on the author's phone. Each stage adds its
lines when it ships, and they must pass before the next stage starts. Stage
M0's lines need no server: they check the phone's JavaScript engine. From
Stage M1 on, the steps run against production with the second account,
re-added to `ALLOWED_EMAILS` for each run and removed afterwards, so they never
write to the author's data. Done is one logged run of the whole checklist from
a preview APK built from the commit that `/healthz` reports, with the
[web checklist](acceptance-checklist.md)'s regression lines passing on desktop.

## Steps

In the Android column, "yes" means the step runs on the phone, and "—" means
it runs on the computer only.

| # | Stage | Step | Expected result | Android |
| --- | --- | --- | --- | --- |
| M0.1 | M0 | With the phone and the computer on the same Wi-Fi, run `pnpm mobile:start`. Open "Jobs (dev)" and choose the computer's server. | The "Runtime check" screen shows every check with "Pass". | yes |
| M0.2 | M0 | Stop `pnpm mobile:start`. Install the preview APK from its build page and open "Jobs". | The "Runtime check" screen shows every check with "Pass". | yes |

## Run log

One row per build in each run. Dates are `YYYY-MM-DD`. The commit is the
short SHA of the JavaScript the app ran: the checked-out commit for a
development build, the build's commit for a preview APK. Build is the EAS
build id. Results lists each step run, for example `M0.1 pass, M0.2 fail`.

| Date | Commit | Phone and Android version | Build | Results | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-08 | e8448da | Pixel 9 Pro XL, Android 17 | 12044a3b-da8d-4228-aa45-2a7ea7b4e317 (development) | M0.1 pass | Stage M0 lines only. The build is from c08f1a9; Metro served `dev` at e8448da over Wi-Fi. The first run, at step 6.3 on 2026-12-06, failed only the `toSorted` check, which b5974a2 dropped. |
| 2026-12-08 | e8448da | Pixel 9 Pro XL, Android 17 | 350a1fa2-604c-4495-b053-03180c76c49f (preview) | M0.2 pass | Stage M0 lines only. Built from `main`, about 70 minutes from queued to finished on the Free plan. `pnpm mobile:start` was stopped. |
