# Changelog

## 0.3.4 (new name: QFlou, not published)

- **The app is renamed from "Flow Tab" to "QFlou"** everywhere you see it. The Chrome Web Store / manifest name is **"QFlou: Focus Garden & Site Blocker"**; the short name and the name inside the app stay **"QFlou"**. Changed: the extension name and toolbar tooltip, the New Tab and pause page titles, the header wordmark, settings, the permission explainer, notifications, the badge tooltip and the docs. The name lives in one constant, `FT.APP_NAME`.
- Exports are saved as `qflou-export-YYYY-MM-DD.json` (was `flow-tab-export-…`). The file format is unchanged (`schema: "flowtab-export"`, `schemaVersion` 1), so files exported by Flow Tab still import.
- **Your data carries over:** the storage keys (`flowtab`, `flowtab-prefs`, `flowtab-backup`), the session notes and the export schema keep their old internal names on purpose, so an upgrade from 0.3.3 keeps everything.
- No change to rules, permissions or the CSP.
- The entries below are kept as they were written, so they still say "Flow Tab".

## 0.3.3 (fixes + export/import, not published)

From the 0.3.2 QA report, its retest and the earlier QC report. Details per item are in the 0.3.3 fix notes (kept with the QA reports, not in this package).

### Fixed
- **Q32-001 · Upgrade never removes real raindrops.** Raindrops spent on trees count as demo raindrops first; only demo raindrops still in the bank are subtracted (clamped at 0). Trees stay; total earned loses only the demo raindrops.
- **Q32-002 · The `warned` note** in `chrome.storage.session` is removed as soon as its "Continue anyway" window ends.
- **Q32-003 · Explainer:** "Shows a pause page instead of the site, only during a focus session" (no doubled "only").
- **Q32-004 · Small copy and CSS:** the clock label defaults to "left"; the unused `--purple-dash` colour is gone.
- **Q32-005 · Journey "Time focused"** is the sum of the whole minutes the rows show (no more 6 min next to rows of 5 + 0).
- **FTX-009 · Explainer only when needed:** adding a site that already has permission (`chrome.permissions.contains`) skips the explainer. For any other site the explainer comes first, even if Chrome may then grant it without asking (decided after QC handoff; known limitation in README). No list of earlier grants is kept.
- **LOAD-50K R1 · A very long site address no longer turns off all pausing.** Chrome refuses a pause rule whose address is longer than 64 characters (its 2 KB compiled-regex limit, measured with real `updateSessionRules` in Chromium 159; `isRegexSupported` wrongly says 72), and used to refuse the whole batch with it, so no site was paused. Addresses are now limited to 64 characters (63 per part) when added, when loaded from storage and when imported, with a clear error in Settings. The background script also checks each rule and, if Chrome still refuses a batch, isolates the bad rule(s) so every valid site is paused, and Settings names any site whose rule was refused.
- **LOAD-50K R2 · The 101st site.** With 100 sites (the limit) Settings now says "Your list is full: up to 100 sites" before asking Chrome anything; no "added"/"Done" toast and nothing half-saved. If the list fills up meanwhile in another tab, the permission just granted is given back. Import refuses a file with more than 100 valid sites.
- **A seed at 0% no longer wilts.** Ending early before any raindrop was collected for the growing tree leaves it unwilted; the result and quit texts say so. Otherwise the wilting rule is unchanged.

### Added
- **Export data / Import data** in Settings → Your data. Export downloads a `.json` file (schema, version, date, all your data). Import checks the file (JSON, schema, version, 5 MB limit), cleans every value, previews it with Replace / Cancel, and saves your current data under `flowtab-backup` first. Sites no longer on the list give their permission back. No new permission, no network, same CSP.
- **Restore previous data** in Settings → Your data (only while `flowtab-backup` exists, not during a session): confirms with what will come back, swaps backup and current data (so it can be undone), gives back permissions of sites not in the restored list and never asks for new ones by itself.
- Imported session ids must match `[A-Za-z0-9_-]{1,40}` (others get the default id). The app name in the static page text comes from the `APP_NAME` constant.
- `FT.APP_NAME` next to `FT.PARTIAL_LABEL`: the app name and the "2/3" label each live in one constant; the rules card fills "2/3" from it.

### Unchanged (by decision)
- The Continue rule, the 1-raindrop floor and its "no raindrops left to lose" copy (RT3-004 not applied, see FIXES-0.3.3), the wilting rule apart from the 0% seed, the permissions, the "2/3" name, and keeping trees on upgrade.

## 0.3.2 (feedback round, not published)

From the tester feedback and the Analyst, Creative and Brainstorm reviews. Details per item are in the 0.3.2 fix notes (kept with the QA reports, not in this package).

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

### Unchanged (by decision)
- The Continue rule, the 1-raindrop floor and its "no raindrops left to lose" copy, the wilting rule, and the permissions.

## 0.3.1 (QC fixes, not published)

Fixes from the QC report and Quân's decisions.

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
- **README** notes the unlisted release plan and Quân's decisions.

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
