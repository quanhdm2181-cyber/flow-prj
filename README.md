# QFlou: Focus Garden & Site Blocker

> **New name (0.3.4):** this app was called **Flow Tab** up to 0.3.3. Only the name changed; saved data and exported files carry over. Repository: [`quanhdm2181-cyber/flow-prj`](https://github.com/quanhdm2181-cyber/flow-prj).

A focus app by **Minh Quan**. This repository has two local demos that share the same garden metaphor: finish a focus session, earn **raindrops**, and grow trees in **My Garden**.

> Version **0.3.4** (the QFlou rename of the QC-passed 0.3.3). Both demos run entirely on your device. There is no backend, no account, and no data is sent off the machine. Nothing here is published or deployed yet.

## Vietnamese summary

**QFlou** (trước đây là Flow Tab) là ứng dụng tập trung (focus) lấy cảm hứng từ khu vườn: hoàn thành phiên focus để nhận **raindrops** (giọt mưa), gom đủ thì cây lớn và được trồng vào **My Garden**.

- Phiên focus: **10 / 20 / 30 / 60 phút**, thưởng **2 / 4 / 6 / 12** raindrops.
- **Luật 2/3:** dừng trước 2/3 thời gian tập trung thật thì phiên *not completed* (cây héo một mức, trừ khi cây còn ở 0%); dừng sau 2/3 thì *partial* (nhận nửa thưởng); hết giờ thì *completed*.
- **Continue anyway:** mở riêng trang đó **5 phút**, giá cố định **-1 raindrop**.
- **Pause:** tạm dừng phiên **5 phút** (mỗi phiên một lần); thời gian pause không tính vào luật 2/3.
- **Mới ở 0.3.4:** đổi tên app thành **QFlou** (tên trên Chrome Web Store: *QFlou: Focus Garden & Site Blocker*). File xuất giờ tên `qflou-export-YYYY-MM-DD.json`; file `flow-tab-export-…` cũ vẫn nhập được.
- **Mới ở 0.3.3:** xuất / nhập dữ liệu ra file `.json` trên máy (không cloud), và nút **Restore previous data** để quay lại dữ liệu trước khi nhập.
- **Website tĩnh:** mở `web/index.html`, không cần máy chủ, chỉ lưu trên `localStorage`.
- **Extension:** vào `chrome://extensions`, bật Developer mode, bấm Load unpacked, chọn thư mục `extension/`.

## What's inside

| Path | What it is |
|---|---|
| [`extension/`](extension/) | Chrome Manifest V3 extension (0.3.4) that turns the New Tab page into the garden. |
| [`web/`](web/) | Standalone static website, plus the privacy policy page at [`web/privacy/`](web/privacy/). |
| [`store/`](store/) | Chrome Web Store screenshots, promo tile and permission justification (not submitted). |

## How to load the extension

1. Open Chrome (or another Chromium browser, 116+) and go to `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the [`extension/`](extension/) folder (the one that contains `manifest.json`).
4. Open a new tab. If Chrome asks about changing the New Tab page, choose **Keep it**.
5. When you add a site to pause, QFlou explains why it needs access to that site first, then Chrome asks.

More detail: [`extension/README.md`](extension/README.md) and [`extension/CHANGELOG.md`](extension/CHANGELOG.md). Privacy: [`extension/PRIVACY.md`](extension/PRIVACY.md).

## How to run the website

1. Open [`web/index.html`](web/index.html) in a browser (double-click, or drag it into a window).
2. Or serve it locally: run `python3 -m http.server 8000` inside `web/`, then visit `http://localhost:8000/`.

The site uses `localStorage` only and makes no external requests. Fonts are bundled. A tight Content Security Policy is set in `web/_headers` and in the page. More detail: [`web/README.md`](web/README.md).

## Core rules

- **Sessions:** 10 / 20 / 30 / 60 minutes, for 2 / 4 / 6 / 12 raindrops.
- **2/3 rule:** only real focus time counts (paused time is excluded).
  - Completed: the timer reaches the end. Full reward, minus 1 raindrop per Continue anyway, always at least 1.
  - Partial: you stop after 2/3 of the session. Half reward (may end at 0 after Continues). The tree does not wilt.
  - Not completed: you stop before 2/3. No raindrops from this session. The growing tree wilts one level (max 3), unless it has no raindrops yet.
- **Continue anyway:** opens only that site for **5 minutes**, at a fixed cost of **1 raindrop**.
- **Pause:** one **5-minute** pause per session, with auto-resume. Distracting sites stay paused while paused.

## Your data

Everything stays on the device (extension: `chrome.storage.local`; website: `localStorage`). In the extension, Settings, then Your data, lets you **export** a `.json` backup, **import** one (checked and previewed before it replaces anything, with your current data saved first), **restore** the previous data, or **delete** everything. Earned raindrops and planted trees are never taken back.

## Credit

Designed and built as a portfolio demo by **Minh Quan**.
