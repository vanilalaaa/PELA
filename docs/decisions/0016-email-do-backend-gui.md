# 0016 — Mã khôi phục mật khẩu do backend gửi

- Trạng thái: Đã chấp nhận (25/12/2026)
- Liên quan: UC-01 2.0.A2, Auth.Recover, SEC-5, ADR 0006, ADR 0013

## Bối cảnh

Trước đây backend gọi Supabase `/recover` và Supabase gửi thư. Mẫu mặc định của Supabase gửi một liên kết, trong khi app chờ mã 6
số; nội dung và giao diện thư cũng tách khỏi các thư khác của PELA. Nhóm chọn để backend gửi thư này cùng chỗ với mã xác thực lại.

## Quyết định

1. Backend gọi `POST /auth/v1/admin/generate_link` (`type: recovery`). Supabase tạo mã và trả `email_otp` mà **không** gửi thư; backend
   gửi mã bằng SMTP. Việc xác minh mã vẫn ở Supabase (`/verify`), phiên khôi phục vẫn theo ADR 0006.
2. Endpoint trả 202 **trước khi** gọi Supabase. Cả bước cấp mã lẫn gửi thư chạy ở luồng nền riêng, vì Supabase trả lời nhanh hơn với
   email không có tài khoản và chênh lệch đó đo được. Hàng đợi đầy thì trả 503, như nhau cho mọi email.
3. Admin API không có giới hạn gửi như `/recover`, nên backend tự giới hạn theo email: cách nhau
   `auth.password_reset_resend_seconds` (60) giây, tối đa `auth.password_reset_max_per_hour` (5) lần mỗi giờ. Vượt thì 429
   `OTP_RESEND_TOO_SOON`, áp dụng như nhau cho email có và không có tài khoản.
   Supabase lỗi hoặc quá tần suất thì trả lại lượt để bấm gửi lại được ngay; gửi thư lỗi thì không, vì chỉ email có tài khoản mới
   tới bước đó.
4. Không log mã, email hay nội dung thư.

## Hệ quả

- Khôi phục mật khẩu cần đủ SMTP và service role key. Thiếu `SMTP_HOST` thì không ai nhận được mã, log khởi động ghi
  `EmailPort=LOG`.
- Chạy nền nên client vẫn nhận 202 khi Supabase hay SMTP lỗi; lỗi chỉ thấy ở log và (với SMTP) ở mục `mail` của `/actuator/health`; learner bấm gửi lại sau 60 giây.
- Bộ đếm nằm trong bộ nhớ: đúng khi chạy một instance và về 0 khi khởi động lại, cùng giới hạn với ADR 0006.
- "Email OTP Expiration" của Supabase phải khớp `auth.password_reset_otp_ttl_minutes`.
