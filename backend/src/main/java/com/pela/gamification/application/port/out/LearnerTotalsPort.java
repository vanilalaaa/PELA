package com.pela.gamification.application.port.out;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

public interface LearnerTotalsPort {

    Map<UUID, Integer> lessonsCompleted(Collection<UUID> userIds);

    long totalLessonsCompleted();

    /** star_event mới nhất trước. */
    java.util.List<com.pela.gamification.application.port.in.LearnerStatsUseCase.ActivityItem> recentActivity(
            UUID userId, int limit);
}
