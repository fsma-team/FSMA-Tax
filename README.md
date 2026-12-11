# Pub Club CRM (pb.fsma.team)

CRM khách hàng mới thay lotusinsurancecenter.com. Netlify (web + server) + Supabase (database) + GitHub (code).

## Cài đặt (làm 1 lần)

**A. Supabase - tạo database**
1. Dùng project Supabase MỚI đã tạo riêng cho Pub Club (không dùng chung FSMA Appointment).
2. SQL Editor > New query > dán toàn bộ file `PubClub-Database.sql` (file gửi riêng, KHÔNG để trên GitHub) > Run. Chạy lại lần 2 cũng không sao.
3. Bấm nút **Connect** ở trên cùng > tab Connection String > mục **Transaction pooler** > copy dòng URI (có `:6543`).
   Thay `[YOUR-PASSWORD]` (bỏ luôn 2 dấu ngoặc vuông) bằng database password. Đây là giá trị `DATABASE_URL`.

**B. GitHub** - upload toàn bộ thư mục code này vào repo (Add file > Upload files > Commit).

**C. Netlify** - project nối với repo đó > Project configuration > Environment variables > Add a variable:

| Key | Value |
|---|---|
| `DATABASE_URL` | dòng URI ở bước A3 |
| `ENC_KEY` | mở `https://<tên-site>.netlify.app/keygen.html` > Copy. Lưu vào password manager, không bao giờ đổi |
| `SETUP_CODE` | tự đặt, chỉ chữ + số, ví dụ `Fsma7Kq2Xm9` |

Sau đó: Deploys > Trigger deploy > Deploy project without cache > chờ Published.

**D. Kiểm tra** - mở `https://<tên-site>.netlify.app/api/health`. Đúng khi thấy `"database":"connected"` và không có chữ `false`. (Từ v79: sau khi có admin, chi tiết chỉ hiện khi đăng nhập admin.)

**E. Tạo admin** - mở site > First time setup > nhập SETUP_CODE > tạo admin. Settings > Users: tạo tài khoản nhân viên (Trang chọn role **Back office**).

**E2. Tools & Docs** - Resources > Tools & Docs > bấm **Add the starter Tools & Docs** (thêm 10 file HTML: Tools = Tax Tools, Email Maker; còn lại vào Files). Admin có thể Upload thêm.

**E3. Trang Home** - lịch đi làm + phone nhân viên. Admin: + New period / Edit / + Add staff ngay trên Home; phone sửa ở Settings > Employee Phones.

**F. Tên miền** - Netlify > Domain management > Add a domain `pb.fsma.team`. Squarespace DNS > Custom records > CNAME, Host `pb`, Data `<tên-site>.netlify.app`.

**G. Chuyển data CRM cũ** - GoDaddy phpMyAdmin > Export > Custom > Structure and data. Pub Club > Settings > Import old CRM.

## Sửa code sau này
Upload file đã sửa lên GitHub (cùng đường dẫn sẽ ghi đè). Netlify tự deploy lại trong 1-2 phút.

## Cấu trúc
- `public/` giao diện (HTML/CSS/JS, không cần build)
- `netlify/functions/api.mjs` server API, `netlify/lib/` xử lý database, mã hóa (`pii.mjs` = Medicare # / DOB / địa chỉ mã hóa, `rules.mjs` + `public/js/rules.js` = Settings > Rules, `storage.mjs` = Supabase Storage)
- `sql/` các file tạo database (01 → 33). File gộp `PubClub-Database.sql` có thêm danh bạ Resources nên gửi riêng
- `tools/` công cụ kiểm tra file dump và chạy thử trên máy
