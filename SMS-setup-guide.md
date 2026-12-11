# Hướng dẫn gửi text cho khách (Tax season 1/15 – 4/15)

Web Tax **đã có sẵn** chỗ gửi text qua Twilio (Settings > Customer messages). Chỉ cần mở tài khoản Twilio, đăng ký số, rồi dán 3 mã vào Netlify.

## 1. Các lựa chọn hãng (giá lấy từ trang giá của từng hãng, cuối 2026)

| Hãng | Giá mỗi tin (chưa tính phí nhà mạng) | Số điện thoại | Dùng với web Tax |
|---|---|---|---|
| **Twilio** (khuyên dùng) | ~$0.0083 | $1.15/tháng | Nối được ngay, không sửa code |
| Telnyx | ~$0.004 (nhận tin miễn phí) | vài $/tháng | Rẻ nhất, cần sửa code nhỏ |
| Plivo | ~$0.0077 | $0.50/tháng | Cần sửa code nhỏ |

Cả 3 hãng đều cộng thêm **phí nhà mạng** khoảng $0.003–$0.005 mỗi tin (AT&T / T-Mobile / Verizon), và đều bắt buộc đăng ký **A2P 10DLC** (luật nhà mạng Mỹ cho business text, không đăng ký thì tin bị chặn).

Phí đăng ký 10DLC (giống nhau ở các hãng, trả cho nhà mạng):
- Brand: $4.50 một lần (nếu có EIN: "Low Volume Standard"; nếu không có EIN: "Sole Proprietor")
- Campaign review: $15 một lần
- Campaign hàng tháng: $1.50 (Low-Volume Mixed) hoặc $2 (Sole Proprietor)
- Loại "Standard" đầy đủ ($46 + $10/tháng) **không cần**, vì mình dưới 2,000 tin/ngày.

## 2. Chi phí ước tính cho mùa của mình (Twilio)

Mỗi khách 3 tin: báo hẹn + nhắc 1 ngày trước + cảm ơn xin review. Mỗi tin tốn khoảng $0.012–0.013.

| Tình huống | Số hẹn | Số tin | Tiền tin |
|---|---|---|---|
| Tối đa: 40 hẹn mỗi ngày suốt 3 tháng | ~3,600 | ~10,800 | ~$130–140 |
| Thực tế hơn: trung bình 25 hẹn mỗi ngày | ~2,250 | ~6,750 | ~$80–90 |

Cộng thêm: ~$20 đăng ký một lần + ~$2.65/tháng (số $1.15 + campaign $1.50).
**Tổng cả mùa khoảng $100–$165.** Nên nạp trước $25–$50 vào Twilio, sau đó bật auto-recharge.

Nếu giữ thêm tin nhắc "1 giờ trước" thì mỗi khách thành 4 tin (tăng ~33%). Mình khuyên **bỏ tin 1 giờ**.

## 3. Cài đặt từng bước (Twilio)

### Bước 1. Mở tài khoản
1. Vào twilio.com > Sign up. Xác nhận email và số điện thoại của bạn.
2. Console > Billing > thêm thẻ, nạp $25–$50. (Tài khoản trial chỉ gửi được cho số đã verify, phải nâng lên paid.)

### Bước 2. Mua số
1. Console > Phone Numbers > Manage > **Buy a number**.
2. Country: United States, Capabilities: tick **SMS**, Area code: 714 (hoặc 657 / 949 cho gần Westminster).
3. Buy. Ghi lại số, ví dụ +17145550123.

### Bước 3. Đăng ký A2P 10DLC (bước lâu nhất, thường vài ngày đến 2 tuần)
Console > Messaging > Regulatory Compliance > **A2P 10DLC** (hoặc Trust Hub).
1. **Customer Profile:** tên công ty (đúng như trên IRS), loại hình, EIN, địa chỉ, người liên lạc (tên, email, phone).
2. **Brand:** chọn *Low Volume Standard* (có EIN). Phí $4.50.
3. **Campaign:** Use case = **Low Volume Mixed**. Điền:
   - Description: "Appointment confirmations, reminders and thank-you messages for tax preparation clients of First Source."
   - Message flow / opt-in: "Clients give their mobile number when booking an appointment with our office by phone or in person and agree to receive appointment texts."
   - Sample message 1: `Your booking at First Source is scheduled for Thu, Jan 22 at 10:00 AM. Manage it at tax.fsma.team/b/abc123`
   - Sample message 2: `Just a reminder that your First Source booking is on Thu, Jan 22 at 10:00 AM. Manage it at tax.fsma.team/b/abc123`
   - Sample message 3: `Thank you for choosing First Source, Minh T.! If we served you well, a quick review means a lot to us: g.page/r/xxxx`
   - Tick: có opt-out (STOP) và HELP. Twilio tự trả lời STOP / HELP cho khách.
4. Bấm Submit, chờ trạng thái **Approved** (có email báo).

### Bước 4. Tạo Messaging Service và gắn số
1. Messaging > Services > **Create Messaging Service**, đặt tên "First Source Tax", use case "Notify my users".
2. Sender Pool > **Add Senders** > chọn số vừa mua.
3. Integration: để mặc định. Rồi Compliance > gắn campaign đã đăng ký ở bước 3 (Twilio tự gắn nếu chọn trong Service).
4. Ghi lại **Messaging Service SID** (bắt đầu bằng `MG`).

### Bước 5. Dán 3 mã vào Netlify
Lấy ở Twilio Console trang chủ: **Account SID** (bắt đầu `AC`) và **Auth Token** (bấm Show).
Netlify > Site > Site configuration > Environment variables > Add:
- `TWILIO_SID` = Account SID
- `TWILIO_TOKEN` = Auth Token
- `TWILIO_FROM` = Messaging Service SID (`MG…`) **hoặc** số +1714…
- `SITE_URL` = `https://tax.fsma.team` (nếu chưa có)

Rồi Deploys > **Trigger deploy** để mã mới có hiệu lực.

### Bước 6. Link xin review Google
Google Business Profile của First Source > **Get more reviews** (hoặc "Ask for reviews") > Copy link (dạng `https://g.page/r/xxxx/review`).

### Bước 7. Cài trong web Tax
Settings > **Customer messages**:
1. Tick **Gửi text cho khách**.
2. Chỉ gửi từ **01/15** đến **04/15** (ô cũ đang là 02/01, phải đổi). Bấm Tab ra ngoài.
3. Ô **Google review link**: dán link ở bước 6.
4. **Booking reminder:** để lại 1 dòng "1 Day", bấm × xóa dòng "1 Hours".
5. **Thank you + review:** để "24 giờ", sửa chữ nếu muốn.
6. Bấm **Lưu cài đặt tin nhắn**.
7. Kéo xuống **Gửi thử**, nhập số của bạn, chọn từng loại (Booking created, Booking reminder, Thank you + review), bấm Gửi thử. Phải thấy "✓ Đã gửi" và điện thoại nhận được tin.

### Bước 8. Theo dõi
- Bảng "Tin đã gửi" cuối trang: trạng thái ✓ / ✗ lỗi.
- Twilio Console > Monitor > Logs > Messaging: xem lỗi chi tiết (ví dụ số sai, khách chặn).
- Tin tạo ngoài giờ 9pm–8am sẽ chờ tới 8:00 sáng mới gửi.

## 4. Luồng tin nhắn khớp yêu cầu

| Lúc nào | Tin | Cách chạy |
|---|---|---|
| Vừa lấy hẹn | Báo hẹn + link xem / đổi hẹn | Gửi ngay khi lưu hẹn |
| 1 ngày trước giờ hẹn | Nhắc hẹn | Tự động (máy chủ chạy mỗi 10 phút) |
| 24 giờ sau giờ hẹn | Cảm ơn + xin review Google | Tự động, chỉ khi đã điền review link |

Chỉ gửi cho hẹn trong mùa 1/15 – 4/15. Hẹn đổi hoặc hủy thì khách nhận thêm tin "updated" / "cancelled" (tắt được trong Settings).

## 5. Lưu ý
- Chỉ text khách đã đưa số để đặt hẹn. Khách trả lời STOP thì Twilio tự chặn, không gửi nữa.
- Tin quá 160 ký tự (hoặc có chữ có dấu tiếng Việt) bị tính thành 2 tin. Bản tiếng Anh giữ dưới 160 ký tự thì tiết kiệm nhất. Mỗi ô soạn tin có hiện số ký tự.
- Trước khi 10DLC được duyệt, tin có thể bị nhà mạng chặn hoặc tính phụ phí. Nên đăng ký sớm, **làm bước 3 ngay trong tháng 12**.
- Muốn đổi sang Telnyx hoặc Plivo cho rẻ hơn: báo mình, sửa hàm gửi tin trong `netlify/lib/sms.mjs` (nhỏ).
