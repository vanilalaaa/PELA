package com.pela.srs.application.port.in;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * SM2.DueList (3.7.2): thẻ trong review pool có next_review_date ≤ hôm nay theo múi giờ learner, xếp
 * needs_reinforcement (BR-26) → yếu (BR-6) → số ngày quá hạn giảm dần. Dùng chung cho GET /v1/review-cards/due
 * và Challenge.Generate.DueList (SM2.DueList.Reuse). Chỉ thẻ của chính learner (SEC-4).
 */
public interface GetDueReviewCardsUseCase {

    int DEFAULT_LIMIT = 15;
    int MAX_LIMIT = 100;

    /** @param page bắt đầu từ 1; @param limit 1..100 */
    DuePage dueCards(UUID userId, int page, int limit);

    record DuePage(int page, int limit, long total, LocalDate today, List<DueCard> items) {
    }

    /**
     * @param weak BR-6: lần ôn gần nhất sai, hoặc chưa ôn lần nào và error_count ≥ srs.weak_error_count lúc tốt nghiệp
     */
    record DueCard(UUID cardId, UUID vocabId, String word, String meaning, double easinessFactor, int intervalDays,
            int repetitionCount, LocalDate nextReviewDate, int daysOverdue, boolean needsReinforcement, boolean weak,
            String status, String origin) {
    }
}
