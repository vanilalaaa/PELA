package com.pela.assessment.domain;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.shared.domain.CefrLevel;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Lượt Level-Up Test (UC-25, AS-12). Kết quả null khi đang làm. */
public record LevelUpAttempt(UUID attemptId, UUID userId, CefrLevel fromLevel, CefrLevel targetLevel,
        AttemptStatus status, List<AssessmentQuestion> questions, Instant startedAt, Instant deadlineAt, Integer score,
        Boolean passed, Instant submittedAt) {

    public boolean isOpenAt(Instant now) {
        return status == AttemptStatus.IN_PROGRESS && now.isBefore(deadlineAt);
    }

    public boolean isFinished() {
        return status != AttemptStatus.IN_PROGRESS;
    }
}
