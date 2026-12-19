package com.pela.gamification.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Sự kiện ngoài phiên học làm thay đổi bộ đếm huy hiệu (UC-13): Final Test đạt, số bạn bè, số từ đã thuộc (AS-14). */
public interface RecordAchievementUseCase {

    /** Idempotent theo attemptId. @return huy hiệu mới đạt */
    List<UUID> finalTestPassed(UUID userId, UUID attemptId, Instant passedAt);

    /** Ghi giá trị tuyệt đối (gọi lại an toàn). @return huy hiệu mới đạt */
    List<UUID> friendsCountChanged(UUID userId, int friendsCount);

    /** Ghi giá trị tuyệt đối (AS-14: thẻ ở trạng thái review/mastered). @return huy hiệu mới đạt */
    List<UUID> wordsMasteredChanged(UUID userId, int wordsMastered);
}
