package com.pela.srs.application.port.out;

import com.pela.srs.application.port.in.GetDueReviewCardsUseCase.DueCard;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2State;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Bảng review_card. */
public interface ReviewCardPort {

    /** BR-21: error_count + 1 cho từng từ; chưa có thẻ thì tạo thẻ ngoài pool (in_pool = false). */
    void incrementErrorCounts(UUID userId, Collection<UUID> vocabIds);

    List<UUID> poolVocabIds(UUID userId);

    /** Mọi thẻ, hoặc chỉ thẻ đổi từ transaction {@code sinceXid} nếu khác null. */
    List<UUID> cardVocabIds(UUID userId, String sinceXid);

    Set<String> wordsInPool(UUID userId, Collection<String> lowercaseWords);

    /** BR-9: thẻ mới (origin writing, EF {@code defaultEf}) hoặc đưa thẻ có sẵn vào pool, ngày ôn ≤ {@code today}. */
    UUID upsertForWritingReview(UUID userId, UUID vocabId, LocalDate today, double defaultEf);

    /** Thẻ đang ở pool của learner cho các vocab_id, khoá dòng (FOR UPDATE) tới hết transaction. */
    Map<UUID, Card> lockPoolCards(UUID userId, Collection<UUID> vocabIds);

    void saveReviews(List<ReviewUpdate> updates);

    record ReviewUpdate(UUID cardId, Sm2State state, CardStatus status, LocalDate nextReviewDate, Instant reviewedAt) {
    }

    /** AS-14: số thẻ ở trạng thái review hoặc mastered. */
    int countLearned(UUID userId);

    long countDue(UUID userId, LocalDate today);

    List<DueCard> findDue(UUID userId, LocalDate today, int weakErrorCount, int offset, int limit);

    /** BR-20: đưa vocab vào pool; thẻ đã ở pool không đổi. */
    GraduationCounts graduate(UUID userId, Collection<UUID> vocabIds, LocalDate today, double defaultEf,
            double weakEf, int weakErrorCount);

    record Card(UUID cardId, UUID vocabId, Sm2State state, CardStatus status) {
    }

    record GraduationCounts(int added, int weak, int alreadyInPool) {
    }
}
