# Flow Tab

A focus app by **Minh Quan**. This repository has two local demos that share the same garden metaphor: finish a focus session, earn **raindrops**, and grow trees in **My Garden**.

> These demos run entirely on your device. There is no backend, no account, and no data is sent off the machine.

## Vietnamese summary

**Flow Tab** là ứng dụng tập trung (focus) lấy cảm hứng từ khu vườn: hoàn thành phiên focus để nhận **raindrops** (giọt mưa), gom đủ thì cây lớn và được trồng vào **My Garden**.

- Phiên focus: **10 / 20 / 30 / 60 phút**, thưởng **2 / 4 / 6 / 12** raindrops.
- **Luật 2/3:** dừng trước 2/3 thời gian tập trung thật thì phiên *not completed* (cây héo một mức); dừng sau 2/3 thì *partial* (nhận nửa thưởng); hết giờ thì *completed*.
- **Continue anyway:** mỗi lần mở trang gây xao nhãng thêm **5 phút**, giá cố định **−1 raindrop**.
- **Pause:** tạm dừng phiên **5 phút** (mỗi phiên một lần); thời gian pause không tính vào luật 2/3.
- **Website tĩnh:** mở `web/index.html`, không cần máy chủ, chỉ lưu trên `localStorage`, không gửi request ra ngoài.
- **Extension:** vào `chrome://extensions` → bật Developer mode → Load unpacked → chọn thư mục `extension/`.

Repo này **chưa được deploy**. Chi tiết nằm trong README của từng phần.

## What's inside

| Path | What it is |
|---|---|
| [`web/`](web/) | Standalone static website (round 2). Open it in a browser; no install needed. |
| [`extension/`](extension/) | Chrome Manifest V3 extension that turns the New Tab page into the garden. |

## How to run the website

1. Open [`web/index.html`](web/index.html) in a browser (double-click the file, or drag it into a window).
2. Optionally serve the folder locally, for example: `python3 -m http.server 8000` from `web/`, then visit `http://localhost:8000/`.

The site has **no backend**. It uses **localStorage only** and makes **no external requests**. Fonts and assets are bundled in the folder. A tight Content Security Policy is set in `web/_headers` and in the page itself.

More detail: [`web/README.md`](web/README.md). Screenshots: [`web/screenshots/`](web/screenshots/). Round 2 notes: [`web/CHANGELOG-VONG-2.md`](web/CHANGELOG-VONG-2.md).

## How to load the extension

This demo is not on the Chrome Web Store. Load it unpacked:

1. Open Chrome (or another Chromium browser, 116+), go to `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the [`extension/`](extension/) folder (the one that contains `manifest.json`).
4. Open a new tab. If Chrome asks about changing the New Tab page, choose **Keep it**.
5. Follow the in-app prompt to allow site pausing (required once, so distracting sites can be softly paused during a session).

More detail: [`extension/README.md`](extension/README.md). Screenshots: [`extension/screenshots/`](extension/screenshots/). A short demo video is at [`extension/demo.mp4`](extension/demo.mp4).

**Note:** The extension in this repo is the pre-round-2 baseline. The **5-minute Continue anyway window** and the **Pause 5 min** button live on the static website. The extension still uses Continue anyway at a cost of −1 raindrop, but it opens the site for the rest of the session.

## Core rules (website, round 2)

- **Sessions:** 10 / 20 / 30 / 60 minutes, for 2 / 4 / 6 / 12 raindrops.
- **2/3 rule:** only real focus time counts (paused time is excluded).
  - Completed: the timer reaches the end. Full reward, minus 1 raindrop per Continue anyway, always at least 1.
  - Partial: you quit after 2/3 of the session. Half reward (may end at 0 after Continues). The tree does not wilt.
  - Not completed: you quit before 2/3. No raindrops from this session. The growing tree wilts one level (max 3).
- **Continue anyway:** opens only that site for **5 minutes**, at a fixed cost of **−1 raindrop**. The price does not increase.
- **Pause:** one **5-minute** pause per session, with auto-resume and a **Resume now** button. Distracting sites stay blocked while paused.

## Privacy

Both demos keep data on the device (website: `localStorage`; extension: `chrome.storage.local`). Nothing is uploaded. Already-earned raindrops and planted trees are never taken back.

## Credit

Designed and built as a portfolio demo by **Minh Quan**.
