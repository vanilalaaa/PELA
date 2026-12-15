package com.pela.gamification.adapter.out.persistence;

import com.pela.gamification.application.port.out.LearnerTotalsPort;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcLearnerTotalsAdapter implements LearnerTotalsPort {

    private final NamedParameterJdbcTemplate named;

    public JdbcLearnerTotalsAdapter(NamedParameterJdbcTemplate named) {
        this.named = named;
    }

    @Override
    public Map<UUID, Integer> lessonsCompleted(Collection<UUID> userIds) {
        Map<UUID, Integer> out = new HashMap<>();
        if (userIds.isEmpty()) {
            return out;
        }
        named.query("SELECT user_id, lessons_completed FROM user_stats WHERE user_id IN (:ids)",
                new MapSqlParameterSource("ids", userIds), rs -> {
                    out.put(rs.getObject("user_id", UUID.class), rs.getInt("lessons_completed"));
                });
        return out;
    }

    @Override
    public long totalLessonsCompleted() {
        Long n = named.getJdbcTemplate().queryForObject("SELECT coalesce(sum(lessons_completed), 0) FROM user_stats",
                Long.class);
        return n == null ? 0 : n;
    }

    @Override
    public java.util.OptionalInt allTimeRank(UUID userId) {
        Integer rank = named.queryForObject("""
                SELECT CASE WHEN s.total > 0 THEN 1 + (
                    SELECT count(*) FROM leaderboard_entry e
                    WHERE e.period = 'all_time' AND e.star_total > s.total AND e.user_id <> :id)::int END
                FROM (SELECT coalesce(sum(stars), 0) AS total FROM star_event WHERE user_id = :id) s
                """, new MapSqlParameterSource("id", userId), Integer.class);
        return rank == null ? java.util.OptionalInt.empty() : java.util.OptionalInt.of(rank);
    }

    @Override
    public java.util.List<com.pela.gamification.application.port.in.LearnerStatsUseCase.ActivityItem> recentActivity(
            UUID userId, int limit) {
        return named.query("""
                SELECT source, source_id, stars, earned_at FROM star_event
                WHERE user_id = :id ORDER BY earned_at DESC, event_id LIMIT :limit
                """, new MapSqlParameterSource("id", userId).addValue("limit", limit),
                (rs, i) -> new com.pela.gamification.application.port.in.LearnerStatsUseCase.ActivityItem(
                        rs.getString("source"), rs.getObject("source_id", UUID.class), rs.getInt("stars"),
                        rs.getTimestamp("earned_at").toInstant()));
    }
}
