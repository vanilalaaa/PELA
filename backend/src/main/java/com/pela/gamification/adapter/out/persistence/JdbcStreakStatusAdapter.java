package com.pela.gamification.adapter.out.persistence;

import com.pela.gamification.application.port.out.StreakStatusPort;
import java.sql.Date;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcStreakStatusAdapter implements StreakStatusPort {

    private final NamedParameterJdbcTemplate named;

    public JdbcStreakStatusAdapter(NamedParameterJdbcTemplate named) {
        this.named = named;
    }

    @Override
    public Map<UUID, Row> streaks(Collection<UUID> userIds) {
        Map<UUID, Row> out = new HashMap<>();
        if (userIds.isEmpty()) {
            return out;
        }
        named.query("SELECT user_id, current_streak, last_active_date FROM streak WHERE user_id IN (:ids)",
                new MapSqlParameterSource("ids", userIds), rs -> {
                    Date d = rs.getDate("last_active_date");
                    out.put(rs.getObject("user_id", UUID.class),
                            new Row(rs.getInt("current_streak"), d == null ? null : d.toLocalDate()));
                });
        return out;
    }

    @Override
    public Set<UUID> activeOn(Map<UUID, LocalDate> localToday) {
        Set<UUID> out = new HashSet<>();
        if (localToday.isEmpty()) {
            return out;
        }
        Set<LocalDate> dates = new HashSet<>(localToday.values());
        named.query("SELECT user_id, local_date FROM streak_day WHERE user_id IN (:ids) AND local_date IN (:dates)",
                new MapSqlParameterSource("ids", localToday.keySet()).addValue("dates",
                        dates.stream().map(Date::valueOf).toList()), rs -> {
                    UUID id = rs.getObject("user_id", UUID.class);
                    if (rs.getDate("local_date").toLocalDate().equals(localToday.get(id))) {
                        out.add(id);
                    }
                });
        return out;
    }
}
