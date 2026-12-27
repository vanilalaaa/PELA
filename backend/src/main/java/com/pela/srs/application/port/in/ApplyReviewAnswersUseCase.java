package com.pela.srs.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * BR-3, BR-23, BR-26, SM2.Update: áp kết quả một phiên Daily/Weekly Challenge lên thẻ SM-2 của learner.
 * Module challenge đã chấm đúng/sai trên server từ đáp án thô (challenge_item) và chống gửi trùng ở cấp phiên:
 * chỉ gọi khi UPDATE challenge_session in_progress → completed đổi được 1 dòng, trong cùng transaction.
 * srs không đọc bảng của challenge, không nhận EF/interval từ client. Chỉ thẻ trong review pool được tính (BR-3);
 * đáp án được xử lý theo thứ tự {@code answeredAt}.
 */
public interface ApplyReviewAnswersUseCase {

    /** @param sessionId challenge_session.challenge_id, chỉ để ghi log */
    ApplyResult apply(UUID userId, UUID sessionId, List<ReviewAnswer> answers);

    record ReviewAnswer(UUID vocabId, boolean correct, Instant answeredAt) {
    }

    /**
     * @param applied     số đáp án đã cập nhật thẻ
     * @param notInPool   số đáp án của từ chưa ở review pool
     * @param newBadgeIds huy hiệu Từ vựng vừa đạt (AS-14)
     */
    record ApplyResult(int applied, int notInPool, List<UUID> newBadgeIds) {

        public ApplyResult(int applied, int notInPool) {
            this(applied, notInPool, List.of());
        }
    }
}
