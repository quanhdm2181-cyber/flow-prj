# QFlou: privacy and permissions

QFlou is a Chrome extension that replaces the New Tab page with a focus timer and garden, and gently pauses the sites you choose while a focus session is running.

**In short:** everything stays in Chrome on your computer. There is no server, no account, no analytics, no ads and no tracking. QFlou makes no network requests, runs no remotely hosted code, injects no scripts into the pages you visit, and never records your browsing history.

> This file documents version 0.3.4. QFlou (called Flow Tab up to 0.3.3) is **not published**. The planned release is **unlisted** on the Chrome Web Store.
>
> A standalone privacy-policy page has been prepared for GitHub Pages but **not published**; it is not part of the extension package (in the GitHub repo it is `web/privacy/index.html`).

## Permissions, one by one

| Permission | Kind | Why QFlou needs it | Chrome's install warning |
|---|---|---|---|
| `storage` | required | Saves your garden, session results, settings and site list in `chrome.storage.local` on this computer. `chrome.storage.session` (memory only, cleared when Chrome closes) holds up to four small working notes for the background script, listed below. | none |
| `alarms` | required | Ends the focus session, the 5-minute pause and each 5-minute "Continue anyway" window on time, even when no QFlou page is open, and keeps the toolbar countdown current. | none |
| `declarativeNetRequestWithHostAccess` | required | Redirects the sites on your list to QFlou's own pause page, **only during a focus session**. Rules are kept as session rules and are removed when the session ends. With the "WithHostAccess" variant, rules only work on sites you separately allowed (below), so Chrome shows no "Block content on any page" warning at install. | none |
| `optional_host_permissions`: `*://*/*` (http and https only) | **optional**, asked per site | Nothing is granted at install. When you add a site (or press "Set up"), QFlou first explains Chrome's question, then asks only for that site and its subdomains, e.g. `*://youtube.com/*` and `*://*.youtube.com/*`. This lets the redirect rule show the pause page on that site. It is **not** used to read page content. Removing a site from your list gives its permission back to Chrome. The broad pattern in the manifest is only the upper limit Chrome requires so that per-site requests are possible; `<all_urls>` is never requested. | per site, when you allow it: "Read and change your data on youtube.com" (Chrome's standard wording) |
| `notifications` | **optional** | Off by default. If you turn it on (after your first completed session, or in Settings), QFlou shows one notification when a session's time is up while you're in another tab, and (since 0.3.2) one heads-up about 30 seconds before a 5-minute "Continue anyway" window ends. You can turn it off again in Settings. | asked only when you turn it on |
| `action` (toolbar button) | not a permission | Shows a countdown badge: the time left on a site opened with "Continue anyway" (amber), otherwise the focus time left (green), "II" while paused. Clicking it opens your garden. | none |
| `web_accessible_resources`: `blocked.html` only, `matches: ["<all_urls>"]`, `use_dynamic_url: true` | not a permission | Lets Chrome load the pause page as the target of the redirect. See "Why `blocked.html` is web-accessible on `<all_urls>`" below. | none |
| `chrome_url_overrides.newtab` | not a permission | The New Tab page is your garden. QFlou does not change your search engine or home page. | none |

**Not used:** `tabs`, `history`, `scripting`, `webRequest`, `cookies`, content scripts, `host_permissions` granted at install, `<all_urls>` as a permission, remote code.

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

### Two things that touch open tabs, and how

- **When a 5-minute "Continue anyway" window runs out**, the background script looks for tabs that are still on that one site and sends them back to the pause page ("Your 5 minutes on youtube.com are up."). It uses `chrome.tabs.query({ url: <that site's pattern> })`, which without the `tabs` permission only matches, and only reveals the address of, sites you allowed. Nothing about those tabs is stored.
- **The address you tried to open** travels to the pause page inside the page's own `#fragment`, so "Continue anyway" and "Open this site" can take you back to it. It is never saved or sent anywhere.
- Tabs that were already open on a listed site **before** a session starts are **not** touched (known limitation, see README).

## What is stored

All in `chrome.storage.local` on this computer:

| Key | Contents |
|---|---|
| `flowtab` | Settings (site list as plain domain names such as `youtube.com`, chosen duration), your garden (planted trees, raindrops, growth), the running session (start/end times, pause, "Continue anyway" windows as `{ domain, until }`), and up to 300 past session results (length, times, status, raindrops, number of "Continue anyway" presses). |
| `flowtab-prefs` | Two yes/no flags: whether the permission explainer and the notification question were already shown. |
| `flowtab-backup` | Only after an import (0.3.3): your `flowtab` data as it was right before the last **Import data** or **Restore previous data**, with the time it was saved (`{ savedAt, appVersion, data: { flowtab } }`). **Restore previous data** swaps it with your current data (so a restore can be undone). It is replaced by the next import and removed by **Delete all data**. |

In `chrome.storage.session` (memory only): `openWindows` (which "Continue anyway" windows are open, as `domain@time`), `notified` (the id of the last session a notification was shown for) `warned` (the last window, as `domain@time`, that got the 30-second heads-up, so it is sent only once) and, only if Chrome refuses a pause rule, `skipped` (the listed sites whose rule was refused, so Settings can name them; removed once every rule is accepted).

Since 0.3.2 there is no demo mode and no sample garden. Data left by an older test build (a `flowtab-sample` key, demo-mode sessions or the demo switch inside `flowtab`) is removed the first time a QFlou page opens, and raindrops earned in demo mode are taken off the counts. Since 0.3.3 only demo raindrops still in the bank are taken off: raindrops that went into trees count as demo raindrops first, so real raindrops are never removed (never below 0; trees stay).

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

## Security

- Extension CSP: `default-src 'self'; script-src 'self'; object-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. No inline scripts, no `eval`.
- Fonts are bundled (SIL Open Font License, `fonts/OFL.txt`); nothing is loaded from a CDN.
