package com.pela.srs.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * BR-3, BR-23, BR-26, SM2.Update: áp một lô đáp án ôn tập (Daily/Weekly Challenge) lên thẻ SM-2 của learner.
 * Người gọi (module challenge) đã chấm đúng/sai trên server từ đáp án thô; srs không nhận EF/interval từ client.
 * Idempotent theo {@code answerId} (answer_log): gửi lại cùng lô không cập nhật thẻ lần hai.
 * Chỉ thẻ đang ở review pool được tính (BR-3); đáp án được xử lý theo thứ tự {@code answeredAt}.
 */
public interface ApplyReviewAnswersUseCase {

    ApplyResult apply(UUID userId, UUID challengeId, List<ReviewAnswer> answers);

    /**
     * @param questionPayloadJson snapshot câu đã phát (JSON), bắt buộc với bản ghi mới (V13)
     * @param userAnswerJson      đáp án thô learner chọn/nhập (JSON), bắt buộc
     */
    record ReviewAnswer(UUID answerId, UUID vocabId, boolean correct, Instant answeredAt, String questionType,
            String questionPayloadJson, String userAnswerJson) {
    }

    /** applied: số đáp án đã cập nhật thẻ; duplicates: answer_id đã có; notInPool: từ chưa ở review pool. */
    record ApplyResult(int applied, int duplicates, int notInPool) {
    }
}
