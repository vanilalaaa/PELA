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

/** Bảng review_card (và answer_log cho đáp án ôn tập). */
public interface ReviewCardPort {

    Set<String> wordsInPool(UUID userId, Collection<String> lowercaseWords);

    /** BR-9: thẻ mới (origin writing, EF {@code defaultEf}) hoặc đưa thẻ có sẵn vào pool, ngày ôn ≤ {@code today}. */
    UUID upsertForWritingReview(UUID userId, UUID vocabId, LocalDate today, double defaultEf);

    /** Thẻ đang ở pool của learner cho các vocab_id, khoá dòng (FOR UPDATE) tới hết transaction. */
    Map<UUID, Card> lockPoolCards(UUID userId, Collection<UUID> vocabIds);

    /** Ghi answer_log (context challenge) nếu answer_id chưa có. false = đã có (gửi lại). */
    boolean insertAnswerIfAbsent(UUID userId, UUID challengeId, AnswerRecord answer);

    void saveReview(UUID cardId, Sm2State state, CardStatus status, LocalDate nextReviewDate, Instant reviewedAt);

    long countDue(UUID userId, LocalDate today);

    List<DueCard> findDue(UUID userId, LocalDate today, int weakErrorCount, int offset, int limit);

    /** BR-20: đưa vocab vào pool; thẻ đã ở pool không đổi. */
    GraduationCounts graduate(UUID userId, Collection<UUID> vocabIds, LocalDate today, double defaultEf,
            double weakEf, int weakErrorCount);

    record Card(UUID cardId, UUID vocabId, Sm2State state, CardStatus status) {
    }

    record AnswerRecord(UUID answerId, UUID vocabId, boolean correct, Instant answeredAt, String questionType,
            String questionPayloadJson, String userAnswerJson) {
    }

    record GraduationCounts(int added, int weak, int alreadyInPool) {
    }
}
