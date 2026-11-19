# QFlou: Focus Garden & Site Blocker 🌱

*Version 0.3.4 · Chrome extension, Manifest V3. In the app and the toolbar it is simply **QFlou**.*

> **0.3.4: new name.** The app formerly called **Flow Tab** is now **QFlou**. Only the name changed: your garden, site list, settings and exported files carry over (the internal storage keys `flowtab`, `flowtab-prefs`, `flowtab-backup` and the export schema `flowtab-export` keep their old names on purpose). Exports are now saved as `qflou-export-YYYY-MM-DD.json`; older `flow-tab-export-….json` files still import.

QFlou turns your **New Tab page into a living garden**. Each focus session you finish earns **raindrops**; enough raindrops make the growing tree bloom and get planted in your garden. While a session runs, the sites you choose are **gently paused**: opening one shows QFlou's own page, **"Your garden is waiting."**

This version is built from the QC-passed website (the refactored web version): same look, same round-2 rules. The website's *simulated* pause screen is replaced by real pausing in Chrome. Everything stays on your computer.

> **Not published.** This is an unpacked build for testing. It is not on the Chrome Web Store and nothing has been deployed.
>
> **Release plan (Quân's decision):** an **unlisted** Chrome Web Store listing, so only people with the link can find it. Nothing has been submitted.

## Install (Load unpacked)

1. Unzip the extension zip (or use the extension folder as is; in the GitHub repo it is `extension/`).
2. In Chrome (116 or newer) open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and **pick the folder with your mouse** in the file dialog: the folder that contains `manifest.json`. (Typing a path by hand is where most people go wrong.)
5. Open a new tab. Chrome may ask whether to keep the changed New Tab page: choose **Keep it**.
6. Optional: pin QFlou from the puzzle-piece menu to see the countdown badge on its toolbar button.

At install QFlou asks for **no site access** and shows no warning. Site access is asked later, one site at a time (below).

## Setting up site pausing

The first time you press **Start** (or **Set up** under the Start button, or **Set up site pausing** in Settings), QFlou shows a short explainer **before** Chrome's own question:

- Chrome will say QFlou can "read and change your data" on those sites. That's Chrome's standard wording for any extension that can redirect a site.
- QFlou uses it only to show its pause page instead of the site during a focus session. It doesn't read, record or send what you do there.
- **Click "Allow" with your mouse.** Pressing Enter chooses "Deny".

Choose **Not now** and the session still starts; sites without permission just open normally. Each site in Settings shows ✓ (will pause) or **needs permission** (click it to ask for that one site). Adding a site explains and asks for that site only (a site that already has permission is added without it). Removing a site gives its permission back to Chrome. **Delete all data** gives back every site permission and notifications. If you allowed a site before, Chrome may remember it and skip its question. If you deny, Settings shows "Site pausing is off. Your garden still grows." with **Try again** and **Choose fewer sites**.

## Features

- **My Garden** on every New Tab: a floating island, 6 hand-drawn tree species, a growing tree that goes Seed → Sprout → Sapling → Young tree. Trees need 10, 15, 20, 25, then 30 raindrops.
- **Focus 10 / 20 / 30 / 60 minutes** for **2 / 4 / 6 / 12 raindrops** (1 raindrop per 5 minutes). The chosen length is remembered (also across tabs), and the button says it: "Start 60-min focus".
- **Real site pausing** during a session, with "Back to focus" and "Continue anyway" (rules below).
- **Pause 5 min**, once per session.
- **Toolbar countdown badge**: time left on a site you opened with Continue anyway (amber), otherwise the focus time left (green), "II" while paused. Clicking the button opens your garden.
- **Durable timer**: close the tab or the whole browser; the session keeps its start and end time.
- **My Journey**: streaks, minutes, completed sessions, a 7-day chart and history.
- **Optional notification** when a session ends while you're in another tab. Offered once after your first completed session, or in Settings → Notifications. Off unless you turn it on.
- **Settings**: your site list with permission status, the "How sessions are counted" rules, notifications, **Export data** / **Import data**, **Delete all data**.
- **Export / import (0.3.3)**: **Export data** saves your garden, raindrops, journey and site list as a `.json` file (a normal download, no extra permission, nothing uploaded). **Import data** reads such a file, checks it (valid JSON, `schema: "flowtab-export"`, `schemaVersion` 1, at most 5 MB), cleans every value, shows what's in it (sessions, raindrops, trees, sites) and replaces your data only when you press **Replace**. Your current data is saved first in `chrome.storage.local` under **`flowtab-backup`**. Not available during a session. Site permissions are not in the file; after **Replace**, sites that are no longer on your list give their permission back to Chrome (like Delete all), and sites still on it keep theirs.
- **Restore previous data (0.3.3)**: shown in Settings → Your data only while `flowtab-backup` exists. It shows what the backup holds (sessions, raindrops, trees, sites) and asks first; not available during a session. Restoring **swaps** the two: the backup becomes your data and your current data becomes the backup, so pressing it again undoes the restore. Sites not in the restored list give their permission back; restored sites without permission are not asked for automatically, the "X of Y sites will pause" banner says what's missing.
- Accessible: keyboard and screen reader friendly, 44 px targets, `prefers-reduced-motion` respected.

## Rules

| | |
|---|---|
| **Completed** | The timer reached zero. Full reward minus 1 raindrop per "Continue anyway", **always at least 1**. A wilted tree recovers. |
| **Partial** | Ended early after at least **2/3** of the focus time. Half the reward (rounded down) minus 1 per "Continue anyway"; this one can reach 0. No wilting, not counted for streaks. |
| **Not completed** | Ended before 2/3. No raindrops from this session and the growing tree wilts a little (since 0.3.3: not a seed at 0%, which has no raindrops yet and nothing to lose). Raindrops you have and planted trees are never taken away. |

The ring shows the 2/3 mark, and the chip under it says what it means: "2/3 · keep +6 if you stop after 40:00", then "✓ +6 secured".

**Continue anyway.** On the pause page, "Continue anyway · 5 min · −1" opens **only that site for 5 minutes**. Each press costs **a fixed 1 raindrop** (never more). A completed session always keeps at least 1 raindrop. Once a press can no longer cost anything, the button says so honestly: **"Continue anyway · 5 min · no raindrops left to lose"**, and the focus card shows the reward as "+1 (minimum)". That happens when the completed reward is already at its minimum of 1 and an early stop would already earn 0. Opening the same site again during its 5 minutes, in any tab, costs nothing. When the 5 minutes are up, tabs still on that site go back to the pause page with "Your 5 minutes on youtube.com are up." A 5-minute window never runs past the session's end.

**Pause 5 min** (decisions carried over from the website):
1. Once per session, up to 5 minutes; it resumes by itself. The button then says "Pause used".
2. Paused time doesn't count: the end time moves back by the pause. "Resume now" gives back the unused part.
3. The 2/3 rule only counts focused time ("your pause doesn't count").
4. Sites **stay paused** during a pause (the pause page says "Session paused · sites stay paused" and "Your session resumes in 03:12."). Continue anyway still works and still costs 1.
5. Continue windows run on real time; they don't freeze during a pause.

**Closing the browser.** Closing tabs or the browser never ends a session; only "End early" does. Come back after the end time and it counts as **completed** (the result appears on your next New Tab). If Chrome restarts during a session, pausing resumes at start-up.

**Clock moved back** (same as the website): if the device clock goes back to before the session started, the session counts as just started (the timer holds at full length, never negative; quitting then counts as not completed). If it goes back to before the moment you pressed Pause, that pause is undone and given back, and you're told so. Pressing Pause while the clock is behind the start is refused without using up the pause. Moving the clock back only makes a session longer, so nobody gains from it.

**Outside a session** the pause page never blocks: if Chrome ever shows it without a session (a stale rule), it says "No focus session right now" with a button to open the site.

## Privacy, in short

No server, no account, no analytics, no network requests, no remote code, no content scripts, no browsing history. Data lives in `chrome.storage.local`. Details and every permission's reason: **[PRIVACY.md](PRIVACY.md)**.

| Permission | Why |
|---|---|
| `storage` | Saves your garden, sessions and site list on this computer. |
| `alarms` | Ends the session, the pause and each 5-minute window on time, even with no QFlou page open. |
| `declarativeNetRequestWithHostAccess` | Redirects the sites on your list to the pause page, only during a session. Works only on sites you allowed. |
| optional host access, per site | Asked only for the sites you add. Not used to read page content. |
| optional `notifications` | Only if you turn it on: a heads-up when a session ends. |

## Decisions in this build (MVP scope)

Following the Analyst's MVP scope, Creative's UX review, Quân's decisions after QC (0.3.1) and the 0.3.2 feedback round (tester feedback + Analyst/Creative/Brainstorm reviews):

- **Redirect to the pause page + per-site permission** (not block-only), with the explainer above. *Decided: keep.*
- **"Simulate a distraction" and the simulated site are removed.** Real pausing replaces them.
- **Demo mode and the sample garden are removed** from the build (0.3.2), including the `?dev=1` flag, so demo raindrops can never mix into a real garden. Data left by an older test build is cleaned on load (see PRIVACY.md).
- **Notifications stay an optional permission**, asked at the right moment, not at install. *Decided: keep.*
- **Tabs opened with "Continue anyway" go back to the pause page after 5 minutes.** *Decided: keep.*
- **The 1-raindrop floor for completed sessions stays.** The Continue button says "no raindrops left to lose" when a press costs nothing. *Decided.*
- **`blocked.html` stays web-accessible on `<all_urls>`.** This grants no page access (see PRIVACY.md). *Decided: keep.*
- **Tabs already open on a listed site when a session starts are not paused.** *Decided: a known limitation for this version* (see Known limitations).
- **Release: unlisted** on the Chrome Web Store (not submitted yet).
- The toolbar button shows a countdown badge (no popup). In the last 30 seconds of a 5-minute "Continue anyway" window it turns orange and, only if you turned notifications on, one heads-up notification is shown. The pause page and the New Tab show the exact time the site is paused again.
- **Kept unchanged in 0.3.2:** the Continue rule (−1 per press, 5 minutes), the 1-raindrop floor and its "no raindrops left to lose" copy, and the wilting rule.
- **0.3.3:** the name of the mark stays **"2/3"** (one constant, `FT.PARTIAL_LABEL` in `js/shared.js`, also fills the rules card). The app name in texts built by code comes from `FT.APP_NAME`; `manifest.json`, the HTML `<title>`s, the brand line and a few static sentences still said "Flow Tab" literally (in 0.3.3; since 0.3.4 the static app name is QFlou). On upgrade, demo raindrops are still subtracted and trees kept, but only demo raindrops still in the bank (see PRIVACY.md). The Continue rule, the floor and its copy, the wilting rule (apart from the 0% seed) and the permissions are unchanged.

**Prepared outside the package, not published:**
- privacy-policy page, for GitHub Pages (contact filled in); in the GitHub repo: `web/privacy/index.html`;
- Chrome Web Store permission justifications; in the GitHub repo: `store/STORE-JUSTIFICATION.md`;
- store images (done): 5 Store screenshots at 1280×800 in the order 01, 06 (Day 1), 02, 03, 04 (05 is kept as an extra, not uploaded) and a 440×280 promo tile; in the GitHub repo: `store/`.

**Still open:** publishing the privacy-policy page. The contact address is filled in; publishing needs Quân's approval.

## Known limitations

- **Tabs already open on a listed site when a session starts are not paused** (decided for this version) until you navigate in them again (reload, follow a link, or type the address). Handling them would need more permissions (`tabs` or content scripts). Tabs opened with "Continue anyway" *are* sent back to the pause page when their 5 minutes end.
- Only top-level page loads are paused (`main_frame`); a listed site embedded in another page (e.g. a video player) is not.
- In a packed (store) build Chrome rounds alarms up to 30 seconds. While the background script is awake it also uses short timers, so the 5-minute re-pause, the 30-second warning and the end of a session are on time in practice; worst case they are up to ~30 s late when Chrome had put the script to sleep.
- The 30-second warning is a badge colour (and an optional notification). QFlou can't draw anything on the site itself: that would need content scripts or the `scripting` permission, which it doesn't have.
- The timer follows the system clock (see the clock rules).
- One computer only: no sync between devices. You can move your data by hand with Export / Import (0.3.3).
- Up to 100 sites; each address at most 64 characters, each part between dots at most 63. Add the main site instead of a long subdomain: subdomains pause too.
- **The 64-character limit was measured on Chrome 159 with real `updateSessionRules`** (the longest address whose pause rule Chrome accepts; 65 is refused: "regexFilter exceeded the 2KB memory limit when compiled"). `isRegexSupported` says 72, which is wrong, so it isn't used. Older Chrome versions (the manifest allows 116+) may allow less. If Chrome refuses a rule anyway, only that site's rule is skipped, every other site is still paused, and Settings names the skipped site.
- **Chrome may remember a site you allowed before** (e.g. one you removed and added again) and grant it without showing its question. QFlou can't know this in advance (`chrome.permissions.contains` is false until Chrome grants it), so its explainer still appears first and Chrome's question may then not come. Decided after QC handoff (FTX-009).
- The public-suffix list is shortened (e.g. `co.uk` and `com.vn` are refused, but not every suffix is known).
- Not yet done (see the MVP scope): the store listing itself, onboarding, i18n.
- Two QFlou pages saving at the same moment are serialised with a Web Lock (`navigator.locks`), so neither change is lost.

## For developers

- **No demo mode or developer flag** (removed in 0.3.2). The tests move time instead: they shift the saved session's timestamps into the past (the `test_ext.py` helpers `shift` / `end_in` / `window_left`).
- Architecture:
  - `newtab.html` + `js/app.js`: the New Tab UI (from the website).
  - `js/engine.js`: the session rules (start, Continue, Pause, 2/3, clock checks), shared by the New Tab page and the pause page. It keeps a synchronous in-memory copy of `chrome.storage.local` (loaded at start, updated through `chrome.storage.onChanged`), so the website's rule code runs unchanged.
  - `js/shared.js`, `js/trees.js`: constants, data checks, artwork. `FT.rewardsNow()` is the one place every screen reads reward numbers from, and `FT.fmtMinutes()` / `FT.focusedMinutes()` the one minutes rule (always rounded down).
  - `blocked.html` + `js/blocked.js`: the pause page. "Continue anyway" saves the 5-minute window, waits until the background script has lifted that site's rule, then opens the address you asked for.
  - `sw.js`: the background service worker. It never edits your garden; it turns the saved state into `declarativeNetRequest` session rules (only for sites you allowed), wakes up with `chrome.alarms` when something changes by time, sends tabs back to the pause page when a 5-minute window ends, keeps the badge current and, if allowed, notifies 30 seconds before a 5-minute window ends and when a session ends.
- Tests and tooling are kept outside the package (they are not in the extension zip or the GitHub repo):
  - `test_ext.py`: Playwright, headed Chromium under Xvfb, with Chrome's real permission prompt. Last run (0.3.4): 336/336 pass.
  - `verify_zip.py`: loads the unzipped package. Last run (0.3.4): 15/15 pass.
  - `shots.py`: takes the screenshots.

## Screenshots

Taken from the real extension at 1440×900. The garden and history are a realistic made-up week saved into storage. Run `shots.py` to retake them.

- `screenshots/01-newtab-garden.png`
- `screenshots/02-permission-explainer.png`
- `screenshots/03-settings.png`
- `screenshots/04-focus-session.png`
- `screenshots/05-pause.png`
- `screenshots/06-blocked-page.png`
- `screenshots/07-continue-countdown.png`
- `screenshots/08-paused-again.png`
- `screenshots/09-journey.png`
- `screenshots/10-blocked-while-paused.png`
- `screenshots/11-continue-at-floor.png`

```
manifest.json   MV3 manifest
newtab.html     New Tab page          blocked.html   pause page
sw.js           background worker     js/            app, engine, shared, trees, blocked
css/            base, app, ext        fonts/         bundled fonts (OFL)
icons/          16/32/48/128          README.md, PRIVACY.md, CHANGELOG.md
screenshots/    not in the zip
```
