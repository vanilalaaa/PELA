package com.pela.gamification.application.port.in;

import com.pela.gamification.domain.SessionSource;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Ghi nhận một phiên học đã hoàn thành (BR-10, BR-11, BR-20, BR-36): star_event, user_stats, streak, bộ đếm mở khoá
 * Final Test (qua roadmap) và huy hiệu trong một transaction. Idempotent theo (source, sourceId): gửi lại trả
 * {@code duplicate = true} và không cộng gì. Module khác (challenge, lesson, writing, listening) gọi port này.
 */
public interface RecordSessionCompletedUseCase {

    /**
     * @param rating     số sao của phiên (0–5, Weekly 0–6) do module nguồn tính lại từ đáp án thô (BR-23)
     * @param starsAdded Lesson/Listening: phần tăng so với kết quả tốt nhất (BR-36); nguồn khác bỏ qua, dùng rating
     * @param itemId     bắt buộc với Lesson (lessonId: Topic đang khoá BR-20, đếm Lesson khác nhau) và Listening
     *                   (clipId: đếm bài nghe khác nhau); null với nguồn khác (ADR 0007)
     * @param countStreak false = giờ làm bài offline bất thường: vẫn cộng sao nhưng không nối streak (K36)
     */
    record Command(UUID userId, SessionSource source, UUID sourceId, int rating, int starsAdded, Instant completedAt,
            UUID itemId, boolean countStreak) {

        public Command(UUID userId, SessionSource source, UUID sourceId, int rating, int starsAdded,
                Instant completedAt, UUID itemId) {
            this(userId, source, sourceId, rating, starsAdded, completedAt, itemId, true);
        }
    }

    record Result(boolean duplicate, int starsAdded, int currentStreak, List<UUID> newBadgeIds,
            List<UUID> unlockedTopicIds) {
    }

    Result record(Command command);
}
