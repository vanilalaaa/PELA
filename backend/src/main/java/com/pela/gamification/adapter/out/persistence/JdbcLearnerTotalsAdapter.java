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
}
