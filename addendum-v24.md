# Tax v24

## Cần làm (theo thứ tự)
1. Supabase > SQL Editor: chạy `sql/16-v24.sql` (chạy nhiều lần không sao).
2. Upload zip lên GitHub, chờ Netlify deploy xong.
3. **Ngay sau đó, Daniel và Hailey đăng nhập tax.fsma.team** để tạo passkey. Admin nào chưa tạo thì ai biết mật khẩu của người đó có thể tạo passkey trước.
4. Mỗi người bấm Print để cất 8 mã dự phòng.
5. Settings > Customer messages: bấm ↺ Reset ở "Booking created" (để có câu Reply STOP), chỉnh mùa 01/15 – 04/15, bấm Lưu.

KHÔNG chạy `sql/17-reset-passkey.sql`. File đó chỉ dùng khi mất hết passkey và mã dự phòng.

## Có gì mới
- Trang khách mới (tax.fsma.team/b/...): Edit details (tên, phone, email), Add to calendar, Get directions, Reschedule (gọi office), Cancel booking (online tới hết ngày hôm trước), What to bring, Free 30-minute consultation (Call me / Undo), nút website, Google review sau buổi hẹn.
- Khách hủy: hẹn tự biến mất khỏi lịch. Nếu đang bật gửi text thì khách nhận tin "cancelled".
- Appointment > tab **Appointment changes**: Time, Client, Actions, Before, After. Số đỏ = chưa Seen. Ô hẹn có thay đổi được viền cam. Preparer cũng thấy.
- Tin nhắc hẹn: gửi **hôm trước** ngày hẹn lúc 10:00 AM (chỉnh được). Hẹn đặt sau giờ đó thì không nhắc nữa.
- Trang đăng nhập mới.
- Admin đăng nhập 2 bước bằng **Passkey** (Face ID / vân tay / Windows PIN), 8 mã dự phòng, "Trust this computer for 30 days".
- Settings > Users & quyền > 2-step sign-in (cuối trang): thêm thiết bị, tạo mã mới, Reset passkey cho admin kia.
- Bỏ chữ hướng dẫn trong các tab.

## Lưu ý Passkey
- Passkey chỉ dùng được ở đúng địa chỉ đã tạo: luôn vào bằng tax.fsma.team.
- Mất máy: admin kia bấm Reset passkey. Cả hai cùng không vào được: chạy `sql/17-reset-passkey.sql` (đổi TEN_DANG_NHAP).

## Đã test (máy local, database và trình duyệt giả lập)
- Khách sửa thông tin, hủy, hủy trong ngày hẹn (bị chặn), Call me / Undo, nhập sai phone/email, bấm quá nhiều lần.
- Tạo passkey (thiết bị giả lập), đăng nhập lại, Trust 30 ngày, mã dự phòng (mỗi mã 1 lần), Reset passkey, SQL reset.
- Tin nhắc đúng 1 lần vào hôm trước (giờ giả lập).
- Mở từng tab trên máy tính không lỗi; điện thoại: đăng nhập, lịch hẹn, Changes.
- CHƯA test: Face ID / Windows Hello thật, gửi text Twilio thật.

## Ghi chú kỹ thuật
- Mới: netlify/lib/{pub,mfa,schema24}.mjs, public/js/v24.js, public/css/v24.css, fonts, 2 hình.
- Thêm thư viện @simplewebauthn/server (Netlify tự cài).
- Server cũng tự tạo bảng v24 nếu quên chạy SQL; phần tin nhắc và link review trong SQL thì vẫn nên chạy.
