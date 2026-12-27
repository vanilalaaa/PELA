package com.pela.srs.application.usecase;

import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import com.pela.srs.application.port.out.ReviewCardPort.Card;
import com.pela.srs.application.port.out.ReviewCardPort.ReviewUpdate;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2Calculator;
import com.pela.srs.domain.Sm2Parameters;
import com.pela.srs.domain.Sm2State;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class ApplyReviewAnswersService implements ApplyReviewAnswersUseCase {

    private static final Logger log = LoggerFactory.getLogger(ApplyReviewAnswersService.class);

    private final ReviewCardPort cards;
    private final TransactionPort tx;
    private final LearnerClock clock;
    private final Sm2Settings settings;
    private final RecordAchievementUseCase achievements;

    public ApplyReviewAnswersService(ReviewCardPort cards, TransactionPort tx, LearnerClock clock,
            Sm2Settings settings, RecordAchievementUseCase achievements) {
        this.achievements = achievements;
        this.cards = cards;
        this.tx = tx;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public ApplyResult apply(UUID userId, UUID sessionId, List<ReviewAnswer> answers) {
        if (answers == null || answers.stream().anyMatch(
                a -> a == null || a.vocabId() == null || a.answeredAt() == null)) {
            throw new ValidationFailedException("vocabId and answeredAt are required for every answer");
        }
        if (answers.isEmpty()) {
            return new ApplyResult(0, 0);
        }
        Sm2Parameters params = settings.current();
        ZoneId zone = clock.zoneOf(userId);
        Instant serverNow = clock.now();
        List<ReviewAnswer> ordered = answers.stream().sorted(Comparator.comparing(ReviewAnswer::answeredAt)).toList();
        // Chạy trong transaction của người gọi nếu có (challenge hoàn tất phiên + SM-2 là một đơn vị).
        ApplyResult result = tx.inTransaction(() -> {
            Set<UUID> vocabIds = new HashSet<>();
            ordered.forEach(a -> vocabIds.add(a.vocabId()));
            Map<UUID, Card> pool = new HashMap<>(cards.lockPoolCards(userId, vocabIds));
            List<ReviewUpdate> updates = new ArrayList<>();
            int notInPool = 0;
            for (ReviewAnswer a : ordered) {
                Card card = pool.get(a.vocabId());
                if (card == null) {
                    notInPool++;   // BR-3: chỉ thẻ trong review pool mới có SM-2
                    continue;
                }
                // Giờ thiết bị không được vượt giờ server (BR-23); dùng để xếp thứ tự và tính ngày local.
                Instant answeredAt = a.answeredAt().isAfter(serverNow) ? serverNow : a.answeredAt();
                Sm2State next = Sm2Calculator.apply(card.state(), a.correct(), params);
                CardStatus status = Sm2Calculator.nextStatus(card.status(), next, a.correct());
                LocalDate due = Sm2Calculator.nextReviewDate(LocalDate.ofInstant(answeredAt, zone), next.intervalDays());
                updates.add(new ReviewUpdate(card.cardId(), next, status, due, answeredAt));
                pool.put(a.vocabId(), new Card(card.cardId(), card.vocabId(), next, status));
            }
            int applied = updates.size();
            cards.saveReviews(updates);
            // AS-14: số từ đã học cho huy hiệu và hồ sơ
            List<UUID> badges = applied == 0 ? List.of()
                    : achievements.wordsMasteredChanged(userId, () -> cards.countLearned(userId));
            return new ApplyResult(applied, notInPool, badges);
        });
        log.info("SM-2 review applied: session={} applied={} notInPool={}", sessionId, result.applied(),
                result.notInPool());
        return result;
    }
}
