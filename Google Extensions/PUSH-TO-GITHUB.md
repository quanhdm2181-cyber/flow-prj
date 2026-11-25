# Đẩy QFlou 0.3.4 lên GitHub (repo có sẵn `flow-prj`)

Tài khoản GitHub: `quanhdm2181-cyber`. Repo đích: **`quanhdm2181-cyber/flow-prj`** (repo đã có, giữ nguyên tên dù app đổi tên thành QFlou).
https://github.com/quanhdm2181-cyber/flow-prj

Không có gì được đẩy tự động. Các bước dưới đây do anh tự chạy.

## Cách 1: trên web GitHub (không cần cài gì)

1. Mở https://github.com/quanhdm2181-cyber/flow-prj.
2. Giải nén file zip của gói này (gói chứa `README.md`, `PUSH-TO-GITHUB.md`, `.gitignore` và các thư mục `extension/`, `web/`, `store/`).
3. Bấm **Add file → Upload files**, kéo **nội dung bên trong** thư mục gói vừa giải nén (các mục `extension`, `web`, `store`, `README.md`, `PUSH-TO-GITHUB.md`, `.gitignore`) vào, ghi lời commit `QFlou 0.3.4 (renamed from Flow Tab)` rồi bấm **Commit changes**. File trùng tên sẽ được ghi đè.
   - File `.gitignore` bắt đầu bằng dấu chấm nên có thể bị ẩn; bật hiện file ẩn nếu cần.
   - Upload qua web không xoá file cũ. Nếu trong repo còn file không có trong bản này, xoá tay trên web (hoặc dùng Cách 2).

## Cách 2: dùng Git trên máy

```bash
git clone https://github.com/quanhdm2181-cyber/flow-prj.git
cd flow-prj
# chép đè nội dung bên trong thư mục gói đã giải nén vào đây (kể cả .gitignore), xoá file cũ không còn dùng nếu có
git add -A
git commit -m "QFlou 0.3.4 (renamed from Flow Tab)"
git push
```

Nếu repo đang trống (chưa có commit nào):

```bash
cd <thư-mục-gói-đã-giải-nén>   # thư mục chứa README.md, extension/, web/, store/
git init -b main
git add .
git commit -m "QFlou 0.3.4 (renamed from Flow Tab)"
git remote add origin https://github.com/quanhdm2181-cyber/flow-prj.git
git push -u origin main
```

Đổi tên repo trên GitHub là việc của anh nếu muốn; hướng dẫn này giữ `flow-prj`.
