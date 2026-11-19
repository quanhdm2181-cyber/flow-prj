# Flow Tab web: thay đổi vòng 2

> Ghi chú 19/11/2026: app đã đổi tên thành **QFlou**. Nhật ký vòng 2 dưới đây giữ nguyên như lúc viết nên vẫn ghi "Flow Tab".

Ngày 13/11/2026. Phạm vi: **chỉ website tĩnh** (thư mục website; trong repo GitHub là `web/`). Website chạy hoàn toàn độc lập, không phụ thuộc extension. Chưa deploy.

## Các mục P0

| Mục | Trạng thái trên web |
|---|---|
| P0-1 Nhớ thời lượng đã chọn | Đã có từ vòng trước. Lưu ngay khi bấm, giữ sau reload, đồng bộ giữa các tab. Đã kiểm tra lại (kể cả P0-1b: bấm chọn thời lượng ngay sau khi đóng hộp thoại, 3 tab cùng mở). |
| P0-2 Pill "demo streak" | Đã có. Demo mode hiện "N demo streak" kèm tooltip (hover và focus bằng bàn phím). My Journey mặc định xem Demo, tab Real không lẫn dữ liệu demo. |
| P0-3 Header không xê dịch | Đã có. Các tab giữ nguyên vị trí khi bật/tắt demo ở 1440, 720 và 390px. Chip DEMO cạnh logo. |
| P0-4 Giải thích trước khi xin quyền | **Bỏ qua trên web**: website không xin quyền nào. |
| P0-5 Sửa README | README web cập nhật luật Continue anyway và Pause 5 min. |
| Vườn demo riêng | **Không làm** (chưa được duyệt). Vườn mẫu riêng của vòng trước giữ nguyên. |

## Continue anyway = mở 5 phút, trừ cố định 1 raindrop

- Bấm "Continue anyway" thì **chỉ trang đó** được mở trong 5 phút (demo: 5 giây). Web mô phỏng bằng khung "trang giả" có thanh địa chỉ và đồng hồ đếm ngược. Không có trang nào được tải.
- Hết 5 phút, trang bị tạm dừng lại. Nếu bạn đang ở "trang" đó thì màn "Your garden is waiting." hiện lại, kèm dòng "Your 5 minutes on X are up.". Nếu không thì có toast và thông báo cho screen reader.
- **Mỗi lần bấm trừ cố định 1 raindrop**, không tăng dần. Phiên hoàn thành vẫn nhận **ít nhất 1**. Phiên Partial vẫn có thể về 0 như cũ.
- Bấm lại khi trang còn đang mở thì không bị trừ. Thẻ focus liệt kê các trang đang mở, thời gian còn lại và nút **Visit**.
- Cửa sổ 5 phút không vượt quá giờ kết thúc của phiên. Nút "Simulate a distraction" bỏ qua các trang đang mở.

## Pause 5 min: các quyết định thiết kế

1. **Mỗi phiên pause 1 lần**, tối đa 5 phút (demo: 5 giây). Hết giờ thì phiên tự chạy tiếp. Nút sau đó đổi thành "Pause used".
2. **Thời gian pause không tính.** Đồng hồ đứng yên, giờ kết thúc lùi đúng bằng thời gian pause. **Resume now** trả lại phần pause chưa dùng.
3. **Luật 2/3 chỉ tính thời gian focus thật.** Hộp "Wanna quit?" ghi "(your pause doesn’t count)". Bấm Quit khi đang pause thì tính theo thời gian focus trước lúc pause.
4. **Trong lúc pause các trang vẫn bị tạm dừng**, để pause không thành lối thoát miễn phí. Continue anyway vẫn dùng được và vẫn trừ 1.
5. **Cửa sổ Continue chạy theo giờ thật**, không đứng yên khi pause.
6. **Reload khi đang pause** thì vẫn đang pause, đồng hồ giữ nguyên. **Đóng trang** rồi quay lại sau giờ kết thúc mới thì phiên được tính hoàn thành. Cách này giữ đúng quyết định đóng trang vẫn tính hoàn thành đã chốt ở vòng trước (FTW-013).
7. Lịch sử ghi thêm "· 1 pause".
8. Dữ liệu bị sửa tay đều được chặn lại: thời gian pause tối đa 5 phút, chỉ 1 lần; giờ của cửa sổ Continue không vượt quá giờ kết thúc phiên.

## Bảo mật (không đổi)

Không backend, không có request ra ngoài, CSP chặt (`script-src 'self'`, `connect-src 'none'`, không có code inline), chỉ dùng `localStorage`, dữ liệu mẫu nằm ở key riêng `flowtab-web-sample`. Giao diện vẫn bằng tiếng Anh.

## File thay đổi

- `js/shared.js`: hằng số và hàm cho pause/continue, kiểm tra dữ liệu phiên.
- `js/engine.js`: `distraction` (cửa sổ 5 phút, −1 cố định), `pause`, `resume`, cách tính kết quả theo thời gian focus.
- `js/app.js`: giao diện pause, danh sách trang đang mở, trang mô phỏng, đếm ngược, màn tạm dừng hiện lại.
- `index.html`, `css/app.css`: nút Pause/Resume, chip Paused, hộp thoại trang mô phỏng, nội dung luật mới.
- `README.md`, `CHANGELOG-VONG-2.md` (mới).

## QA

`qa.py` (Playwright Chromium + axe): **259/259 PASS** (file 127, http 128, nostorage 4). Có 24 kiểm tra mới cho vòng 2 trong mỗi chế độ file và http. Không có lỗi CSP, mọi request đều nằm trong cùng origin, axe không báo vi phạm (kể cả ở các màn mới).

Ảnh chụp mới trong `screenshots/`:

- `15-pause-session-1440.png`
- `16-continue-countdown-1440.png`
- `17-site-open-1440.png`
- `18-paused-again-1440.png`
- `19-demo-streak-pill-1440.png`

Ảnh 01 đến 14 đã chụp lại.

## Vá sau QC vòng 2 (13/11/2026)

Sửa FTW2-001 đến FTW2-006 và phần còn lại của FTW-004. Chi tiết và cách kiểm tra nằm trong ghi chú sửa lỗi vòng 2 (để cùng báo cáo QA, không có trong gói này).

- Focus bàn phím không còn rơi về đầu trang sau Resume now hoặc khi pause tự hết. "Pause used" dùng `aria-disabled`.
- My Journey ở 320px không còn tràn ngang. Toast có tên miền dài thì xuống dòng và nằm gọn trong màn hình.
- Lùi đồng hồ máy khi đang pause: pause bị huỷ và trả lại lượt. Bấm Pause lúc đồng hồ đang lùi trước giờ bắt đầu: bị từ chối, không mất lượt. Pause không hợp lệ trong dữ liệu thì bị bỏ hẳn, không cộng thêm phút.
- Chụp lại ảnh 01, 06, 09, 10–15. Mọi ảnh mobile đều là 780×1688 (390px @2x).
- 5 luật pause/continue đã thống nhất giữ nguyên.
