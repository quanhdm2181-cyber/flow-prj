# QFlou: Privacy Policy

*Chrome extension by Minh Quan · Applies to version 0.3.8 and later (called Flow Tab up to 0.3.3) · Last updated: 17 December 2026*

> The same policy as the page `privacy/index.html` (this file is the Markdown copy for reading in the repository).

**In short:** QFlou keeps everything on your own computer. It has no server and no account. It uses no analytics, ads or tracking, and it does not collect, sell or share any personal data.

## What QFlou is

QFlou is a Chrome extension that replaces your New Tab page with a focus timer and a garden that grows when you finish focus sessions. While a session is running, it shows a gentle pause page instead of the distracting websites you chose. It is available on the [Chrome Web Store](https://chromewebstore.google.com/detail/ippmddlmfmfnfknhgodnebpnechgkeil). This policy applies to version 0.3.8 and later; the Store listing may still show an earlier version until 0.3.8 is submitted there.

## Data QFlou stores, and where

All data is stored locally in your browser using Chrome's extension storage (`chrome.storage.local`) on your computer. It is never sent to the developer or anyone else.

| | |
|---|---|
| **Your site list** | Only the domain names you type into your list, such as `youtube.com`, saved in `chrome.storage.local`. No full web addresses and no browsing history. |
| **Settings** | Your chosen session length and a few on/off choices: since 0.3.8 whether Start opens full screen (off by default), and whether to play a sound when focus ends, with its volume (off by default). |
| **Garden and session results** | Trees, raindrops, and past sessions: length, start and end time, focused minutes, result, raindrops earned, how many times “Continue anyway” was used, and whether Pause was used. Since 0.3.8 also the species of the tree that grows next (`nextSpecies`, for example `lemon`), picked at random when a tree is planted. |
| **The session that is running** | Its start and end time, the pause, and the end time of the shared 5-minute “Continue anyway” break, if one is running. No address is saved. |
| **Backup before an import** | Only if you use “Import data”: your previous data, kept in Chrome on your computer under the name `flowtab-backup` until your next import or until you delete all data. “Restore previous data” swaps it with your current data, so a restore can be undone. |
| **Temporary working notes** | Kept in memory only (`chrome.storage.session`) and cleared when Chrome closes: whether the 5-minute “Continue anyway” break is open, the last session a notification was shown for, the last break that got its 30-second heads-up, the session the gentle “Your garden is waiting” note was shown for (so it appears at most once), `guardPrev`: the id of the last tab you were on that is not a listed site (only a tab id, a number, never an address; used by “Back to focus”; removed when the session ends, or cleared when the browser closes), and (only if Chrome refuses a pause rule) which listed sites could not be paused. Since 0.3.8 also: `workTab`, the id of the last ordinary tab you were on (only a tab id, a number, never an address or a title; used by “Back to browser”; removed when the session ends), the session the ✓ on the toolbar button was already seen for, and the session the end sound was already played for (so it plays only once). |

## Sample garden

“See a sample garden” shows a view-only garden built in the page's memory. It does not read or change your real data and is never saved. Since 0.3.7, trees you have not unlocked yet are drawn as dark silhouettes in “Garden collection”; that is only how the page draws them, and nothing new is stored.

## Exporting and importing your data

In Settings, “Export data” saves your site list, settings, garden and session results as a file on your computer (a normal download; nothing is uploaded). The file is a `flowtab-export` JSON file. “Import data” reads such a file on your computer (files over 5 MB are refused), checks it, shows what is in it, and replaces your data only if you confirm. Your previous data is saved first as a local backup (`flowtab-backup`), which “Restore previous data” can bring back; a restore swaps the backup and your current data, so it can be undone. After Replace or Restore, sites that are no longer on your list give their site permission back to Chrome. The file never passes through any server; where you keep or share it is up to you.

## How QFlou touches your tabs

- **The address you tried to open** is passed to the pause page in that page's own address (the part after `#`) only. It is never saved in storage and never sent anywhere. After a session ends, that same tab offers “Open [site]” (the exact original address, including any `#` fragment) or “Open my garden”; only `http:` and `https:` addresses are opened, and only if the site is still on your list when you press “Open [site]”. If you have removed it, that button is withdrawn and only “Open my garden” remains. Leaving the page discards the address.
- **Tab guard:** during a focus session, when you switch to a tab or a window that shows a site on your list (also one opened before the session), QFlou sends that tab to the pause page, unless a break is running. Chrome only tells QFlou the address of tabs on sites you allowed, because it has no general access to your tabs. Other tabs, New Tab and `chrome://` pages are never touched. QFlou does not save the address and does not record which tabs you switch between: no addresses, no browsing history.
- **“Back to browser” (0.3.8):** while a focus session runs, the garden shows a “Back to browser” button that takes you back to the tab you were working in. QFlou only keeps that tab's id (a number) in memory (`workTab`), never its address or title, and forgets it when the session ends. If that tab was closed, the button simply hides.
- **Toolbar button (0.3.8):** it shows ✓ when a session is completed, until you see your garden (at most 10 minutes). Clicking it brings a garden tab that is already open to the front, or opens one. QFlou finds its own open pages without any access to your other tabs.
- **End sound (0.3.8, optional, off by default):** a short water-drop sound made in the garden page with the Web Audio API, only when a garden tab is open. There is no sound file and nothing is downloaded or recorded.
- **When the 5-minute “Continue anyway” break ends**, QFlou looks for tabs that are still on a listed site and sends them back to the pause page. It can only find tabs on sites you allowed. Nothing about those tabs is stored.

## What QFlou never collects

- Browsing history, the addresses or titles of pages you visit, or page content.
- Anything you type on websites, passwords, cookies or form data.
- Names, email addresses, identifiers, location, usage analytics or crash reports.

**Data collected: none.** QFlou makes no network requests and loads no remote code. Its security policy (`connect-src 'none'`) blocks network connections from its own pages. All artwork and fonts are bundled with QFlou, including the two tree pictures from the Flow case study (credited to kwan & Lou); nothing is fetched at runtime.

## Permissions and why they are needed

QFlou asks only for what it needs, and version 0.3.8 adds no new permission: optional full screen, “Back to browser”, the ✓ on the toolbar button and the end sound use only the permissions below.

| | |
|---|---|
| **Storage** | To save the data listed above on your computer. |
| **Alarms** | To end a focus session, a pause, or the 5-minute “Continue anyway” break on time. |
| **Declarative Net Request (with host access)** | To show QFlou's pause page instead of a site on your list, only during a focus session, and only on sites you allowed. |
| **Site access (optional, per site)** | Nothing is granted at install. QFlou asks for access to each site on your list, one by one, with an explanation first. Chrome calls this “read and change your data” on that site; QFlou only uses it to show its pause page there. Removing a site, or using “Delete all data”, gives the access back. |
| **Notifications (optional)** | Off unless you turn it on: one notification when a focus session ends while you are in another tab, one heads-up about 30 seconds before the 5-minute “Continue anyway” break ends, and one gentle note per session the first time you go to a listed site (never while the 30-second heads-up is showing). When notifications are allowed, the “Focus complete” note and the 30-second heads-up both come. |
| **Pause page made loadable for redirects** | The extension's pause page is declared “web accessible” so Chrome can show it in place of a paused site. This does not give QFlou access to read or change any page, and websites cannot use it to detect QFlou. |

## The QFlou website demo

The QFlou website is a static demo of the same app. It keeps its data in your browser's `localStorage` under one key, `flowtab-web` (including its full-screen and sound choices), and has no server, no account, no analytics and no network requests (`connect-src 'none'`). Its sample garden is view only; the old `flowtab-web-sample` key left by version 0.3.5 and older is deleted automatically when the page loads. The website has no export or import and cannot pause real sites. Settings → Delete all data removes `flowtab-web` (and the old sample key, if it is still there).

## How long data is kept

- Your site list, settings, garden and session results (and, after an import, the backup of your previous data) stay in Chrome on your computer until you delete them (Settings → Delete all data) or uninstall QFlou. There is no copy anywhere else, so there is nothing for the developer to keep or delete.
- Session history keeps your latest 300 sessions. Older entries are removed automatically.
- The temporary working notes are cleared when Chrome closes.
- Pausing rules exist only while a focus session runs, and are removed when it ends.

## Sharing and selling

QFlou does not sell, rent, transfer or share any user data with anyone. Data is not used for advertising, for creditworthiness or lending, or for any purpose other than the extension's single purpose described above.

## Deleting your data

- **Settings → Delete all data** erases everything QFlou stored and gives back every site permission and the notifications permission.
- Removing a site from your list gives its site access back.
- Uninstalling the extension deletes all of its data.
- Chrome may remember a permission you granted before. To make Chrome forget it, uninstall the extension, or open `chrome://extensions` → QFlou → Details → Site access.

## Children

QFlou does not knowingly collect any information from anyone, including children.

## Legal basis (Vietnam)

QFlou processes no personal data on a server: everything it stores stays in your own browser and is never sent to the developer or anyone else. For users in Vietnam, the applicable personal-data rules are the Law on Personal Data Protection (Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, passed on 26 June 2025, in force from 1 January 2026) and its implementing Decree (Nghị định 356/2025/NĐ-CP of 31 December 2025, in force from 1 January 2026). That decree replaced Nghị định 13/2023/NĐ-CP, which no longer applies.

## Changes to this policy

If this policy changes, the new version will be posted on this page with a new “Last updated” date.

## Contact

Questions or requests about this policy or your data: Minh Quan, [quan.hdm2181@gmail.com](mailto:quan.hdm2181@gmail.com).
