# Flow Tab 🌱

**Flow Tab** là bản demo Chrome extension (Manifest V3) dựa trên app focus **Flow** của Minh Quân: trang **New Tab** trở thành một khu vườn sống. Hoàn thành một phiên focus thì nhận **giọt nước**, gom đủ giọt nước thì cây đang lớn nở ra và được trồng vào vườn. Trong lúc focus, các trang gây xao nhãng (do bạn tự chọn) được **tạm dừng nhẹ nhàng**, không chặn cứng.

> Đây là demo chạy local. Chưa publish lên Chrome Web Store, không có server, không gửi dữ liệu đi đâu.

![Khu vườn trên New Tab](screenshots/01-garden-newtab.png)

Video demo khoảng 1 phút: `demo.mp4` (ảnh và video chỉ có trong thư mục, không có trong file zip).

## Cài đặt (Load unpacked)

1. Giải nén `flow-tab.zip` ra một thư mục, hoặc dùng thẳng thư mục `flow-tab/`.
2. Mở Chrome (hoặc Edge, Brave… bản Chromium 116 trở lên), vào `chrome://extensions`.
3. Bật **Developer mode** ở góc trên bên phải.
4. Bấm **Load unpacked**, chọn thư mục chứa `manifest.json`.
5. Mở một tab mới. Nếu Chrome hỏi “Giữ thay đổi trang New Tab?”, chọn **Keep it**.
6. **Bật tạm dừng trang (bắt buộc, chỉ một lần):** trên New Tab có thẻ vàng **“Site pausing isn’t set up yet”**. Bấm **Allow sites in Settings**, Settings sẽ mở đúng bước **Step 2 · Allow Flow Tab on these sites**. Bấm nút **Allow Flow Tab on these sites**, rồi bấm **Allow** trong hộp thoại của Chrome. Khi thấy dòng “All set: … sites will be paused” là xong. Nếu bỏ qua bước này, các trang trong danh sách vẫn mở bình thường khi đang focus.

Mỗi lần thêm trang mới vào danh sách, Chrome sẽ hỏi lại cho đúng trang đó. Gỡ extension: bấm **Remove** trên thẻ Flow Tab trong `chrome://extensions` (dữ liệu bị xoá theo).

## Cách dùng

- **My Garden** (tab mới): khu vườn “đảo nổi” theo tinh thần Flow, số giọt nước, streak, cây đang lớn (Seed → Sprout → Sapling → Young tree) và thanh tiến độ.
- **Bắt đầu focus**: chọn **10 / 20 / 30 / 60 phút** như màn “Focus duration” trong case study (thưởng 2 / 4 / 6 / 12 giọt, tức 1 giọt cho mỗi 5 phút), rồi bấm **Start focus**. Vòng timer đếm ngược, mây mưa tưới cây đang lớn. Vạch trắng trên vòng là mốc 2/3.
- **Đóng tab vẫn chạy**: timer nằm ở service worker (`chrome.alarms`), nên đóng tab hay mở tab khác không làm hỏng phiên. Hết giờ sẽ có thông báo hệ thống.
- **Trang gây xao nhãng**: mở một trang trong danh sách khi đang focus thì Chrome chuyển sang trang “Your garden is waiting.”:
  - **Back to focus**: quay lại khu vườn.
  - **Continue anyway**: giọt nước “bốc hơi” (mất 1 giọt khỏi phần thưởng của phiên này), tính là 1 lần xao nhãng, rồi mở trang gốc. Trang đó mở tự do đến hết phiên.
  - Nếu phiên kết thúc khi bạn đang đứng ở trang tạm dừng, trang sẽ tự chuyển tới trang gốc.
- **Mở khoá cây**: đủ giọt thì có animation cây lớn qua từng giai đoạn rồi nở bung, sau đó cây được trồng vào vườn. Có 6 loài tự vẽ bằng SVG: Meadow Oak, Morning Pine, Cherry Blossom, Silver Birch, Lilac Jacaranda, Lemon Tree (giá 10, 15, 20, 25, rồi 30 giọt mỗi cây). Rê chuột hoặc Tab vào cây để xem tên và ngày trồng.
- **My Journey**: streak hiện tại và kỷ lục (số ngày liên tiếp có ít nhất 1 phiên *completed*), tổng thời gian focus, số phiên hoàn thành, biểu đồ 7 ngày và lịch sử phiên (trạng thái, thời lượng, giờ, số giọt, số lần xao nhãng). Phiên chạy ở demo mode vẫn có trong lịch sử (gắn nhãn “demo”) nhưng **không** được cộng vào thống kê, biểu đồ hay streak.
- **Settings**: Step 1 sửa danh sách trang, Step 2 cấp quyền cho các trang đó, bật/tắt tạm dừng trang, chế độ demo, nạp dữ liệu mẫu, reset dữ liệu.

## “Thế nào là không hoàn thành?”

Case study Flow còn bỏ ngỏ câu hỏi này. Mốc 2/3 dưới đây là **đề xuất riêng của bản demo** (case study công khai không ghi mốc này). Kết quả cho 3 trường hợp khớp với slide *Validation* của Flow (Congrats / “You almost made it…” / thất bại 0 giọt):

| Kết quả | Khi nào | Phần thưởng | Ảnh hưởng |
|---|---|---|---|
| **Completed** | Timer chạy về 0 (kể cả khi đã đóng tab, hoặc tắt trình duyệt và mở lại sau giờ kết thúc) | Đủ giọt, trừ 1 giọt cho mỗi lần “Continue anyway”, tối thiểu 1 | Cây đang héo hồi phục, tính vào streak |
| **Partial** | Bấm **End session early → Quit now** sau khi đã qua 2/3 thời gian | Một nửa phần thưởng | Không héo, không tính streak, ghi là *partial* |
| **Not completed** | Bấm **End session early → Quit now** trước mốc 2/3 | 0 giọt từ phiên này | Cây đang lớn **héo nhẹ** (tối đa 3 mức), hồi phục ở phiên *completed* kế tiếp. Ghi là *not completed* |

Nguyên tắc: **không bao giờ mất hết**. Giọt nước đã có và các cây đã trồng không bao giờ bị trừ, chỉ mất phần thưởng của phiên đang dở. Trước khi kết thúc sớm luôn có hộp thoại “Wanna quit?” (copy theo Flow) nói rõ hậu quả và còn bao lâu nữa thì giữ được phần thưởng một phần. Sau đó là thông điệp của Flow: *“Sometimes it’s okay to give up.”* Nếu bấm Quit khi thời gian thực ra đã hết, phiên vẫn được tính là completed.

Đóng tab **không** bị tính là bỏ cuộc. Mở trang gây xao nhãng cũng không làm hỏng phiên, chỉ làm bốc hơi giọt nước nếu bạn chọn tiếp tục.

## Chế độ demo

Vào **Settings → Demo mode (1 min = 1 s)**: 1 phút focus chỉ mất 1 giây (phiên 10 phút = 10 giây). Dùng để quay video hoặc thử nhanh. Không đổi được khi đang có phiên.

- **Load sample garden**: nạp vườn mẫu (4 cây, 26 giọt, streak 5 ngày, kỷ lục 7 ngày, 15 phiên lịch sử). Hai phiên 10 phút (hoặc một phiên 20 phút) là mở khoá cây Lilac Jacaranda.
- **Reset all data**: xoá vườn, giọt nước và lịch sử. **Giữ** danh sách trang, công tắc tạm dừng và demo mode.
- Hai nút này bị khoá khi đang có phiên focus.

**Kịch bản quay demo (khoảng 1 phút):**
1. Cài extension, mở tab mới → thẻ vàng **Site pausing isn’t set up yet** → **Allow sites in Settings** → **Allow Flow Tab on these sites** → **Allow** trong hộp thoại Chrome. *(Không có bước này thì trang tạm dừng sẽ không hiện.)*
2. Bật **Demo mode** → **Load sample garden** → về **My Garden**.
3. Chọn **10 min** → **Start focus** → mở `youtube.com` (cùng tab hoặc tab khác) để thấy trang tạm dừng → **Back to focus** → đợi hết giờ (+2 giọt).
4. Chạy thêm một phiên **10 min** → animation mở khoá **Lilac Jacaranda** → **Plant it in my garden**.
5. Chọn **20 min** → **Start focus** → **End session early** → **Quit now** → kết quả *Not completed*, cây đang lớn héo nhẹ.
6. Mở **My Journey**.

## Quyền (permissions) và lý do

| Quyền | Để làm gì |
|---|---|
| `storage` | Lưu vườn, giọt nước, lịch sử, cài đặt trong `chrome.storage.local`. |
| `alarms` | Báo hết giờ phiên focus ngay cả khi đã đóng tab (service worker có thể ngủ). |
| `declarativeNetRequest` | Trong lúc focus, chuyển các trang trong danh sách sang trang tạm dừng của extension. Rule chỉ tồn tại trong phiên focus (session rules) và bị xoá khi phiên kết thúc. Extension không đọc nội dung trang hay lịch sử duyệt web. |
| `notifications` | Một thông báo khi phiên hoàn thành (hữu ích khi đã đóng tab). |
| `optional_host_permissions` (`*://*/*`) | **Không được cấp lúc cài.** Chrome chỉ hỏi ở Step 2 hoặc khi bạn thêm trang, và chỉ cho đúng tên miền đó (ví dụ `*://*.youtube.com/*`). Chrome bắt buộc có quyền này thì mới được chuyển hướng trang. Xoá trang khỏi danh sách thì quyền cũng được thu hồi. |
| `chrome_url_overrides.newtab` | Thay trang New Tab bằng khu vườn. |
| `web_accessible_resources` | Chỉ `blocked.html`, với `use_dynamic_url: true` (bắt buộc để chuyển hướng tới trang tạm dừng). Trang web khác không đọc được file nào của extension và không nhúng được trang tạm dừng vào iframe. |

Không dùng `tabs`, `history`, `webNavigation`, `scripting` hay content script. Service worker chỉ nhận lệnh từ chính các trang của extension, và lệnh “Continue anyway” chỉ được chấp nhận từ trang tạm dừng mở thành tab thật (không phải iframe) và cho đúng một trang có trong danh sách.

## Dữ liệu và quyền riêng tư

- Toàn bộ dữ liệu chỉ nằm trong `chrome.storage.local` của trình duyệt này.
- Không backend, không tài khoản, không analytics, không gửi request mạng nào. Font và hình cây đều được đóng gói sẵn hoặc tự vẽ bằng SVG/CSS.
- Dữ liệu hỏng hoặc thiếu field được tự kiểm tra và chuẩn hoá khi đọc, nên New Tab không bị lỗi. Lỗi kỹ thuật không hiện thẳng cho người dùng.
- CSP của trang extension chỉ cho chạy script trong gói (`script-src 'self'`).

## Font

- **Darumadrop One** cho tiêu đề, đúng font heading của case study Flow.
- **Fredoka** cho số và nhãn bo tròn.
- **Poppins** cho chữ thường.

Cả ba đều dùng giấy phép SIL OFL 1.1, được subset Latin và đóng gói sẵn (xem `fonts/OFL.txt`).

## Trợ năng (a11y)

- Tôn trọng `prefers-reduced-motion`: tắt mây trôi, mưa, cây đung đưa, hiệu ứng nổ. Màn mở khoá chỉ hiện cây cuối cùng.
- Focus ring rõ ràng. Mọi nút, chip, nút xoá trang và link trong câu đều có vùng bấm tối thiểu 44×44px.
- Mọi điều khiển đều có label. Progressbar và timer có ARIA, có vùng `role="status"` báo mốc 2/3.
- Dialog dùng `<dialog>` gốc (bẫy focus, Esc để đóng), có link “Skip to content”.
- Màu chữ được chỉnh đậm hơn palette Flow để đạt WCAG AA (ví dụ xanh nút `#4A7A0C` với chữ trắng là 5.1:1). Đã kiểm tra bằng axe-core: 0 lỗi trên mọi màn.

## Cấu trúc thư mục

```
manifest.json      Manifest V3
sw.js              Service worker: timer (alarms), tính thưởng, rule tạm dừng trang
newtab.html        My Garden / My Journey / Settings
blocked.html       Trang “tạm dừng” khi mở trang gây xao nhãng
js/shared.js       Hằng số, luật thưởng, streak, kiểm tra dữ liệu
js/trees.js        6 loài cây + các giai đoạn lớn + đảo vườn (SVG tự vẽ)
js/newtab.js       Giao diện tab mới
js/blocked.js      Logic trang tạm dừng
css/               base.css, newtab.css, blocked.css
fonts/             Darumadrop One, Fredoka, Poppins (subset Latin, WOFF2) + OFL.txt
icons/             Icon extension (tự vẽ)
screenshots/       Ảnh chụp từ extension thật (không có trong zip)
demo.mp4           Video demo (không có trong zip)
```

## Giới hạn đã biết

- **Demo, chưa phải sản phẩm**: chưa có seed/challenge, Town Market, nhiều khu vườn, tag, nhạc như app Flow đầy đủ. Chỉ có 1 khu vườn, hiển thị tối đa 12 cây (từ cây thứ 13 vẫn được tính nhưng không vẽ).
- **Trang tạm dừng cần quyền theo từng tên miền** (bước 6 ở trên). Chưa cấp thì trang đó không bị tạm dừng. New Tab hiện thẻ vàng nhắc cho tới khi cấp xong.
- **Tab đã mở sẵn không bị chặn**: chỉ lượt điều hướng mới tới trang trong danh sách mới bị tạm dừng. Tab đang mở YouTube từ trước khi bắt đầu phiên vẫn dùng được.
- Chỉ áp dụng trong trình duyệt. Extension không biết bạn dùng app khác trên máy hay điện thoại.
- Tắt hẳn trình duyệt và mở lại sau giờ kết thúc thì phiên vẫn được tính là **completed** (quyết định thiết kế).
- **Demo mode bị giới hạn ở bản đóng gói**: demo mode dùng alarm ngắn hơn 30 giây. Chrome chỉ cho phép điều này với extension unpacked. Ở bản đóng gói (CRX/Web Store), alarm bị làm tròn lên 30 giây: tab đang mở vẫn tự kết thúc phiên đúng giờ, nhưng nếu đã đóng tab thì phiên và thông báo có thể chốt trễ tới 30 giây.
- Giờ hệ thống: mọi tính toán dựa trên đồng hồ máy. Chỉnh giờ máy sẽ làm phiên ngắn hoặc dài hơn.
- Giao diện bằng tiếng Anh để đồng bộ với case study Flow. Font đóng gói không có dấu tiếng Việt (tự fallback sang font hệ thống).
- Tên miền quốc tế (IDN) hiện ở dạng punycode (ví dụ `xn--bcher-kva.de`). Chỉ chặn được một danh sách ngắn các hậu tố công cộng phổ biến (như `co.uk`, `com.vn`), chưa dùng Public Suffix List đầy đủ.
- Streak tính theo ngày giờ địa phương của máy.
