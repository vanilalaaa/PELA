package com.pela.assessment.application.port.out;

import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.assessment.domain.LevelUpAttempt;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface LevelUpAttemptPort {

    Optional<LevelUpAttempt> find(UUID userId, UUID attemptId);

    /** Lượt đang in_progress (kể cả đã quá hạn nhưng chưa đóng). */
    Optional<LevelUpAttempt> findOpen(UUID userId);

    /** Lượt trượt gần nhất (submitted hoặc expired, passed = false). */
    Optional<LevelUpAttempt> latestFailed(UUID userId);

    /** @return false nếu learner đang có lượt khác chưa đóng */
    boolean insert(LevelUpAttempt attempt);

    /** Chỉ đổi lượt đang in_progress; false nếu đã được chấm. */
    boolean finish(UUID attemptId, AttemptStatus status, int score, boolean passed, Instant submittedAt);
}
