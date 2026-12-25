# Tax v25 – Khách gửi giấy tờ qua Dropbox

## BƯỚC 1 – Chạy SQL (TRƯỚC khi deploy)
Supabase → SQL Editor → dán nội dung `sql/19-v25.sql` → Run. Thấy `v25 update done` là xong. (Chạy lại nhiều lần cũng không sao.)

## BƯỚC 2 – Nối Dropbox (làm 1 lần)
1. Vào https://www.dropbox.com/developers/apps → Create app → Scoped access → **App folder** → đặt tên (vd `FSMA Tax Uploads`).
2. Tab Permissions: tick `files.content.write`, `files.content.read` → Submit.
3. Tab Settings: copy **App key** và **App secret**.
4. Lấy Refresh token (offline): mở link (thay APP_KEY):
   `https://www.dropbox.com/oauth2/authorize?client_id=APP_KEY&response_type=code&token_access_type=offline`
   → Allow → copy code → gửi cho Claude (hoặc chạy curl) để đổi ra **refresh token**.
5. Netlify → Site settings → Environment variables, thêm:
   `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, `DROPBOX_REFRESH_TOKEN` (tuỳ chọn `DROPBOX_ROOT`, mặc định gốc App folder).
6. Deploy lại. Trên mỗi máy nhân viên cài Dropbox desktop để thấy thư mục.
Chưa nối Dropbox thì trang khách chạy thử (file không lưu đâu cả) và tab Document Uploads hiện dòng vàng cảnh báo.

## Có gì mới
- Khách vào `/u/<mã>` (không đăng nhập): chọn file, gửi lên Dropbox thẳng từ điện thoại; sau đó có ô "Anything you want our office to know?" → lưu thành file .txt trong thư mục khách.
- Link sống 30 ngày (có hẹn: giờ hẹn + 30 ngày; online: ngày tạo + 30 ngày). Mỗi file tối đa 100 MB; loại file: pdf, ảnh, Word, Excel, csv, txt, zip.
- Tên thư mục: `mm-dd - Tên - 4 số cuối` (có hẹn) / `mm-dd(ngày upload đầu) - Onl - [mm-dd ngày xin, bỏ nếu cùng ngày] - Tên - số đầy đủ` (online). Đổi tên/ngày hẹn thì thư mục tự đổi tên (cố gắng, nếu Dropbox từ chối thì giữ tên cũ).
- Popup hẹn gọn: Documents (số file, ghi chú, tên thư mục xanh, ô email + "Email upload link"), Texts là lịch sử 2 mục/hàng, nút **Resend text**, thanh "Phone changed…".
- Tab **Document Uploads** (nhóm khác với Office/Daniel/Peter): lịch sử 15 ngày, 10 dòng/trang, chữ NEW 2 ngày; **Waiting for files** (10 mới nhất) có Resend link / Copy link; nút **+ Send upload link** (Text hoặc Email, ô đồng ý nhận tin ✓ sẵn).
- Trang đặt hẹn của khách có thêm dòng "Upload documents". Tin nhắc hẹn KHÔNG đổi. Icon kẹp giấy trên ô lịch ở lại khi đã từng có upload.
- Payroll: bank tách 2 chip copy `routing / account`. **Bỏ ẩn** theo ý anh: SSN/PIN/password/bank luôn hiện (chỉ admin thấy; vẫn mã hóa trong database; download data vẫn cần pass). Không còn nút Show/Hide.

## Đã test
SQL 01→19 chạy sạch, 19 chạy 2 lần; Payroll bỏ ẩn: chỉ kiểm tra cú pháp, chưa chạy được vì máy test không có dữ liệu payroll và admin cần MFA, nên sau deploy hãy mở 1 business xem SSN/bank đã hiện chưa. API: tạo/gửi link, start/done/note, đuôi file sai, SĐT sai, link hết hạn, resend text, đổi tên→đổi thư mục; trang khách iPhone; popup + tab Uploads + dialog Send ở 1366px và điện thoại; không có lỗi JS.
**Chưa test được ở đây:** Dropbox thật. Sau deploy hãy upload thử 1 file từ điện thoại (CORS của link tạm Dropbox) và kiểm tra thư mục xuất hiện trong Dropbox.

## Đã chốt
- Payroll bỏ ẩn. Chữ ký email nằm ngoài v25 (bỏ qua).

## Kỹ thuật
Tin SMS upload là hằng số trong `netlify/lib/uploads.mjs` (`UPLOAD_SMS`). Resend text bỏ qua công tắc SMS/mùa nhưng vẫn theo giờ yên lặng 8:00–21:00. Bảng mới: upload_links, upload_files, upload_notes.

## v25.1 (sửa sau khi deploy v25)
- Dấu kẹp giấy trên ô lịch: nhỏ lại, nằm góc phải dưới, nổi lên trên (trước đó CSS cũ của v21 đẩy nó xuống dưới hàng kế).
- Font chữ viết tay của "Welcome back" (Gloria Hallelujah) áp dụng thêm cho các tiêu đề h2/h3, tiêu đề popup và tiêu đề mục trong theme Math.
- Chữ giải thích: "NEW = the last 2 days" và "link sent with nothing uploaded the past 15 days".
- Lỗi "Dropbox is not available": token Dropbox thiếu quyền `files.metadata.write` nên bước tạo thư mục bị từ chối. Từ giờ bước đó chỉ là "cố gắng": Dropbox tự tạo thư mục khi file đầu tiên tới. Đổi tên thư mục khi sửa hẹn vẫn cần quyền `files.metadata.write` (tick trong tab Permissions, Submit, rồi lấy refresh token mới).
- Nút **Test Dropbox** (tab Document Uploads, chỉ admin): chạy từng bước (token, link upload, tạo thư mục) và hiện đúng lỗi của Dropbox.
- Popup hẹn: ô Email + nút "Email upload link" tách khỏi khung Documents, nằm bên trái, bên phải để trống. Hiện ngay khi mở popup. Khung Documents hiện ngay với số file lấy từ lịch, chi tiết điền vào sau; server gộp các truy vấn song song nên nhanh hơn (trước đó ~7 lượt hỏi database nối đuôi nhau nên mất ~3 giây).

## v25.2
- Popup hẹn: dòng trên chỉ ghi "Booked by …" (bỏ Office / ngày / giờ); Note from client không còn khung; "uploaded 12/22" chỉ có ngày, bỏ "Link active until". Bấm ra ngoài popup (vùng tối) = đóng, không lưu (cả popup hẹn và Send upload link).
- Lịch: cột hôm nay không tô màu nữa; có ngôi sao ★ và số ngày hôm nay to hơn.
- Tốc độ: (1) trang đăng nhập/tải gọi `/api/warm` để đánh thức server + kết nối database trước khi cần; (2) màn hình đầu (`/boot`) chạy các truy vấn song song thay vì nối đuôi nhau; (3) mở Appointment không còn gọi trùng 2 tuần lân cận (5 lượt còn 3); (4) kiểm tra schema 2 truy vấn chạy song song.
- Trùng hẹn: khi lưu hẹn, server khóa theo (lịch + ngày) nên 2 người lưu cùng giờ cùng lúc thì chỉ 1 người thành công, người kia nhận "Không đủ chỗ ở khung giờ đó". Đã thử 6 lệnh cùng lúc: 1 thành công, 5 bị từ chối, trong database chỉ 1 hẹn.
- Send upload link gọn lại: 2 ô tick Text / Email (không còn bấm qua lại). Text: chỉ có tick "Client agreed…" và nút Send text, không hiện nội dung tin. Email: hiện mẫu email sửa được + Copy subject / Copy message. Không còn cao đến mức phải kéo lên xuống.
- Bỏ tab "Appointment changes". "Called back" đổi tên thành "Called Request".
- v25.2 sửa gấp: bản chạy các truy vấn song song làm site không tải được (Supabase pooler chỉ cho vài kết nối cùng lúc). Đã đưa về chạy nối đuôi như cũ. Giữ lại: /api/warm, bỏ gọi trùng 2 tuần, khóa chống trùng hẹn.

## v25.4 (Không có SQL mới)
- Đầu trang chỉ ghi **Tax season** (bỏ năm).
- Trang Appointment: bỏ chip "Text cho khách: bật" và chữ "Tuần này" (nút "Về tuần này" vẫn hiện khi đang xem tuần khác). Thay bằng 2 nút góc phải: **View Office Work Schedule** (popup chỉ đọc: kỳ hiện tại + kỳ kế tiếp; sửa lịch vẫn ở Settings → Work Schedule) và **+ Send upload link** (hiện trên mọi tab).
- Tab: **Office · Daniel · Peter** | đường kẻ | **Document Uploads · Called Request**. Kiểu chữ trơn, gạch chân tab đang chọn. Tab Work Schedule bỏ.
- Phone: hàng 1 là Office/Daniel/Peter + "+ Appt"; hàng 2 Document Uploads · Called Request; hàng 3 hai nút Work Schedule / Send upload link bằng nhau.
- **Đổi tab không nhảy lên đầu trang nữa**: mọi chỗ trong site dùng chung cách vẽ lại trang (Appointment, Fees, Reports, Settings, Accounting, Tools…) giờ giữ nguyên vị trí cuộn; Payroll & Service: bấm tab phụ ở trên cũng giữ vị trí cuộn. (Bấm menu chính vẫn về đầu trang.) Lưu ý: trang vẫn vẽ lại nhanh bên trong, nhưng vì nội dung đầu trang giống hệt nên mắt không thấy.
- Document Uploads: bỏ thanh "Send upload link"/Test Dropbox và dòng "Dropbox chưa nối". **Test Dropbox** nay nằm ở Settings → Dropbox.
- Bỏ dòng hướng dẫn: "tự lấy mỗi thứ Hai (Settings › News…)", "Bấm + New period / + Period mới".
- Khung news Payroll/Tax cao ~137px (trước 218px): tiêu đề tối đa 2 dòng, tóm tắt tối đa 3 dòng, nút Read lên góc phải.
- Bỏ hẳn cung hoàng đạo: nút "chọn cung", khung "Quick reading hôm nay", mục "Nhịp hôm nay" (kèm thẻ "Kỷ lục mới") và phần chọn cung trong hộp Theme. Theme "Zodiac" vẫn còn.
- Sửa lỗi: ở Settings → Tab nhân viên, mũi tên ↑↓ đổi thứ tự tab bị code upload bắt nhầm (gọi link upload). Đã chặn.
**Đã test:** cú pháp mọi file JS; desktop 1366 + phone 390 (tab, nút, popup Work Schedule bấm ra ngoài là đóng, giữ vị trí cuộn khi đổi tab, Settings → Dropbox, mũi tên Settings). Không có lỗi JS.

## v25.5 (không SQL)
- Lỗi giờ gửi text: ô "Không gửi từ 23:00 tới 23:05" thực chất lưu khoảng *được gửi* là 23:05 → 23:00 (qua nửa đêm). Code cũ chỉ hiểu khoảng trong cùng một ngày nên coi như không bao giờ được gửi, mọi text đều bị hoãn. Đã sửa: hiểu được khoảng qua nửa đêm. Toast không còn ghi cứng "8:00 sáng".

## v25.6 (không SQL bắt buộc)
- Thông báo sau khi lưu hẹn nay ghi rõ giờ: "text sẽ được gửi lúc 11:05 PM hôm nay (giờ LA)" hoặc "… ngày 12/25 (giờ LA)".
- Settings → Customer messages: ô **"Có giờ không gửi"**. Bỏ tick = text gửi bất cứ giờ nào (khoảng giờ bị ẩn). Mặc định (chưa bấm lưu) vẫn là có tick.
- Hẹn đã xóa mà text còn "chờ": không phải lỗi khóa ngoại. Bảng tin nhắn là nhật ký riêng, trước đây không ai hủy tin đang chờ khi xóa hẹn. Nay: (1) xóa/hủy hẹn → các tin "Hẹn mới / Đổi hẹn / Nhắc hẹn / Cảm ơn" đang chờ của hẹn đó chuyển thành "bỏ qua (Hẹn đã xóa trước khi gửi)"; (2) nếu khách chưa hề nhận text nào về hẹn đó thì KHÔNG gửi text "Hủy hẹn" nữa; (3) khi dời/đổi hẹn mà tin cũ còn chờ → tin cũ bị bỏ, chỉ gửi tin mới; (4) lúc gửi, nếu hẹn không còn thì bỏ qua.
- Dọn các tin chờ cũ (chạy 1 lần trong Supabase SQL Editor, TRƯỚC khi chạy bất cứ lệnh "gửi ngay" nào):
```
update sms_log set status='skipped', error='Hẹn đã xóa' where status='queued' and kind in ('created','updated','reminder','thanks') and token is not null and not exists (select 1 from bookings b where b.token = sms_log.token);
update sms_log set status='skipped', error='Khách chưa nhận tin nào trước đó' where status='queued' and kind='cancelled' and not exists (select 1 from sms_log l where l.token = sms_log.token and l.kind in ('created','updated','reminder') and l.status in ('sent','demo'));
```

- Tên loại tin trong Settings → Customer messages (bảng "Tin đã gửi" và các tiêu đề): đổi sang tiếng Anh: Booking created · Reminder · Updated booking · Thank you · Cancel booking (+ Upload link, Test).
