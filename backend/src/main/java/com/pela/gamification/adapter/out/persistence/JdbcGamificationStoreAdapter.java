package com.pela.gamification.adapter.out.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.gamification.application.port.in.BadgeUseCase.BadgeView;
import com.pela.gamification.application.port.in.LeaderboardUseCase.FeaturedBadge;
import com.pela.gamification.application.port.in.MilestoneUseCase.Milestone;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.domain.BadgeEvaluator.BadgeRule;
import com.pela.gamification.domain.StreakState;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.AbstractMap.SimpleEntry;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcGamificationStoreAdapter implements GamificationStorePort {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Set<String> NON_METRIC_COLUMNS = Set.of("user_id", "updated_at");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;

    public JdbcGamificationStoreAdapter(JdbcTemplate jdbc, NamedParameterJdbcTemplate named) {
        this.jdbc = jdbc;
        this.named = named;
    }

    /** Tên cột lấy từ enum cố định, không từ dữ liệu ngoài. */
    private static String column(StatCounter counter) {
        return counter.name().toLowerCase(Locale.ROOT);
    }

    @Override
    public boolean claimRecord(String source, UUID sourceId, UUID itemId, UUID userId, int rating, int starsAdded,
            Instant completedAt) {
        return jdbc.update("""
                INSERT INTO gamification_record (source, source_id, item_id, user_id, rating, stars_added, completed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (source, source_id) DO NOTHING
                """, source, sourceId, itemId, userId, rating, starsAdded, Timestamp.from(completedAt)) == 1;
    }

    @Override
    public boolean completedBefore(UUID userId, String source, UUID itemId, UUID exceptSourceId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM gamification_record
                               WHERE user_id = ? AND source = ? AND item_id = ? AND source_id <> ?)
                """, Boolean.class, userId, source, itemId, exceptSourceId));
    }

    @Override
    public void insertStarEvent(UUID eventId, UUID userId, String source, UUID sourceId, int stars, Instant earnedAt,
            LocalDate localDate, LocalDate weekStart) {
        jdbc.update("""
                INSERT INTO star_event (event_id, user_id, source, source_id, stars, earned_at, local_date, local_week_start)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (source, source_id) DO NOTHING
                """, eventId, userId, source, sourceId, stars, Timestamp.from(earnedAt), Date.valueOf(localDate),
                Date.valueOf(weekStart));
    }

    @Override
    public void incrementStats(UUID userId, StatCounter counter, int stars) {
        if (counter == null) {
            jdbc.update("""
                    INSERT INTO user_stats (user_id, star_total) VALUES (?, ?)
                    ON CONFLICT (user_id) DO UPDATE SET star_total = user_stats.star_total + EXCLUDED.star_total,
                        updated_at = now()
                    """, userId, stars);
            return;
        }
        String c = column(counter);
        jdbc.update("INSERT INTO user_stats (user_id, " + c + ", star_total) VALUES (?, 1, ?) "
                + "ON CONFLICT (user_id) DO UPDATE SET " + c + " = user_stats." + c + " + 1, "
                + "star_total = user_stats.star_total + EXCLUDED.star_total, updated_at = now()", userId, stars);
    }

    @Override
    public void setStat(UUID userId, StatCounter counter, int value) {
        String c = column(counter);
        jdbc.update("INSERT INTO user_stats (user_id, " + c + ") VALUES (?, ?) "
                + "ON CONFLICT (user_id) DO UPDATE SET " + c + " = EXCLUDED." + c + ", updated_at = now()",
                userId, value);
    }

    @Override
    public Map<String, Integer> stats(UUID userId) {
        Map<String, Integer> out = new HashMap<>();
        jdbc.query("SELECT * FROM user_stats WHERE user_id = ?", rs -> {
            ResultSetMetaData md = rs.getMetaData();
            for (int i = 1; i <= md.getColumnCount(); i++) {
                String name = md.getColumnName(i);
                if (!NON_METRIC_COLUMNS.contains(name) && md.getColumnType(i) == Types.INTEGER) {
                    out.put(name, rs.getInt(i));
                }
            }
        }, userId);
        return out;
    }

    private static final String STREAK_COLUMNS = """
            current_streak, longest_streak, last_active_date, restores_used, restores_month, broken_streak, broken_on
            """;

    private static StreakState streak(ResultSet rs) throws SQLException {
        Date last = rs.getDate("last_active_date");
        Date month = rs.getDate("restores_month");
        Date brokenOn = rs.getDate("broken_on");
        int broken = rs.getInt("broken_streak");
        Integer brokenStreak = rs.wasNull() ? null : broken;
        return new StreakState(rs.getInt("current_streak"), rs.getInt("longest_streak"),
                last == null ? null : last.toLocalDate(), rs.getInt("restores_used"),
                month == null ? null : month.toLocalDate(), brokenStreak,
                brokenOn == null ? null : brokenOn.toLocalDate());
    }

    @Override
    public StreakState lockStreak(UUID userId) {
        jdbc.update("INSERT INTO streak (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING", userId);
        return jdbc.queryForObject("SELECT " + STREAK_COLUMNS + " FROM streak WHERE user_id = ? FOR UPDATE",
                (rs, i) -> streak(rs), userId);
    }

    @Override
    public StreakState findStreak(UUID userId) {
        return jdbc.query("SELECT " + STREAK_COLUMNS + " FROM streak WHERE user_id = ?", (rs, i) -> streak(rs), userId)
                .stream().findFirst().orElse(StreakState.empty());
    }

    private static Date date(LocalDate d) {
        return d == null ? null : Date.valueOf(d);
    }

    @Override
    public void saveStreak(UUID userId, StreakState s) {
        jdbc.update("""
                UPDATE streak SET current_streak = ?, longest_streak = ?, last_active_date = ?, restores_used = ?,
                    restores_month = ?, broken_streak = ?, broken_on = ?
                WHERE user_id = ?
                """, s.current(), s.longest(), date(s.lastActiveDate()), s.restoresUsed(), date(s.restoresMonth()),
                s.brokenStreak(), date(s.brokenOn()), userId);
    }

    @Override
    public void markStreakDay(UUID userId, LocalDate day, String kind) {
        jdbc.update("INSERT INTO streak_day (user_id, local_date, kind) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                userId, Date.valueOf(day), kind);
    }

    @Override
    public List<Map.Entry<LocalDate, String>> streakDays(UUID userId, LocalDate from, LocalDate toInclusive) {
        return jdbc.query("""
                SELECT local_date, kind FROM streak_day WHERE user_id = ? AND local_date BETWEEN ? AND ?
                ORDER BY local_date
                """, (rs, i) -> new SimpleEntry<>(rs.getDate(1).toLocalDate(), rs.getString(2)), userId,
                Date.valueOf(from), Date.valueOf(toInclusive));
    }

    @Override
    public List<BadgeRule> activeBadgeRules() {
        return jdbc.query("SELECT badge_id, metric, threshold FROM badge WHERE is_active",
                (rs, i) -> new BadgeRule(rs.getObject(1, UUID.class), rs.getString(2), rs.getInt(3)));
    }

    @Override
    public Set<UUID> earnedBadgeIds(UUID userId) {
        return new HashSet<>(jdbc.queryForList("SELECT badge_id FROM user_badge WHERE user_id = ?", UUID.class, userId));
    }

    private static FeaturedBadge featured(ResultSet rs) throws SQLException {
        return new FeaturedBadge(rs.getObject("badge_id", UUID.class), rs.getString("name"), rs.getString("icon_url"),
                rs.getString("category"), rs.getInt("tier"));
    }

    @Override
    public List<FeaturedBadge> awardBadges(UUID userId, Collection<UUID> badgeIds, Instant at) {
        List<FeaturedBadge> out = new ArrayList<>();
        for (UUID id : badgeIds) {
            out.addAll(jdbc.query("""
                    WITH ins AS (
                        INSERT INTO user_badge (user_id, badge_id, earned_at) VALUES (?, ?, ?)
                        ON CONFLICT DO NOTHING RETURNING badge_id)
                    SELECT b.badge_id, b.name, b.icon_url, b.category, b.tier FROM badge b JOIN ins USING (badge_id)
                    """, (rs, i) -> featured(rs), userId, id, Timestamp.from(at)));
        }
        return out;
    }

    @Override
    public List<BadgeView> badgeViews(UUID userId, Map<String, Integer> metrics) {
        return jdbc.query("""
                SELECT b.badge_id, b.name, b.description, b.icon_url, b.category, b.tier, b.threshold, b.metric,
                       ub.earned_at, COALESCE(ub.is_displayed, false) AS is_displayed
                FROM badge b LEFT JOIN user_badge ub ON ub.badge_id = b.badge_id AND ub.user_id = ?
                WHERE b.is_active OR ub.user_id IS NOT NULL
                ORDER BY b.category, b.tier
                """, (rs, i) -> {
            Timestamp earned = rs.getTimestamp("earned_at");
            return new BadgeView(rs.getObject("badge_id", UUID.class), rs.getString("name"),
                    rs.getString("description"), rs.getString("icon_url"), rs.getString("category"), rs.getInt("tier"),
                    rs.getInt("threshold"), metrics.getOrDefault(rs.getString("metric"), 0),
                    earned == null ? null : earned.toInstant(), rs.getBoolean("is_displayed"));
        }, userId);
    }

    @Override
    public void replaceDisplayed(UUID userId, Collection<UUID> badgeIds) {
        jdbc.update("UPDATE user_badge SET is_displayed = false WHERE user_id = ? AND is_displayed", userId);
        if (!badgeIds.isEmpty()) {
            named.update("UPDATE user_badge SET is_displayed = true WHERE user_id = :user AND badge_id IN (:ids)",
                    new MapSqlParameterSource("user", userId).addValue("ids", badgeIds));
        }
    }

    @Override
    public Map<UUID, List<FeaturedBadge>> featuredBadges(Collection<UUID> userIds) {
        Map<UUID, List<FeaturedBadge>> out = new HashMap<>();
        named.query("""
                SELECT ub.user_id, b.badge_id, b.name, b.icon_url, b.category, b.tier
                FROM user_badge ub JOIN badge b ON b.badge_id = ub.badge_id
                WHERE ub.is_displayed AND ub.user_id IN (:ids)
                ORDER BY ub.user_id, b.category, b.tier
                """, new MapSqlParameterSource("ids", userIds), rs -> {
            out.computeIfAbsent(rs.getObject("user_id", UUID.class), k -> new ArrayList<>()).add(featured(rs));
        });
        return out;
    }

    @Override
    public void insertMilestone(UUID milestoneId, UUID userId, String kind, Map<String, Object> payload, Instant at) {
        try {
            jdbc.update("INSERT INTO milestone (milestone_id, user_id, kind, payload, created_at) "
                    + "VALUES (?, ?, ?, ?::jsonb, ?)", milestoneId, userId, kind, JSON.writeValueAsString(payload),
                    Timestamp.from(at));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize milestone payload", e);
        }
    }

    @Override
    public List<Milestone> pendingMilestones(UUID userId) {
        return jdbc.query("""
                SELECT milestone_id, kind, payload::text, created_at FROM milestone
                WHERE user_id = ? AND seen_at IS NULL ORDER BY created_at, milestone_id
                """, (rs, i) -> new Milestone(rs.getObject(1, UUID.class), rs.getString(2), payload(rs.getString(3)),
                rs.getTimestamp(4).toInstant()), userId);
    }

    private static Map<String, Object> payload(String json) {
        try {
            return JSON.readValue(json, new TypeReference<LinkedHashMap<String, Object>>() { });
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Invalid milestone payload", e);
        }
    }

    @Override
    public void markMilestonesSeen(UUID userId, Collection<UUID> milestoneIds, Instant at) {
        named.update("""
                UPDATE milestone SET seen_at = :at WHERE user_id = :user AND milestone_id IN (:ids) AND seen_at IS NULL
                """, new MapSqlParameterSource("user", userId).addValue("ids", milestoneIds)
                .addValue("at", Timestamp.from(at)));
    }
}
