package com.pela.gamification.application.port.in;

import java.util.UUID;

/** Số liệu tổng hợp của learner cho Trang chủ và hồ sơ (user_stats, streak). */
public interface LearnerStatsUseCase {

    Stats stats(UUID userId);

    /** Admin (UC-16): số Lesson đã hoàn thành của nhiều learner. */
    java.util.Map<UUID, Integer> lessonsCompleted(java.util.Collection<UUID> userIds);

    /** Admin Dashboard (UC-20): tổng số Lesson đã hoàn thành của mọi learner. */
    long totalLessonsCompleted();

    /** Admin.Accounts.Detail (C8, K26): hoạt động học gần đây từ star_event, mới nhất trước. */
    java.util.List<ActivityItem> recentActivity(UUID userId, int limit);

    /**
     * Admin.Accounts.Detail (K35): hạng All-time theo số sao thật, so với người đang được xếp hạng; tài khoản bị ẩn khỏi
     * bảng xếp hạng vẫn có hạng. Rỗng nếu chưa có sao.
     */
    java.util.OptionalInt allTimeRank(UUID userId);

    /** {@code source}: lesson, daily, weekly, writing, listening. */
    record ActivityItem(String source, UUID refId, int stars, java.time.Instant occurredAt) {
    }

    record Stats(int starTotal, int currentStreak, int lessonsCompleted, int wordsMastered, int finalTestsPassed) {
    }
}
