package com.pela.srs.application.usecase;

import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import com.pela.srs.application.port.out.ReviewCardPort.AnswerRecord;
import com.pela.srs.application.port.out.ReviewCardPort.Card;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2Calculator;
import com.pela.srs.domain.Sm2Parameters;
import com.pela.srs.domain.Sm2State;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ApplyReviewAnswersService implements ApplyReviewAnswersUseCase {

    /** Các dạng câu hợp lệ của answer_log.question_type (V13). */
    static final Set<String> QUESTION_TYPES = Set.of("mcq", "fill_blank", "word_order", "spelling", "listen_choose");

    private final ReviewCardPort cards;
    private final TransactionPort tx;
    private final LearnerClock clock;
    private final Sm2Settings settings;

    public ApplyReviewAnswersService(ReviewCardPort cards, TransactionPort tx, LearnerClock clock,
            Sm2Settings settings) {
        this.cards = cards;
        this.tx = tx;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public ApplyResult apply(UUID userId, UUID challengeId, List<ReviewAnswer> answers) {
        validate(challengeId, answers);
        if (answers.isEmpty()) {
            return new ApplyResult(0, 0, 0);
        }
        Sm2Parameters params = settings.current();
        ZoneId zone = clock.zoneOf(userId);
        Instant serverNow = clock.now();
        List<ReviewAnswer> ordered = answers.stream()
                .sorted(Comparator.comparing(ReviewAnswer::answeredAt).thenComparing(ReviewAnswer::answerId))
                .toList();
        return tx.inTransaction(() -> {
            Set<UUID> vocabIds = new HashSet<>();
            ordered.forEach(a -> vocabIds.add(a.vocabId()));
            Map<UUID, Card> pool = new HashMap<>(cards.lockPoolCards(userId, vocabIds));
            int applied = 0;
            int duplicates = 0;
            int notInPool = 0;
            for (ReviewAnswer a : ordered) {
                // Giờ thiết bị không được vượt giờ server (BR-23); dùng để xếp thứ tự và tính ngày local.
                Instant answeredAt = a.answeredAt().isAfter(serverNow) ? serverNow : a.answeredAt();
                if (!cards.insertAnswerIfAbsent(userId, challengeId, new AnswerRecord(a.answerId(), a.vocabId(),
                        a.correct(), answeredAt, a.questionType(), a.questionPayloadJson(), a.userAnswerJson()))) {
                    duplicates++;
                    continue;
                }
                Card card = pool.get(a.vocabId());
                if (card == null) {
                    notInPool++;   // BR-3: chỉ thẻ trong review pool mới có SM-2
                    continue;
                }
                Sm2State next = Sm2Calculator.apply(card.state(), a.correct(), params);
                CardStatus status = Sm2Calculator.nextStatus(card.status(), next, a.correct());
                LocalDate due = Sm2Calculator.nextReviewDate(LocalDate.ofInstant(answeredAt, zone), next.intervalDays());
                cards.saveReview(card.cardId(), next, status, due, answeredAt);
                pool.put(a.vocabId(), new Card(card.cardId(), card.vocabId(), next, status));
                applied++;
            }
            return new ApplyResult(applied, duplicates, notInPool);
        });
    }

    private static void validate(UUID challengeId, List<ReviewAnswer> answers) {
        if (challengeId == null || answers == null) {
            throw new ValidationFailedException("challengeId and answers are required");
        }
        Set<UUID> seen = new HashSet<>();
        for (ReviewAnswer a : answers) {
            if (a == null || a.answerId() == null || a.vocabId() == null || a.answeredAt() == null
                    || a.questionType() == null || a.questionPayloadJson() == null || a.userAnswerJson() == null) {
                throw new ValidationFailedException(
                        "answerId, vocabId, answeredAt, questionType, questionPayload and userAnswer are required");
            }
            if (!QUESTION_TYPES.contains(a.questionType())) {
                throw new ValidationFailedException("VALIDATION_FAILED", "Unknown questionType",
                        Map.of("questionType", a.questionType()));
            }
            if (!seen.add(a.answerId())) {
                throw new ValidationFailedException("DUPLICATE_ANSWER_ID", "answerId repeated in batch",
                        Map.of("answerId", a.answerId()));
            }
        }
    }
}
