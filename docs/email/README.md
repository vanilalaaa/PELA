# Email của PELA

| Email | Ai gửi | Mẫu |
|---|---|---|
| Xác minh đăng ký, đổi email | Supabase Auth | `supabase/01`, `supabase/02` |
| Báo mật khẩu / email / cách đăng nhập vừa đổi | Supabase Auth | `supabase/03`, `04`, `05` |
| Mã khôi phục mật khẩu | Backend | `password-reset-otp` |
| Mã xác nhận thao tác tài khoản | Backend | `reauth-otp` |
| Khoá tài khoản tạm thời / vĩnh viễn | Backend | `account-suspended-temporary`, `account-suspended-permanent` |

Lý do mã khôi phục do backend gửi: [ADR 0016](../decisions/0016-email-do-backend-gui.md).

## Mẫu của backend

Nằm ở `backend/src/main/resources/templates/email/`, mỗi mẫu gồm `.txt` (dòng đầu là tiêu đề thư) và `.html`, gửi chung một thư
`multipart/alternative`. Biến viết `{{ten_bien}}`: bản HTML được escape, thiếu biến thì báo lỗi chứ không gửi thư còn chỗ trống.
`{{action_label}}` lấy chữ ở `labels.properties` theo giá trị của biến `action`.
`{{ASSET_URL}}`, `{{LOGO_URL}}` đọc từ `MAIL_ASSET_URL`, `MAIL_LOGO_URL` (mặc định suy từ `SUPABASE_URL`); `{{SUPPORT_EMAIL}}` đọc
từ `system_setting` `settings.about`, chưa đặt thì dùng địa chỉ trong `MAIL_FROM`.

## Ảnh

Tải các tệp `.png` trong `assets/` lên bucket công khai `vocabulary-media`, thư mục `brand/email/`. Gmail và Outlook không hiện
SVG hay ảnh base64 nên thư chỉ dùng PNG; `.svg` là bản gốc để sửa.

## Mẫu dán vào Supabase

Trong các tệp `supabase/*.html`, thay `{{ASSET_URL}}`, `{{LOGO_URL}}` và `{{SUPPORT_EMAIL}}` bằng giá trị thật **trước khi dán** (Supabase
không hiểu ba biến này), giữ nguyên các biến dạng `{{ .ConfirmationURL }}`. Không commit bản đã thay.

| Tệp | Vị trí trên Dashboard | Subject |
|---|---|---|
| `01-confirm-signup.html` | Authentication → Confirm sign up | Xác minh email để bắt đầu học cùng PELA |
| `02-change-email.html` | Authentication → Change email address | Xác nhận địa chỉ email mới cho tài khoản PELA |
| `03-security-password-changed.html` | Security → Password changed (bật) | Mật khẩu PELA của bạn vừa được thay đổi |
| `04-security-email-changed.html` | Security → Email address changed (bật) | Email đăng nhập PELA của bạn vừa được thay đổi |
| `05-security-identity-linked.html` | Security → Sign-in method linked (bật) | Tài khoản PELA vừa liên kết phương thức đăng nhập mới |

Trong cấu hình Email provider của Supabase đặt **Email OTP Expiration = 300 giây** và **OTP Length = 6**: mã do Supabase tạo, thư
của backend ghi hạn theo `auth.password_reset_otp_ttl_minutes` (5 phút), hai chỗ phải khớp.
