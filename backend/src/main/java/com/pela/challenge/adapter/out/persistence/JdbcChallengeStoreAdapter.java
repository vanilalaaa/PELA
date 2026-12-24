package com.pela.challenge.adapter.out.persistence;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.challenge.application.port.out.ChallengeStorePort;
import com.pela.challenge.domain.ChallengeItem;
import com.pela.challenge.domain.ChallengeSession;
import com.pela.challenge.domain.ChallengeType;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcChallengeStoreAdapter implements ChallengeStorePort {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
    private static final String SESSION = """
            SELECT challenge_id, user_id, challenge_type, challenge_date, status, stars_earned, generated_at, completed_at
            FROM challenge_session
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public JdbcChallengeStoreAdapter(JdbcTemplate jdbc, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.tx = tx;
    }

    @Override
    public Optional<ChallengeSession> findByDate(UUID userId, LocalDate date) {
        return one(SESSION + " WHERE user_id = ? AND challenge_date = ?", userId, Date.valueOf(date));
    }

    @Override
    public Optional<ChallengeSession> findById(UUID userId, UUID sessionId) {
        return one(SESSION + " WHERE user_id = ? AND challenge_id = ?", userId, sessionId);
    }

    @Override
    public boolean insert(ChallengeSession s) {
        Boolean inserted = tx.execute(status -> {
            int rows = jdbc.update("""
                    INSERT INTO challenge_session (challenge_id, user_id, challenge_type, challenge_date, status, generated_at)
                    VALUES (?, ?, ?, ?, 'in_progress', ?)
                    ON CONFLICT DO NOTHING
                    """, s.sessionId(), s.userId(), s.type().db(), Date.valueOf(s.challengeDate()),
                    Timestamp.from(s.generatedAt()));
            if (rows == 0) {
                return false;
            }
            jdbc.batchUpdate("""
                    INSERT INTO challenge_item (item_id, challenge_id, vocab_id, question_type, position, source,
                        question_payload)
                    VALUES (?, ?, ?, ?, ?, ?, ?::jsonb)
                    """, s.items().stream().map(i -> new Object[] {
                            i.question().questionId(), s.sessionId(), i.question().vocabId(), i.question().type(),
                            i.position(), source(i.source()), write(i.question())})
                            .toList());
            return true;
        });
        return Boolean.TRUE.equals(inserted);
    }

    @Override
    public void deleteInProgress(UUID userId, LocalDate date) {
        jdbc.update("DELETE FROM challenge_session WHERE user_id = ? AND challenge_date = ? AND status = 'in_progress'",
                userId, Date.valueOf(date));
    }

    @Override
    public boolean complete(UUID sessionId, int stars, Instant completedAt) {
        return jdbc.update("""
                UPDATE challenge_session SET status = 'completed', stars_earned = ?, completed_at = ?
                WHERE challenge_id = ? AND status = 'in_progress'
                """, stars, Timestamp.from(completedAt), sessionId) > 0;
    }

    @Override
    public void saveAnswers(UUID sessionId, List<ChallengeItem> items) {
        jdbc.batchUpdate("""
                UPDATE challenge_item SET is_correct = ?, user_answer = ?::jsonb, answered_at = ?
                WHERE challenge_id = ? AND item_id = ?
                """, items.stream().map(i -> new Object[] {
                        i.correct(), i.userAnswer() == null ? null : write(i.userAnswer()),
                        i.answeredAt() == null ? null : Timestamp.from(i.answeredAt()), sessionId,
                        i.question().questionId()})
                        .toList());
    }

    private Optional<ChallengeSession> one(String sql, Object... args) {
        return jdbc.query(sql, (rs, n) -> new ChallengeSession(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                ChallengeType.fromDb(rs.getString(3)), rs.getDate(4).toLocalDate(), rs.getString(5),
                (Integer) rs.getObject(6), rs.getTimestamp(7).toInstant(),
                rs.getTimestamp(8) == null ? null : rs.getTimestamp(8).toInstant(), List.of()), args)
                .stream().findFirst()
                .map(s -> new ChallengeSession(s.sessionId(), s.userId(), s.type(), s.challengeDate(), s.status(),
                        s.starsEarned(), s.generatedAt(), s.completedAt(), items(s.sessionId())));
    }

    private List<ChallengeItem> items(UUID sessionId) {
        return jdbc.query("""
                SELECT position, source, question_payload::text, is_correct, user_answer::text, answered_at
                FROM challenge_item WHERE challenge_id = ? ORDER BY position
                """, (rs, n) -> new ChallengeItem(rs.getInt(1), rs.getString(2), read(rs.getString(3)),
                (Boolean) rs.getObject(4), rs.getString(5) == null ? null : readString(rs.getString(5)),
                rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant()), sessionId);
    }

    /** challenge_item.source chỉ nhận due_review / weak / new_vocab. */
    private static String source(String s) {
        return s == null ? "due_review" : s;
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static AssessmentQuestion read(String json) {
        try {
            return JSON.readValue(json, AssessmentQuestion.class);
        } catch (Exception e) {
            throw new IllegalStateException("Invalid challenge item JSON", e);
        }
    }

    private static String readString(String json) {
        try {
            return JSON.readValue(json, String.class);
        } catch (Exception e) {
            return json;
        }
    }
}
