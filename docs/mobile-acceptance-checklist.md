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
it runs on the computer only. The lines run in order: each starts where the
one before leaves the app.

| # | Stage | Step | Expected result | Android |
| --- | --- | --- | --- | --- |
| M0.1 | M0 | With the phone on the Wi-Fi of the router the computer is on, run `pnpm mobile:start`. Open "Jobs (dev)", choose the computer's server, and tap "Runtime check" below "Sign in with Google" (signed in: below "Sign out"). | The "Runtime check" screen shows every check with "Pass". | yes |
| M0.2 | M0 | Stop `pnpm mobile:start`. Install the preview APK from its build page, open "Jobs", and tap "Runtime check" below "Sign in with Google" (signed in: below "Sign out"). | The "Runtime check" screen shows every check with "Pass". | yes |
| M1.1 | M1 | Go back to the sign-in screen. Tap "Sign in with Google" and choose the second account. | "Signed in as" and the second account's email. | yes |
| M1.2 | M1 | Tap "Sign out". Tap "Sign in with Google" and choose the third account, which isn't on the list. | The sign-in screen, with "This Google account is not allowed to use this app." below the button. | yes |
| M1.3 | M1 | Sign in with the second account, then tap "Sign out". | "Signed in as" and the second account's email, then the sign-in screen. | yes |
| M1.4 | M1 | Sign in with the second account. In Render, redeploy, and wait until `/healthz` answers `"db":"up"`. Close "Jobs" (swipe it out of the recent apps) and open it again. | Still "Signed in as" and the second account's email, with no account sheet. | yes |
| M1.5 | M1 | On desktop, sign in to the web app with the second account, add an application with company and role only, with a company that says "Test", then sign out. | The header shows the email, the list shows the application, then the sign-in page shows. | — |
| M2.1 | M2 | On desktop, sign in to the web app with the second account, check that it holds at least two applications, one of them with a note and a status change, and close the tab. On the phone, signed in to "Jobs" with the second account, pull down on the list so it shows them, then close "Jobs" (swipe it out of the recent apps). Wait 20 minutes with no request to the server, `/healthz` included: Render's free service sleeps after 15. Open "Jobs". | The list shows at once. Under the header, "Syncing…", "Waking server…" after about 5 seconds, then "All changes synced · just now". | yes |
| M2.2 | M2 | Turn on airplane mode, and check that Wi-Fi is off too. Close "Jobs" and open it again, then open the application with the note. Then turn airplane mode off. | The list, then the detail page with every field, the timeline and the note, under "Offline · synced …". With the network back, "All changes synced · just now" within seconds. | yes |
| M2.3 | M2 | On desktop, open the web app, signed in with the second account, and change that application's location. On the phone, go back to the list, pull down, and open the application. | The detail page shows the new location. | yes |
| M2.4 | M2 | On desktop, move another of the second account's applications to Trash and delete it forever. On the phone, go back to the list and pull down. | Its row is gone, and the other applications are still there. | yes |
| M3.1 | M3 | On desktop, signed in to the web app with the second account, check that it holds at least three applications. On the phone, signed in to "Jobs" with the second account, turn on airplane mode, and check that Wi-Fi is off too. Tap New, type a company that says "Test" and a role, and tap Save. Open the new application, choose Applied and tap Save status. Turn airplane mode off, then open the application on desktop. | The list shows the new row at once. Choosing Applied fills in today's local date. After Save status, "3 changes waiting · offline". With the network back, "All changes synced · just now" within seconds, and desktop shows the application with status Applied and today's date. | yes |
| M3.2 | M3 | Turn on airplane mode. On desktop, change that application's location to `Lisbon`. On the phone, tap Edit, change the location to `Remote` and tap Save. Turn airplane mode off, wait for the sync, and reload the page on desktop. On the phone, tap "Use Lisbon", wait for the sync, and reload on desktop again. | After the first sync, both show Remote, and the phone shows "Location was also changed elsewhere to Lisbon." with "Use Lisbon" and "Dismiss". After "Use Lisbon", the notice goes at once, and both show Lisbon. | yes |
| M3.3 | M3 | Turn on airplane mode and tap Move to Trash. Turn airplane mode off, wait for the sync, and open Trash on desktop. | The list, without the application, under "1 change waiting · offline". After the sync, desktop shows it in Trash. | yes |
| M3.4 | M3 | Tap New, type a 151-character company and a role, and tap Save. Then go back to the list. | "At most 150 characters" under Company and "Check the fields" above Save. The form keeps its values, and the bar still says "All changes synced". The list has no new row. | yes |
| M3.5 | M3 | Open another application and turn on airplane mode. Tap Edit, type a next step and tap Save. On desktop, move that application to Trash and delete it forever. On the phone, turn airplane mode off, go back to the list and wait for the sync. Tap "Sync problems (1)" in the bar, then Dismiss. | Its row is gone from the list. The "Sync problems" screen shows its company and role, "Change next step", "It was deleted forever on another device." and the text that was typed. After Dismiss, it says "No sync problems." | yes |
| M3.6 | M3 | Go back to the list, open another application and turn on airplane mode. Tap Edit, change the location and tap Save. In Atlas, delete the document with the second account's email from `jobs_prod`'s `mobiledevices`. Turn airplane mode off. On the sign-in screen, sign in with the author's account and tap Cancel. Then sign in with the second account, wait for the sync, and open the application on desktop. | With the network back, the sign-in screen, with "Signed out. 1 change is waiting; sign in to send it." The author's account gets "Erase unsent changes?", and Cancel leaves the sign-in screen with the same message. The second account gets no question, and after the sync desktop shows the new location. | yes |

## Run log

One row per build in each run. Dates are `YYYY-MM-DD`. The commit is the
short SHA of the JavaScript the app ran: the checked-out commit for a
development build, the build's commit for a preview APK. Build is the EAS
build id. Results lists each step run, for example `M0.1 pass, M0.2 fail`.

| Date | Commit | Phone and Android version | Build | Results | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-08 | e8448da | Pixel 9 Pro XL, Android 17 | 12044a3b-da8d-4228-aa45-2a7ea7b4e317 (development) | M0.1 pass | Stage M0 lines only. The build is from c08f1a9; Metro served `dev` at e8448da over Wi-Fi. The first run, at step 6.3 on 2026-12-06, failed only the `toSorted` check, which b5974a2 dropped. |
| 2026-12-08 | e8448da | Pixel 9 Pro XL, Android 17 | 350a1fa2-604c-4495-b053-03180c76c49f (preview) | M0.2 pass | Stage M0 lines only. Built from `main`, about 70 minutes from queued to finished on the Free plan. `pnpm mobile:start` was stopped. |
| 2026-12-11 | 0b74bde | Pixel 9 Pro XL, Android 17 | 3482d702-a992-4c9c-b56c-fe48e76fafc9 (preview) | M1.1 pass, M1.2 pass, M1.3 pass, M1.4 pass | Stage M1 lines only. Built from `main`, about 46 minutes from queued to finished on the Free plan. `pnpm mobile:start` was stopped. Observe showed version 1.0.0 with its startup timings. With the second account off `ALLOWED_EMAILS` again, the app opened on the sign-in screen and `jobs_prod` held no device document for it. |
| 2026-12-11 | 0b74bde | Brave 1.101.63 (Chromium 159.0.8154.59), Windows 11 | — | M1.5 pass | Run on production before the preview APK was installed. The second account's application was then deleted forever. |
| 2026-12-17 | e11bc99 | Pixel 9 Pro XL, Android 17 | 6fe48340-3964-44cd-ad51-0a4415079690 (preview) | M2.1 pass, M2.2 pass, M2.3 pass, M2.4 pass | Stage M2 lines only, on the seven "Test" applications from the web checklist's run of 2026-12-16. Built from `main`, about 38 minutes from queued to finished on the Free plan. `pnpm mobile:start` was stopped. In M2.2, airplane mode went off about 4 minutes after the app opened, between two of its own retries. The applications were then deleted forever, and the phone's list was empty after a pull. With the second account off `ALLOWED_EMAILS` again, the app opened on the sign-in screen and `jobs_prod` held no device document for it. |
| 2026-12-30 | a2f68b4 | Pixel 9 Pro XL, Android 17 | 7ffd39c6-d803-426a-8327-cf38b4ce8bd0 (preview) | M3.1 pass, M3.2 pass, M3.3 pass, M3.4 pass, M3.5 pass, M3.6 pass | Stage M3 lines only, on the three "Test" applications from the web checklist's run of the same day and the one M3.1 adds. Built from `main`, about 3 hours 24 minutes from start to finish on the Free plan, and installed over Stage M2's APK. `pnpm mobile:start` was stopped. M3.4's 151 characters were copied from a next step set on desktop. The applications were then deleted forever, and the phone's list was empty after a pull. With the second account off `ALLOWED_EMAILS` again, the app opened on the sign-in screen and `jobs_prod` held no device document for it. |
