package com.pela.roadmap.application.port.in;

import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-07 Final Test của Topic (BR-6, BR-10, BR-20, BR-23, AS-5). Chỉ làm khi online. */
public interface FinalTestUseCase {

    StartedFinalTest start(UUID userId, UUID topicId);

    FinalTestResult submit(UUID userId, UUID topicId, UUID attemptId, Map<UUID, String> answers,
            Map<UUID, UUID> answerIds);

    FinalTestResult result(UUID userId, UUID topicId, UUID attemptId);

    AttemptHistory attempts(UUID userId, UUID topicId);

    record StartedFinalTest(UUID attemptId, UUID topicId, int unlockCycle, int attemptNumber, int attemptsAllowed,
            List<AssessmentQuestion> questions, Instant deadlineAt, boolean resumed) {
    }

    record RecommendedLesson(UUID lessonId, int orderIndex, int missedCount) {
    }

    record UnlockedTopic(UUID topicId, String name, int orderIndex) {
    }

    /** {@code attemptsRemaining}: trong chu kỳ hiện tại sau lượt này; {@code newLevel} khác null khi hoàn thành cấp. */
    record FinalTestResult(UUID attemptId, UUID topicId, String status, int unlockCycle, int attemptNumber, int score,
            int correctCount, int totalCount, boolean passed, String topicStatus, int attemptsRemaining,
            List<RecommendedLesson> recommendedLessons, UnlockedTopic unlockedTopic, int wordsAddedToReview,
            CefrLevel newLevel, Instant submittedAt) {
    }

    record AttemptSummary(UUID attemptId, int unlockCycle, int attemptNumber, String status, Integer score,
            Boolean passed, Instant attemptedAt, Instant submittedAt) {
    }

    record AttemptHistory(UUID topicId, String finalTestStatus, String lockReason, int unlockCycle, int attemptsUsed,
            int attemptsAllowed, int attemptsRemaining, int starsEarnedSinceLock, int starsRequiredToUnlock,
            double passPercent, List<AttemptSummary> attempts) {
    }
}
