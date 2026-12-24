package com.pela.assessment.adapter.out.persistence;

import com.pela.assessment.application.port.out.AnswerLogPort;
import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** answer_log cho context placement / level_up / final_test. question_id để trống: câu sinh theo luật không ở question_bank. */
@Component
public class JdbcAnswerLogAdapter implements AnswerLogPort {

    private final JdbcTemplate jdbc;

    public JdbcAnswerLogAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void saveAll(UUID userId, String contextType, UUID contextId, List<LoggedAnswer> answers) {
        jdbc.batchUpdate("""
                INSERT INTO answer_log (answer_id, user_id, context_type, context_id, vocab_id, attempt_no, is_correct,
                    answered_at, question_type, question_payload, user_answer)
                VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?::jsonb, ?::jsonb)
                ON CONFLICT (answer_id) DO NOTHING
                """, answers.stream().map(a -> new Object[] {
                        a.answerId(), userId, contextType, contextId, a.vocabId(), a.correct(),
                        Timestamp.from(a.answeredAt()), a.questionType(), AssessmentJson.write(a.questionPayload()),
                        AssessmentJson.write(a.userAnswer())})
                        .toList());
    }

    @Override
    public int countCorrect(UUID userId, String contextType, UUID contextId) {
        Integer n = jdbc.queryForObject("""
                SELECT count(*) FROM answer_log
                WHERE user_id = ? AND context_type = ? AND context_id = ? AND is_correct
                """, Integer.class, userId, contextType, contextId);
        return n == null ? 0 : n;
    }
}
