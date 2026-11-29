# QFlou: Focus Garden & Site Blocker

**Tiếng Việt** · [English](README.en.md)

> **New name (0.3.4):** this app was called **Flow Tab** up to 0.3.3. Only the name changed; saved data and exported files carry over. Repository: [`quanhdm2181-cyber/flow-prj`](https://github.com/quanhdm2181-cyber/flow-prj).

A focus app by **Minh Quan**. This repository has two local demos that share the same garden metaphor: finish a focus session, earn **raindrops**, and grow trees in **My Garden**.

> Version **0.3.7** is published on the Chrome Web Store: [QFlou: Focus Garden & Site Blocker](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Both demos run entirely on your device. There is no backend, no account, and no data is sent off the machine. The privacy policy page is published here: [QFlou Privacy Policy](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/).

## Vietnamese summary

**QFlou** (trước đây là Flow Tab) là ứng dụng tập trung (focus) lấy cảm hứng từ khu vườn: hoàn thành phiên focus để nhận **raindrops** (giọt mưa), gom đủ thì cây lớn và được trồng vào **My Garden**.

- Phiên focus: **10 / 20 / 30 / 60 phút**, thưởng **2 / 4 / 6 / 12** raindrops.
- **Luật 2/3:** dừng trước 2/3 thời gian tập trung thật thì phiên *not completed* (cây héo một mức, trừ khi cây còn ở 0%); dừng sau 2/3 thì *partial* (nhận nửa thưởng); hết giờ thì *completed*.
- **Continue anyway:** mở **một khoảng nghỉ 5 phút chung cho mọi trang trong danh sách** (từ 0.3.5; trước đó chỉ đúng trang đang mở), giá cố định **-1 raindrop**.
- **Pause:** tạm dừng phiên **5 phút** (mỗi phiên một lần); thời gian pause không tính vào luật 2/3.
- **Mới ở 0.3.7:** cây chưa mở khoá hiện thành **bóng tối (silhouette)** từ chính hình của cây (giữ dáng, ẩn màu), trên nền xám viền nét đứt; cây đã mở và cây đang lớn giữ đủ màu. Chính sách quyền riêng tư được cập nhật cho 0.3.7. Công tắc thông báo "Focus complete" trong Settings bị gỡ tạm (dời sang bản sau); nếu đã cho phép notifications thì thông báo "Focus complete" và nhắc 30 giây trước khi hết giờ nghỉ vẫn hiện, còn tuỳ chọn đã lưu từ 0.3.6 bị bỏ qua và không còn tắt thông báo.
- **Mới ở 0.3.6:** mục **Trees to unlock** thay cho dòng "Home garden · N trees" (mỗi loài kèm số raindrops cần và trạng thái Unlocked / Growing now / Locked). Meadow Oak và Morning Pine dùng ảnh từ file Figma case study Flow (kwan & Lou), đóng gói sẵn, không tải lúc chạy; các loài khác giữ hình vẽ hiện có. Vườn đầy (từ 13 cây) tự thu nhỏ để hiện đủ cây trên đảo; bấm vào cây để xem tên và ngày trồng. Bấm Start có thể vào **focus toàn màn hình** (không cần quyền mới): thoát full screen không tốn raindrop, chỉ Continue anyway mới trừ. Có **vườn mẫu chỉ để xem** (5 cây, không lưu gì).
- **Mới ở 0.3.5:** **Tab guard** (chỉ có trong extension): trong phiên focus, chuyển sang tab hoặc cửa sổ đang mở sẵn một trang trong danh sách cũng hiện trang tạm dừng; không thêm quyền mới. "End early" đổi thành **End session**, có cả trên trang tạm dừng, kèm bước xác nhận.
- **Mới ở 0.3.4:** đổi tên app thành **QFlou** (tên trên Chrome Web Store: *QFlou: Focus Garden & Site Blocker*). File xuất giờ tên `qflou-export-YYYY-MM-DD.json`; file `flow-tab-export-…` cũ vẫn nhập được.
- **Mới ở 0.3.3:** xuất / nhập dữ liệu ra file `.json` trên máy (không cloud), và nút **Restore previous data** để quay lại dữ liệu trước khi nhập.
- **Website tĩnh:** mở `web/index.html`, không cần máy chủ, chỉ lưu trên `localStorage`.
- **Extension:** bản **0.3.7** đã có trên [Chrome Web Store](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Xem mục [Cách cài extension](#cách-cài-extension) cho Google Chrome và Microsoft Edge (cài từ cửa hàng, hoặc Load unpacked nếu bạn đang chỉnh mã nguồn).
- **Chính sách quyền riêng tư:** [QFlou Privacy Policy](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/).

## What's inside

| Path | What it is |
|---|---|
| [`extension/`](extension/) | Chrome Manifest V3 extension (0.3.7) that turns the New Tab page into the garden. Published on the [Chrome Web Store](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Also installs in Microsoft Edge 116+ from that same listing (not listed on Microsoft Edge Add-ons). |
| [`web/`](web/) | Standalone static website, plus the privacy policy page at [`web/privacy/`](web/privacy/). Live URL: [QFlou Privacy Policy](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/). |
| [`store/`](store/) | Chrome Web Store screenshots, promo tile and permission justification for the published 0.3.7 listing. |

## Cách cài extension

QFlou **0.3.7** đã có trên [Chrome Web Store](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil). Cách dễ nhất là cài từ cửa hàng. Cần **Google Chrome 116+** hoặc **Microsoft Edge 116+** (đúng yêu cầu `minimum_chrome_version` trong `manifest.json`). QFlou chưa có trên Microsoft Edge Add-ons; trên Edge hãy cài từ chính trang Chrome Web Store bên dưới. Cài trên Chrome và trên Edge là hai bản riêng, dữ liệu không dùng chung.

More detail: [`extension/README.md`](extension/README.md) and [`extension/CHANGELOG.md`](extension/CHANGELOG.md). Privacy: [the published policy page](https://quanhdm2181-cyber.github.io/flow-prj/Google%20Extensions/web/privacy/), or the copies in the repo at [`web/privacy/`](web/privacy/) and [`extension/PRIVACY.md`](extension/PRIVACY.md).

### Cài từ Chrome Web Store (cách dễ)

#### Google Chrome

1. Mở trang [QFlou: Focus Garden & Site Blocker](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil) trong Chrome 116 trở lên.
2. Bấm **Add to Chrome**.
3. Xem các quyền được hỏi, rồi bấm **Add extension** để xác nhận.
4. Ghim icon QFlou: bấm biểu tượng mảnh ghép trên thanh công cụ, rồi ghim (pin) QFlou để thấy đồng hồ đếm ngược trên icon.
5. Mở một tab mới. Nếu Chrome hỏi về việc đổi trang New Tab, chọn **Keep it**.

Bản cập nhật sẽ được Chrome Web Store cài **tự động**. Bạn không cần Load unpacked hay bấm Reload.

Nếu trước đó bạn đã cài bản Load unpacked, hãy gỡ bản đó (mục bên dưới) rồi cài từ cửa hàng, để tránh chạy hai bản cùng lúc.

#### Microsoft Edge

QFlou cài trên Edge từ Chrome Web Store, không phải từ Microsoft Edge Add-ons.

1. Mở cùng trang [QFlou: Focus Garden & Site Blocker](https://chromewebstore.google.com/detail/qflou-focus-garden-site-b/ippmddlmfmfnfknhgodnebpnechgkeil) trong Edge 116 trở lên.
2. Bấm **Get extension** trên banner đầu trang, hoặc nút **Get** trên trang (đúng nhãn trong tài liệu Microsoft).
3. Nếu chưa cho phép extension từ cửa hàng khác, Edge có thể hiện hộp thoại **Allow extensions from other stores**. Bấm **Allow**.
4. Xem các quyền được hỏi, rồi bấm **Add extension** để xác nhận.
5. Ghim icon QFlou từ menu Extensions để thấy đồng hồ đếm ngược trên thanh công cụ.
6. Mở một tab mới. Edge có thể hỏi về việc đổi trang New Tab: chọn **Keep changes** (hoặc **Keep it**, tuỳ cách trình duyệt ghi).

Bản cập nhật cũng được cửa hàng cài **tự động**.

Khi bạn thêm một trang cần tạm dừng, QFlou giải thích lý do cần quyền truy cập trang đó trước, rồi trình duyệt mới hỏi.

### For developers / Cài từ mã nguồn (Load unpacked)

Dùng cách này khi bạn muốn chạy hoặc sửa mã nguồn trên máy. Bản cài bằng Load unpacked **không** nhận cập nhật tự động từ cửa hàng.

#### 1. Lấy thư mục extension

Chọn một trong hai cách:

- Trên GitHub, mở repo [`quanhdm2181-cyber/flow-prj`](https://github.com/quanhdm2181-cyber/flow-prj), bấm **Code** rồi **Download ZIP**. Giải nén file zip. Thư mục cần chọn sau này thường là `flow-prj-main/Google Extensions/extension`.
- Hoặc clone bằng Git:

```bash
git clone https://github.com/quanhdm2181-cyber/flow-prj.git
```

Thư mục cần chọn là `flow-prj/Google Extensions/extension`.

Phải chọn đúng thư mục **có file `manifest.json` ở ngay bên trong** (tức `Google Extensions/extension`). Đừng chọn thư mục gốc của repo, đừng chọn `Google Extensions`, và đừng chọn thư mục vừa giải nén nếu nó còn một lớp thư mục bên trong.

#### 2. Google Chrome

1. Mở Chrome 116 trở lên, gõ `chrome://extensions` vào thanh địa chỉ rồi Enter. (Bạn cũng có thể bấm biểu tượng mảnh ghép **Extensions**, chọn **Manage Extensions**; hoặc menu Chrome, **More Tools**, rồi **Extensions**.)
2. Bật công tắc **Developer mode** (góc trên bên phải).
3. Bấm **Load unpacked**, rồi chọn thư mục `Google Extensions/extension` (thư mục chứa `manifest.json`). Nên chọn bằng chuột trong hộp thoại, đừng gõ tay đường dẫn.
4. Ghim icon QFlou: bấm biểu tượng mảnh ghép trên thanh công cụ, rồi ghim (pin) QFlou để thấy đồng hồ đếm ngược trên icon.
5. Mở một tab mới. Nếu Chrome hỏi về việc đổi trang New Tab, chọn **Keep it**.

Từ Chrome 134, extension cài bằng Load unpacked **chỉ chạy khi Developer mode vẫn bật**. Tắt công tắc này thì bản Load unpacked bị tắt theo.

Khi bạn thêm một trang cần tạm dừng, QFlou giải thích lý do cần quyền truy cập trang đó trước, rồi Chrome mới hỏi.

#### 3. Microsoft Edge

1. Mở Edge 116 trở lên, gõ `edge://extensions` vào thanh địa chỉ rồi Enter. (Bạn cũng có thể bấm **Extensions** bên phải thanh địa chỉ, rồi **Manage extensions**; hoặc **Settings and more** > **Extensions** > **Manage extensions**.)
2. Bật công tắc **Developer mode** (thường ở thanh bên trái).
3. Bấm **Load unpacked**, rồi chọn cùng thư mục `Google Extensions/extension` (thư mục chứa `manifest.json`). Trong hộp thoại, bấm **Select Folder**.
4. Ghim icon QFlou từ menu Extensions để thấy đồng hồ đếm ngược trên thanh công cụ.
5. Mở một tab mới. Edge có thể hỏi về việc đổi trang New Tab: chọn **Keep changes** (hoặc **Keep it**, tuỳ cách trình duyệt ghi).

Edge có thể hiện thông báo về extension đang chạy ở Developer mode. Đó là cảnh báo có sẵn của trình duyệt với mọi extension chưa lấy từ cửa hàng, không phải lỗi của QFlou.

Khi bạn thêm một trang cần tạm dừng, QFlou giải thích lý do cần quyền truy cập trang đó trước, rồi Edge mới hỏi.

#### 4. Cập nhật bản Load unpacked (Reload)

1. Lấy mã nguồn mới: `git pull` nếu bạn clone repo, hoặc tải lại file ZIP rồi giải nén đè lên thư mục cũ (giữ đúng đường dẫn đã Load unpacked).
2. Mở lại `chrome://extensions` hoặc `edge://extensions`.
3. Trong thẻ QFlou, bấm **Reload** (trên Chrome đây là icon làm mới cạnh công tắc bật/tắt; trên Edge là liên kết **Reload**).
4. Mở một tab mới để thấy bản cập nhật.

Giữ **Developer mode** ở trạng thái bật, nếu không bản Load unpacked có thể bị tắt.

#### 5. Gỡ extension

1. Mở `chrome://extensions` hoặc `edge://extensions`.
2. Trong thẻ QFlou, bấm **Remove**, rồi xác nhận.

Thao tác này gỡ extension khỏi trình duyệt, không xoá thư mục mã nguồn trên máy (nếu bạn đang dùng bản Load unpacked). Dữ liệu QFlou lưu trong trình duyệt thường bị xoá theo. Nếu muốn giữ vườn và cài lại sau, hãy xuất file `.json` trước trong Settings, mục Your data.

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
