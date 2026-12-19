package com.pela.listening.adapter.out.persistence;

import com.pela.listening.application.port.out.CompletedSessionHistoryPort;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcCompletedSessionHistoryAdapter implements CompletedSessionHistoryPort {

    private final JdbcTemplate jdbc;

    public JdbcCompletedSessionHistoryAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<CompletedSession> completedSessions() {
        return jdbc.query("""
                SELECT session_id, user_id, clip_id, stars_earned, completed_at,
                       COALESCE(max(stars_earned) OVER (PARTITION BY user_id, clip_id ORDER BY completed_at, session_id
                                ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS previous_best
                FROM listening_session
                WHERE completed_at IS NOT NULL AND stars_earned IS NOT NULL
                ORDER BY completed_at, session_id
                """, (rs, i) -> new CompletedSession(rs.getObject("session_id", UUID.class),
                rs.getObject("user_id", UUID.class), rs.getObject("clip_id", UUID.class), rs.getInt("stars_earned"),
                rs.getInt("previous_best"), rs.getTimestamp("completed_at").toInstant()));
    }
}
