# 0009 — Hộp thư thông báo và push

- Trạng thái: Đã chấp nhận (07/12/2026)
- Liên quan: UC-27 A1, CI-2, SAF-2

## Bối cảnh

Lô F đã cho công tắc tắt cả thông báo trong app lẫn push. UC-27 A1 chỉ cho learner tắt push.

## Quyết định

1. Công tắc tổng và công tắc từng loại chỉ quyết định **push**.
2. Thông báo sự kiện (huy hiệu, lời mời kết bạn, chấm Writing xong, nội dung mới, bị bạn vượt) **luôn** ghi vào hộp thư.
3. Nhắc học và "sắp mất streak" là loại chỉ có push: tắt thì không gửi gì và không ghi vào hộp thư. Chỉ gửi "sắp mất
   streak" khi streak > 0 và hôm nay chưa học; không nhắc học nếu hôm nay đã học. Giờ gửi đọc từ `system_setting`.
4. Huy hiệu: push theo công tắc tổng.
5. Thông báo chỉ lưu id. `GET /notifications` lấy tên và avatar hiện tại của người liên quan và ẩn thông báo đến từ
   người bị chặn, bị khoá hoặc đã xoá. Nội dung push ghi tên tại lúc gửi.
6. Push thật: chỉ FCM Android, sau khi xong các API chính; APNs ngoài phạm vi. Trước đó giữ adapter ghi log.
