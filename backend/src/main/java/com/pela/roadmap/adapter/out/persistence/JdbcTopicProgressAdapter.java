package com.pela.roadmap.adapter.out.persistence;

import com.pela.roadmap.application.port.out.TopicProgressPort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcTopicProgressAdapter implements TopicProgressPort {

    private final JdbcTemplate jdbc;

    public JdbcTopicProgressAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<LockedTopic> lockLockedTopics(UUID userId, UUID lessonId) {
        if (lessonId == null) {
            return jdbc.query("""
                    SELECT topic_id, stars_earned_since_lock FROM topic_progress
                    WHERE user_id = ? AND status = 'locked' ORDER BY topic_id FOR UPDATE
                    """, (rs, i) -> new LockedTopic(rs.getObject(1, UUID.class), rs.getInt(2)), userId);
        }
        return jdbc.query("""
                SELECT tp.topic_id, tp.stars_earned_since_lock FROM topic_progress tp
                JOIN lesson l ON l.topic_id = tp.topic_id
                WHERE tp.user_id = ? AND tp.status = 'locked' AND l.lesson_id = ?
                FOR UPDATE OF tp
                """, (rs, i) -> new LockedTopic(rs.getObject(1, UUID.class), rs.getInt(2)), userId, lessonId);
    }

    @Override
    public void updateCounter(UUID userId, UUID topicId, int starsSinceLock) {
        jdbc.update("UPDATE topic_progress SET stars_earned_since_lock = ? "
                + "WHERE user_id = ? AND topic_id = ? AND status = 'locked'", starsSinceLock, userId, topicId);
    }

    @Override
    public boolean grantAttempt(UUID userId, UUID topicId, int stars, int threshold, Instant at) {
        return jdbc.update("""
                UPDATE topic_progress
                SET stars_earned_since_lock = 0, unlock_cycle = unlock_cycle + 1, status = 'in_progress', unlocked_at = ?
                WHERE user_id = ? AND topic_id = ? AND status = 'locked' AND stars_earned_since_lock + ? >= ?
                """, Timestamp.from(at), userId, topicId, stars, threshold) == 1;
    }
}
