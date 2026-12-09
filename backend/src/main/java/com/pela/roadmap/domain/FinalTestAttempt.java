package com.pela.roadmap.domain;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Một lượt Final Test (BR-20). Kết quả null khi đang làm. */
public record FinalTestAttempt(UUID attemptId, UUID userId, UUID topicId, int unlockCycle, int attemptNumber,
        AttemptStatus status, List<AssessmentQuestion> questions, Instant attemptedAt, Instant deadlineAt,
        Integer score, Boolean passed, Instant submittedAt) {

    public boolean isOpenAt(Instant now) {
        return status == AttemptStatus.IN_PROGRESS && now.isBefore(deadlineAt);
    }

    public boolean isFinished() {
        return status != AttemptStatus.IN_PROGRESS;
    }
}
