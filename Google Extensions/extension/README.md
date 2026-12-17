# QFlou: Focus Garden & Site Blocker 🌱

*Version 0.3.8 · Chrome extension, Manifest V3. In the app and the toolbar it is simply **QFlou**.*

> **0.3.5: Tab guard.** During a focus session, switching to a tab (or a window) that already shows a site on your list now shows the pause page too, also for tabs opened before the session. "Continue anyway" starts **one shared 5-minute break for all your listed sites** (still −1 raindrop, same floor rule). If notifications are on, QFlou shows **one** gentle note per session the first time you go to a listed site. "End early" is now **End session**, also on the pause page, with a confirm step. **No new permission.**

> **0.3.4: new name.** The app formerly called **Flow Tab** is now **QFlou**. Only the name changed: your garden, site list, settings and exported files carry over (the internal storage keys `flowtab`, `flowtab-prefs`, `flowtab-backup` and the export schema `flowtab-export` keep their old names on purpose). Exports are now saved as `qflou-export-YYYY-MM-DD.json`; older `flow-tab-export-….json` files still import.

QFlou turns your **New Tab page into a living garden**. Each focus session you finish earns **raindrops**; enough raindrops make the growing tree bloom and get planted in your garden. While a session runs, the sites you choose are **gently paused**: opening one shows QFlou's own page, **"Your garden is waiting."**

This version is built from the tested website (the refactored web version): same look, same round-2 rules. The website's *simulated* pause screen is replaced by real pausing in Chrome. Everything stays on your computer.

> **On the Chrome Web Store.** QFlou is available at https://chromewebstore.google.com/detail/ippmddlmfmfnfknhgodnebpnechgkeil. The listing offered version 0.3.7 when checked on 7 December 2026. This folder is the 0.3.8 unpacked build, not yet the Store version: you can install the Store copy, or Load unpacked this folder to try 0.3.8.

## Install (Load unpacked)

1. Unzip the extension zip (or use the extension folder as is; in the GitHub repo it is `extension/`).
2. In Chrome (116 or newer) open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and **pick the folder with your mouse** in the file dialog: the folder that contains `manifest.json`. (Typing a path by hand is where most people go wrong.)
5. Open a new tab. Chrome may ask whether to keep the changed New Tab page: choose **Keep it**.
6. Recommended: pin QFlou from the puzzle-piece menu (the puzzle-piece icon → the pin next to QFlou). Only a pinned button shows the countdown badge and the ✓ when a session is completed.

At install QFlou asks for **no site access** and shows no warning. Site access is asked later, one site at a time (below).

## Setting up site pausing

The first time you press **Start** (or **Set up** under the Start button, or **Set up site pausing** in Settings), QFlou shows a short explainer **before** Chrome's own question:

- Chrome will say QFlou can "read and change your data" on those sites. That's Chrome's standard wording for any extension that can redirect a site.
- QFlou uses it only to show its pause page instead of the site during a focus session. It doesn't read, record or send what you do there.
- **Click "Allow" with your mouse.** Pressing Enter chooses "Deny".

Choose **Not now** and the session still starts; sites without permission just open normally. Each site in Settings shows ✓ (will pause) or **needs permission** (click it to ask for that one site). Adding a site explains and asks for that site only (a site that already has permission is added without it). Removing a site gives its permission back to Chrome. **Delete all data** gives back every site permission and notifications. If you allowed a site before, Chrome may remember it and skip its question. If you deny, Settings shows "Site pausing is off. Your garden still grows." with **Try again** and **Choose fewer sites**.

## Features

- **My Garden** on every New Tab: a floating island, 6 hand-drawn tree species, a growing tree that goes Seed → Sprout → Sapling → Young tree. Trees need 10, 15, 20, 25, then 30 raindrops.
- **Garden collection (0.3.8, was "Trees to unlock")**: under the title, every species with how many trees of it you have planted: **Growing now** (with **· N planted** if you already have some), **Unlocked** / **Unlocked · N planted**, or **Not yet planted**. The species of the next tree is random: until you own all 6 species it is always one you do not have yet (in random order); after that it is any species except the one you just planted. A tree already in progress when you update keeps its species. The raindrops per tree are unchanged (10, 15, 20, 25, then 30). Meadow Oak and Morning Pine use two pictures from the Flow case study Figma file (credited to kwan & Lou), bundled for QFlou (see `assets/ASSETS.md`; nothing is fetched at runtime); the other four keep the drawn art. Trees not yet planted are dark silhouettes; Unlocked and Growing now trees are in full colour (green chip / soft blue chip).
- **A full garden shrinks (0.3.6)**: up to 12 trees stand in the hand-placed spots; from the 13th tree on, all trees are laid out in rows on the island and get smaller so every one of them fits. No tree is hidden or lost. Hover or click a tree to see its name and planting date.
- **Sample garden (0.3.6)**: "See a sample garden" shows 5 made-up trees, view only, with a banner and **Back to my garden**. Nothing is read from or written to storage for it, and it never mixes with your data.
- **Full-screen focus (0.3.6; optional since 0.3.8)**: off by default. Turn on **Settings → Focus and sound → Start focus in full screen** and Start also puts the New Tab in full screen (from your click; no permission). The choice applies from your next session. With it off, the session runs in a normal tab and nothing is shown when you switch tabs; listed sites are still paused. If you leave full screen during the session (Esc, F11, switching tabs), the same choices as the pause page appear: **Back to focus** (full screen again), **Continue anyway**, **End session**. Leaving full screen costs nothing by itself; only Continue anyway costs, as on the pause page. During Pause the main button is **Resume focus**, there is no Continue anyway and **Stay paused** just closes the box. During a break Continue anyway is hidden (the break is already running). If Chrome refuses full screen, the session simply runs as before. When the session ends, the page leaves full screen on its own.
- **Focus 10 / 20 / 30 / 60 minutes** for **2 / 4 / 6 / 12 raindrops** (1 raindrop per 5 minutes). The chosen length is remembered (also across tabs), and the button says it: "Start 60-min focus".
- **Real site pausing** during a session, with "Back to focus" and "Continue anyway" (rules below).
- **Pause 5 min**, once per session.
- **Toolbar countdown badge**: time left on a site you opened with Continue anyway (amber), otherwise the focus time left (green), "II" while paused. Since 0.3.8 it shows **✓** (same green) when a session is completed, until a garden tab is on screen (at most 10 minutes; an ended-early session gets no ✓). Clicking the button brings a garden tab that is already open to the front (in its window), or opens one if none is open. Pin the button to see the badge.
- **Back to browser (0.3.8)**: during a session the garden's top bar has **← Back to browser**: it takes you back to the tab you were working in (also in another window), and the session keeps going. It leaves full screen first if you are in it. QFlou keeps only that tab's id in memory (`workTab`, no address). If that tab was closed, the button hides. On a narrow window only the arrow shows.
- **End sound (0.3.8, optional)**: **Settings → Focus and sound → Play a sound when focus ends** (off by default), volume Low / Medium / High and **Preview**. A short water-drop sound made in the page (Web Audio, no sound file), played once from an open garden tab when a session is completed; not for an early end, and not when the result is found later (browser closed or asleep). Chrome may block it until you have clicked in the garden once.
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

**Continue anyway.** On the pause page, "Continue anyway · 5 min · −1" starts **one shared 5-minute break for all your listed sites** (0.3.5; it used to open only that site). Each press costs **a fixed 1 raindrop** (never more), and pressing it again while the break runs costs nothing. A completed session always keeps at least 1 raindrop: when a press can't take anything more, the button says "no raindrops left to lose". When the break ends, your listed sites are paused again: open tabs on them go back to the pause page, and so does any listed site you switch to.

**Tab guard (0.3.5).** While a session runs and no break is on, switching to a tab or a window that shows a listed site (also one opened before the session) sends that tab to the pause page after a short moment (0.4 s), if you are still on that tab in the focused window. Passing quickly over a tab or a window (for example with Alt-Tab) does nothing (one exception on some systems: see Known limitations). **Back to focus** returns you to the tab you were on, if it still exists, otherwise to your garden. New Tab pages, `chrome://` pages and sites that are not on your list are never touched. During a pause the guard still applies; the pause page then shows **Resume focus** and no "Continue anyway". If notifications are on, one gentle note per session says "Your garden is waiting · You're heading to youtube.com. 13:20 of focus left." It only informs and costs nothing, and it never appears while the 30-second break heads-up is showing (it can then come on a later visit).

**End session.** The focus card and the pause page both have **End session**. It always asks first and lists what you keep (raindrops and trees you already have) and what this session gives or loses (its reward, wilting, streak).

**Pause 5 min** (same rules as the website):
1. Once per session, up to 5 minutes; it resumes by itself. The button then says "Pause used".
2. Paused time doesn't count: the end time moves back by the pause. "Resume now" gives back the unused part.
3. The 2/3 rule only counts focused time ("your pause doesn't count").
4. Sites **stay paused** during a pause, and the Tab guard still applies. Since 0.3.5 the pause page then offers **Resume focus** instead of "Continue anyway".
5. A break and a pause never overlap: Pause waits until a running break ends. The break runs on real time.

**Closing the browser.** Closing tabs or the browser never ends a session; only "End session" does. Come back after the end time and it counts as **completed** (the result appears on your next New Tab). If Chrome restarts during a session, the session carries on and the pausing rules are set up again a moment after start-up (see Known limitations for tabs Chrome restores).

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
| optional `notifications` | Only if you turn it on: a “Focus complete” note when a session ends, and a 30-second heads-up before a break ends. |

## Scope of this build (MVP)

What this build keeps, after the MVP scope, the UX review, the 0.3.1 fixes and the 0.3.2 feedback round:

- **Redirect to the pause page + per-site permission** (not block-only), with the explainer above. *Kept.*
- **"Simulate a distraction" and the simulated site are removed.** Real pausing replaces them.
- **Demo mode and the sample garden are removed** from the build (0.3.2), including the `?dev=1` flag, so demo raindrops can never mix into a real garden. Data left by an older test build is cleaned on load (see PRIVACY.md).
- **Notifications stay an optional permission**, asked at the right moment, not at install. *Kept.*
- **Tabs opened with "Continue anyway" go back to the pause page after 5 minutes.** *Kept.*
- **The 1-raindrop floor for completed sessions stays.** The Continue button says "no raindrops left to lose" when a press costs nothing. *Kept.*
- **`blocked.html` stays web-accessible on `<all_urls>`.** This grants no page access (see PRIVACY.md). *Kept.*
- **Tab guard (0.3.5):** tabs already open on a listed site are paused when you switch to them during a session (they used to stay open).
- **0.3.8:** after End session or a natural end, the pause page shows "The gate is open." with "Open [domain]" (the exact original address, no automatic redirect) and "Open my garden". The address stays only in the page hash, never in storage. No new permissions.
- **0.3.7:** locked trees in "Trees to unlock" (now "Garden collection") are dark silhouettes; the Settings switch for the "Focus complete" note is removed for now (notifications work as before it); the privacy texts (`PRIVACY.md`, the web policy page and `web/PRIVACY.md`) match each other and this version. No new permissions.
- **0.3.6:** trees-to-unlock list, a garden that shrinks when full, full-screen focus and a view-only sample garden. My Journey already shows real data only in the extension (its Real | Demo switch was removed in 0.3.2); the web demo hides its switch behind a flag. The icon and the internal `flowtab-*` storage keys are kept on purpose, for continuity and so that upgrades keep your data.
- **Chrome Web Store:** QFlou is available at https://chromewebstore.google.com/detail/ippmddlmfmfnfknhgodnebpnechgkeil. This 0.3.8 package is an unpacked build of the next version, not yet the Store copy.
- The toolbar button shows a countdown badge (no popup). In the last 30 seconds of a 5-minute "Continue anyway" window it turns orange and, only if you turned notifications on, one heads-up notification is shown. The pause page and the New Tab show the exact time the site is paused again.
- **Kept unchanged in 0.3.2:** the Continue rule (−1 per press, 5 minutes), the 1-raindrop floor and its "no raindrops left to lose" copy, and the wilting rule.
- **0.3.3:** the name of the mark stays **"2/3"** (one constant, `FT.PARTIAL_LABEL` in `js/shared.js`, also fills the rules card). The app name in texts built by code comes from `FT.APP_NAME`; `manifest.json`, the HTML `<title>`s, the brand line and a few static sentences still said "Flow Tab" literally (in 0.3.3; since 0.3.4 the static app name is QFlou). On upgrade, demo raindrops are still subtracted and trees kept, but only demo raindrops still in the bank (see PRIVACY.md). The Continue rule, the floor and its copy, the wilting rule (apart from the 0% seed) and the permissions are unchanged.

**Prepared outside the package:**
- privacy-policy page, for GitHub Pages (contact filled in); in the GitHub repo: `web/privacy/index.html`. A 0.3.7 policy page is already on GitHub Pages. The 0.3.8 wording in this package has not been published there.
- Chrome Web Store permission justifications; in the GitHub repo: `store/STORE-JUSTIFICATION.md`;
- store images (done): 5 Store screenshots at 1280×800 in the order 01, 06 (Day 1), 02, 03, 04 (05 is kept as an extra, not uploaded) and a 440×280 promo tile; in the GitHub repo: `store/`.

**GitHub Pages:** the privacy page already there is still the 0.3.7 policy. This 0.3.8 package does not claim that 0.3.8 is on the Store or on Pages.

## Known limitations

- **Upgrading in the middle of a session from 0.3.3/0.3.4 (Q35-006):** a per-site "Continue anyway" window that is still open becomes the shared break, so every listed site is open until that old window ends (at most 5 minutes), at no extra cost. Afterwards all listed sites are paused again.
- **Upgrading from 0.3.6:** 0.3.6 had a Settings switch for the "Focus complete" note; 0.3.7 removes it for now. A choice saved by 0.3.6 is ignored, so whenever notifications are allowed both the "Focus complete" note and the 30-second heads-up come.
- **Click areas in a full garden (measured):** from 13 trees on, each tree's click area is one cell of the grid, about 2.5 times as wide as it is tall, so the height runs out first. Smallest click area, width × height in CSS px (measured in Chromium, 0.3.6):
  - 800 × 600 window: 83.8 × 33.8 at 13 trees, 68.3 × 27.5 at 30, 58.1 × 23.4 at 40, 49.3 × 19.9 at 60, 37 × 14.9 at 100, 25.6 × 10.3 at 200, 8.5 × 3.4 at 2,000.
  - 1280 × 800 window: 91.8 × 37 at 13 trees, 74.9 × 30.2 at 30, 63.6 × 25.6 at 40, 56.3 × 22.7 at 50, 54 × 21.8 at 60, 40.6 × 16.4 at 100, 28.1 × 11.3 at 200, 9.3 × 3.8 at 2,000.
  - So the areas are under 24 px tall from about 40 trees (800 × 600) or 50 trees (1280 × 800), and they keep shrinking as the garden grows.
  - Up to 12 trees, each tree itself is the click target (at least 81.3 × 101.6 px at 800 × 600), but neighbouring trees overlap, so part of a tree can be covered by the one in front.
  - Every tree is also reachable with the keyboard (Tab to the garden, then the arrow keys, Home / End, Enter), which is the easier way in a very full garden.
- **Full screen (0.3.6)** needs a click, so it is only asked for from Start and Back to focus. The very first Start that first shows Chrome's site question may start without full screen (the click is used up by the question). Chrome controls how full screen ends (Esc, F11, switching tabs); QFlou only notices that it ended.
- **A very fast Alt-Tab that ends in another app:** on some systems (seen on a Linux desktop), passing quickly over a Chrome window that shows a listed site and ending in another app can still pause that tab, because Chrome reports that window as the last one focused. Nothing is lost: **Back to focus** or going back to the tab works as usual.
- **Tabs restored when Chrome restarts during a session:** Chrome may load a restored tab on a listed site before QFlou has set its pausing rules up again (they come back within about a second of start-up), so that page can open and stay open. It is paused the next time you switch to it, reload it or navigate in it.
- **Tab guard only reacts when you switch tabs or windows.** A listed site that is already the active tab when a session starts is paused the next time you switch to it or navigate in it. Background tabs are left alone until you switch to them. Without the `tabs` permission QFlou can only see tabs on sites you allowed, so a listed site whose permission you didn't give is not guarded.
- Only top-level page loads are paused (`main_frame`); a listed site embedded in another page (e.g. a video player) is not.
- In a packed (store) build Chrome rounds alarms up to 30 seconds. While the background script is awake it also uses short timers, so the 5-minute re-pause, the 30-second warning and the end of a session are on time in practice; worst case they are up to ~30 s late when Chrome had put the script to sleep.
- The 30-second warning is a badge colour (and an optional notification). QFlou can't draw anything on the site itself: that would need content scripts or the `scripting` permission, which it doesn't have.
- The timer follows the system clock (see the clock rules).
- One computer only: no sync between devices. You can move your data by hand with Export / Import (0.3.3).
- Up to 100 sites; each address at most 64 characters, each part between dots at most 63. Add the main site instead of a long subdomain: subdomains pause too.
- **The 64-character limit was measured on Chrome 159 with real `updateSessionRules`** (the longest address whose pause rule Chrome accepts; 65 is refused: "regexFilter exceeded the 2KB memory limit when compiled"). `isRegexSupported` says 72, which is wrong, so it isn't used. Older Chrome versions (the manifest allows 116+) may allow less. If Chrome refuses a rule anyway, only that site's rule is skipped, every other site is still paused, and Settings names the skipped site.
- **Chrome may remember a site you allowed before** (e.g. one you removed and added again) and grant it without showing its question. QFlou can't know this in advance (`chrome.permissions.contains` is false until Chrome grants it), so its explainer still appears first and Chrome's question may then not come (FTX-009).
- The public-suffix list is shortened (e.g. `co.uk` and `com.vn` are refused, but not every suffix is known).
- Not yet done (see the MVP scope): onboarding, i18n.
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
  - `test_ext.py`: Playwright, headed Chromium under Xvfb, with Chrome's real permission prompt. Last run (0.3.6): see the 0.3.6 fix notes (the full 0.3.5 regression, Tab guard included, plus the 0.3.6 checks).
  - `verify_zip.py`: loads the unzipped package. Last run (0.3.6): see the 0.3.6 fix notes.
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
