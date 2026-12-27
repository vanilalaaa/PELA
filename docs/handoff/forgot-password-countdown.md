# Bàn giao: đếm ngược "Gửi lại mã" ở Quên mật khẩu (mobile)

Nhánh `feature/uyen-mobile-forgot-password-countdown`, tách từ `develop` ở `a3abc83`. Đã push, PR #62 vào `develop` (mở ngày 25/12/2026). Ngày 26/12/2026 sửa theo review của Văn: màn nhập mã của "Quên mật khẩu hiện tại?" ở Cài đặt dùng chung link "Gửi lại mã" với 44c (trước đó sau 429 link vẫn sáng mà bấm không phản hồi), và "Quên mật khẩu hiện tại?" gặp 429 thì mở màn nhập mã kèm câu báo như 44b (GAP-139).

## Đã làm

| Commit | Nội dung |
|---|---|
| `f33da7a` refactor(mobile) | Chuyển `secondsUntil`, `countdownSeconds`, `formatMinSec` (m:ss) và hook `useSecondsLeft` từ profile sang `core`. |
| `d91929a` test(mobile) | Server giả chặn gửi lại giống backend: cách nhau 60 giây, tối đa 5 lần mỗi giờ, 429 `OTP_RESEND_TOO_SOON` kèm `details.retryAfterSeconds` và header `Retry-After`; áp cả cho email không có tài khoản; 503 không tốn lượt. `busy@example.com` trả 503 `AUTH_PROVIDER_UNAVAILABLE`. |
| `71ffea7` feat(mobile) | `createPasswordResetCodes` (application) lưu **thời điểm hết chờ** theo từng email (bỏ hoa thường, lưu trong bộ nhớ), không trừ từng giây. Nút "Gửi lại mã sau 0:45" khóa tới khi hết giờ. Câu riêng cho `OTP_RESEND_TOO_SOON` và cho 503. |
| `bd3da61` docs(docs) | API-89 trong `docs/api-requests.md`; GAP-35 (bảng mã lỗi → câu hiển thị ở 44b/44c), GAP-139 (44b gặp 429 thì sang 44c); `ui/todo.md`, `ui/flow-review.md`. |
| `ed6f307`, `8e4cdcf` fix(mobile) | Câu "Mã mới đã được gửi. Vui lòng kiểm tra email." (vi, en). |
| Sửa theo review PR #62 | `ResendCodeLink` dùng chung cho 44c và màn nhập mã ở Cài đặt; `nextAfterResetRequest` dùng chung cho 44b và "Quên mật khẩu hiện tại?"; GAP-139 thêm luồng Cài đặt. |

## Quyết định đã chốt

- **1(c):** gửi thành công (202) thì không khóa nút và không đặt sẵn số giây. Đếm ngược chỉ khi backend trả 429. Đã ghi **API-89**: đề nghị backend trả `retryAfterSeconds` trong 202 và `details.reason` trong 429.
- **Fallback:** thiếu `details.retryAfterSeconds` thì dùng header `Retry-After`. Thiếu cả hai thì chỉ hiện câu báo, không đếm, không khóa.
- **44b gặp 429:** chuyển sang 44c, kèm câu trung tính "Bạn vừa yêu cầu mã xác thực. Nếu mã đã nhận vẫn còn hạn, vui lòng nhập mã đó." và đếm ngược.
- 503 hiện "Hệ thống đang bận. Vui lòng thử lại sau ít phút." và không khóa. 202 luôn hiện cùng một câu.
- Hiển thị m:ss, tối đa khoảng 1 giờ (giới hạn 5 lần mỗi giờ).

## Kiểm tra gần nhất

`pnpm typecheck && pnpm lint && pnpm test && pnpm depcruise && echo ALL_GREEN` trong `frontend/`: in ALL_GREEN. mobile 149 tệp / 1133 test, admin-web 997, domain 169, api-contract 26; depcruise không vi phạm.

## Thử trên máy (Huawei NLA-LX1, backend `a3abc83`)

Đã thử và đạt:

- **429:** gửi lại quá sớm thì nhãn "Gửi lại mã sau 0:xx" xuất hiện và bấm không có tác dụng.
- **Vào nền:** vào nền khoảng 20 giây rồi quay lại, số giây giảm đúng thời gian đã trôi.
- **Hết giờ:** nút mở lại khi hết giờ, gửi lại được.
- **44c nhập đúng mã → 44d (thử lại ngày 25/12/2026):** thư mã tới hộp thư thật, nhập mã thì sang "Đặt mật khẩu mới" kèm "Đã xác thực …", đặt mật khẩu mới và đăng nhập lại được.

Đã thử với hai email giả và email thật của người thử.

Thư mã không tới ở lần thử đầu (backend ghi `Recovery code email failed`) là do `MAIL_FROM` trong tệp env cục bộ của backend đặt sai. Sửa giá trị và chạy lại backend thì thư tới, không cần yêu cầu backend mới (không ghi API-90). Backend chỉ đọc tệp env lúc khởi động.

Còn thiếu:

- **Nhập mã cũ sau khi đã gửi lại:** chưa thử trên máy vì thư của lần gửi đầu đi bằng cấu hình cũ nên không tới; mã đã nhập là mã của lần gửi lại.
- **503:** chỉ thử được ở mock mode với `busy@example.com`; mới có unit test.
- **Thiếu cả hai nguồn số giây, giới hạn 5 lần mỗi giờ:** mới có unit test.
- Ghi chú hành vi: câu đỏ của 429 vẫn hiện sau khi nút mở lại, tới lần gửi tiếp theo.
- Liên kết xác minh email mở ra trang không truy cập được: do Site URL / Redirect URL trong dashboard Supabase, ngoài phạm vi nhánh này.
