# Acceptance checklist

Manual checks on production, against the commit that `/healthz` reports. Each
stage adds its lines when it ships, and they must pass before the next stage
starts. Stage 0 isn't deployed, so it has none. Done is one logged run of the
whole checklist on a desktop browser, iPhone Safari and Android Chrome.

## Steps

In the device columns, "yes" means the step is run on that device, and "—"
means it isn't.

| # | Stage | Step | Expected result | Desktop | iPhone Safari | Android Chrome |
| --- | --- | --- | --- | --- | --- | --- |
| S1.1 | 1 | Open `https://jobs.<domain>/healthz`. | `{"status":"ok","db":"up","commit":"<sha>"}`, where `<sha>` is the commit just deployed. | yes | — | — |
| S1.2 | 1 | Open `https://jobs.<domain>`. | The sign-in page, or the list when already signed in, with a valid certificate. | yes | — | — |
| S1.3 | 1 | Open `http://jobs.<domain>`. | Redirected to `https://`. | yes | — | — |
| S1.4 | 1 | Open `https://<service>.onrender.com`. | Render's 404 page. | yes | — | — |
| S2.1 | 2 | Sign in with the author's account. | The header shows the email. | yes | yes | yes |
| S2.2 | 2 | Sign in with an account that is not on the list. | The refusal message. Desktop: DevTools shows no `sid` cookie. Phones: a reload still shows the sign-in page. | yes | yes | yes |
| S2.3 | 2 | Sign out. | The sign-in page. | yes | yes | yes |
| S2.4 | 2 | Sign in, redeploy from Render, wait for the deploy, then reload. | Still signed in. | yes | yes | yes |
| S3.1 | 3 | Add an application with company and role only, with a company that says "Test". | It appears at the top of the list with status Saved. | yes | yes | yes |
| S3.2 | 3 | Add one with a 151-character company. | "At most 150 characters" under Company, and the form keeps its values. | yes | yes | yes |
| S3.3 | 3 | Open the list. Desktop: DevTools' responsive mode at 360 px. | Company, role and status only, with no sideways scrolling. | yes | yes | yes |
| S4a.1 | 4a | Tap a row on its role, not its company. Desktop: click it. | The detail page shows every field ("Not set" for an empty one), the quick status control, the timeline, Edit and Move to Trash. | yes | yes | yes |
| S4a.2 | 4a | Edit the location and save. Phones: turn the phone sideways before checking the list. | The new location shows on the detail page and in the list. | yes | yes | yes |
| S4a.3 | 4a | On a Saved application with no date, choose Applied in the quick status control, then Save status. | Choosing Applied fills in today's local date. After Save status, the row moves into date order in the list. | yes | yes | yes |
| S4a.4 | 4a | Add one with a company that says "Test" and the job description `Skills: • A • B`. | On the detail page, each bullet starts a new line. | yes | yes | yes |
| S4a.5 | 4a | Move a "Test" application to Trash. | Back on the list, which no longer shows it. | yes | yes | yes |
| S4a.6 | 4a | Copy the URL of one of the author's applications, then sign in with the second account and open it. | "Not found". | yes | yes | yes |
| S4a.7 | 4a | Change an application's status twice in the quick status control. | The timeline shows the first entry and both changes, oldest first, in local time. | yes | yes | yes |
| S4b.1 | 4b | On an application with a company that says "Test", add two notes. | The newer note shows first, and each shows its local time. | yes | yes | yes |
| S4b.2 | 4b | Edit one of them and save. | The new text shows, with "edited". | yes | yes | yes |
| S4b.3 | 4b | Delete one and cancel the confirmation, then delete it again and confirm. Then reload. | After Cancel, the note stays. After confirming, it disappears and doesn't come back after the reload. | yes | yes | yes |
| S5.1 | 5 | On an application with a company that says "Test", two notes and a status change, Move to Trash. Open Trash from the header, then tap its row on the role, not the company. Desktop: click it. | Desktop: the row shows today's local date under Deleted. The read-only page shows "In Trash since" today's local date, the fields and the timeline, with no notes, Edit or status control. | yes | yes | yes |
| S5.2 | 5 | Restore it. | Its detail page, with both notes. The list shows it again. | yes | yes | yes |
| S5.3 | 5 | Copy its URL, Move it to Trash again and open it from Trash. Delete forever and cancel, then Delete forever again and confirm. Then open the copied URL. | The confirmation names its company and role. After Cancel, the page stays. After confirming, Trash shows without it, and the copied URL shows "Not found". | yes | yes | yes |
| S5.4 | 5 | Tap Export. Desktop: click it, then open the file. | A file named `job-applications-<today's local date>.json` downloads. Desktop: it holds the active and trashed applications with their history and live notes, no deleted note, and not the application deleted in S5.3. | yes | yes | yes |
| S5.5 | 5 | Move a "Test" application with a status change to Trash, open it from Trash and note its timeline. Back on Trash, tap Restore on its row, then open it from the list. | After Restore, the page stays on Trash and the row goes. Its timeline on the detail page is unchanged. | yes | yes | yes |
| S6.1 | 6 | With an application whose company is `São Paulo Test`, type `sao` in Search. | Only São Paulo Test's row shows. Desktop: the URL ends with `?q=sao`. | yes | yes | yes |
| S6.2 | 6 | Clear Search. In the status filter, choose Open, then Closed, then Offer. Tap the Offer row, then go Back. Desktop: click the row. | Open: only the Saved, Applied and Interviewing rows. Closed: only the Offer, Rejected, Withdrawn and No response rows. Offer: only the Offer row. After Back, the list still shows only the Offer row, with Offer in the filter. | yes | yes | yes |
| S6.3 | 6 | Choose All statuses. Tap the Company header twice. Desktop: click it twice, then click the Applied header twice. | Company: A to Z with "↑", then Z to A with "↓". Desktop, Applied: newest first with "↓", then oldest first with "↑", with the rows that have no applied date on top both times. | yes | yes | yes |
| S6.4 | 6 | With applications whose companies are `Acme Test` and, added later, `ACME Test`, tap New and type `acm` in Company. Leave without saving. | One suggestion: `ACME Test`, the newer spelling. | yes | yes | yes |
| S6.5 | 6 | With one "Test" application per status (seven in all), open the list. | Seven different badge colors: Saved slate, Applied blue, Interviewing amber, Offer green, Rejected red, Withdrawn grey, No response purple. | yes | yes | yes |
| S6.6 | 6 | Right-click a row, then press Escape. Tab to a row, press Shift+F10, then press Escape. | The menu shows View, Edit, Notes and Move to Trash: at the pointer after the right-click, and under the company name after Shift+F10. Each Escape closes it and leaves a blue outline around the row. | yes | — | — |

## Run log

One row per device and browser in each run. Dates are `YYYY-MM-DD`, and the
commit is the short SHA from `/healthz`. Results lists each step run, for
example `S1.1 pass, S1.2 fail`.

| Date | Commit | Device and browser | Results | Notes |
| --- | --- | --- | --- | --- |
| 2026-11-19 | 111beb2 | Desktop (Windows 11), Brave | S1.1 pass, S1.2 pass, S1.3 pass, S1.4 pass | Stage 1 lines only. |
| 2026-11-24 | 25b7557 | Desktop (Windows 11), Brave | S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass | Stage 2 lines only. |
| 2026-11-24 | 25b7557 | Android (Pixel 9), Brave | S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass | Stage 2 lines only. Brave, not Chrome: the Android Chrome and iPhone Safari runs come before Stage 3's merge to `main`. |
| 2026-11-26 | 97f27d0 | Desktop (Windows 11), Brave | S3.1 pass, S3.2 pass, S3.3 pass | Stage 3 lines only. No phone was available: the iPhone Safari and Android Chrome runs of S2.1 to S2.4 and S3.1 to S3.3 come before Stage 4a's merge to `main`. |
| 2026-11-28 | 97f27d0 | iPhone 14 Pro, Safari 16.0 | S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass, S3.1 pass, S3.2 pass, S3.3 pass | Stage 2 and 3 phone runs carried over to Stage 4a. S2.2 used the third account; S2.4's one Render redeploy covered both phones. |
| 2026-11-28 | 97f27d0 | Android 17 (Pixel 9 Pro XL), Chrome 158.0.8127.92 | S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass, S3.1 pass, S3.2 pass, S3.3 pass | Stage 2 and 3 phone runs carried over to Stage 4a. S2.2 used the third account; S2.4's one Render redeploy covered both phones. |
| 2026-11-28 | fdee207 | Desktop (Windows 11), Brave | S4a.1 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.5 pass, S4a.6 pass, S4a.7 pass | Stage 4a lines only. S4a.4 and S4a.5 used a "Test" company; S4a.6 used the second account. |
| 2026-11-28 | fdee207 | iPhone 14 Pro, Safari 16.0 | S4a.1 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.5 pass, S4a.6 pass, S4a.7 pass | Stage 4a lines only. S4a.4 and S4a.5 used a "Test" company; S4a.6 used the second account. S4a.2 checked the list with the phone sideways. |
| 2026-11-28 | fdee207 | Android 17 (Pixel 9 Pro XL), Chrome 158.0.8127.92 | S4a.1 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.5 pass, S4a.6 pass, S4a.7 pass | Stage 4a lines only. S4a.4 and S4a.5 used a "Test" company; S4a.6 used the second account. S4a.2 checked the list with the phone sideways. |
| 2026-12-02 | 40eeeca | Desktop (Windows 11), Brave | S4b.1 pass, S4b.2 pass, S4b.3 pass | Stage 4b lines only, on an application with a "Test" company. S4b.3 covered both Cancel and confirm. |
| 2026-12-02 | 40eeeca | iPhone 14 Pro, Safari 16.0 | S4b.1 pass, S4b.2 pass, S4b.3 pass | Stage 4b lines only, on an application with a "Test" company. S4b.3: Safari's native `window.confirm()` dialog showed; Cancel kept the note and OK deleted it. |
| 2026-12-02 | 40eeeca | Android 17 (Pixel 9 Pro XL), Chrome 158.0.8127.92 | S4b.1 pass, S4b.2 pass, S4b.3 pass | Stage 4b lines only, on an application with a "Test" company. S4b.3: Chrome's native `window.confirm()` dialog showed; Cancel kept the note and OK deleted it. |
| 2026-12-02 | 6a9ec2f | Desktop (Windows 11), Brave | S5.1 pass, S5.2 pass, S5.3 pass, S5.4 pass, S5.5 pass | Stage 5 lines only. S5.1 to S5.3 used a new "Test" application with two notes and a status change; S5.5 used a second one with a status change. S5.4 checked the file's contents: trashed applications from S4a.5 with `deletedAt` set, live notes only, and not the application deleted in S5.3. |
| 2026-12-02 | 6a9ec2f | iPhone 14 Pro, Safari 16.0 | S5.1 pass, S5.2 pass, S5.3 pass, S5.4 pass, S5.5 pass | Stage 5 lines only. S5.1 to S5.3 used a new "Test" application with two notes and a status change; S5.5 used a second one with a status change. S5.4 checked the file's name. |
| 2026-12-02 | 6a9ec2f | Android 17 (Pixel 9 Pro XL), Chrome 158.0.8127.92 | S5.1 pass, S5.2 pass, S5.3 pass, S5.4 pass, S5.5 pass | Stage 5 lines only. S5.1 to S5.3 used a new "Test" application with two notes and a status change; S5.5 used a second one with a status change. S5.4 checked the file's name. |
| 2026-12-03 | 1b701e5 | Desktop (Windows 11), Brave | S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass, S6.5 pass, S6.6 pass | Stage 6 lines only, on seven applications with "Test" in the company, one per status, two of them with no applied date. S6.3 also sorted by Applied both ways. |
| 2026-12-03 | 1b701e5 | iPhone 14 Pro, Safari 16.0 | S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass, S6.5 pass | Stage 6 lines only, on the same seven "Test" applications. A long-press on a row's company opened no menu: neither Safari's own link menu nor the row menu. |
| 2026-12-03 | 1b701e5 | Android 17 (Pixel 9 Pro XL), Chrome 158.0.8127.92 | S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass, S6.5 pass | Stage 6 lines only, on the same seven "Test" applications. A long-press on a row's company opened the row menu (View, Edit, Notes and Move to Trash). |
| 2026-12-03 | e79d940 | Desktop (Windows 11), Brave 1.100.59 (Chromium 158.0.8127.92) | S1.1 pass, S1.2 pass, S1.3 pass, S1.4 pass, S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass, S3.1 pass, S3.2 pass, S3.3 pass, S4a.1 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.5 pass, S4a.6 pass, S4a.7 pass, S4b.1 pass, S4b.2 pass, S4b.3 pass, S5.1 pass, S5.2 pass, S5.3 pass, S5.4 pass, S5.5 pass, S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass, S6.5 pass, S6.6 pass | Done check: the full checklist. S2.2 used the third account; one Render redeploy covered S2.4 on all three devices. S3 to S5 ran on three new "Test" applications: one through S3.1, S4a, S4b and S5.5, one with the S4a.4 job description left in Trash by S4a.5, and one with two notes and a status change deleted forever in S5.3. S4a.6 used the second account. S5.4's file contents were checked by eye. S6 lines ran on the seven "Test" applications from Stage 6; S6.3 also sorted by Applied both ways. |
| 2026-12-03 | e79d940 | iPhone 14 Pro, Safari 16.0 | S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass, S3.1 pass, S3.2 pass, S3.3 pass, S4a.1 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.5 pass, S4a.6 pass, S4a.7 pass, S4b.1 pass, S4b.2 pass, S4b.3 pass, S5.1 pass, S5.2 pass, S5.3 pass, S5.4 pass, S5.5 pass, S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass, S6.5 pass | Done check: the full checklist for this column. S2.2 used the third account; one Render redeploy covered S2.4 on all three devices. S3 to S5 ran on three new "Test" applications, as on desktop. S4a.2 checked the list with the phone sideways; S4a.6 used the second account. S5.4 checked the file's name. S6 lines ran on the seven "Test" applications from Stage 6. |
| 2026-12-03 | e79d940 | Android 17 (Pixel 9 Pro XL), Chrome 158.0.8127.92 | S2.1 pass, S2.2 pass, S2.3 pass, S2.4 pass, S3.1 pass, S3.2 pass, S3.3 pass, S4a.1 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.5 pass, S4a.6 pass, S4a.7 pass, S4b.1 pass, S4b.2 pass, S4b.3 pass, S5.1 pass, S5.2 pass, S5.3 pass, S5.4 pass, S5.5 pass, S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass, S6.5 pass | Done check: the full checklist for this column. S2.2 used the third account; one Render redeploy covered S2.4 on all three devices. S3 to S5 ran on three new "Test" applications, as on desktop. S4a.2 checked the list with the phone sideways; S4a.6 used the second account. S5.4 checked the file's name. S6 lines ran on the seven "Test" applications from Stage 6. |
| 2026-12-16 | e11bc99 | Desktop (Windows 11), Brave 1.101.63 (Chromium 159.0.8154.59) | S3.1 pass, S4a.3 pass, S5.3 pass, S6.1 pass, S6.2 pass, S6.3 pass, S6.4 pass | Mobile Stage M2: only the lines its move to `shared/` touches, with the second account, before the preview APK was installed. S5.3 used a new "Test" application without notes or a status change. S6 lines ran on seven "Test" applications, one per status, two of them with no applied date; S6.3 also sorted by Applied both ways. |
| 2026-12-30 | a2f68b4 | Desktop (Windows 11), Brave 1.101.68 (Chromium 159.0.8154.113) | S3.1 pass, S3.2 pass, S4a.2 pass, S4a.3 pass, S4a.4 pass, S4a.7 pass | Mobile Stage M3: only the lines that go through the field checks moved to `shared/`, with the second account, before the preview APK was installed. They ran on three "Test" applications, which then served the phone's run. |
