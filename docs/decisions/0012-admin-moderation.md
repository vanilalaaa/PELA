# 0012 — Khoá tài khoản khi đã bị khoá, ban từ báo cáo, tạo đề Writing thủ công

- Trạng thái: Đã chấp nhận (07/12/2026)
- Liên quan: UC-16, UC-19 E2, UC-29 POST-2, BR-14, BR-33, BR-35

## Quyết định

1. **Khoá đơn lẻ người đang bị khoá** → 409 `ACCOUNT_ALREADY_SUSPENDED`, `details { suspendedUntil }`. Muốn đổi thời
   hạn thì mở khoá rồi khoá lại, để nhật ký rõ ràng. Khoá hàng loạt không lỗi: đưa vào `skipped` với `already_suspended`.
2. **Ban từ báo cáo khi người đó đang bị khoá**: không trả 409. Giữ thời hạn dài hơn (vĩnh viễn thắng), đóng báo cáo và
   mọi báo cáo open khác về người đó (UC-29 POST-2), trả 200. Lý do: nếu không, Admin không xử lý được báo cáo.
3. **Ban/unban phía Supabase lỗi**: không làm hỏng thao tác chính (bộ lọc trạng thái của backend đã chặn mọi request
   `/v1`); ghi tác vụ chờ đồng bộ, job thử lại có backoff, phản hồi trả `authSync = pending`.
4. **Xoá tài khoản đang chờ xoá** → 409 `ACCOUNT_PENDING_DELETION`, `details { deletionScheduledAt }`.
5. **Tạo đề Writing thủ công** (UC-19 E2 "enter the content manually"): `POST /admin/question-bank`, dùng chung bộ
   kiểm tra với bản xem trước import; embedding trong cùng transaction (BR-14), lỗi → 503, không lưu gì; cảnh báo đề
   trùng như import; ghi nhật ký (BR-35).
