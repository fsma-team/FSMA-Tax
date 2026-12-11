# Tax v24.1

## SQL
Không có SQL mới.

## Cách deploy
1. Giải nén FSMA-Tax-v24.1-full.zip
2. Upload đè lên GitHub như mọi lần
3. Chờ Netlify chạy xong, mở web Tax bấm Ctrl + F5

## Thay đổi
**Trang khách**
- "Call me" đổi thành nút "Request a callback". Bấm xong hiện "Request sent · Undo".
- Phần website đổi sang thẻ trắng, nhẹ hơn.

**Web Tax**
- Chấm vàng = khách xin gọi lại (menu Appointment, tab Office, ô hẹn). Chấm vàng thay cho số đỏ cũ.
- Khung cam = khách đổi thông tin (như cũ).
- Dưới lịch Office: "Requested call back", hiện tất cả yêu cầu, bấm Called khi đã gọi.
- Tab mới "Called back": ai gọi, lúc nào, có nút UNDO.
- Dưới lịch Office / Daniel / Peter: thay đổi của hẹn hôm nay và ngày mai.
- "Appointment changes" chỉ còn đổi thông tin và hủy hẹn.
- Số điện thoại trên lịch hiện dạng (xxx) xxx-xxxx.

## Đã test (máy thử, chưa test trên web thật)
Gửi yêu cầu gọi lại, Called, UNDO, đổi tên, đổi email, hủy hẹn; màn hình máy tính và điện thoại.

## Ghi chú kỹ thuật
netlify/lib/pub.mjs, netlify/functions/api.mjs (POST /changes/:id/unseen), public/js/v24.js, v23.js, book.js, public/css/v24.css, book.css, ?v=241.
