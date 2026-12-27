package com.pela.roadmap.adapter.out.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.roadmap.application.port.out.FinalTestPort;
import com.pela.roadmap.domain.FinalTestAttempt;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcFinalTestAdapter implements FinalTestPort {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
    private static final String COLUMNS = """
            attempt_id, user_id, topic_id, unlock_cycle, attempt_number, status, questions::text AS questions,
            attempted_at, deadline_at, score, passed, submitted_at
            """;

    private final JdbcTemplate jdbc;

    public JdbcFinalTestAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<FinalTestAttempt> findOpen(UUID userId, UUID topicId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM final_test_attempt WHERE user_id = ? AND topic_id = ? "
                + "AND status = 'in_progress'", JdbcFinalTestAdapter::map, userId, topicId).stream().findFirst();
    }

    @Override
    public Optional<FinalTestAttempt> find(UUID userId, UUID topicId, UUID attemptId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM final_test_attempt WHERE user_id = ? AND topic_id = ? "
                + "AND attempt_id = ?", JdbcFinalTestAdapter::map, userId, topicId, attemptId).stream().findFirst();
    }

    @Override
    public List<FinalTestAttempt> list(UUID userId, UUID topicId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM final_test_attempt WHERE user_id = ? AND topic_id = ? "
                + "ORDER BY attempted_at DESC", JdbcFinalTestAdapter::map, userId, topicId);
    }

    @Override
    public boolean insert(FinalTestAttempt a) {
        try {
            return jdbc.update("""
                    INSERT INTO final_test_attempt (attempt_id, user_id, topic_id, unlock_cycle, attempt_number, status,
                        questions, attempted_at, deadline_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?)
                    """, a.attemptId(), a.userId(), a.topicId(), a.unlockCycle(), a.attemptNumber(), a.status().db(),
                    write(a.questions()), Timestamp.from(a.attemptedAt()), Timestamp.from(a.deadlineAt())) > 0;
        } catch (DuplicateKeyException ex) {
            return false;
        }
    }

    @Override
    public boolean finish(UUID attemptId, AttemptStatus status, int score, boolean passed, Instant submittedAt) {
        return jdbc.update("""
                UPDATE final_test_attempt SET status = ?, score = ?, passed = ?, submitted_at = ?
                WHERE attempt_id = ? AND status = 'in_progress'
                """, status.db(), score, passed, Timestamp.from(submittedAt), attemptId) > 0;
    }

    @Override
    public void logAnswers(UUID userId, UUID attemptId, List<LoggedAnswer> answers) {
        jdbc.batchUpdate("""
                INSERT INTO answer_log (answer_id, user_id, context_type, context_id, vocab_id, attempt_no, is_correct,
                    answered_at, question_type, question_payload, user_answer)
                VALUES (?, ?, 'final_test', ?, ?, 1, ?, ?, ?, ?::jsonb, ?::jsonb)
                ON CONFLICT (answer_id) DO NOTHING
                """, answers.stream().map(a -> new Object[] {
                        a.answerId(), userId, attemptId, a.vocabId(), a.correct(), Timestamp.from(a.answeredAt()),
                        a.questionType(), write(a.payload()), write(a.userAnswer())})
                        .toList());
    }

    @Override
    public int countCorrect(UUID userId, UUID attemptId) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM answer_log WHERE user_id = ? AND context_type = 'final_test' "
                + "AND context_id = ? AND is_correct", Integer.class, userId, attemptId);
        return n == null ? 0 : n;
    }

    @Override
    public List<UUID> missedVocab(UUID userId, UUID attemptId) {
        return jdbc.queryForList("SELECT vocab_id FROM answer_log WHERE user_id = ? AND context_type = 'final_test' "
                + "AND context_id = ? AND NOT is_correct AND vocab_id IS NOT NULL", UUID.class, userId, attemptId);
    }

    @Override
    public void completeTopic(UUID userId, UUID topicId, Instant at) {
        jdbc.update("""
                INSERT INTO topic_progress (user_id, topic_id, status, completed_at) VALUES (?, ?, 'completed', ?)
                ON CONFLICT (user_id, topic_id) DO UPDATE SET status = 'completed', completed_at = EXCLUDED.completed_at
                """, userId, topicId, Timestamp.from(at));
    }

    @Override
    public int countUnfinishedPublishedTopics(UUID userId, com.pela.shared.domain.CefrLevel level) {
        Integer n = jdbc.queryForObject("""
                SELECT count(*) FROM topic t
                WHERE t.cefr_level = ? AND t.status = 'published'
                  AND NOT EXISTS (SELECT 1 FROM topic_progress p
                                  WHERE p.topic_id = t.topic_id AND p.user_id = ? AND p.status = 'completed')
                """, Integer.class, level.name(), userId);
        return n == null ? 0 : n;
    }

    @Override
    public void lockTopic(UUID userId, UUID topicId, Instant at) {
        jdbc.update("""
                INSERT INTO topic_progress (user_id, topic_id, status, locked_at, stars_earned_since_lock)
                VALUES (?, ?, 'locked', ?, 0)
                ON CONFLICT (user_id, topic_id) DO UPDATE SET status = 'locked', locked_at = EXCLUDED.locked_at,
                    stars_earned_since_lock = 0
                """, userId, topicId, Timestamp.from(at));
    }

    @Override
    public void openTopic(UUID userId, UUID topicId) {
        jdbc.update("INSERT INTO topic_progress (user_id, topic_id, status) VALUES (?, ?, 'available') "
                + "ON CONFLICT (user_id, topic_id) DO NOTHING", userId, topicId);
    }

    private static FinalTestAttempt map(ResultSet rs, int i) throws SQLException {
        String questions = rs.getString("questions");
        return new FinalTestAttempt(rs.getObject("attempt_id", UUID.class), rs.getObject("user_id", UUID.class),
                rs.getObject("topic_id", UUID.class), rs.getInt("unlock_cycle"), rs.getInt("attempt_number"),
                AttemptStatus.fromDb(rs.getString("status")), questions == null ? List.of() : read(questions),
                instant(rs.getTimestamp("attempted_at")), instant(rs.getTimestamp("deadline_at")),
                (Integer) rs.getObject("score"), (Boolean) rs.getObject("passed"), instant(rs.getTimestamp("submitted_at")));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static List<AssessmentQuestion> read(String json) {
        try {
            return JSON.readValue(json, new TypeReference<List<AssessmentQuestion>>() { });
        } catch (Exception e) {
            throw new IllegalStateException("Invalid final test questions JSON", e);
        }
    }
}
