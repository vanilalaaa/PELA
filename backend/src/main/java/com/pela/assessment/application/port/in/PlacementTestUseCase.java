package com.pela.assessment.application.port.in;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.CefrLevel;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-03: bài xếp lớp một lần (BR-19, Placement.Test.*). */
public interface PlacementTestUseCase {

    /** Bắt đầu, hoặc trả lại lượt đang làm còn hạn ({@code resumed = true}). */
    StartedPlacement start(UUID userId);

    /** Chấm lại từ đáp án thô; gửi lại cùng lượt đã chấm trả đúng kết quả cũ. */
    PlacementResult submit(UUID userId, UUID attemptId, Map<UUID, String> answers, Map<UUID, UUID> answerIds);

    PlacementResult result(UUID userId, UUID attemptId);

    /** Placement.Test.StartFromBeginning: bỏ qua bài, xếp A1. */
    CefrLevel startFromBeginning(UUID userId);

    record StartedPlacement(UUID attemptId, CefrLevel orientedLevel, CefrLevel testedLevel,
            List<AssessmentQuestion> questions, Instant deadlineAt, boolean resumed) {
    }

    record PlacementResult(UUID attemptId, String status, CefrLevel orientedLevel, CefrLevel testedLevel, int score,
            int correctCount, int totalQuestions, boolean passed, CefrLevel placedLevel, Instant attemptedAt,
            Instant submittedAt) {
    }
}
