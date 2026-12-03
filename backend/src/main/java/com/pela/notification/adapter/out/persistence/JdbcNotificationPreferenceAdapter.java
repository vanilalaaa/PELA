package com.pela.notification.adapter.out.persistence;

import com.pela.notification.application.port.out.NotificationPreferencePort;
import com.pela.notification.domain.NotificationPreferences;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcNotificationPreferenceAdapter implements NotificationPreferencePort {

    private static final String COLUMNS = "user_id, master_enabled, daily_reminder, remind_time, streak_at_risk, "
            + "new_content, friend_request, friend_overtake, writing_feedback";

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;

    public JdbcNotificationPreferenceAdapter(JdbcTemplate jdbc, NamedParameterJdbcTemplate named) {
        this.jdbc = jdbc;
        this.named = named;
    }

    @Override
    public Optional<NotificationPreferences> find(UUID userId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM notification_preference WHERE user_id = ?",
                (rs, i) -> map(rs), userId).stream().findFirst();
    }

    @Override
    public Map<UUID, NotificationPreferences> findAll(Collection<UUID> userIds) {
        Map<UUID, NotificationPreferences> out = new HashMap<>();
        if (userIds.isEmpty()) {
            return out;
        }
        named.query("SELECT " + COLUMNS + " FROM notification_preference WHERE user_id IN (:ids)",
                new MapSqlParameterSource("ids", userIds),
                rs -> {
                    out.put(rs.getObject("user_id", UUID.class), map(rs));
                });
        return out;
    }

    @Override
    public void save(UUID userId, NotificationPreferences p, Instant at) {
        jdbc.update("""
                INSERT INTO notification_preference (user_id, master_enabled, daily_reminder, remind_time,
                    streak_at_risk, new_content, friend_request, friend_overtake, writing_feedback, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET master_enabled = EXCLUDED.master_enabled,
                    daily_reminder = EXCLUDED.daily_reminder, remind_time = EXCLUDED.remind_time,
                    streak_at_risk = EXCLUDED.streak_at_risk, new_content = EXCLUDED.new_content,
                    friend_request = EXCLUDED.friend_request, friend_overtake = EXCLUDED.friend_overtake,
                    writing_feedback = EXCLUDED.writing_feedback, updated_at = EXCLUDED.updated_at
                """, userId, p.masterEnabled(), p.dailyReminder(), Time.valueOf(p.remindTime()), p.streakAtRisk(),
                p.newContent(), p.friendRequest(), p.friendOvertake(), p.writingFeedback(), Timestamp.from(at));
    }

    private static NotificationPreferences map(ResultSet rs) throws SQLException {
        return new NotificationPreferences(rs.getBoolean("master_enabled"), rs.getBoolean("daily_reminder"),
                rs.getTime("remind_time").toLocalTime(), rs.getBoolean("streak_at_risk"),
                rs.getBoolean("new_content"), rs.getBoolean("friend_request"), rs.getBoolean("friend_overtake"),
                rs.getBoolean("writing_feedback"));
    }
}
