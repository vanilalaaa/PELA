package com.pela.gamification.application.port.out;

import com.pela.gamification.domain.RankedEntry;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** leaderboard_entry: bảng vật chất hoá (period weekly | all_time). */
public interface LeaderboardPort {

    String WEEKLY = "weekly";
    String ALL_TIME = "all_time";
    LocalDate ALL_TIME_START = LocalDate.of(1970, 1, 1);

    /** Mọi người có Star, kể cả tài khoản không còn khả dụng. */
    List<UUID> usersWithStars();

    /**
     * Thay toàn bộ dòng weekly (tuần {@code weekStart}, Star có earned_at trong [from, to)) và all_time. Chỉ xếp hạng
     * người trong {@code eligible}.
     */
    void recompute(LocalDate weekStart, Instant from, Instant to, Instant computedAt, Collection<UUID> eligible);

    Optional<Instant> lastComputedAt();

    Optional<Instant> computedAt(String period, LocalDate periodStart);

    List<RankedEntry> top(String period, LocalDate periodStart, int limit);

    List<RankedEntry> entries(String period, LocalDate periodStart, Collection<UUID> userIds);
}
