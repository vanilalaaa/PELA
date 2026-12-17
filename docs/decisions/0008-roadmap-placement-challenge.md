# 0008 — Lên cấp, xếp lớp khi trượt, Weekly thiếu thẻ ôn, nộp lại phiên, dùng lại từ khi nhập lộ trình

- Trạng thái: Đã chấp nhận (07/12/2026)
- Liên quan: BR-13, BR-19, BR-30, UC-06, UC-07, UC-08 E1, UC-09, UC-18, UC-21 E1, Roadmap.Structure.Sequence, A.9

## Bối cảnh

Khi làm các lô C, D, G, SRS 4.3 chưa nói rõ các điểm dưới đây. Nhóm đã đối chiếu SRS và chốt cách hiểu.

## Quyết định

1. **Tự lên cấp** (Roadmap.Structure.Sequence, A.9): chỉ khi MỌI Topic đã publish của cấp đều `completed`, không chỉ
   Topic cuối theo thứ tự. Khi đó `level_progress` của cấp = `completed`, cấp kế = `unlocked`, cập nhật
   `users.cefr_level`, ghi thông báo `level_completed`. Hết C2 thì chỉ đánh dấu `completed`.
2. **Placement trượt** (làm rõ BR-19): chỉ đánh dấu `completed` các cấp thấp hơn `placed_level` (không phải
   `tested_level`) và không thêm từ vào kho ôn. Ví dụ: định hướng C2, xếp B1 → A1, A2 `completed`; B1 là cấp hiện tại.
3. **Weekly thiếu thẻ ôn** (UC-09, UC-21 E1): không trả lỗi. Bù bằng thẻ khác trong kho ôn, rồi từ đã học trong Lesson.
   Tổng dưới 10 từ thì Chủ Nhật đó phát Daily (`type = daily`, bù từ mới như UC-21 E1) và `GET /challenge/daily` hôm
   đó không trả `WEEKLY_TODAY`. `/practice/hub` trả loại thử thách hôm nay để app không phải đoán.
   Lý do: learner mới không thể mất thử thách cả ngày Chủ Nhật.
4. **Nộp lại phiên đã hoàn thành** (UC-08 E1, BR-13): trả 200 với kết quả đã lưu và `alreadyCompleted = true`, không
   tính lại. 409 chỉ khi cùng ngày có một phiên khác đã hoàn thành. Lý do: app gửi lại sau timeout hoặc khi đồng bộ
   offline phải nhận thành công.
5. **Từ trùng khi nhập lộ trình** (UC-18, BR-30): không tạo bản ghi `vocabulary` mới. Khoá so khớp
   `(lower(word), part_of_speech, cefr_level)`; đã có thì dùng lại `vocab_id` và liên kết qua `lesson_vocab`. Bản xem
   trước ghi "dùng lại từ có sẵn", nghĩa trong file khác nghĩa đang lưu thì cảnh báo; trùng trong cùng một Topic là lỗi
   theo dòng. Lý do: tránh hai thẻ ôn cho cùng một từ (`review_card` unique theo user + vocab) và lệch kiểm tra BR-30.
   Vì vậy Topic đã publish không cho sửa `part_of_speech` (Admin.Roadmap.Edit chỉ cho meaning, example, IPA, image,
   audio).

## Hệ quả

- Lô C, D, G phải sửa code theo các điểm trên (xem `docs/api-requests.md`, K6, K7, K9, K10, K23, K24).
- Tên Lesson là i18n phía app ("Bài {n}"); server không trả chuỗi hiển thị.
