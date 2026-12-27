package com.pela.assessment.adapter.out.persistence;

import com.pela.assessment.application.port.out.LevelUpAttemptPort;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.assessment.domain.LevelUpAttempt;
import com.pela.shared.domain.CefrLevel;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcLevelUpAttemptAdapter implements LevelUpAttemptPort {

    private static final String COLUMNS = """
            attempt_id, user_id, from_level, target_level, status, questions::text AS questions, started_at,
            deadline_at, score, passed, submitted_at
            """;

    private final JdbcTemplate jdbc;

    public JdbcLevelUpAttemptAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<LevelUpAttempt> find(UUID userId, UUID attemptId) {
        return one("SELECT " + COLUMNS + " FROM level_up_attempt WHERE user_id = ? AND attempt_id = ?", userId, attemptId);
    }

    @Override
    public Optional<LevelUpAttempt> findOpen(UUID userId) {
        return one("SELECT " + COLUMNS + " FROM level_up_attempt WHERE user_id = ? AND status = 'in_progress' "
                + "ORDER BY started_at DESC LIMIT 1", userId);
    }

    @Override
    public Optional<LevelUpAttempt> latestFailed(UUID userId) {
        return one("SELECT " + COLUMNS + " FROM level_up_attempt WHERE user_id = ? AND status IN ('submitted', 'expired') "
                + "AND passed = false ORDER BY submitted_at DESC LIMIT 1", userId);
    }

    @Override
    public boolean insert(LevelUpAttempt a) {
        return jdbc.update("""
                INSERT INTO level_up_attempt (attempt_id, user_id, from_level, target_level, status, questions,
                    started_at, deadline_at)
                VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?)
                ON CONFLICT (user_id) WHERE status = 'in_progress' DO NOTHING
                """, a.attemptId(), a.userId(), a.fromLevel().name(), a.targetLevel().name(), a.status().db(),
                AssessmentJson.write(a.questions()), Timestamp.from(a.startedAt()), Timestamp.from(a.deadlineAt())) == 1;
    }

    @Override
    public boolean finish(UUID attemptId, AttemptStatus status, int score, boolean passed, Instant submittedAt) {
        return jdbc.update("""
                UPDATE level_up_attempt SET status = ?, score = ?, passed = ?, submitted_at = ?
                WHERE attempt_id = ? AND status = 'in_progress'
                """, status.db(), score, passed, Timestamp.from(submittedAt), attemptId) > 0;
    }

    private Optional<LevelUpAttempt> one(String sql, Object... args) {
        return jdbc.query(sql, JdbcLevelUpAttemptAdapter::map, args).stream().findFirst();
    }

    private static LevelUpAttempt map(ResultSet rs, int i) throws SQLException {
        String questions = rs.getString("questions");
        return new LevelUpAttempt(rs.getObject("attempt_id", UUID.class), rs.getObject("user_id", UUID.class),
                CefrLevel.of(rs.getString("from_level")), CefrLevel.of(rs.getString("target_level")),
                AttemptStatus.fromDb(rs.getString("status")),
                questions == null ? List.of() : AssessmentJson.questions(questions), instant(rs.getTimestamp("started_at")),
                instant(rs.getTimestamp("deadline_at")), (Integer) rs.getObject("score"), (Boolean) rs.getObject("passed"),
                instant(rs.getTimestamp("submitted_at")));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
