package com.pela.assessment.domain;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.shared.domain.CefrLevel;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Lượt Placement duy nhất của learner (BR-19). Kết quả null khi đang làm. */
public record PlacementAttempt(UUID attemptId, UUID userId, CefrLevel orientedLevel, CefrLevel testedLevel,
        AttemptStatus status, List<AssessmentQuestion> questions, Instant attemptedAt, Instant deadlineAt,
        Integer score, Boolean passed, CefrLevel placedLevel, Instant submittedAt) {

    public boolean isOpenAt(Instant now) {
        return status == AttemptStatus.IN_PROGRESS && now.isBefore(deadlineAt);
    }

    public boolean isFinished() {
        return status != AttemptStatus.IN_PROGRESS;
    }
}
