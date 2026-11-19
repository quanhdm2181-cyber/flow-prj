# QFlou 0.3.4: Chrome Web Store permission justifications

**Listing title:** QFlou: Focus Garden & Site Blocker (same as the manifest `name`, 34 characters; Chrome's limit is 75). Short name and in-app name: QFlou.

> 0.3.4: the extension is renamed from Flow Tab to QFlou. Permissions and their reasons are unchanged.

These texts are for the Chrome Web Store Developer Dashboard ("Privacy practices" tab). This file is not part of the extension package, and nothing has been submitted.

- **Planned visibility:** Unlisted.
- **Developer:** Minh Quan.
- **Contact:** quan.hdm2181@gmail.com

## Single purpose

QFlou replaces the New Tab page with a focus timer and a garden that grows when you finish focus sessions. While a session runs, it shows a gentle pause page instead of the distracting sites you chose.

## Permission justifications

**storage**
Saves the user's own data on their computer in `chrome.storage.local`: the site list, settings, garden progress and session results. A few small working notes for the background script go in `chrome.storage.session`. If the user imports a file, their previous data is kept as a local backup (`flowtab-backup`). Nothing is sent anywhere.
- **Export / import (0.3.3):** the user can save their data to a `.json` file (a normal download created in the page, no `downloads` permission) and load it back with a file picker. No new permission and no network access are involved.

**alarms**
Wakes the background service worker when a focus session, a 5-minute pause or a 5-minute "Continue anyway" window ends. This keeps the timer and the site pausing on time when no QFlou page is open.

**declarativeNetRequestWithHostAccess**
During a focus session, redirects the sites the user put on their list to the extension's own pause page (`blocked.html`).
- Rules are session rules. They exist only while a session runs and are removed when it ends.
- The "WithHostAccess" variant means rules only apply on sites the user has separately granted (see host permissions).
- No request content is read or modified.

**Host permissions (optional_host_permissions: `*://*/*`)**
Nothing is granted at install. Access is requested at run time, one site at a time, and only for sites on the user's list (e.g. `*://youtube.com/*` and `*://*.youtube.com/*`). An in-app explainer is shown before Chrome's prompt (skipped only for a site that already has permission).
- **What it's used for:** only so the redirect rule can show the pause page on that site during a focus session, and so that a tab opened with "Continue anyway" can be sent back to the pause page when its 5 minutes end.
- **What it's not used for:** reading, collecting or changing page content.
- **When it's given back:** removing a site from the list releases its permission, and "Delete all data" releases every site permission.
- The broad pattern in the manifest is only the upper limit Chrome requires so that per-site requests are possible.

**notifications (optional)**
Off by default, and requested only if the user turns it on (after their first completed session, or in Settings). Used for one notification when a focus session ends while the user is in another tab, and one heads-up about 30 seconds before a 5-minute "Continue anyway" window ends (so the site isn't paused again without warning). It can be turned off in Settings.

**web_accessible_resources: `blocked.html` with matches `<all_urls>` (not a permission)**
This entry grants no access to read or modify any web page, cookie, form or tab, and Chrome shows no warning for it.
- **What it does:** it only allows the extension's pause page to be loaded as the target of the redirect above.
- **Why `<all_urls>`:** an address typed in the address bar has no web origin, and Chrome refuses the redirect for narrower patterns.
- **What websites can see:** nothing. They cannot fetch, embed or open the file; Chrome blocks web access to extension files.
- **Scope:** no other file is web-accessible.

**chrome_url_overrides: newtab**
The extension's purpose is to be the New Tab page (focus timer and garden). It does not change the search engine or home page.

**action (toolbar button)**
Shows a countdown badge for the focus session and opens the garden when clicked.

## Remote code

**No, I am not using remote code.**
- All JavaScript is packaged with the extension.
- The extension pages' Content Security Policy is `script-src 'self'` and `connect-src 'none'`.
- No `eval`, and no network requests.

## Data usage (Dashboard checkboxes)

**Data collected:** none. Leave every category unchecked (export/import works only with files on the user's own computer and sends nothing):
- personally identifiable information;
- health, financial and payment information;
- authentication information;
- personal communications;
- location;
- web history;
- user activity;
- website content.

The site list and session results stay on the user's device in `chrome.storage.local`. They are never transmitted to the developer or to third parties.

**Certifications (all true):**
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** to be added once `privacy-policy/index.html` is published on GitHub Pages for the flow-prj repo (needs Quân's approval). It is not published yet.
