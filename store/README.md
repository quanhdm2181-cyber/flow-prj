# QFlou 0.3.4: Chrome Web Store assets

All images were taken from the real extension 0.3.4 (renamed QFlou; retaken 19 Nov 2026 for the new name, again at 6:19 PM Asia/Saigon after the Q34-005 wordmark colour fix), loaded unpacked in Chromium on a normal New Tab (no demo mode or developer flag exists). Settings:
- English UI;
- no toasts and no keyboard focus rings;
- the browser's page scrollbar hidden.

Shots 01, 02, 03 and the extras use a realistic two-week history saved into `chrome.storage.local`. Shot 06 ("Day 1") is a fresh install with nothing stored, so the listing also shows what a new user sees on the first day (Analyst V9).

To regenerate, run the store screenshot script (`store_shots.py`, kept with the test tooling outside this package). It works on a temporary copy; the extension folder and zip are not touched. Nothing has been uploaded.

| File | Size | What it shows | Suggested caption |
|---|---|---|---|
| `01-garden-new-tab.png` | 1280×800 | New Tab garden after two weeks: 4 planted trees, a growing Lilac Jacaranda, clock, durations 10/20/30/60 min with raindrop rewards, "Pauses 6 sites while you focus". | After two weeks of focus: your New Tab becomes a calm garden that grows when you focus. |
| `06-day-1-fresh-install.png` | 1280×800 | Day 1, fresh install: an empty garden waiting for its first tree, 0 raindrops, the durations with their rewards, and "Site pausing is off · Set up". | Day 1: start with an empty island. Every focus session brings raindrops for your first tree. |
| `02-focus-session.png` | 1280×800 | A 30-minute focus session running: countdown ring with the 2/3 marker ("2/3 mark at 10:00 left · stop after it and keep +3"), reward waiting, "Pause timer · 5 min", End early. | Start a 10–60 minute focus session. Your timer keeps going even if you close the tab. |
| `03-pause-page.png` | 1280×800 | The pause page shown instead of youtube.com during focus: "Your garden is waiting.", Back to focus, "Continue anyway · 5 min · −1". | Distracting sites get a gentle pause, not a wall. Continue anyway opens a site for 5 minutes for 1 raindrop. |
| `04-permission-explainer.png` | 1280×800 | The explainer shown before Chrome's permission question: which 6 sites, what Chrome's wording means, "Everything stays on this computer". | You choose which sites to pause. Access is asked per site, after a plain explanation. |
| `promo-tile-440x280.png` | 440×280 | Small promo tile: QFlou icon and wordmark (bundled Darumadrop One font), "Focus, and watch your garden grow.", a short description, and a crop of the real garden island. | (tile) |
| `extra-my-journey.png` | 1280×800 | *Extra, not in the Store set (0.3.3, was `05-my-journey.png`):* My Journey after two weeks: 14-day streak, focus time, 15 of 17 completed, 7-day chart, session history. | After two weeks of focus: your streaks, focus time and every session at a glance. |
| `extra-settings.png` | 1280×800 | *Extra, not in the Store set:* Settings, with the site list showing ✓ per site, notifications, "Your data" (with Export data / Import data since 0.3.3), and the start of the rules card. | Pick your distracting sites. Everything lives in Chrome on this computer: no account, no server. |

Notes:
- **Wordmark (0.3.4):** "QFlou" set in the bundled Darumadrop One, the Q in brand green `#4A7A0C` and "Flou" in ink `#2C3124`, next to the existing leaf icon. Since the Q34-005 fix the extension header, the web header and this promo tile all use these same two colours (before it, "Flou" in both headers inherited the darker green `#3B6309`). It is a clean typographic wordmark, not a designed logo: Creative may want to polish it (letter spacing, a custom Q).
- **Listing title:** QFlou: Focus Garden & Site Blocker.
- The tile uses only local files: the extension's own icon and fonts and a screenshot of its garden. It was rendered with every network request blocked.
- Retaken 19 Nov 2026 around 4:53 PM (Asia/Saigon) for the QFlou name (0.3.4), and again around 6:19 PM (Asia/Saigon) after the Q34-005 wordmark colour fix. Since 0.3.3 the pages run on a fixed evening clock (8:15 PM that day, via Playwright's clock) so the images show a normal evening rather than the capture time; the background script keeps real time.

**Store set and order (Quân's decision, 0.3.3):** 01, 06 (Day 1), 02, 03, 04, exactly 5 screenshots (the Chrome Web Store maximum). `05-my-journey.png` is dropped from the Store set and kept only as `extra-my-journey.png`.
