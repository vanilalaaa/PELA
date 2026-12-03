package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.LeaderboardUseCase.FeaturedBadge;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.domain.BadgeEvaluator;
import com.pela.shared.application.port.out.IdGeneratorPort;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Xét huy hiệu (UC-13) và tạo mốc chúc mừng cho huy hiệu mới (Gamify.Badges.Notify). Gọi trong transaction sẵn có. */
@Component
public class BadgeAwarder {

    static final String STREAK_METRIC = "current_streak";

    private final GamificationStorePort store;
    private final IdGeneratorPort ids;

    public BadgeAwarder(GamificationStorePort store, IdGeneratorPort ids) {
        this.store = store;
        this.ids = ids;
    }

    Map<String, Integer> metrics(UUID userId, int currentStreak) {
        Map<String, Integer> metrics = new HashMap<>(store.stats(userId));
        metrics.put(STREAK_METRIC, currentStreak);
        return metrics;
    }

    public List<UUID> evaluate(UUID userId, int currentStreak, Instant at) {
        List<UUID> newly = BadgeEvaluator.newlyEarned(store.activeBadgeRules(), metrics(userId, currentStreak),
                store.earnedBadgeIds(userId));
        if (newly.isEmpty()) {
            return List.of();
        }
        List<FeaturedBadge> awarded = store.awardBadges(userId, newly, at);
        for (FeaturedBadge b : awarded) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("badgeId", b.badgeId().toString());
            payload.put("name", b.name());
            payload.put("iconUrl", b.iconUrl());
            payload.put("category", b.category());
            payload.put("tier", b.tier());
            store.insertMilestone(ids.newId(), userId, "badge", payload, at);
        }
        return awarded.stream().map(FeaturedBadge::badgeId).toList();
    }
}
