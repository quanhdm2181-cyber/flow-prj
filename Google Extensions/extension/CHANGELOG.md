# Changelog

## 0.3.8 (this package; not yet the Store version)

- **After a session ends:** the pause page stays on that tab and shows "The gate is open." A primary "Open [domain]" button opens the exact original address (http and https only); "Open my garden" returns to the garden. There is no automatic redirect, including when the session ends on its own (this replaces the old 1.5-second auto-open). The site is shown with the first letter of its domain (no favicon, no new permission). Enter and Space are ignored for 700 ms so a leftover key press does not open the site. The address is held only in the page's `#fragment`, never stored or sent, and any `#` fragment of the original address is kept. Block rules are removed before the site is opened.
- **Privacy:** `PRIVACY.md`, the policy page and `web/PRIVACY.md` now say the same thing for 0.3.8, including how the return address is held only in the page hash. They also state that QFlou is available on the Chrome Web Store (the listing may still show an earlier version until 0.3.8 is submitted). If you have removed a site from your list after the return card appeared, "Open [site]" is withdrawn and only "Open my garden" remains.
- **Open [domain]:** the current site list is read again at click time. If the host is no longer listed, or the locked address no longer matches the list, the site is not opened; only "Open my garden" remains. If that list cannot be read, the site is not opened and the card says "Couldn't open the site yet. Try again."
- **Random tree species and "Garden collection":** the next tree is picked at random. Until all 6 species are in your garden it is always one you do not have yet; after that, any species except the one just planted. The list under the title is now "Garden collection": each species shows **Growing now**, **Unlocked** / **Unlocked · N planted** or **Not yet planted**, with no fixed raindrop number per species (the cost of each tree is unchanged). A tree already growing when you update keeps its species. The view-only sample garden always grows a lemon tree. One optional field (`nextSpecies`) is added to your saved data and export file; schema version stays 1 and older files still import.
- **Full screen on Start is now optional (off by default):** Settings → **Focus and sound** → "Start focus in full screen". **If you used 0.3.7 or earlier: after this update Start no longer goes full screen until you turn it on again.** The choice is saved in your settings (`fullScreen`) and is part of the export.
- **Back to browser:** during a session the garden's top bar has a "← Back to browser" button that returns you to the tab you were working in (also in another window), leaving full screen first; the session keeps going. Only that tab's id is kept, in memory (`workTab` in `chrome.storage.session`, no address), separate from the Tab guard's `guardPrev`. If the tab was closed, the button hides.
- **Toolbar button:** shows ✓ when a session is completed, until a garden tab is on screen (at most 10 minutes; no ✓ for an early end). Clicking it brings an open garden tab to the front instead of opening another one (found with `chrome.runtime.getContexts`, no `tabs` permission). The "Focus complete" note also brings an open garden tab to the front, and now says "Open a new tab to see your garden." Open garden tabs are told at once when the time is up.
- **One result:** with several garden tabs open, the result box opens once, in the tab you are looking at.
- **Optional end sound:** Settings → Focus and sound → "Play a sound when focus ends" (off by default), Low / Medium / High and Preview. A short water-drop sound generated with Web Audio (no sound file, no `offscreen`), played once from an open garden tab, only for a completed session seen when it ends. Saved in `flowtab-prefs`.
- **Fixed:** after "Back to my garden" in the result box, the "+N raindrops" banner no longer appears again in the same tab (it still shows in another garden tab that didn't show the result).
- **Privacy and Store texts:** describe the new behaviour and keys (`fullScreen`, `sound`, `soundLevel`, `workTab`, `doneSeen`, `soundPlayed`, and the `nextSpecies` field); the legal basis is now Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 and Nghị định 356/2025/NĐ-CP (replacing Nghị định 13/2023/NĐ-CP).
- No new permissions, no network requests, same `flowtab-*` keys and export schema (version 1).


## 0.3.7 (Chrome Web Store)

- **Trees to unlock:** a tree you haven't unlocked yet is now a dark silhouette of its own picture (same shape, colours hidden), on a dashed grey chip, for both the two bundled pictures and the drawn trees. Unlocked trees stay in full colour on a green chip; the tree that is growing now stays in full colour on a soft blue chip, with "Growing now" in blue. Only CSS changed; nothing new is stored.
- **Privacy:** `PRIVACY.md`, the policy page `web/privacy/index.html` and the new `web/PRIVACY.md` now say the same thing for 0.3.7: Tab guard (no addresses or browsing history, only the domain names you type), `guardPrev` (one tab id in `chrome.storage.session`), notifications (optional), the view-only sample garden, export/import (`flowtab-export`, 5 MB limit, `flowtab-backup` restore that swaps), bundled artwork, and the website demo (`flowtab-web`, the old `flowtab-web-sample` key removed on load).
- **Notifications:** the Settings switch for the "Focus complete" note is removed for now. Notifications work as they did before it: with the optional `notifications` permission allowed, the "Focus complete" note and the 30-second heads-up before a break ends both come. A setting saved by 0.3.6 (in your data or in an export file) is ignored and no longer mutes anything.
- No new permissions, no network requests, same `flowtab-*` keys and export schema (version 1).

## 0.3.6 (not published)

- **Trees to unlock** replaces "Home garden · N trees": each species with the raindrops it needs (10, 15, 20, 25, 30, 30) and Unlocked / Growing now / Locked, from the existing rules. Meadow Oak and Morning Pine use two pictures from the Flow case study Figma file (credited to kwan & Lou), downloaded once and bundled for QFlou (`assets/trees/*.webp`, source in `assets/ASSETS.md`); nothing is fetched at runtime. The other species keep the drawn art (the case study has no matching pictures).
- **A full garden shrinks**: from 13 trees on, all trees are laid out on the island and made smaller so every tree is visible (tested with 0, 1, 12, 13, 200 and 2000 trees). Clicking a tree pins its name and planting date. "(N resting beyond the island)" is gone.
- **Full-screen focus**: Start asks for full screen (user gesture, no permission). Leaving full screen during a session shows Back to focus / Continue anyway / End session; leaving costs nothing, only Continue anyway costs (−1 raindrop, shared 5-minute break, same floor rule). Pause: Resume focus + Stay paused, no Continue anyway. Break: no Continue anyway. Refused full screen: the session runs as before. Session end: full screen ends on its own.
- A Settings switch for the "Focus complete" note (removed again in 0.3.7).
- **Sample garden**, view only: 5 made-up trees, banner and Back to my garden; nothing is stored. No developer flag.
- My Journey: unchanged in the extension (real data only since 0.3.2).
- Q35-006 (mid-session upgrade from 0.3.4 opens all sites until the old window ends) is listed as a known limitation. The icon and the `flowtab-*` keys are kept on purpose, for continuity and so that upgrades keep your data.
- **Tab guard and break fixes (same version, not published):** the Tab guard ignores a tab you only pass through on the way to another app, DevTools or a fast Alt-Tab, and the pause page knows the tab of the window you came from; the sample garden shows its own growing tree and hides your raindrops and streak, and keeps the timer and End session on screen during a session; the full-screen popup offers "Continue anyway" only when it would really start a break (not during a break, not with an empty list, not in the last 2 seconds) and its message says what really happened; a "Back to full screen" link on the focus card; in a full garden every tree has its own click area and the garden is keyboard-navigable.
- No new permission, CSP unchanged, storage keys and export schema unchanged.

## 0.3.5 (Improvement 1: Tab guard, not published)

- **Tab guard**: during a focus session, switching to a tab or a window that shows a listed site (also a tab opened before the session) sends it to the pause page, unless a break is running. Only sites on your list, only tabs whose address Chrome reveals without the `tabs` permission (sites you allowed). New Tab and `chrome://` pages are never touched. **No new permission**: still `storage`, `alarms`, `declarativeNetRequestWithHostAccess`, optional notifications and optional per-site access.
- **One shared break**: "Continue anyway" now starts one 5-minute break for all listed sites (was: only that site). Still a fixed −1 raindrop with the same floor rule and the "no raindrops left to lose" copy. When it ends, tabs on listed sites go back to the pause page. Badge countdown and the 30-second heads-up are unchanged (their text now speaks of the break). A per-site window saved by 0.3.4 during a running session becomes the shared break.
- **One gentle note per session**: the first time you go to a listed site, if notifications are already allowed: "Your garden is waiting · You're heading to youtube.com. 13:20 of focus left." It costs nothing, and clicking it just closes it.
- **End session**: "End early" is renamed "End session" (focus card and its dialog), and the pause page gets an **End session** text button with a confirm step that lists what you keep and what this session gives or loses.
- **Pause and the guard**: during Pause the pause page hides "Continue anyway" and its main button becomes **Resume focus**. A break and a pause never overlap.
- **Back to focus**: returns to the tab you were on if it still exists, otherwise to your garden.
- Privacy: no address and no tab switch is stored. Two new memory-only notes, `guardNotified` and `guardPrev` (one tab id), see PRIVACY.md.
- More fixes (same version, not published): the 0.4-second grace now also covers window switches; after it the tab must still be active **and** its window still the focused one, so a quick Alt-Tab pass over another window no longer pauses it (Q35-001). The gentle note is not shown while the 30-second break heads-up is on screen (Q35-007).

## 0.3.4 (new name: QFlou, not published)

- **The app is renamed from "Flow Tab" to "QFlou"** everywhere you see it. The Chrome Web Store / manifest name is **"QFlou: Focus Garden & Site Blocker"**; the short name and the name inside the app stay **"QFlou"**. Changed: the extension name and toolbar tooltip, the New Tab and pause page titles, the header wordmark, settings, the permission explainer, notifications, the badge tooltip and the docs. The name lives in one constant, `FT.APP_NAME`.
- Exports are saved as `qflou-export-YYYY-MM-DD.json` (was `flow-tab-export-…`). The file format is unchanged (`schema: "flowtab-export"`, `schemaVersion` 1), so files exported by Flow Tab still import.
- **Your data carries over:** the storage keys (`flowtab`, `flowtab-prefs`, `flowtab-backup`), the session notes and the export schema keep their old internal names on purpose, so an upgrade from 0.3.3 keeps everything.
- No change to rules, permissions or the CSP.
- The entries below are kept as they were written, so they still say "Flow Tab".

## 0.3.3 (fixes + export/import, not published)

From the 0.3.2 test report, its retest and the earlier review. Details per item are in the 0.3.3 fix notes (kept with the test reports, not in this package).

### Fixed
- **Q32-001 · Upgrade never removes real raindrops.** Raindrops spent on trees count as demo raindrops first; only demo raindrops still in the bank are subtracted (clamped at 0). Trees stay; total earned loses only the demo raindrops.
- **Q32-002 · The `warned` note** in `chrome.storage.session` is removed as soon as its "Continue anyway" window ends.
- **Q32-003 · Explainer:** "Shows a pause page instead of the site, only during a focus session" (no doubled "only").
- **Q32-004 · Small copy and CSS:** the clock label defaults to "left"; the unused `--purple-dash` colour is gone.
- **Q32-005 · Journey "Time focused"** is the sum of the whole minutes the rows show (no more 6 min next to rows of 5 + 0).
- **FTX-009 · Explainer only when needed:** adding a site that already has permission (`chrome.permissions.contains`) skips the explainer. For any other site the explainer comes first, even if Chrome may then grant it without asking (known limitation in README). No list of earlier grants is kept.
- **LOAD-50K R1 · A very long site address no longer turns off all pausing.** Chrome refuses a pause rule whose address is longer than 64 characters (its 2 KB compiled-regex limit, measured with real `updateSessionRules` in Chromium 159; `isRegexSupported` wrongly says 72), and used to refuse the whole batch with it, so no site was paused. Addresses are now limited to 64 characters (63 per part) when added, when loaded from storage and when imported, with a clear error in Settings. The background script also checks each rule and, if Chrome still refuses a batch, isolates the bad rule(s) so every valid site is paused, and Settings names any site whose rule was refused.
- **LOAD-50K R2 · The 101st site.** With 100 sites (the limit) Settings now says "Your list is full: up to 100 sites" before asking Chrome anything; no "added"/"Done" toast and nothing half-saved. If the list fills up meanwhile in another tab, the permission just granted is given back. Import refuses a file with more than 100 valid sites.
- **A seed at 0% no longer wilts.** Ending early before any raindrop was collected for the growing tree leaves it unwilted; the result and quit texts say so. Otherwise the wilting rule is unchanged.

### Added
- **Export data / Import data** in Settings → Your data. Export downloads a `.json` file (schema, version, date, all your data). Import checks the file (JSON, schema, version, 5 MB limit), cleans every value, previews it with Replace / Cancel, and saves your current data under `flowtab-backup` first. Sites no longer on the list give their permission back. No new permission, no network, same CSP.
- **Restore previous data** in Settings → Your data (only while `flowtab-backup` exists, not during a session): confirms with what will come back, swaps backup and current data (so it can be undone), gives back permissions of sites not in the restored list and never asks for new ones by itself.
- Imported session ids must match `[A-Za-z0-9_-]{1,40}` (others get the default id). The app name in the static page text comes from the `APP_NAME` constant.
- `FT.APP_NAME` next to `FT.PARTIAL_LABEL`: the app name and the "2/3" label each live in one constant; the rules card fills "2/3" from it.

### Unchanged (on purpose)
- The Continue rule, the 1-raindrop floor and its "no raindrops left to lose" copy (RT3-004 not applied, see FIXES-0.3.3), the wilting rule apart from the 0% seed, the permissions, the "2/3" name, and keeping trees on upgrade.

## 0.3.2 (feedback round, not published)

From the tester feedback and the design reviews. Details per item are in the 0.3.2 fix notes (kept with the test reports, not in this package).

### Fixed
- **Delete all data:** the dialog now says what really happens: your data is erased and every site permission and the notifications permission are given back to Chrome (it used to say site access stays).
- **Reward numbers agree everywhere.** One helper (`FT.rewardsNow`) feeds the 2/3 chip, the Reward card, the quit dialog, the screen-reader announcement and the pause page; one minutes rule (`FT.focusedMinutes` / `FT.fmtMinutes`, always rounded down) feeds the quit dialog, the result screen and Journey (no more "5 of 10" in one place and "6 of 10" in another).
- **No "partial reward" or "keep +0" when an early stop earns nothing.** The copy then says what is still true: your tree won't wilt.
- **The 2/3 chip uses the countdown clock:** "2/3 mark at 06:40 left · stop after it and keep +2" in a 20-min session (it used to show the elapsed time, 13:20, next to a clock that counts down). After the mark: "✓ 2/3 passed · stopping now keeps +2".
- **The completion modal and the notification question no longer repeat.** A result is marked as seen as soon as it is shown (only in a tab you are looking at), and the notification question counts as asked when it is shown. Other tabs pick up the "asked" flags at once. Reproduced first with a test on 0.3.1.
- **Settings shows one permission banner.** After "Not now" it says what is true, e.g. "6 of 7 sites will pause. example.org opens normally until you allow it."
- **Explainer reassurance lines use ✓ and 🔒**, never ✕ ("Never reads, records or sends what you do on these sites"). One site reads "this site".
- Rules card: no stray space in "Pause timer · 5 min:" and "Continue anyway"; the Garden hint says "Set up" (not "Set up (30 s)").
- Tab titles: background New Tabs show a static "Focusing · Flow Tab" instead of a frozen countdown, and every tab switches back to "Flow Tab · Focus garden" when the session ends.

### Removed
- **Demo mode and the sample garden**, including the `?dev=1` developer flag, the DEMO chip, the demo streak and the Real/Demo/Sample switch on My Journey. Demo raindrops can no longer mix into a real garden.
- **Old test data is cleaned on load:** a `flowtab-sample` key is removed; demo-mode and sample sessions and the demo switch are stripped from `flowtab`; raindrops those sessions earned are taken off the banked and total counts (never below 0; trees already planted stay); a demo-speed session still running is dropped (no reward, no wilt).

### Added
- **A warning before a "Continue anyway" window ends:** the toolbar badge turns orange at 30 seconds left, and if you turned notifications on, one heads-up notification is shown. No new permission.
- **The exact closing time:** the pause page says "If you continue, youtube.com is paused again at 10:15 PM", the tab title reads "Opening youtube.com until 10:15 PM…" after the press, and the New Tab lists "youtube.com is open until 10:15 PM".
- **Pause label:** the button reads "Pause timer · 5 min" and says before you press it that pausing stops the clock while your sites stay paused. The pause page while paused: "Session paused. Your timer is on hold…".

### Unchanged (on purpose)
- The Continue rule, the 1-raindrop floor and its "no raindrops left to lose" copy, the wilting rule, and the permissions.

## 0.3.1 (fixes, not published)

Bug fixes.

### Fixed
- **FTX-001:** "Delete all data" now gives back every site permission and the notifications permission. The background script also clears its pausing rules, wake-up alarm, badge and working notes.
- **FTX-002:** two Flow Tab pages saving at the same moment no longer overwrite each other. Writes go through a Web Lock and are re-applied to a fresh read.
- **FTX-003:** an address with a `user@` part (`http://user@youtube.com/`) is now paused too.
- **FTX-004:** "Yesterday" in the history is now based on the calendar day, so it is also right around DST changes.
- **FTX-005:** a New Tab left open past midnight moves "Today" and the 7-day chart to the new day.
- **FTX-006:** a demo switch saved from `?dev=1` no longer affects normal New Tabs. Demo sessions start only from a `?dev=1` page.
- **FTX-007:** the developer panel opens only with exactly `?dev=1` (not `?dev=0`, `?dev` or `?dev=no`).
- **FTX-008:** a session that ran past midnight is listed on the day it ended, with its start and end time (e.g. "Today, 11:50 PM–12:10 AM"). This matches the chart and the streak.
- **FTX-009:** the explainer says that Chrome may remember an earlier "Allow" and skip its question. PRIVACY.md explains how to make Chrome forget it.
- **FTX-010:** PRIVACY.md now gives the correct reason websites can't detect the pause page: Chrome blocks web access to extension files; the dynamic URL is not what protects it.

### Changed
- **The Continue button is honest at the floor.** When a press can no longer cost anything, it reads "Continue anyway · 5 min · no raindrops left to lose" and the focus card shows "+1 (minimum)". The "How sessions are counted" card explains the floor. The rule itself is unchanged.
- **PRIVACY.md** explains why `blocked.html` is web-accessible on `<all_urls>` and that this grants no page access.
- **README** notes the unlisted release plan and the scope of the build.

## 0.3.0 (MV3 rebuild, not published)

Built from the web refactor (UI and rules). The extension parts come from ext-0.2.0: service worker, `chrome.alarms`, `declarativeNetRequest`, notifications.

### Added
- **Pre-permission explainer.** It opens before Chrome's own question. Access is asked per site, and only for the sites on your list.
- **Site chips show their state:** ✓ (access granted) or "needs permission".
- **Amber "Site pausing is off" hint** with a 30-second setup.
- **Pause page (`blocked.html`)** that the extension redirects to:
  - Continue button that shows the cost: "Continue anyway · 5 min · −1";
  - "Your 5 minutes are up" state;
  - "Session paused" state;
  - tab title "Paused · site · Flow Tab".
- **Toolbar badge:**
  - focus time left (green);
  - an open 5-minute window (amber);
  - paused (grey "II").
- **2/3 marker chip:** "keep +P if you stop after MM:SS", then "✓ +P secured".
- **Optional "Focus complete" notification.** Off by default. You're asked once after your first completed session, and you can toggle it in Settings.
- **Relock.** When a 5-minute window ends, tabs on that site (only sites you granted) return to the pause page.

### Changed
- **Storage** moved to `chrome.storage.local` (was `localStorage`). The engine works on an in-memory copy, so the rules run unchanged.
- **Focus card** reorganised into one row (Pause · Resume · End early), plus one note and a "How it works" link.
- **Contrast:** the 2/3 ring marker and the Continue border were darkened to at least 3:1.

### Removed
- "Simulate a distraction" and its dialogs.
- Demo mode and the sample garden are no longer shown. They're behind `newtab.html?dev=1`, for development and tests only.

### Unchanged on purpose
- **Raindrop rules:**
  - each Continue costs 1 at a fixed rate;
  - a completed session keeps at least 1, even after many Continues;
  - one 5-minute pause per session;
  - the 2/3 rule;
  - clock-back handling;
  - closing the browser after the end time counts as completed.
