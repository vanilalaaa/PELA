package com.pela.gamification.domain;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** UC-13 Gamify.Badges.Criteria: huy hiệu đạt khi giá trị metric (user_stats / streak) ≥ ngưỡng của cấp. */
public final class BadgeEvaluator {

    private BadgeEvaluator() {
    }

    public record BadgeRule(UUID badgeId, String metric, int threshold) {
    }

    /** Huy hiệu mới đạt (chưa có trong {@code earned}). Metric không có giá trị coi như 0. */
    public static List<UUID> newlyEarned(Collection<BadgeRule> rules, Map<String, Integer> metrics, Set<UUID> earned) {
        return rules.stream()
                .filter(r -> !earned.contains(r.badgeId()))
                .filter(r -> metrics.getOrDefault(r.metric(), 0) >= r.threshold())
                .map(BadgeRule::badgeId)
                .toList();
    }
}
