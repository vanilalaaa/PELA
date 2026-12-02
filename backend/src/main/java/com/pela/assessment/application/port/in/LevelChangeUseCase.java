package com.pela.assessment.application.port.in;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.CefrLevel;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-25 đổi cấp độ (BR-28, AS-12): lên cấp phải qua Level-Up Test, xuống cấp không cần thi. */
public interface LevelChangeUseCase {

    LevelOptions options(UUID userId);

    CefrLevel moveDown(UUID userId, CefrLevel target);

    /** Bắt đầu, hoặc trả lại lượt đang làm còn hạn cho cùng cấp đích. */
    StartedLevelUp startLevelUp(UUID userId, CefrLevel target);

    LevelUpResult submitLevelUp(UUID userId, UUID attemptId, Map<UUID, String> answers, Map<UUID, UUID> answerIds);

    record LevelOptions(CefrLevel currentLevel, List<LevelOption> levels, TestConfig testConfig, Instant nextAttemptAt,
            OpenAttempt inProgress) {
    }

    record LevelOption(CefrLevel level, String direction, String status) {
    }

    record TestConfig(int questionCount, int durationMinutes, double passPercent, int cooldownDays) {
    }

    record OpenAttempt(UUID attemptId, CefrLevel targetLevel, Instant deadlineAt) {
    }

    record StartedLevelUp(UUID attemptId, CefrLevel fromLevel, CefrLevel targetLevel,
            List<AssessmentQuestion> questions, Instant startedAt, Instant deadlineAt, boolean resumed) {
    }

    record LevelUpResult(UUID attemptId, String status, CefrLevel fromLevel, CefrLevel targetLevel, int score,
            int correctCount, int totalQuestions, boolean passed, CefrLevel cefrLevel, Instant nextAttemptAt,
            Instant submittedAt) {
    }
}
