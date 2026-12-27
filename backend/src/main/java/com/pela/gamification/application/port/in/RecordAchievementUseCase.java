package com.pela.gamification.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.IntSupplier;

/** Sự kiện ngoài phiên học làm thay đổi bộ đếm huy hiệu (UC-13): Final Test đạt, số bạn bè, số từ đã thuộc (AS-14). */
public interface RecordAchievementUseCase {

    /** Idempotent theo attemptId. @return huy hiệu mới đạt */
    List<UUID> finalTestPassed(UUID userId, UUID attemptId, Instant passedAt);

    /**
     * Ghi giá trị tuyệt đối (gọi lại an toàn). {@code friendsCount} được đọc sau khi khoá bộ đếm của learner, nên các
     * thay đổi đồng thời không ghi đè bằng số cũ.
     *
     * @return huy hiệu mới đạt
     */
    List<UUID> friendsCountChanged(UUID userId, IntSupplier friendsCount);

    /** Như {@link #friendsCountChanged}; AS-14: số thẻ ở trạng thái review/mastered. @return huy hiệu mới đạt */
    List<UUID> wordsMasteredChanged(UUID userId, IntSupplier wordsMastered);
}
