# QFlou (bản website tĩnh) 🌱

> **0.3.8 (luồng yêu cầu mới):** Settings có thẻ **Focus and sound**: **Start focus in full screen** (mặc định tắt; bật thì Start vào toàn màn hình như trước, áp dụng từ phiên sau) và **Play a sound when focus ends** (mặc định tắt; mức Low / Medium / High, nút Preview). Âm giọt nước tạo bằng Web Audio ngay trong trang (không có file âm thanh, không tải gì), phát một lần khi phiên hoàn thành lúc trang đang mở; kết thúc sớm hoặc mở lại trang sau giờ thì không phát. Banner "+N raindrops" không hiện lại sau khi bạn đã đóng hộp kết quả. Các lựa chọn lưu trong `flowtab-web` (localStorage). Nút "Back to browser" và dấu ✓ trên nút toolbar chỉ có ở extension.
>
> **0.3.8:** sau khi kết thúc phiên (hoặc hết giờ), màn hình tạm dừng (mô phỏng) hiện **"The gate is open."** với "Open [domain]" / "Open my garden", không tự chuyển trang. Cùng chính sách riêng tư 0.3.8 (địa chỉ chỉ nằm trong `#` của trang, không lưu, không gửi). QFlou có trên Chrome Web Store (https://chromewebstore.google.com/detail/ippmddlmfmfnfknhgodnebpnechgkeil); listing có thể vẫn hiện bản trước. Bản website này đi với gói 0.3.8, chưa phải bản Store, và không nói 0.3.8 đã được đưa lên GitHub Pages. **0.3.7:** trong "Trees to unlock", cây còn khoá hiện thành **bóng tối** (silhouette) từ chính hình của cây (giữ dáng cây, ẩn màu), trên nền xám viền nét đứt; cây đã mở và cây đang lớn giữ đủ màu (nền xanh lá / nền xanh dương nhạt). Chính sách quyền riêng tư (`privacy/index.html`) cập nhật cho 0.3.7, có thêm bản Markdown `PRIVACY.md` cùng nội dung. Không thêm quyền, không gọi mạng.
>
> **0.3.6:** bản web cập nhật theo extension: **danh sách cây mở khoá** (tên cây, số raindrop cần, đã mở/đang lớn/khoá) thay cho dòng "Home garden · N trees", **vườn đầy thì cây tự thu nhỏ** (không mất cây nào, bấm vào cây để xem tên và ngày trồng), **focus toàn màn hình** (bấm Start là vào full screen; thoát full screen giữa phiên thì hiện màn tạm dừng như "Simulate a distraction", có thêm nút **End session**; thoát full screen không tốn gì, chỉ Continue anyway mới trừ), **vườn mẫu chỉ để xem** (5 cây, không lưu gì vào `localStorage`) và **My Journey chỉ hiện dữ liệu thật** (nút Real · Demo bị ẩn, code giữ sau cờ `JOURNEY_MODE_SWITCH`). Công tắc thông báo "cây lớn xong" chỉ có trong extension (website không dùng Notification). Ảnh Meadow Oak và Morning Pine lấy từ file Figma case study Flow, xem `assets/ASSETS.md`.
>
> **0.3.6, sửa sau vòng kiểm thử 1:** My Journey bỏ phiên demo khỏi cả danh sách lẫn ô "Trees planted · N raindrops earned" (chỉ tính phiên thật, khớp với dòng ghi chú); vườn mẫu hiện cây đang lớn của chính nó và ẩn raindrop/streak thật; đang có phiên thì mở vườn mẫu vẫn thấy đồng hồ và End session; "Continue anyway" không hiện và không trừ raindrop trong 2 giây cuối của phiên; vườn đầy thì mỗi cây có vùng bấm riêng và dùng được bàn phím (Tab vào vườn, phím mũi tên chuyển cây).
>
> **0.3.5 (Improvement 1: Tab guard):** bản web cập nhật theo extension: "Continue anyway" mở **một khoảng nghỉ 5 phút chung** cho mọi trang trong danh sách (vẫn trừ cố định 1 raindrop), trong lúc Pause màn tạm dừng có **Resume focus** thay cho Continue anyway, và "End session early"/"Quit now" đổi thành **End session**. Riêng Tab guard (chặn cả tab đã mở sẵn khi chuyển tab) chỉ có trong extension; website không thể và không nên chạm vào tab khác. Vẫn chỉ dùng `localStorage`, CSP không đổi.
>
> **Đổi tên (19/11/2026):** app trước đây tên **Flow Tab**, nay là **QFlou**. Chỉ đổi tên hiển thị; key `localStorage` (`flowtab-web`, `flowtab-web-sample`) giữ nguyên để không mất dữ liệu, và tên thư mục của website cũng giữ nguyên.

**QFlou web** là phiên bản website tĩnh của extension demo QFlou, dựa trên case study Figma của app focus **Flow** (case study ghi là dự án chung của kwan & Lou, xem `assets/ASSETS.md`). Mở thẳng trong trình duyệt là dùng được, không cần cài extension.

Ý tưởng chính: khu vườn sống. Mỗi phiên focus hoàn thành cho bạn **raindrops** (giọt mưa, đúng tên gọi trong case study). Gom đủ raindrops thì cây đang lớn nở hoa và được trồng vào vườn.

> Đây là bản demo chạy local: chỉ có HTML, CSS và JavaScript tĩnh, không có backend, không gửi dữ liệu đi đâu. Bản này **chưa được deploy** lên đâu cả.

## Cách mở

**Cách 1: bấm đúp vào file.** Bấm đúp `index.html`, hoặc kéo file vào cửa sổ trình duyệt. Địa chỉ sẽ có dạng `file:///…/index.html` (đường dẫn tới thư mục website trên máy bạn; trong repo GitHub là `web/`). Mọi tính năng đều chạy, vì code là script thường (không dùng ES module) và không tải JSON bằng `fetch()`.

**Cách 2: chạy server local (khuyên dùng nếu bạn muốn dữ liệu được tách riêng, xem mục Quyền riêng tư).** Mở terminal trong thư mục website (thư mục chứa `index.html`; trong repo GitHub là `web/`) rồi chạy:

```bash
python3 -m http.server 8000
# hoặc: npx serve .
```

Sau đó mở `http://localhost:8000/`.

Hai cách mở lưu dữ liệu **riêng** với nhau, vì `file://` và `http://localhost:8000` là hai origin khác nhau.

Đã thử trên Chromium (bản Playwright). Các trình duyệt có hỗ trợ `<dialog>` đều dùng được: Chrome/Edge 37+, Firefox 98+, Safari 15.4+.

## Tính năng

- **Khu vườn (My Garden).**
  - Một đảo vườn lơ lửng. Cây đang lớn đi qua 4 giai đoạn Seed → Sprout → Sapling → Young tree, kèm thanh tiến độ raindrops.
  - Cây lần lượt cần 10, 15, 20, 25, rồi 30 raindrops. Có 6 loài cây, vẽ tay bằng SVG. Loài của cây kế tiếp được chọn ngẫu nhiên (0.3.8): chưa đủ 6 loài thì luôn là loài chưa có; đủ rồi thì bất kỳ loài nào trừ loài vừa trồng. Danh sách dưới tiêu đề giờ là "Garden collection" (Growing now / Unlocked · N planted / Not yet planted), không còn số raindrop cố định theo loài.
- **Phiên focus 10 / 20 / 30 / 60 phút**, thưởng lần lượt **2 / 4 / 6 / 12 raindrops** (cứ 5 phút được 1 raindrop). Nút bắt đầu ghi rõ thời lượng, ví dụ "Start 60-min focus".
- **Nhớ thời lượng đã chọn.** Lựa chọn được lưu ngay khi bấm, mở lại trang vẫn giữ nguyên, và các tab khác tự cập nhật theo.
- **Hẹn giờ không mất khi reload hay đóng tab.**
  - Phiên lưu lại thời điểm bắt đầu và kết thúc.
  - Reload giữa chừng thì đồng hồ chạy tiếp đúng giờ.
  - Đóng trang rồi quay lại sau giờ kết thúc thì phiên được tính **hoàn thành**, và hộp thoại thưởng hiện ngay.
  - Nếu đồng hồ máy bị lùi, phiên được coi như vừa bắt đầu. Giao diện không bao giờ hiện số phút âm.
- **Màn tạm dừng mô phỏng "Your garden is waiting".** Trong lúc focus, bấm **"Simulate a distraction"** để xem màn hình sẽ hiện ra thay cho một trang gây xao nhãng (lấy từ danh sách trang trong Settings).
  - **Back to focus:** không bị trừ gì.
  - **Continue anyway (0.3.5):** mở **một khoảng nghỉ 5 phút chung cho mọi trang trong danh sách** (trước 0.3.5: chỉ đúng trang đó). Trang được mở mô phỏng bằng một khung "trang giả", không tải gì cả, có đồng hồ đếm ngược. Hết 5 phút thì mọi trang bị tạm dừng lại: nếu bạn đang ở trang giả thì màn tạm dừng hiện lại ("Your 5-minute break is up."), nếu không thì có một thông báo ngắn.
    - Mỗi lần bấm trừ **cố định 1 raindrop**, không tăng dần. Phiên hoàn thành vẫn nhận **ít nhất 1 raindrop**.
    - Trong lúc nghỉ, mọi trang đều mở nên nút "Simulate a distraction" tạm tắt; bấm lại không bị trừ thêm. Các trang đã mở hiện trong danh sách dưới đồng hồ, cùng một thời gian còn lại, kèm nút **Visit**.
    - Cửa sổ 5 phút không kéo dài quá giờ kết thúc của phiên.
    - Khoảng nghỉ và Pause không chồng lên nhau: đang nghỉ thì chưa Pause được (đợi hết nghỉ), đang Pause thì không có Continue anyway.
- **Pause 5 min (vòng 2).** Nút dưới đồng hồ khi đang focus.
  - **Mỗi phiên được pause 1 lần**, tối đa 5 phút (demo mode: 5 giây). Hết 5 phút thì phiên **tự chạy tiếp**. Bấm **Resume now** để chạy tiếp sớm; phần pause chưa dùng được trả lại.
  - **Thời gian pause không tính**: đồng hồ đứng yên, giờ kết thúc lùi lại đúng bằng thời gian đã pause, và luật 2/3 chỉ tính trên thời gian focus thật.
  - Trong lúc pause, **các trang trong danh sách vẫn bị tạm dừng** (pause không phải là "giờ ra chơi" miễn phí). Từ 0.3.5 màn tạm dừng khi đó **ẩn Continue anyway** và nút chính đổi thành **Resume focus** (bấm là chạy tiếp phiên).
  - Đang pause mà bấm "End session" thì phiên được tính theo thời gian focus trước lúc pause.
  - Reload trong lúc pause: vẫn đang pause, đồng hồ giữ nguyên. Đóng trang rồi quay lại sau giờ kết thúc mới (đã cộng 5 phút pause): phiên được tính hoàn thành, giống mọi phiên khác.
  - Sau khi dùng, nút đổi thành "Pause used". Lịch sử ghi thêm "· 1 pause". Nút này vẫn nhận focus bàn phím (`aria-disabled`), nên sau khi Resume, focus không bị rơi về đầu trang.
  - **Đồng hồ máy bị lùi** (vá sau vòng kiểm thử 2):
    - Nếu đồng hồ lùi về trước lúc bấm Pause, app không biết pause thật sự kéo dài bao lâu. Vì vậy pause bị huỷ và **trả lại lượt**: phiên giống hệt như chưa từng pause, giờ kết thúc không cộng 5 phút, và bạn có thể pause lại. Có thông báo "Your device clock moved back…".
    - Nếu đồng hồ đang lùi về trước lúc bắt đầu phiên, nút Pause từ chối (timer vốn đã đứng ở mốc bắt đầu) và không mất lượt.
    - Chip "Paused" không bao giờ hiện quá 05:00.
- **Luật 2/3.** Đây là đề xuất riêng của bản demo cho câu hỏi "thế nào là chưa hoàn thành":

  | Trạng thái | Khi nào | Kết quả |
  |---|---|---|
  | **Completed** | Hết giờ | Nhận đủ thưởng, trừ 1 raindrop cho mỗi lần Continue anyway (luôn còn ít nhất 1). Cây héo hồi lại. |
  | **Partial** | Dừng sớm sau khi đã focus được 2/3 thời gian (không tính lúc pause) | Nhận một nửa thưởng, trừ 1 raindrop cho mỗi lần Continue anyway, nên **có thể còn 0**. Cây không héo. Không tính vào streak. |
  | **Not completed** | Dừng trước 2/3 | Không nhận raindrop nào từ phiên này. Cây đang lớn héo thêm một mức (tối đa 3). |

  Raindrops đã có và cây đã trồng **không bao giờ bị lấy lại**. Hộp "End this session?" tự cập nhật nội dung từng giây, nên luôn khớp với kết quả nếu bấm "Quit now" ngay lúc đó.
- **Mở khoá cây:** cây lớn dần qua từng giai đoạn, nở hoa kèm pháo giấy, rồi được trồng vào vườn.
- **My Journey:** streak hiện tại và streak dài nhất, tổng thời gian focus, số phiên hoàn thành, biểu đồ 7 ngày và lịch sử phiên. Từ 0.3.6 chỉ hiện **phiên thật**; phiên chạy ở Demo mode không được tính và có một dòng ghi chú số phiên bị bỏ ra. Nút chuyển **Real · Demo** bị ẩn (bật lại bằng `JOURNEY_MODE_SWITCH = true` trong `js/app.js`).
- **Demo mode (1 phút = 1 giây)**, dùng để quay video hoặc thử nhanh cả vòng lặp.
  - Header hiện chip **DEMO** cạnh logo. Các tab không bị xê dịch khi bật hoặc tắt.
  - Pill streak đổi thành "demo streak". Streak thật được giữ riêng.
- **Vườn mẫu (Sample garden), chỉ để xem (0.3.6).**
  - Bấm **See a sample garden** (dưới danh sách cây trong My Garden, hoặc trong Settings). Hiện 5 cây mẫu kèm banner tím và nút **Back to my garden**; ô focus bị ẩn.
  - Vườn mẫu được dựng trong bộ nhớ của trang, **không đọc và không ghi gì vào `localStorage`**, không trộn với dữ liệu thật. Chuyển sang tab khác cũng tự đóng vườn mẫu.
  - Key cũ `flowtab-web-sample` (do bản 0.3.5 trở về trước để lại) không còn được đọc; mỗi lần mở trang, 0.3.6 tự xoá **đúng key này** nếu còn. Dữ liệu thật `flowtab-web` và mọi key khác không bị đụng tới.
- **Accessibility:**
  - Có skip link, `:focus-visible` rõ ràng, độ tương phản AA.
  - Mọi nút và control đều có vùng bấm ≥ 44px (trừ cây trong vườn khi vườn đầy, xem phần giới hạn bên dưới). Cây trong vườn không còn là nút bấm chồng lên nhau mà là danh sách có tên, screen reader đọc được.
  - Timer dùng `role="timer"`. Mốc 2/3 được thông báo qua `role="status"`.
  - Hộp thoại dùng `<dialog>` gốc. Tôn trọng `prefers-reduced-motion`.
- **Font tự đóng gói** (giấy phép OFL, xem `fonts/OFL.txt`): Darumadrop One cho tiêu đề, Fredoka cho số, Poppins cho nội dung.

## Dữ liệu, quyền riêng tư và bảo mật

- **Chỉ là file tĩnh.** Không có backend, tài khoản, analytics hay tracking, và không có cookie.
- **Không có request mạng nào ra ngoài.** Font, ảnh và SVG đều nằm sẵn trong thư mục, không dùng CDN. Bài kiểm tra tự động đã ghi lại mọi request: mở bằng `file://` thì tất cả đều là `file:`, mở qua http thì tất cả đều cùng origin.
- **Không xin quyền trình duyệt nào.** Không dùng Notification, vị trí, camera hay clipboard, và không đọc lịch sử duyệt web.
- **Lưu bằng `localStorage`**, chỉ trong trình duyệt này, với 1 key:
  - `flowtab-web`: vườn thật và cài đặt.
  - (`flowtab-web-sample`: chỉ còn nếu bản 0.3.5 trở về trước để lại; 0.3.6 không đọc, không ghi, tự xoá key này khi mở trang.)

  App không dùng `sessionStorage`, IndexedDB hay cookie.
- **Xoá dữ liệu:**
  - **Settings → Your data → Delete all data**, rồi xác nhận "Delete everything". Cả hai key đều bị xoá và `localStorage` trở về rỗng.
  - Cũng có thể xoá dữ liệu trang trong cài đặt của trình duyệt.
- **Dữ liệu hỏng hoặc bị sửa tay.** Mọi field đều được kiểm tra lại:
  - mốc thời gian phải là ngày hợp lệ;
  - thời lượng phải là 10/20/30/60, tốc độ là 1 hoặc 60;
  - loài cây phải hợp lệ;
  - danh sách trang được chuẩn hoá.

  JSON hỏng thì app bắt đầu lại và hiện thông báo. Nếu vẫn có lỗi lúc vẽ giao diện, app hiện thông báo "dữ liệu hỏng" thay vì để trang dở dang.
- **Khi không dùng được storage** (cửa sổ ẩn danh chặn storage, cài đặt quyền riêng tư nghiêm ngặt, hoặc hết dung lượng): app chạy trong bộ nhớ và hiện thông báo vàng "Not saving…". Dữ liệu sẽ mất khi đóng hoặc reload trang.
- **Mở bằng `file://` thì không tách riêng được.** Trên Chrome, mọi file HTML mở bằng `file://` dùng chung một vùng `localStorage`, nên một file HTML khác mà bạn tải về rồi mở cũng có thể đọc, sửa hoặc xoá dữ liệu QFlou (danh sách trang và giờ focus). Dữ liệu này không nhạy cảm, nhưng nếu muốn tách biệt, hãy mở qua `http://localhost` (cách 2) thay vì bấm đúp file.
- **CSP chặt** qua thẻ `<meta http-equiv="Content-Security-Policy">` trong `index.html`:
  ```
  default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self';
  connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'
  ```
  - Trang không có script, style hay event handler inline. Style động được gán qua CSSOM (`element.style`), cách này được CSP cho phép.
  - Trang có `<meta name="referrer" content="no-referrer">`.
  - Nếu bị nhúng vào iframe, app tự ẩn toàn bộ nút và chỉ hiện thông báo. Đây là lớp phòng hờ thêm.

## Khi deploy (chưa làm): bắt buộc gửi HTTP header

- **`_headers` chỉ có tác dụng trên host đọc được file này** (Netlify, Cloudflare Pages, hoặc cấu hình nginx/Apache/Vercel tương đương). **GitHub Pages không đọc `_headers` và không cho đặt header tuỳ ý**, nên không gửi được `Content-Security-Policy` (kèm `frame-ancestors 'none'`), `X-Frame-Options`, hay HSTS do mình đặt (Pages vẫn gửi HSTS của GitHub). Thẻ `<meta http-equiv="Content-Security-Policy">` trên trang **không thể** gắn `frame-ancestors` hay `X-Frame-Options` — trình duyệt bỏ qua các chỉ thị đó khi chúng nằm trong meta. Vì vậy bản demo trên GitHub Pages **có thể bị nhúng iframe**; đây là giới hạn của host, không phải thiếu sót trong file `_headers`. Muốn chống clickjacking thật sự, hãy deploy lên host gửi được các header trong `_headers`.
- **File mẫu `_headers`** (định dạng Netlify / Cloudflare Pages) có sẵn các header sau:
  - CSP kèm `frame-ancestors 'none'`;
  - `Strict-Transport-Security`, mặc định không có `includeSubDomains`. Chỉ thêm khi mọi subdomain đều chạy HTTPS;
  - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`;
  - `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy: same-origin`, `Permissions-Policy`.
- **Với host khác** (nginx, Apache, Vercel…), hãy đặt các header tương tự trong cấu hình của host đó.
- **Chỉ upload lên thư mục public của host (kể cả GitHub Pages):** `index.html`, `css/`, `js/`, `fonts/`, `icons/`, `assets/` (2 ảnh cây trong "Garden collection") và `privacy/` (trang chính sách, file `index.html` + `privacy.css` trong thư mục đó, link "Privacy" ở cuối trang). Danh sách này cũng nằm trong `FILES-TO-PUBLISH.txt`.
- **Đừng đưa vào thư mục public:** `README.md`, `PRIVACY.md`, `CHANGELOG-VONG-2.md`, `FILES-TO-PUBLISH.txt`, `_headers` (trừ khi host đọc được file này và không phục vụ nó như file tĩnh) và `screenshots/`. Nếu upload cả thư mục, các file Markdown sẽ hiện public (đường dẫn trực tiếp trả 200). `PRIVACY.md` chỉ là bản Markdown của cùng chính sách, dành cho gói mã nguồn, không phải trang web.

## Khác với bản extension

| | Extension | Website (bản này) |
|---|---|---|
| Mở như thế nào | Thay trang New Tab của Chrome | Mở `index.html` hoặc truy cập qua server |
| Chặn trang | Thật: chuyển hướng bằng declarativeNetRequest, xin quyền riêng cho từng trang | **Mô phỏng** bằng nút "Simulate a distraction". Không chặn và không đọc trang nào |
| Quyền | storage, alarms, declarativeNetRequest, notifications, optional host permissions | Không có |
| Hẹn giờ | `chrome.alarms` chạy nền | Dựa vào thời điểm đã lưu. Phiên được kết thúc và lưu khi trang đang mở hoặc khi bạn mở lại trang |
| Thông báo khi xong | Có | Không có (để khỏi xin quyền). Kết quả hiện khi bạn quay lại trang |
| Lưu trữ | `chrome.storage.local` | `localStorage`, có chế độ chạy trong bộ nhớ khi không dùng được storage |
| Dữ liệu mẫu | Ghi đè dữ liệu hiện tại | Vườn mẫu riêng, phải xác nhận trước, không đụng dữ liệu thật |
| Xoá dữ liệu | "Reset all data", giữ lại danh sách trang và cài đặt | "Delete all data", xoá **hết** kể cả cài đặt |
| Tên đơn vị thưởng | drops | **raindrops**, theo case study |
| Phụ thuộc | — | **Không phụ thuộc extension**. Website chạy hoàn toàn độc lập |

## Cấu trúc thư mục

```
index.html         Trang duy nhất (có CSP và referrer trong meta)
css/base.css       Token màu, font, nút, switch, badge
css/app.css        Vườn, focus, journey, settings, dialog, màn tạm dừng
js/shared.js       Hằng số, hàm thuần, chuẩn hoá và kiểm tra dữ liệu
js/trees.js        Cây và đảo vẽ bằng SVG
js/engine.js       Lưu trữ (key thật, key vườn mẫu, dự phòng trong bộ nhớ) và vòng đời phiên
js/app.js          Giao diện
fonts/             Font WOFF2 và OFL.txt
icons/icon32.png   Favicon
privacy/           Chính sách quyền riêng tư của extension (index.html + privacy.css), link "Privacy" ở cuối trang
PRIVACY.md         Bản Markdown của cùng chính sách (0.3.8)
_headers           Mẫu HTTP header bảo mật khi deploy
CHANGELOG-VONG-2.md  Thay đổi vòng 2 (Continue 5 phút, Pause 5 min)
screenshots/       Ảnh chụp ở 1440 và 390px (không có trong zip)
```

## Giới hạn

- **Vùng bấm của cây khi vườn đầy (số đo thật):** từ cây thứ 13, vùng bấm của mỗi cây là một ô lưới, rộng gấp khoảng 2,5 lần chiều cao, nên chiều cao hết trước. Vùng bấm nhỏ nhất, rộng × cao tính bằng CSS px (đo trong Chromium, bản 0.3.6):
  - Màn hình rộng 390 px (điện thoại): 42,1 × 17 với 13 cây, 34,3 × 13,8 với 30 cây, 24,8 × 10 với 60, 18,6 × 7,5 với 100, 12,9 × 5,2 với 200, 4,3 × 1,7 với 2.000. Với 2.000 cây trên điện thoại, phần lớn cây không chạm trúng được nữa (chỉ 72/2.000 cây bấm trúng ở tâm vùng bấm).
  - Cửa sổ 1280 × 800: 93,6 × 37,7 với 13 cây, 76,3 × 30,8 với 30, 64,8 × 26,1 với 40, 57,3 × 23,1 với 50, 55 × 22,2 với 60, 41,4 × 16,7 với 100, 28,6 × 11,5 với 200, 9,5 × 3,8 với 2.000.
  - Như vậy vùng bấm thấp hơn 24 px từ 13 cây trên điện thoại và từ khoảng 50 cây ở 1280 × 800, rồi nhỏ dần khi vườn lớn thêm.
  - Đến 12 cây thì chính cây là vùng bấm (nhỏ nhất 40,8 × 51 px ở màn 390 px), nhưng các cây cạnh nhau chồng lên nhau, nên một phần cây phía sau có thể bị cây phía trước che.
  - Trên máy tính, mọi cây đều tới được bằng bàn phím (Tab vào vườn, rồi phím mũi tên, Home / End, Enter); vườn rất đầy thì dùng bàn phím dễ hơn.

- **Không chặn trang thật.** Một website không thể và không nên chặn trang khác, nên màn tạm dừng và "trang mở 5 phút" của Continue anyway chỉ là mô phỏng (không tải trang nào).
- **Đóng tab suốt phiên vẫn được tính Completed**, miễn là bạn quay lại sau giờ kết thúc. Lý do là web không chạy nền được, và cách này giống quy tắc của extension ("đóng trình duyệt sau giờ kết thúc vẫn tính hoàn thành").
- **Không có thông báo khi hết giờ; âm thanh là tuỳ chọn (0.3.8).** Kết quả chỉ hiện khi trang đang mở hoặc khi bạn mở lại trang. Âm giọt nước (nếu bật) chỉ phát khi trang đang mở lúc hết giờ; trình duyệt chạy chậm tab nền nên nếu hết giờ phát hiện trễ hơn 1 phút thì bỏ qua âm. Trình duyệt có thể chặn âm nếu bạn chưa bấm vào trang lần nào.
- **Hẹn giờ dựa vào đồng hồ hệ thống.** Đổi giờ máy có thể làm sai thời gian của phiên, dù app không còn hiện số âm. Lùi giờ chỉ làm phiên dài thêm, và pause bị lùi giờ thì được trả lại lượt, nên không ai được lợi từ việc đổi giờ.
- **Mỗi origin có dữ liệu riêng**, và xoá dữ liệu trình duyệt thì mất vườn. Không có backup hay đồng bộ giữa các máy.
- **Danh sách public suffix rút gọn**, ví dụ chặn `co.uk` và `com.vn` nhưng không có đủ toàn bộ PSL. Tên miền quốc tế hiển thị dạng punycode.
- **Chưa dùng Trusted Types.** Mọi `innerHTML` đều đã được escape, và CSP vẫn chặn mọi script inline.
- **Khác case study và chưa làm:** minh hoạ 3D, Town Market (mua hạt giống bằng raindrops), Tag, Music, Challenge, Onboarding, chọn giờ tự do. Giao diện vẫn bằng tiếng Anh.
