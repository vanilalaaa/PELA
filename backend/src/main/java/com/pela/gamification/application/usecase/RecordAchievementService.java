package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.application.port.out.GamificationStorePort.StatCounter;
import com.pela.gamification.domain.StreakPolicy;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class RecordAchievementService implements RecordAchievementUseCase {

    static final String FINAL_TEST_SOURCE = "final_test";

    private final GamificationStorePort store;
    private final BadgeAwarder badges;
    private final GamificationClock clock;
    private final TransactionPort tx;
    private final BadgeNotifier notifier;

    public RecordAchievementService(GamificationStorePort store, BadgeAwarder badges, GamificationClock clock,
            TransactionPort tx, BadgeNotifier notifier) {
        this.store = store;
        this.badges = badges;
        this.clock = clock;
        this.tx = tx;
        this.notifier = notifier;
    }

    @Override
    public List<UUID> finalTestPassed(UUID userId, UUID attemptId, Instant passedAt) {
        require(userId != null && attemptId != null, "userId and attemptId are required");
        Instant at = passedAt == null ? clock.now() : passedAt;
        return notified(userId, tx.inTransaction(() -> {
            // Final Test không cho Star (BR-10): chỉ chống đếm trùng
            if (!store.claimRecord(FINAL_TEST_SOURCE, attemptId, null, userId, 0, 0, at)) {
                return List.<UUID>of();
            }
            store.incrementStats(userId, StatCounter.FINAL_TESTS_PASSED, 0);
            return evaluate(userId);
        }));
    }

    @Override
    public List<UUID> friendsCountChanged(UUID userId, int friendsCount) {
        require(userId != null && friendsCount >= 0, "friendsCount must be >= 0");
        return notified(userId, tx.inTransaction(() -> {
            store.setStat(userId, StatCounter.FRIENDS_COUNT, friendsCount);
            return evaluate(userId);
        }));
    }

    @Override
    public List<UUID> wordsMasteredChanged(UUID userId, int wordsMastered) {
        require(userId != null && wordsMastered >= 0, "wordsMastered must be >= 0");
        return notified(userId, tx.inTransaction(() -> {
            store.setStat(userId, StatCounter.WORDS_MASTERED, wordsMastered);
            return evaluate(userId);
        }));
    }

    private List<UUID> notified(UUID userId, List<UUID> newBadges) {
        notifier.earned(userId, newBadges);
        return newBadges;
    }

    private List<UUID> evaluate(UUID userId) {
        int streak = StreakPolicy.currentAt(store.findStreak(userId), clock.learnerToday(userId));
        return badges.evaluate(userId, streak, clock.now());
    }

    private static void require(boolean ok, String message) {
        if (!ok) {
            throw new ValidationFailedException(message);
        }
    }
}
