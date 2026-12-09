package com.pela.assessment.adapter.out.persistence;

import com.pela.assessment.application.port.out.PlacementAttemptPort;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.assessment.domain.PlacementAttempt;
import com.pela.shared.domain.CefrLevel;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcPlacementAttemptAdapter implements PlacementAttemptPort {

    private final JdbcTemplate jdbc;

    public JdbcPlacementAttemptAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<PlacementAttempt> findByUser(UUID userId) {
        return jdbc.query("""
                SELECT attempt_id, user_id, oriented_level, tested_level, status, questions::text, attempted_at,
                       deadline_at, score, passed, placed_level, submitted_at
                FROM placement_test_attempt WHERE user_id = ?
                """, JdbcPlacementAttemptAdapter::map, userId).stream().findFirst();
    }

    @Override
    public boolean insert(PlacementAttempt a) {
        return jdbc.update("""
                INSERT INTO placement_test_attempt (attempt_id, user_id, oriented_level, tested_level, status, questions,
                    attempted_at, deadline_at)
                VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?)
                ON CONFLICT (user_id) DO NOTHING
                """, a.attemptId(), a.userId(), a.orientedLevel().name(), a.testedLevel().name(), a.status().db(),
                AssessmentJson.write(a.questions()), Timestamp.from(a.attemptedAt()), Timestamp.from(a.deadlineAt())) > 0;
    }

    @Override
    public boolean finish(UUID attemptId, AttemptStatus status, int score, boolean passed, CefrLevel placedLevel,
            Instant submittedAt) {
        return jdbc.update("""
                UPDATE placement_test_attempt SET status = ?, score = ?, passed = ?, placed_level = ?, submitted_at = ?
                WHERE attempt_id = ? AND status = 'in_progress'
                """, status.db(), score, passed, placedLevel.name(), Timestamp.from(submittedAt), attemptId) > 0;
    }

    private static PlacementAttempt map(ResultSet rs, int i) throws SQLException {
        return new PlacementAttempt(rs.getObject("attempt_id", UUID.class), rs.getObject("user_id", UUID.class),
                CefrLevel.parse(rs.getString("oriented_level")).orElse(null), CefrLevel.of(rs.getString("tested_level")),
                AttemptStatus.fromDb(rs.getString("status")),
                rs.getString("questions") == null ? java.util.List.of() : AssessmentJson.questions(rs.getString("questions")),
                instant(rs.getTimestamp("attempted_at")), instant(rs.getTimestamp("deadline_at")),
                (Integer) rs.getObject("score"), (Boolean) rs.getObject("passed"),
                CefrLevel.parse(rs.getString("placed_level")).orElse(null), instant(rs.getTimestamp("submitted_at")));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
