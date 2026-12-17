# ADR 0013: Xác thực lại bằng token cho thao tác nhạy cảm của tài khoản

- Trạng thái: Đã chấp nhận (10/12/2026)
- Liên quan: UC-04, BR-33, SEC-5, Account.Delete, Profile.Edit.Password, Profile.Edit.Email, API-25, ADR 0006

## Bối cảnh

Yêu cầu API-25 đề xuất `POST /me/password/verify` để app kiểm mật khẩu trước khi cho đổi mật khẩu, đổi email hoặc xoá
tài khoản. Kiểm riêng như vậy không ràng buộc với thao tác theo sau, và không dùng được cho tài khoản chỉ đăng nhập
Google (không có mật khẩu). SRS Account.Delete chưa nói cách xác nhận cho tài khoản này.

## Quyết định

1. Không làm `POST /me/password/verify`.
2. `POST /v1/me/reauth`, body `{purpose, password}` hoặc `{purpose, otp}`, `purpose` ∈ `delete_account`,
   `change_email`, `change_password`. Thành công → 200 `{reauthToken, expiresAt}`.
   - Token hiệu lực 5 phút, dùng một lần, gắn với `purpose`, lưu dạng hash (như reset token, ADR 0006).
   - Sai mật khẩu tính vào khoá 5 lần / 15 phút (SEC-5) → 422 `INVALID_CURRENT_PASSWORD`; đang khoá → 423.
3. `POST /v1/me/reauth/otp {purpose}` gửi OTP 6 số qua email, hiệu lực 5 phút; sai 5 lần thì huỷ OTP.
4. `DELETE /account`, `POST /account/change-password`, `POST /account/change-email` nhận `reauthToken` thay mật khẩu
   thô. Thiếu, hết hạn, đã dùng hoặc sai `purpose` → 401 `REAUTH_REQUIRED`.
5. Tài khoản chỉ đăng nhập Google:
   - `GET /account` thêm `hasPassword: boolean`, lấy từ identities của Supabase (có provider `email` hay không).
   - Xoá tài khoản: xác nhận bằng OTP (`/me/reauth/otp` → `/me/reauth {otp}`). Đây là phần làm rõ SRS Account.Delete.
   - Đổi email: không hỗ trợ ở R1.0 → 409 `PASSWORD_NOT_SET`.
   - Đổi hoặc đặt mật khẩu: không hỗ trợ ở R1.0 → 409 `PASSWORD_NOT_SET`.
6. Mobile đổi lời gọi sang `/me/reauth`.
7. Bỏ phương án cũ "`DELETE /account` nhận `{password}` hoặc `{otp}` + `/account/deletion-otp`".

Tên trường viết camelCase theo quy ước openapi (người dùng ghi `reauth_token`, `expires_at`, `has_password`).

## Hệ quả

- Cần bảng lưu hash reauth token và OTP (migration Flyway mới), thời hạn và số lần thử đặt ở `system_setting`.
- Cập nhật openapi, chạy `pnpm gen:api` trước khi sửa backend và mobile.
- Gửi OTP cần SMTP (đang chờ người dùng, K22/C11).

## Ghi chú triển khai (10/12/2026)

- `hasPassword` đọc `auth.identities` (provider `email`) ngay trong Postgres của Supabase, không gọi Admin API, để
  `GET /account` và các màn dùng chung không phụ thuộc mạng. Test dùng bảng giả lập trong stub `auth`.
- Đổi email, đổi mật khẩu và đăng xuất mọi thiết bị khi xoá tài khoản dùng access token của chính người gọi;
  phiên tạm khi kiểm mật khẩu ở `/me/reauth` được thu hồi ngay.
- Gửi OTP quá sớm (`reauth.otp_resend_seconds`) → 429 `OTP_RESEND_TOO_SOON`, `details {retryAfterSeconds}`;
  gửi email lỗi → 503 `EMAIL_UNAVAILABLE` và OTP không được lưu.
- Email gửi qua SMTP (`SMTP_*`, `MAIL_FROM`); nội dung ở `backend/src/main/resources/templates/email/`.
  Chưa cấu hình SMTP thì chỉ ghi log tên mẫu.
