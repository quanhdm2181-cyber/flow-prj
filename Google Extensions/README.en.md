# QFlou: Focus Garden & Site Blocker

[Tiếng Việt](README.md) · **English**

> **New name (0.3.4):** this app was called **Flow Tab** up to 0.3.3. Only the name changed; saved data and exported files carry over. Repository: [`quanhdm2181-cyber/flow-prj`](https://github.com/quanhdm2181-cyber/flow-prj).

A focus app by **Minh Quan**. This repository has two local demos that share the same garden metaphor: finish a focus session, earn **raindrops**, and grow trees in **My Garden**.

> Version **0.3.7** is published on the Chrome Web Store: [QFlou: Focus Garden & Site Blocker](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Both demos run entirely on your device. There is no backend, no account, and no data is sent off the machine. The privacy policy page is published here: [QFlou Privacy Policy](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/).

## Summary

**QFlou** (formerly Flow Tab) is a focus app inspired by a garden: complete a focus session to earn **raindrops**; collect enough and a tree grows and is planted in **My Garden**.

- Focus sessions: **10 / 20 / 30 / 60 minutes**, rewarding **2 / 4 / 6 / 12** raindrops.
- **2/3 rule:** stopping before 2/3 of the real focus time makes the session *not completed* (the tree wilts one level, unless it is still at 0%); stopping after 2/3 makes it *partial* (half the reward); reaching the end makes it *completed*.
- **Continue anyway:** opens **a shared 5-minute break for every site on your list** (from 0.3.5; before that it covered only the open site), at a fixed cost of **-1 raindrop**.
- **Pause:** pauses the session for **5 minutes** (once per session); paused time does not count toward the 2/3 rule.
- **New in 0.3.7:** locked trees now appear as a **dark silhouette** built from the tree's own shape (shape kept, color hidden) on a gray, dashed-border background; unlocked and growing trees keep full color. The privacy policy is updated for 0.3.7. The "Focus complete" notification switch in Settings is temporarily removed (moved to a later release); if notifications are already allowed, the "Focus complete" notification and the 30-second break-ending reminder still appear, and the option saved in 0.3.6 is ignored and no longer turns notifications off.
- **New in 0.3.6:** a **Trees to unlock** section replaces the "Home garden · N trees" line (each species shows the raindrops needed and its status: Unlocked / Growing now / Locked). Meadow Oak and Morning Pine use images from the Flow case study Figma file (kwan & Lou), bundled in and not loaded at runtime; other species keep their existing drawings. A full garden (13+ trees) scales down automatically so every tree fits on the island; click a tree to see its name and planting date. Pressing Start can enter **full-screen focus** (no new permission needed): leaving full screen costs no raindrops; only Continue anyway does. There is also a **view-only sample garden** (5 trees, nothing is saved).
- **New in 0.3.5:** **Tab guard** (extension only): during a focus session, switching to a tab or window that already has a listed site open also shows the pause page; no new permissions. "End early" is renamed **End session**, also available on the pause page, with a confirmation step.
- **New in 0.3.4:** the app is renamed **QFlou** (Chrome Web Store name: *QFlou: Focus Garden & Site Blocker*). Exported files are now named `qflou-export-YYYY-MM-DD.json`; old `flow-tab-export-…` files can still be imported.
- **New in 0.3.3:** export / import your data as a `.json` file on your device (no cloud), plus a **Restore previous data** button to go back to the data you had before importing.
- **Static website:** open `web/index.html`; no server needed, data is stored only in `localStorage`.
- **Extension:** version **0.3.7** is on the [Chrome Web Store](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). See [How to install the extension](#how-to-install-the-extension) for Google Chrome and Microsoft Edge (from the store, or Load unpacked if you are working on the source).
- **Privacy policy:** [QFlou Privacy Policy](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/).

## What's inside

| Path | What it is |
|---|---|
| [`extension/`](extension/) | Chrome Manifest V3 extension (0.3.7) that turns the New Tab page into the garden. Published on the [Chrome Web Store](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Also installs in Microsoft Edge 116+ from that same listing (not listed on Microsoft Edge Add-ons). |
| [`web/`](web/) | Standalone static website, plus the privacy policy page at [`web/privacy/`](web/privacy/). Live URL: [QFlou Privacy Policy](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/). |
| [`store/`](store/) | Chrome Web Store screenshots, promo tile and permission justification for the published 0.3.7 listing. |

## How to install the extension

QFlou **0.3.7** is on the [Chrome Web Store](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Installing from the store is the easiest way. You need **Google Chrome 116+** or **Microsoft Edge 116+** (matching `minimum_chrome_version` in `manifest.json`). QFlou is not on Microsoft Edge Add-ons yet; on Edge, install from the Chrome Web Store page above. Installs on Chrome and on Edge are separate, and their data is not shared.

More detail: [`extension/README.md`](extension/README.md) and [`extension/CHANGELOG.md`](extension/CHANGELOG.md). Privacy: [the published policy page](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/), or the copies in the repo at [`web/privacy/`](web/privacy/) and [`extension/PRIVACY.md`](extension/PRIVACY.md).

### Install from the Chrome Web Store (easy way)

#### Google Chrome

1. Open the [QFlou: Focus Garden & Site Blocker](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil) page in Chrome 116 or later.
2. Click **Add to Chrome**.
3. Review the permissions requested, then click **Add extension** to confirm.
4. Pin the QFlou icon: click the puzzle-piece icon on the toolbar, then pin QFlou so you can see the countdown on the icon.
5. Open a new tab. If Chrome asks about changing the New Tab page, choose **Keep it**.

The Chrome Web Store installs updates **automatically**. You do not need Load unpacked or Reload.

If you previously installed a Load unpacked copy, remove it (see the section below) and then install from the store, to avoid running two copies at once.

#### Microsoft Edge

On Edge, QFlou is installed from the Chrome Web Store, not from Microsoft Edge Add-ons.

1. Open the same [QFlou: Focus Garden & Site Blocker](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil) page in Edge 116 or later.
2. Click **Get extension** on the banner at the top of the page, or the **Get** button on the page (the labels used in Microsoft's documentation).
3. If you have not yet allowed extensions from other stores, Edge may show an **Allow extensions from other stores** dialog. Click **Allow**.
4. Review the permissions requested, then click **Add extension** to confirm.
5. Pin the QFlou icon from the Extensions menu so you can see the countdown on the toolbar.
6. Open a new tab. Edge may ask about changing the New Tab page: choose **Keep changes** (or **Keep it**, depending on the browser's wording).

Updates are also installed **automatically** by the store.

When you add a site to pause, QFlou first explains why it needs access to that site, and only then does the browser ask.

### For developers / Install from source (Load unpacked)

Use this when you want to run or modify the source code locally. A Load unpacked copy does **not** receive automatic updates from the store.

#### 1. Get the extension folder

Choose one of two ways:

- On GitHub, open the repo [`quanhdm2181-cyber/flow-prj`](https://github.com/quanhdm2181-cyber/flow-prj), click **Code**, then **Download ZIP**. Unzip it. The folder you will select later is usually `flow-prj-main/Google Extensions/extension`.
- Or clone with Git:

```bash
git clone https://github.com/quanhdm2181-cyber/flow-prj.git
```

The folder to select is `flow-prj/Google Extensions/extension`.

You must select the folder that **has `manifest.json` directly inside it** (that is, `Google Extensions/extension`). Do not select the repo root, do not select `Google Extensions`, and do not select the freshly unzipped folder if it contains one more folder level inside.

#### 2. Google Chrome

1. Open Chrome 116 or later, type `chrome://extensions` in the address bar and press Enter. (You can also click the puzzle-piece **Extensions** icon and choose **Manage Extensions**; or use the Chrome menu, **More Tools**, then **Extensions**.)
2. Turn on the **Developer mode** switch (top right).
3. Click **Load unpacked**, then select the `Google Extensions/extension` folder (the one containing `manifest.json`). Pick it with the mouse in the dialog rather than typing the path by hand.
4. Pin the QFlou icon: click the puzzle-piece icon on the toolbar, then pin QFlou so you can see the countdown on the icon.
5. Open a new tab. If Chrome asks about changing the New Tab page, choose **Keep it**.

From Chrome 134, extensions installed with Load unpacked **only run while Developer mode stays on**. Turning this switch off disables the Load unpacked copy too.

When you add a site to pause, QFlou first explains why it needs access to that site, and only then does Chrome ask.

#### 3. Microsoft Edge

1. Open Edge 116 or later, type `edge://extensions` in the address bar and press Enter. (You can also click **Extensions** to the right of the address bar, then **Manage extensions**; or **Settings and more** > **Extensions** > **Manage extensions**.)
2. Turn on the **Developer mode** switch (usually in the left sidebar).
3. Click **Load unpacked**, then select the same `Google Extensions/extension` folder (the one containing `manifest.json`). In the dialog, click **Select Folder**.
4. Pin the QFlou icon from the Extensions menu so you can see the countdown on the toolbar.
5. Open a new tab. Edge may ask about changing the New Tab page: choose **Keep changes** (or **Keep it**, depending on the browser's wording).

Edge may show a notice about extensions running in Developer mode. This is a built-in browser warning for every extension not installed from a store, not an error in QFlou.

When you add a site to pause, QFlou first explains why it needs access to that site, and only then does Edge ask.

#### 4. Updating a Load unpacked copy (Reload)

1. Get the new source: `git pull` if you cloned the repo, or download the ZIP again and unzip it over the old folder (keep the exact path you used for Load unpacked).
2. Reopen `chrome://extensions` or `edge://extensions`.
3. On the QFlou card, click **Reload** (on Chrome it is the refresh icon next to the on/off switch; on Edge it is the **Reload** link).
4. Open a new tab to see the update.

Keep **Developer mode** on, otherwise the Load unpacked copy may be disabled.

#### 5. Removing the extension

1. Open `chrome://extensions` or `edge://extensions`.
2. On the QFlou card, click **Remove**, then confirm.

This removes the extension from the browser but does not delete the source folder on your computer (if you are using a Load unpacked copy). QFlou data stored in the browser is usually deleted with it. If you want to keep your garden and reinstall later, export a `.json` file first in Settings, under Your data.

## How to run the website

1. Open [`web/index.html`](web/index.html) in a browser (double-click, or drag it into a window).
2. Or serve it locally: run `python3 -m http.server 8000` inside `web/`, then visit `http://localhost:8000/`.

The site uses `localStorage` only and makes no external requests. Fonts are bundled. A tight Content Security Policy is set in `web/_headers` and in the page. More detail: [`web/README.md`](web/README.md). The privacy policy is at [`web/privacy/`](web/privacy/) and at the [published page](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/).

## Core rules

- **Sessions:** 10 / 20 / 30 / 60 minutes, for 2 / 4 / 6 / 12 raindrops.
- **2/3 rule:** only real focus time counts (paused time is excluded).
  - Completed: the timer reaches the end. Full reward, minus 1 raindrop per Continue anyway, always at least 1.
  - Partial: you stop after 2/3 of the session. Half reward (may end at 0 after Continues). The tree does not wilt.
  - Not completed: you stop before 2/3. No raindrops from this session. The growing tree wilts one level (max 3), unless it has no raindrops yet.
- **Continue anyway:** from 0.3.5, opens a shared **5-minute** break for every site on your list, at a fixed cost of **1 raindrop**.
- **Pause:** one **5-minute** pause per session, with auto-resume. Distracting sites stay paused while paused.

## Your data

Everything stays on the device (extension: `chrome.storage.local`; website: `localStorage`). In the extension, Settings, then Your data, lets you **export** a `.json` backup, **import** one (checked and previewed before it replaces anything, with your current data saved first), **restore** the previous data, or **delete** everything. Earned raindrops and planted trees are never taken back.

## Credit

Designed and built as a portfolio demo by **Minh Quan**.
