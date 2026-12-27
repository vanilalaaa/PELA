package com.pela.gamification.application.port.in;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** UC-12: chỉ đọc bảng leaderboard_entry đã tính sẵn (BR-12, BR-31). */
public interface LeaderboardUseCase {

    enum Scope { FRIENDS, GLOBAL }

    enum Period { WEEKLY, ALL_TIME }

    record FeaturedBadge(UUID badgeId, String name, String iconUrl, String category, int tier) {
    }

    /** @param cefrLevel bậc học hiện tại (API-61); null khi chưa xếp lớp */
    record Entry(int rank, UUID userId, String fullName, String username, String avatarUrl, String cefrLevel,
            int starTotal, List<FeaturedBadge> featuredBadges, boolean isMe) {
    }

    /**
     * {@code scope}: friends | global, {@code period}: weekly | all_time (giống tham số query). {@code me}: dòng của
     * người gọi (null nếu chưa có Star trong kỳ ở scope Global).
     */
    record LeaderboardView(String scope, String period, LocalDate periodStart, Instant computedAt, List<Entry> entries,
            Entry me) {
    }

    LeaderboardView leaderboard(UUID userId, Scope scope, Period period);
}
