package com.pela.assessment.application.port.out;

import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.assessment.domain.PlacementAttempt;
import com.pela.shared.domain.CefrLevel;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PlacementAttemptPort {

    Optional<PlacementAttempt> findByUser(UUID userId);

    /** false nếu learner đã có lượt (UNIQUE user_id, BR-19). */
    boolean insert(PlacementAttempt attempt);

    /** Chỉ đổi lượt đang in_progress; false nếu lượt đã được chấm (gửi trùng). */
    boolean finish(UUID attemptId, AttemptStatus status, int score, boolean passed, CefrLevel placedLevel,
            Instant submittedAt);
}
