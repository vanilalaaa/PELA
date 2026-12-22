package com.pela.writing.adapter.out.persistence;

import com.pela.writing.application.port.out.PromptCatalogPort;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcPromptCatalogAdapter implements PromptCatalogPort {

    private final JdbcTemplate jdbc;

    public JdbcPromptCatalogAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<TopicCount> topics(UUID userId, String cefrLevel) {
        return jdbc.query("""
                SELECT q.topic, count(*), count(done.prompt_question_id)
                FROM question_bank q
                LEFT JOIN (SELECT DISTINCT prompt_question_id FROM writing_submission
                           WHERE user_id = ? AND grading_status = 'graded') done
                       ON done.prompt_question_id = q.question_id
                WHERE q.question_purpose = 'writing_prompt' AND q.status = 'active' AND q.cefr_level = ?
                GROUP BY q.topic ORDER BY q.topic
                """, (rs, i) -> new TopicCount(rs.getString(1), rs.getInt(2), rs.getInt(3)), userId, cefrLevel);
    }
}
