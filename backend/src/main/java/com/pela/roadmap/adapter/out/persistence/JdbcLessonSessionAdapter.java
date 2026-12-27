package com.pela.roadmap.adapter.out.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.roadmap.application.port.out.LessonSessionPort;
import com.pela.roadmap.domain.LessonGrading.WrongItem;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcLessonSessionAdapter implements LessonSessionPort {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    private final JdbcTemplate jdbc;

    public JdbcLessonSessionAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<StoredSession> find(UUID userId, UUID sessionId) {
        return jdbc.query("""
                SELECT session_id, user_id, lesson_id, correct_count, total_count, stars, previous_best, stars_added,
                       cardinality(error_vocab_ids), completed_at
                FROM lesson_session WHERE session_id = ? AND user_id = ?
                """, (rs, i) -> new StoredSession(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getObject(3, UUID.class), rs.getInt(4), rs.getInt(5), rs.getInt(6), rs.getInt(7), rs.getInt(8),
                rs.getInt(9), rs.getTimestamp(10).toInstant()), sessionId, userId).stream().findFirst();
    }

    @Override
    public void lockLesson(UUID userId, UUID lessonId) {
        jdbc.query("SELECT pg_advisory_xact_lock(hashtext(?))", rs -> {
        }, "lesson_session:" + userId + ":" + lessonId);
    }

    @Override
    public int bestStars(UUID userId, UUID lessonId) {
        Integer best = jdbc.queryForObject("SELECT max(stars) FROM lesson_session WHERE user_id = ? AND lesson_id = ?",
                Integer.class, userId, lessonId);
        return best == null ? 0 : best;
    }

    @Override
    public boolean insert(StoredSession s, java.time.Instant startedAt, List<WrongItem> wrongItems, Set<UUID> errorVocabIds) {
        return jdbc.update(con -> {
            var ps = con.prepareStatement("""
                    INSERT INTO lesson_session (session_id, user_id, lesson_id, correct_count, total_count, stars,
                        previous_best, stars_added, wrong_items, error_vocab_ids, started_at, completed_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?)
                    ON CONFLICT (session_id) DO NOTHING
                    """);
            ps.setObject(1, s.sessionId());
            ps.setObject(2, s.userId());
            ps.setObject(3, s.lessonId());
            ps.setInt(4, s.correctCount());
            ps.setInt(5, s.totalCount());
            ps.setInt(6, s.stars());
            ps.setInt(7, s.previousBest());
            ps.setInt(8, s.starsAdded());
            ps.setString(9, write(wrongItems));
            ps.setArray(10, con.createArrayOf("uuid", errorVocabIds.toArray()));
            ps.setTimestamp(11, Timestamp.from(startedAt));
            ps.setTimestamp(12, Timestamp.from(s.completedAt()));
            return ps;
        }) > 0;
    }

    @Override
    public void markLessonCompleted(UUID userId, UUID lessonId, int stars, int correct, int total, java.time.Instant at) {
        jdbc.update("""
                INSERT INTO lesson_progress (user_id, lesson_id, status, stars_earned, correct_count, total_count, completed_at)
                VALUES (?, ?, 'completed', ?, ?, ?, ?)
                ON CONFLICT (user_id, lesson_id) DO UPDATE SET status = 'completed',
                    stars_earned = GREATEST(COALESCE(lesson_progress.stars_earned, 0), EXCLUDED.stars_earned),
                    correct_count = EXCLUDED.correct_count, total_count = EXCLUDED.total_count,
                    completed_at = EXCLUDED.completed_at, resume_state = NULL
                """, userId, lessonId, stars, correct, total, Timestamp.from(at));
    }

    @Override
    public void saveResumeState(UUID userId, UUID lessonId, String resumeStateJson) {
        jdbc.update("""
                INSERT INTO lesson_progress (user_id, lesson_id, status, resume_state) VALUES (?, ?, 'in_progress', ?::jsonb)
                ON CONFLICT (user_id, lesson_id) DO UPDATE SET resume_state = EXCLUDED.resume_state,
                    status = CASE WHEN lesson_progress.status = 'completed' THEN 'completed' ELSE 'in_progress' END
                """, userId, lessonId, resumeStateJson);
    }

    @Override
    public void markTopicStarted(UUID userId, UUID topicId) {
        jdbc.update("""
                INSERT INTO topic_progress (user_id, topic_id, status) VALUES (?, ?, 'in_progress')
                ON CONFLICT (user_id, topic_id) DO UPDATE SET status = 'in_progress'
                WHERE topic_progress.status = 'available'
                """, userId, topicId);
    }

    @Override
    public void logAnswers(UUID userId, UUID lessonId, List<LoggedAnswer> answers) {
        jdbc.batchUpdate("""
                INSERT INTO answer_log (answer_id, user_id, context_type, context_id, vocab_id, attempt_no, is_correct,
                    answered_at, question_type, question_payload, user_answer)
                VALUES (?, ?, 'lesson', ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb)
                ON CONFLICT (answer_id) DO NOTHING
                """, answers.stream().map(a -> new Object[] {
                        a.answerId(), userId, lessonId, a.vocabId(), a.attemptNo(), a.correct(),
                        Timestamp.from(a.answeredAt()), a.questionType(), write(a.payload()), write(a.userAnswer())})
                        .toList());
    }

    @Override
    public Optional<LatestWrong> latestWrongItems(UUID userId, UUID lessonId) {
        return jdbc.query("""
                SELECT session_id, completed_at, wrong_items::text FROM lesson_session
                WHERE user_id = ? AND lesson_id = ? ORDER BY completed_at DESC, received_at DESC LIMIT 1
                """, (rs, i) -> new LatestWrong(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant(),
                read(rs.getString(3))), userId, lessonId).stream().findFirst();
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static List<WrongItem> read(String json) {
        try {
            return JSON.readValue(json, new TypeReference<List<WrongItem>>() { });
        } catch (Exception e) {
            throw new IllegalStateException("Invalid wrong_items JSON", e);
        }
    }
}
