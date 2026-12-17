package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.gamification.application.port.in.StreakUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LearnerStatsService implements LearnerStatsUseCase {

    private final GamificationStorePort store;
    private final StreakUseCase streaks;
    private final com.pela.gamification.application.port.out.LearnerTotalsPort totals;

    public LearnerStatsService(GamificationStorePort store, StreakUseCase streaks,
            com.pela.gamification.application.port.out.LearnerTotalsPort totals) {
        this.totals = totals;
        this.store = store;
        this.streaks = streaks;
    }

    @Override
    public Map<UUID, Integer> lessonsCompleted(java.util.Collection<UUID> userIds) {
        return totals.lessonsCompleted(userIds);
    }

    @Override
    public java.util.List<ActivityItem> recentActivity(UUID userId, int limit) {
        return totals.recentActivity(userId, limit);
    }

    @Override
    public java.util.OptionalInt allTimeRank(UUID userId) {
        return totals.allTimeRank(userId);
    }

    @Override
    public long totalLessonsCompleted() {
        return totals.totalLessonsCompleted();
    }

    @Override
    public Stats stats(UUID userId) {
        Map<String, Integer> s = store.stats(userId);
        return new Stats(s.getOrDefault("star_total", 0), streaks.streak(userId).currentStreak(),
                s.getOrDefault("lessons_completed", 0), s.getOrDefault("words_mastered", 0),
                s.getOrDefault("final_tests_passed", 0));
    }
}
