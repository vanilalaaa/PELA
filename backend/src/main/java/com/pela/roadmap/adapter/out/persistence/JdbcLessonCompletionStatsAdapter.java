package com.pela.roadmap.adapter.out.persistence;

import com.pela.roadmap.application.port.out.LessonCompletionStatsPort;
import java.sql.Timestamp;
import java.time.Instant;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcLessonCompletionStatsAdapter implements LessonCompletionStatsPort {

    private final JdbcTemplate jdbc;

    public JdbcLessonCompletionStatsAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * lesson_progress.completed_at bị ghi đè khi làm lại, nên lần đầu lấy từ lesson_session. completed_at từ
     * {@code since} trở đi là điều kiện cần: lần cuối còn trước mốc thì lần đầu cũng trước mốc.
     */
    @Override
    public long firstCompletionsSince(Instant since) {
        Timestamp at = Timestamp.from(since);
        Long n = jdbc.queryForObject("""
                SELECT count(*) FROM lesson_progress p
                WHERE p.status = 'completed' AND p.completed_at >= ?
                  AND NOT EXISTS (SELECT 1 FROM lesson_session s
                      WHERE s.user_id = p.user_id AND s.lesson_id = p.lesson_id AND s.completed_at < ?)
                """, Long.class, at, at);
        return n == null ? 0 : n;
    }
}
