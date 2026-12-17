# QFlou: privacy and permissions

QFlou is a Chrome extension that replaces the New Tab page with a focus timer and garden, and gently pauses the sites you choose while a focus session is running.

**In short:** everything stays in Chrome on your computer. There is no server, no account, no analytics, no ads and no tracking. QFlou makes no network requests, runs no remotely hosted code, injects no scripts into the pages you visit, and never records your browsing history.

> This file documents version 0.3.8 (same text as the policy page `web/privacy/index.html` and `web/PRIVACY.md`, with more technical detail). QFlou (called Flow Tab up to 0.3.3) is available on the [Chrome Web Store](https://chromewebstore.google.com/detail/ippmddlmfmfnfknhgodnebpnechgkeil). This package is version 0.3.8; the Store listing may still show an earlier version until 0.3.8 is submitted there.
>
> A standalone privacy-policy page is already on GitHub Pages with the 0.3.7 policy. The 0.3.8 wording in this package has not been published there, and this package is not the Store version. That Pages page is not part of the extension package (in the GitHub repo it is `web/privacy/index.html`).

## Permissions, one by one

| Permission | Kind | Why QFlou needs it | Chrome's install warning |
|---|---|---|---|
| `storage` | required | Saves your garden, session results, settings and site list in `chrome.storage.local` on this computer. `chrome.storage.session` (memory only, cleared when Chrome closes) holds a few small working notes for the background script, listed below (never an address, never a list of tab switches). | none |
| `alarms` | required | Ends the focus session, the 5-minute pause and the shared 5-minute "Continue anyway" break on time, even when no QFlou page is open, and keeps the toolbar countdown current. | none |
| `declarativeNetRequestWithHostAccess` | required | Redirects the sites on your list to QFlou's own pause page, **only during a focus session**. Rules are kept as session rules and are removed when the session ends. With the "WithHostAccess" variant, rules only work on sites you separately allowed (below), so Chrome shows no "Block content on any page" warning at install. | none |
| `optional_host_permissions`: `*://*/*` (http and https only) | **optional**, asked per site | Nothing is granted at install. When you add a site (or press "Set up"), QFlou first explains Chrome's question, then asks only for that site and its subdomains, e.g. `*://youtube.com/*` and `*://*.youtube.com/*`. This lets the redirect rule show the pause page on that site. It is **not** used to read page content. Removing a site from your list gives its permission back to Chrome. The broad pattern in the manifest is only the upper limit Chrome requires so that per-site requests are possible; `<all_urls>` is never requested. | per site, when you allow it: "Read and change your data on youtube.com" (Chrome's standard wording) |
| `notifications` | **optional** | Off by default. If you turn it on (after your first completed session, or in Settings), QFlou shows one notification when a session's time is up while you're in another tab, (since 0.3.2) one heads-up about 30 seconds before the 5-minute "Continue anyway" break ends, and (since 0.3.5) one gentle note per session the first time you go to a listed site. It is only shown if you already allowed notifications; QFlou never asks for this permission because of it, and it is never shown while the 30-second break heads-up is on screen (it can then come on a later visit). When notifications are allowed, the "Focus complete" note and the 30-second heads-up both come. You can turn notifications off again in Settings. | asked only when you turn it on |
| `action` (toolbar button) | not a permission | Shows a countdown badge: the time left in the "Continue anyway" break (amber), otherwise the focus time left (green), "II" while paused. Since 0.3.8 it shows ✓ (same green) when a session is completed, until a garden tab is on screen (at most 10 minutes). Clicking it brings a garden tab that is already open to the front, or opens one if none is open; QFlou finds its own open pages with `chrome.runtime.getContexts` (no `tabs` permission). | none |
| `web_accessible_resources`: `blocked.html` only, `matches: ["<all_urls>"]`, `use_dynamic_url: true` | not a permission | Lets Chrome load the pause page as the target of the redirect. See "Why `blocked.html` is web-accessible on `<all_urls>`" below. | none |
| `chrome_url_overrides.newtab` | not a permission | The New Tab page is your garden. QFlou does not change your search engine or home page. | none |

**No new permissions in 0.3.8:** the list above is the same as in 0.3.7. The new 0.3.8 features (optional full screen, "Back to browser", the ✓ on the toolbar button and the optional end sound) use only what was already there.

**Not used:** `tabs`, `history`, `scripting`, `webRequest`, `cookies`, `offscreen`, a popup, content scripts, `host_permissions` granted at install, `<all_urls>` as a permission, remote code.

### Why `blocked.html` is web-accessible on `<all_urls>`

- **This entry is not a permission.**
  - It grants **no access** to read or modify any page, cookie, form or tab.
  - It doesn't add a site to what QFlou can touch, and Chrome shows no warning for it.
- **What it does:** it only allows one file, `blocked.html`, to be loaded when Chrome redirects a listed site there during a focus session.
  - The redirect itself only happens on sites you allowed one by one (the host permission above).
- **Why `<all_urls>`:**
  - An address typed into the address bar has no web origin.
  - With narrower patterns such as `*://*/*`, Chrome then refuses the redirect with `ERR_BLOCKED_BY_CLIENT` (checked in testing).
- **What a website can learn from it:** nothing. Chrome doesn't let web pages fetch, embed or open the extension's files directly.
  - Tested: `fetch`, `<img>`, `<script>`, `<link>`, `<iframe>` and top-level navigation all fail.
  - So a site can't use the file to detect or fingerprint QFlou.
  - `use_dynamic_url` is also set. The redirect itself uses the extension's fixed address (`chrome.runtime.getURL`), so the protection comes from Chrome blocking web access, not from the URL changing.
- **What the pause page reads:** only its own `#fragment` (the address you tried to open) and QFlou's own storage.
  - The page also refuses to run inside a frame (`frame-ancestors 'none'`).
- **No other file is web-accessible.**

### Four things that touch open tabs, and how

- **Tab guard (0.3.5).** While a focus session runs and no break is on, the background script listens for "you switched to a tab" (`chrome.tabs.onActivated`) and "you switched to a window" (`chrome.windows.onFocusChanged`). It then asks Chrome for that one tab (`chrome.tabs.get` / `chrome.tabs.query({ active: true })`). **Without the `tabs` permission, Chrome only reveals the address of tabs on sites you allowed** (checked with a real Chromium test before building this). For every other tab, New Tab and `chrome://` pages, QFlou gets no address and does nothing. If the tab shows a listed site, it is sent to the pause page with `chrome.tabs.update`. The address is not stored and the switch is not recorded: the only note kept is the id of the last tab you were on that is not a listed site, overwritten on every switch, so "Back to focus" can return you there (see `guardPrev` below).
- **When the shared 5-minute "Continue anyway" break runs out**, the background script looks for tabs that are still on a listed site and sends them back to the pause page ("Your 5-minute break is up."). It uses `chrome.tabs.query({ url: <the site's pattern> })`, which without the `tabs` permission only matches, and only reveals the address of, sites you allowed. Nothing about those tabs is stored.
- **"Back to browser" (0.3.8).** While a focus session runs, the garden shows a "Back to browser" button that takes you back to the tab you were working in, so you don't need to open another tab. To know which tab that is, the background script keeps **one tab id** (a number) under `workTab` in `chrome.storage.session` (memory only): the last ordinary tab you were on during the session, written only while a focus session is running, when you switch to it (`chrome.tabs.onActivated` / `chrome.windows.onFocusChanged`), overwritten on every switch during the session. Nothing is written when no session is running, and `workTab` is removed as soon as the session ends (completed, ended early or given up), also if the background script was asleep at that moment. No address, no title and no list of switches is ever stored, and it is a separate note from `guardPrev`. The button uses `chrome.tabs.get`, `chrome.tabs.update` and `chrome.windows.update` (no permission needed); if that tab was closed, the button simply hides.
- **The address you tried to open** travels to the pause page inside the page's own `#fragment` only (the part after `#` in that tab's address). It is never saved in storage and never sent anywhere. After a session ends, the same tab offers "Open [site]" (the exact original address, including any `#` fragment) or "Open my garden"; only `http:` and `https:` addresses are opened, and only if the site is still on your list when you press "Open [site]". If you have removed it, that button is withdrawn and only "Open my garden" remains. Leaving the page discards the address.

## What is stored

All in `chrome.storage.local` on this computer:

| Key | Contents |
|---|---|
| `flowtab` | Settings (site list as plain domain names such as `youtube.com`, chosen duration, and since 0.3.8 `fullScreen`: whether Start opens full screen, off by default), your garden (planted trees, raindrops, growth, and since 0.3.8 `nextSpecies`: the species id of the tree that grows next, such as `"lemon"`, picked at random when a tree is planted), the running session (start/end times, pause, the "Continue anyway" break as `{ domain: "*", until }`), and up to 300 past session results (length, times, status, raindrops, number of "Continue anyway" presses). |
| `flowtab-prefs` | Two yes/no flags: whether the permission explainer and the notification question were already shown. Since 0.3.8 also `sound` (yes/no, off by default: play a sound when focus ends) and `soundLevel` (`low`, `medium` or `high`). |
| `flowtab-backup` | Only after an import (0.3.3): your `flowtab` data as it was right before the last **Import data** or **Restore previous data**, with the time it was saved (`{ savedAt, appVersion, data: { flowtab } }`). **Restore previous data** swaps it with your current data (so a restore can be undone). It is replaced by the next import and removed by **Delete all data**. |

In `chrome.storage.session` (memory only): `openWindows` (whether the "Continue anyway" break is open, as `*@time`), `notified` (the id of the last session a "focus complete" notification was shown for), `warned` (the break, as `*@time`, that got the 30-second heads-up, so it is sent only once), since 0.3.5 `guardNotified` (the id of the session the gentle Tab guard note was shown for, so it is shown at most once) and `guardPrev` (one tab id: the last tab you were on that is not a listed site, for "Back to focus"; no address; removed when the session ends), since 0.3.8 `workTab` (one tab id for "Back to browser", see above; no address; removed when the session ends), `doneSeen` (the id of the completed session a garden tab has shown, so the ✓ on the toolbar button goes away) and `soundPlayed` (the id of the session the end sound was played for, so it plays once even with several garden tabs open), and, only if Chrome refuses a pause rule, `skipped` (the listed sites whose rule was refused, so Settings can name them; removed once every rule is accepted).

**`guardPrev` in one line:** it is only a tab id (a number), never an address; it is kept in `chrome.storage.session` (memory only) and is removed when the session ends, or cleared when the browser closes.

**Tab guard in one line:** it pauses tabs on the sites you listed, only during a focus session; it stores no addresses and no browsing history. The only sites QFlou keeps are the domain names you type into your list, saved in `chrome.storage.local`.

**Sample garden (0.3.6):** the sample garden you can open from My Garden is a view-only picture built in the page's memory; nothing about it is read from or written to storage, and your real data is never touched. Full-screen focus uses the standard full-screen feature of the page (no permission); since 0.3.8 it is optional and off by default (Settings → Focus and sound), and only that yes/no choice is stored. **End sound (0.3.8):** the optional water-drop sound is made in the garden page with the Web Audio API when a session is completed while a garden tab is open. There is no sound file, nothing is downloaded, and no `offscreen` document is used; nothing is recorded.

**Artwork:** all artwork is bundled with QFlou, including the two tree pictures in `assets/trees/` from the Flow case study (credited to kwan & Lou; see `assets/ASSETS.md`); nothing is fetched at runtime. Since 0.3.7, trees you haven't unlocked yet are shown as dark silhouettes in "Garden collection": this is only how the page draws them, and nothing new is stored.

Since 0.3.2 there is no demo mode and no stored sample garden. Data left by an older test build (a `flowtab-sample` key, demo-mode sessions or the demo switch inside `flowtab`) is removed the first time a QFlou page opens, and raindrops earned in demo mode are taken off the counts. Since 0.3.3 only demo raindrops still in the bank are taken off: raindrops that went into trees count as demo raindrops first, so real raindrops are never removed (never below 0; trees stay).

## Export and import (0.3.3)

- **Export data** (Settings → Your data) builds a `.json` file in the page and hands it to Chrome as a normal download (Blob + link). It contains `schema`, `schemaVersion`, the app name and version, `exportedAt`, and your data: `flowtab` and `flowtab-prefs`. No `downloads` permission, no network: the file goes only where you save it.
- **Import data** opens a file picker. The file is read in the page only. It is refused if it is over 5 MB, not valid JSON, not `schema: "flowtab-export"`, or of a newer `schemaVersion`. Every value is checked (types, ranges, known tree species, domain format, at most 64 characters per address; a file with more than 100 valid sites is refused) and text is only ever shown as text, never as HTML. A running session in the file is not brought over, and preferences are not imported (they describe this browser's permissions).
- Before replacing anything, QFlou shows what's in the file (sessions, raindrops, trees, sites) with **Replace** or **Cancel**, and on **Replace** first saves your current data under `flowtab-backup` (above). Import is not available during a session. After **Replace**, sites that are no longer on your list give their permission back to Chrome; sites still on it keep theirs.
- **Restore previous data** (shown only while `flowtab-backup` exists, not during a session) shows what the backup holds and asks first. It swaps the backup and your current data, then gives back the permission of sites not in the restored list. It never asks Chrome for new permissions by itself.
- Site permissions are never part of the file; Chrome asks again for imported sites that weren't allowed in this browser.

Declarative rules are stored by Chrome as **session rules** (cleared when Chrome closes; rebuilt from the saved session at start-up).

## What is never collected

- Browsing history, page addresses (beyond the domain names you type into your list), page titles or page content.
- Anything typed into websites, passwords, cookies, form data.
- Personal details, identifiers, location, usage analytics or crash reports.
- Nothing is sent to a server: QFlou has none, and its Content Security Policy (`connect-src 'none'`) blocks network connections from its pages.

## Deleting your data

- **Settings → Delete all data:**
  - removes `flowtab`, `flowtab-prefs` and `flowtab-backup` (and an old `flowtab-sample` key, if a test build left one);
  - gives back **every** site permission and the notifications permission;
  - removes the pausing rules, the wake-up alarm, the badge and the working notes in `chrome.storage.session`.
  - The explainer asks again the next time you start a session.
- **Removing a site** gives its permission back to Chrome.
- **Chrome may remember a permission you gave before:**
  - If you add the same site again, Chrome can grant it without showing its question. QFlou's explainer is still shown first, because it can't know that in advance.
  - To make Chrome forget completely, remove the extension, or change site access in `chrome://extensions` → QFlou → Details.
- **Removing the extension** deletes everything QFlou stored.

## The QFlou website demo

The QFlou website (the web version of this app, in `web/`) is a static page that keeps its data in the browser's `localStorage` under one key, `flowtab-web` (your demo garden, sessions and settings, including since 0.3.8 its full-screen and sound choices). It has no server, no account, no analytics and makes no network requests (its Content Security Policy has `connect-src 'none'`). Its sample garden is view only and built in memory; the old `flowtab-web-sample` key left by 0.3.5 and older is deleted automatically when the page loads. The website has no export or import, and it can't pause real sites (it only simulates the pause page). **Settings → Delete all data** removes `flowtab-web` (and the old sample key, if it is still there).

## Legal basis (Vietnam)

QFlou processes no personal data on a server: everything above stays in your own browser, and nothing is sent to the developer or anyone else. For users in Vietnam, the applicable personal-data rules are the Law on Personal Data Protection (Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, passed on 26 June 2025, in force from 1 January 2026) and its implementing Decree (Nghị định 356/2025/NĐ-CP of 31 December 2025, in force from 1 January 2026). That decree replaced Nghị định 13/2023/NĐ-CP, which no longer applies.

## Security

- Extension CSP: `default-src 'self'; script-src 'self'; object-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. No inline scripts, no `eval`.
- Fonts are bundled (SIL Open Font License, `fonts/OFL.txt`); nothing is loaded from a CDN.
