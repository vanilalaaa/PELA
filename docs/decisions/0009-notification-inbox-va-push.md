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

## Bổ sung 22/12/2026

7. Adapter FCM HTTP v1 bật khi có `FCM_SERVICE_ACCOUNT_PATH`; không có, hoặc tệp đọc không được, thì ghi log. Gửi trên luồng
   nền, không gửi lại khi lỗi. FCM trả `UNREGISTERED` hoặc báo token sai dạng thì xoá token; `SENDER_ID_MISMATCH` thì giữ, vì đặt nhầm service account cũng ra lỗi này với mọi token. Tin chỉ có `data` nên app phải tự hiện thông báo, kể
   cả khi đang chạy nền.
8. `friend_accepted`: báo người gửi lời mời khi bên kia chấp nhận (kể cả chấp nhận bằng cách mời lại). Không có công tắc
   riêng nên push theo công tắc "lời mời kết bạn".
9. `friend_overtake`: so bảng Bạn bè tuần này giữa hai lần tính lại. Mỗi người tối đa một thông báo mỗi ngày (theo
   `leaderboard.timezone`); nhiều người vượt cùng lúc thì báo người nhiều sao nhất. Người chưa có sao trong tuần không được
   tính là bị vượt.
10. Realtime của bảng xếp hạng chỉ báo mốc tính lại (`leaderboard_refresh`, V34), không mang dữ liệu xếp hạng.
