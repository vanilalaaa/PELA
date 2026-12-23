package com.pela.roadmap.adapter.out.persistence;

import com.pela.roadmap.application.port.in.LearnerActivityUseCase.FinalTestResult;
import com.pela.roadmap.application.port.in.LearnerActivityUseCase.LessonRef;
import com.pela.roadmap.application.port.out.LearnerActivityPort;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcLearnerActivityAdapter implements LearnerActivityPort {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcLearnerActivityAdapter(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<UUID, LessonRef> lessons(Collection<UUID> sessionIds) {
        Map<UUID, LessonRef> found = new HashMap<>();
        RowCallbackHandler add = rs -> found.put(rs.getObject(1, UUID.class),
                new LessonRef(rs.getString(2), rs.getInt(3)));
        jdbc.query("""
                SELECT s.session_id, t.name, l.order_index
                FROM lesson_session s JOIN lesson l ON l.lesson_id = s.lesson_id JOIN topic t ON t.topic_id = l.topic_id
                WHERE s.session_id IN (:ids)
                """, new MapSqlParameterSource("ids", sessionIds), add);
        return found;
    }

    @Override
    public List<FinalTestResult> recentFinalTests(UUID userId, int limit) {
        return jdbc.query("""
                SELECT a.attempt_id, t.name, a.passed, a.submitted_at
                FROM final_test_attempt a JOIN topic t ON t.topic_id = a.topic_id
                WHERE a.user_id = :id AND a.status <> 'in_progress'
                ORDER BY a.submitted_at DESC, a.attempt_id LIMIT :limit
                """, new MapSqlParameterSource("id", userId).addValue("limit", limit),
                (rs, i) -> new FinalTestResult(rs.getObject(1, UUID.class), rs.getString(2), rs.getBoolean(3),
                        rs.getTimestamp(4).toInstant()));
    }
}
