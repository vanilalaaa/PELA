package com.pela.gamification.adapter.out.persistence;

import com.pela.gamification.application.port.out.LeaderboardPort;
import com.pela.gamification.domain.RankedEntry;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcLeaderboardAdapter implements LeaderboardPort {

    private static final RowMapper<RankedEntry> ENTRY = (rs, i) -> new RankedEntry(rs.getObject("user_id", UUID.class),
            rs.getInt("star_total"), rs.getInt("rank"));

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;
    private final TransactionTemplate tx;

    public JdbcLeaderboardAdapter(JdbcTemplate jdbc, NamedParameterJdbcTemplate named, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.named = named;
        this.tx = tx;
    }

    @Override
    public List<UUID> usersWithStars() {
        return jdbc.queryForList("SELECT DISTINCT user_id FROM star_event", UUID.class);
    }

    @Override
    public void recompute(LocalDate weekStart, Instant from, Instant to, Instant computedAt,
            Collection<UUID> eligible) {
        Timestamp at = Timestamp.from(computedAt);
        // Một tham số mảng thay cho IN (...) để không vượt giới hạn số tham số của PostgreSQL
        String ids = eligible.stream().map(UUID::toString).collect(Collectors.joining(",", "{", "}"));
        tx.executeWithoutResult(status -> {
            // star_event là nguồn sự thật (BR-10); user_stats.star_total chỉ là cache
            jdbc.update("DELETE FROM leaderboard_entry WHERE period = 'weekly'");
            jdbc.update("""
                    INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank, computed_at)
                    SELECT user_id, 'weekly', ?, total, RANK() OVER (ORDER BY total DESC), ?
                    FROM (SELECT user_id, sum(stars)::int AS total FROM star_event
                          WHERE earned_at >= ? AND earned_at < ? AND user_id = ANY (CAST(? AS uuid[]))
                          GROUP BY user_id) t
                    """, Date.valueOf(weekStart), at, Timestamp.from(from), Timestamp.from(to), ids);
            jdbc.update("DELETE FROM leaderboard_entry WHERE period = 'all_time'");
            jdbc.update("""
                    INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank, computed_at)
                    SELECT user_id, 'all_time', ?, total, RANK() OVER (ORDER BY total DESC), ?
                    FROM (SELECT user_id, sum(stars)::int AS total FROM star_event
                          WHERE user_id = ANY (CAST(? AS uuid[])) GROUP BY user_id) t
                    """, Date.valueOf(ALL_TIME_START), at, ids);
            // Realtime (V34): chỉ giữ dòng của tuần hiện tại
            jdbc.update("DELETE FROM leaderboard_refresh WHERE period_start < ?", Date.valueOf(weekStart));
            jdbc.update("INSERT INTO leaderboard_refresh (period_start, computed_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
                    Date.valueOf(weekStart), at);
        });
    }

    @Override
    public Map<UUID, Integer> weeklyStars(LocalDate weekStart) {
        Map<UUID, Integer> out = new HashMap<>();
        jdbc.query("SELECT user_id, star_total FROM leaderboard_entry WHERE period = 'weekly' AND period_start = ?",
                rs -> {
                    out.put(rs.getObject("user_id", UUID.class), rs.getInt("star_total"));
                }, Date.valueOf(weekStart));
        return out;
    }

    @Override
    public Optional<Instant> lastComputedAt() {
        Timestamp t = jdbc.queryForObject("SELECT max(computed_at) FROM leaderboard_entry", Timestamp.class);
        return Optional.ofNullable(t).map(Timestamp::toInstant);
    }

    @Override
    public Optional<Instant> computedAt(String period, LocalDate periodStart) {
        Timestamp t = jdbc.queryForObject(
                "SELECT max(computed_at) FROM leaderboard_entry WHERE period = ? AND period_start = ?",
                Timestamp.class, period, Date.valueOf(periodStart));
        return Optional.ofNullable(t).map(Timestamp::toInstant);
    }

    @Override
    public List<RankedEntry> top(String period, LocalDate periodStart, int limit) {
        return jdbc.query("""
                SELECT user_id, star_total, rank FROM leaderboard_entry
                WHERE period = ? AND period_start = ? ORDER BY rank, user_id LIMIT ?
                """, ENTRY, period, Date.valueOf(periodStart), limit);
    }

    @Override
    public List<RankedEntry> entries(String period, LocalDate periodStart, Collection<UUID> userIds) {
        if (userIds.isEmpty()) {
            return List.of();
        }
        return named.query("""
                SELECT user_id, star_total, rank FROM leaderboard_entry
                WHERE period = :period AND period_start = :start AND user_id IN (:ids)
                """, new MapSqlParameterSource("period", period).addValue("start", Date.valueOf(periodStart))
                .addValue("ids", userIds), ENTRY);
    }
}
