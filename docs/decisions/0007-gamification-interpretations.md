# 0007 — Cách hiểu luật Streak, bộ đếm huy hiệu và mở khoá Final Test

- Trạng thái: Đã chấp nhận (02/12/2026)
- Liên quan: BR-11, BR-20, BR-27, BR-36, AS-5, UC-07, UC-13, sơ đồ A.15

## Bối cảnh

Khi làm module gamification (P12), SRS chưa nói rõ bốn điểm dưới đây. Nhóm đã chốt cách hiểu để code và test
thống nhất; ghi lại để sau đối chiếu với SRS.

## Quyết định

1. **Ngày khôi phục chỉ nối chuỗi, không cộng ngày** (BR-27: "must still complete an activity today for the streak to
   increase"; A.15: Restored → Active khi có hoạt động hôm nay).
   - Streak 10 → lỡ Thứ Ba → Thứ Tư khôi phục rồi học → streak 11 (không phải 12). `streak_day` Thứ Ba có
     `kind = 'restored'`.
   - Khôi phục xong nhưng hôm đó không học, sang ngày sau mới học: chuỗi vẫn đứt vì lỡ thêm một ngày (streak = 1).
2. **`lessons_completed` / `listening_completed` đếm Lesson / bài nghe KHÁC NHAU** (huy hiệu First Steps, Listener;
   BR-36). Chỉ tăng ở lần hoàn thành đầu tiên của `lessonId` / `clipId` (cột `gamification_record.item_id`).
   `daily_challenges_done` đếm mỗi phiên; `writings_submitted` đếm mỗi bài đã chấm.
3. **Bộ đếm mở khoá Final Test** (BR-20, BR-36):
   - Daily, Weekly (kể cả sao thưởng), Writing đã chấm: cộng đủ số sao của phiên.
   - Listening: chỉ cộng `starsAdded` (phần tăng); bằng 0 thì không cộng.
   - Lesson: cộng ĐỦ số sao của phiên, chỉ khi Lesson thuộc chính Topic đang khoá; Lesson của Topic khác không cộng.
     `star_total` và bảng xếp hạng vẫn chỉ nhận phần tăng.
   - Cộng cho mọi Topic đang khoá của learner (BR-20 tính theo từng Topic; khoá nhiều Topic cùng lúc chỉ xảy ra khi
     lên cấp bằng Level-Up).
   - Logic nằm ở roadmap (module sở hữu `topic_progress`): gamification gọi
     `AccumulateFinalTestUnlockStarsUseCase.accumulate(userId, source, stars, lessonId)`; `lessonId` bắt buộc khi
     `source = LESSON`.
4. **Mở lại 1 lượt** (BR-20, AS-5, FinalTest.Take.Attempts):
   - `locked → in_progress`, `unlock_cycle + 1`, `stars_earned_since_lock = 0`, `unlocked_at = now`; giữ `locked_at`
     làm lịch sử, ghi lại khi khoá lần sau.
   - Sao vượt ngưỡng bị bỏ, không chuyển sang chu kỳ sau.
   - Chu kỳ 1 tối đa 3 lượt; mỗi chu kỳ sau đúng 1 lượt, `attempt_number = 1`; trượt thì quay về `locked`.
   - Chống mở trùng: `UPDATE … WHERE status = 'locked' AND stars_earned_since_lock + stars >= ngưỡng` (kèm khoá
     dòng), để hai phiên đồng thời cùng vượt ngưỡng chỉ mở 1 lượt.
   - API Topic / Final Test trả `remaining_attempts` và tiến độ x/30; client không tự suy.
5. **Sao đến muộn và bảng xếp hạng** (BR-10, BR-12, chốt 16/12/2026, K35, K36):
   - Phiên làm offline được gửi lên sau khi đã sang tuần mới: sao vẫn cộng vào `star_total` và bảng All-time, với `earned_at` là
     giờ làm bài. Bảng Weekly của tuần đã kết thúc không tính lại, để thứ hạng tuần trước giữ cố định; sao đó cũng không tính
     vào tuần mới.
   - Chỉ learner `status = 'active'` được xếp hạng, lọc lúc tính lại. `star_event` giữ nguyên nên mở khoá thì hiện lại ở lần
     tính kế tiếp với đủ sao.

## Hệ quả

- Làm lại bài không làm lên cấp huy hiệu; streak không được "tặng" ngày nhờ khôi phục.
- Phần 4 về lượt thi và API Topic / Final Test chờ module roadmap/assessment (xem `docs/backlog.md`).
