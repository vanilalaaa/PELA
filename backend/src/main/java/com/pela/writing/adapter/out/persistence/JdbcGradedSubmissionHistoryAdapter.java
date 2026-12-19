package com.pela.writing.adapter.out.persistence;

import com.pela.writing.application.port.out.GradedSubmissionHistoryPort;
import com.pela.writing.application.port.out.WritingGradedEventPort.WritingGraded;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcGradedSubmissionHistoryAdapter implements GradedSubmissionHistoryPort {

    private final JdbcTemplate jdbc;

    public JdbcGradedSubmissionHistoryAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<WritingGraded> gradedSubmissions() {
        return jdbc.query("""
                SELECT submission_id, user_id, stars_earned, graded_at FROM writing_submission
                WHERE grading_status = 'graded' AND graded_at IS NOT NULL AND stars_earned IS NOT NULL
                ORDER BY graded_at, submission_id
                """, (rs, i) -> new WritingGraded(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getInt(3), rs.getTimestamp(4).toInstant()));
    }
}
