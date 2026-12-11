# FSMA Tax — Addendum v23

## Cách deploy
1. Upload `FSMA-Tax-v23-full.zip` lên GitHub/Netlify như mọi lần.
2. **Không có SQL mới.**
3. Ctrl+Shift+R để tải lại (bản `?v=230`).

## Có gì mới
- **Mỗi page có địa chỉ riêng.** Ví dụ: `tax.fsma.team/#/home`, `#/payroll`, `#/payroll/biz`, `#/fees`, `#/appointments`, `#/settings/sms`, `#/staff/daniel`. Bấm Back / Forward của trình duyệt đi đúng page trước / sau, F5 ở lại đúng page, gửi link cho người khác mở thẳng page đó.
- **Mỗi page có tên tab riêng:** Tax Home, Payroll, Fees, Appointments, Attention, Tools, Accounting, Records, Settings và tên từng nhân viên (Daniel, Hailey…). Trang đăng nhập là "Tax".
- **Tin cảm ơn + xin review (mới):** Settings > Customer messages có thêm ô "Thank you + review" (gửi 24 giờ sau giờ hẹn) và ô "Google review link". Chỉ gửi khi đã điền review link.
- Mùa text mặc định đổi thành 01/15 – 04/15 (với cài đặt đã lưu cũ thì phải tự đổi ô "Chỉ gửi từ").
- File `SMS-setup-guide.md`: hãng nào, giá, cài từng bước.

## Đã test
- Local Postgres 16: chạy toàn bộ sql/*.sql không lỗi.
- Playwright: bấm menu → URL và tên tab đổi đúng; Back ×3, Forward, F5 giữ đúng page; mở thẳng `#/staff/hailey`, `#/settings/sms`, `#/payroll/biz`; không có lỗi JS.
- Tin cảm ơn: hẹn ngày hôm kia thì tạo 1 tin, hẹn chưa tới không tạo, chạy lần 2 không gửi trùng.

## Kỹ thuật
- `public/js/v23.js` (mới) bọc `render()`: ghi trang hiện tại vào `location.hash`, lắng nghe `hashchange`.
- `pay20.js`: thêm `PAY20.route()` và gọi `V23.sync()` khi đổi sub-menu Payroll.
- `netlify/lib/sms.mjs`: event `thanks` + `review`; `api.mjs` và `v17.js` thêm vào Settings / Gửi thử.

## Kiểm tra sau deploy
- Mở Payroll → Businesses → bấm Back: về Payroll, không phải Homepage.
- Gửi thử cả 3 loại tin tới số của bạn sau khi nối Twilio.
