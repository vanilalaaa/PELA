package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.BadgeUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.domain.StreakPolicy;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class BadgeService implements BadgeUseCase {

    public static final String BADGE_NOT_EARNED = "BADGE_NOT_EARNED";

    private final GamificationStorePort store;
    private final BadgeAwarder awarder;
    private final GamificationClock clock;
    private final TransactionPort tx;

    public BadgeService(GamificationStorePort store, BadgeAwarder awarder, GamificationClock clock,
            TransactionPort tx) {
        this.store = store;
        this.awarder = awarder;
        this.clock = clock;
        this.tx = tx;
    }

    @Override
    public List<BadgeView> badges(UUID userId) {
        int streak = StreakPolicy.currentAt(store.findStreak(userId), clock.learnerToday(userId));
        Map<String, Integer> metrics = awarder.metrics(userId, streak);
        return store.badgeViews(userId, metrics);
    }

    @Override
    public Map<UUID, List<com.pela.gamification.application.port.in.LeaderboardUseCase.FeaturedBadge>> featuredBadges(
            java.util.Collection<UUID> userIds) {
        return userIds.isEmpty() ? Map.of() : store.featuredBadges(userIds);
    }

    @Override
    public List<UUID> setFeatured(UUID userId, List<UUID> badgeIds) {
        if (badgeIds == null || badgeIds.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ValidationFailedException("badgeIds is required");
        }
        Set<UUID> unique = new LinkedHashSet<>(badgeIds);
        if (unique.size() > MAX_FEATURED) {
            throw new ValidationFailedException("VALIDATION_FAILED", "At most " + MAX_FEATURED + " badges (BR-22)",
                    Map.of("max", MAX_FEATURED));
        }
        return tx.inTransaction(() -> {
            Set<UUID> earned = store.earnedBadgeIds(userId);
            List<String> notEarned = unique.stream().filter(id -> !earned.contains(id)).map(UUID::toString).toList();
            if (!notEarned.isEmpty()) {
                throw new ValidationFailedException(BADGE_NOT_EARNED, "Only earned badges can be displayed",
                        Map.of("badgeIds", notEarned));
            }
            store.replaceDisplayed(userId, unique);
            return new ArrayList<>(unique);
        });
    }
}
