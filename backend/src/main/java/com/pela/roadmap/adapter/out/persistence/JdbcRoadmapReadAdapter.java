package com.pela.roadmap.adapter.out.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.roadmap.application.port.out.RoadmapReadPort;
import com.pela.roadmap.domain.LessonProgress;
import com.pela.roadmap.domain.RoadmapLesson;
import com.pela.roadmap.domain.RoadmapTopic;
import com.pela.roadmap.domain.TopicProgress;
import com.pela.shared.domain.CefrLevel;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcRoadmapReadAdapter implements RoadmapReadPort {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;

    public JdbcRoadmapReadAdapter(JdbcTemplate jdbc, NamedParameterJdbcTemplate named) {
        this.jdbc = jdbc;
        this.named = named;
    }

    @Override
    public List<RoadmapTopic> publishedTopics(CefrLevel level) {
        return jdbc.query("SELECT topic_id, cefr_level, name, order_index FROM topic "
                        + "WHERE cefr_level = ? AND status = 'published' ORDER BY order_index",
                (rs, i) -> new RoadmapTopic(rs.getObject(1, UUID.class), CefrLevel.of(rs.getString(2)), rs.getString(3),
                        rs.getInt(4)), level.name());
    }

    @Override
    public Optional<RoadmapTopic> publishedTopic(UUID topicId) {
        return jdbc.query("SELECT topic_id, cefr_level, name, order_index FROM topic WHERE topic_id = ? AND status = 'published'",
                (rs, i) -> new RoadmapTopic(rs.getObject(1, UUID.class), CefrLevel.of(rs.getString(2)), rs.getString(3),
                        rs.getInt(4)), topicId).stream().findFirst();
    }

    @Override
    public Map<UUID, List<RoadmapLesson>> publishedLessons(Collection<UUID> topicIds) {
        Map<UUID, List<RoadmapLesson>> result = new LinkedHashMap<>();
        if (topicIds.isEmpty()) {
            return result;
        }
        named.query("""
                SELECT lesson_id, topic_id, order_index, new_word_count FROM lesson
                WHERE topic_id IN (:ids) AND status = 'published' ORDER BY topic_id, order_index
                """, new MapSqlParameterSource("ids", topicIds), rs -> {
            RoadmapLesson l = new RoadmapLesson(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getInt(3),
                    rs.getInt(4));
            result.computeIfAbsent(l.topicId(), k -> new ArrayList<>()).add(l);
        });
        return result;
    }

    @Override
    public Optional<RoadmapLesson> publishedLesson(UUID lessonId) {
        return jdbc.query("""
                SELECT l.lesson_id, l.topic_id, l.order_index, l.new_word_count FROM lesson l
                JOIN topic t ON t.topic_id = l.topic_id AND t.status = 'published'
                WHERE l.lesson_id = ? AND l.status = 'published'
                """, (rs, i) -> new RoadmapLesson(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getInt(3),
                rs.getInt(4)), lessonId).stream().findFirst();
    }

    @Override
    public Map<UUID, TopicProgress> topicProgress(UUID userId, Collection<UUID> topicIds) {
        Map<UUID, TopicProgress> result = new HashMap<>();
        if (topicIds.isEmpty()) {
            return result;
        }
        named.query("""
                SELECT topic_id, status, unlock_cycle, stars_earned_since_lock, locked_at, completed_at
                FROM topic_progress WHERE user_id = :user AND topic_id IN (:ids)
                """, new MapSqlParameterSource("user", userId).addValue("ids", topicIds), rs -> {
            UUID id = rs.getObject(1, UUID.class);
            result.put(id, new TopicProgress(id, rs.getString(2), rs.getInt(3), rs.getInt(4),
                    instant(rs.getTimestamp(5)), instant(rs.getTimestamp(6))));
        });
        return result;
    }

    @Override
    public Map<UUID, LessonProgress> lessonProgress(UUID userId, Collection<UUID> lessonIds) {
        Map<UUID, LessonProgress> result = new HashMap<>();
        if (lessonIds.isEmpty()) {
            return result;
        }
        named.query("""
                SELECT lesson_id, status, stars_earned, resume_state::text FROM lesson_progress
                WHERE user_id = :user AND lesson_id IN (:ids)
                """, new MapSqlParameterSource("user", userId).addValue("ids", lessonIds), rs -> {
            UUID id = rs.getObject(1, UUID.class);
            Integer[] progress = progress(rs.getString(4));
            result.put(id, new LessonProgress(id, rs.getString(2), (Integer) rs.getObject(3), progress[0], progress[1]));
        });
        return result;
    }

    @Override
    public Map<UUID, Integer> finalTestAttemptsInCycle(UUID userId, Collection<UUID> topicIds) {
        Map<UUID, Integer> result = new HashMap<>();
        if (topicIds.isEmpty()) {
            return result;
        }
        named.query("""
                SELECT a.topic_id, count(*) FROM final_test_attempt a
                LEFT JOIN topic_progress tp ON tp.user_id = a.user_id AND tp.topic_id = a.topic_id
                WHERE a.user_id = :user AND a.topic_id IN (:ids) AND a.unlock_cycle = COALESCE(tp.unlock_cycle, 1)
                GROUP BY a.topic_id
                """, new MapSqlParameterSource("user", userId).addValue("ids", topicIds),
                rs -> {
                    result.put(rs.getObject(1, UUID.class), rs.getInt(2));
                });
        return result;
    }

    /** resume_state do app gửi (PUT /lessons/{id}/progress): đọc {@code passed}, {@code total} nếu là số. */
    private static Integer[] progress(String resumeState) {
        if (resumeState == null) {
            return new Integer[] {null, null};
        }
        try {
            JsonNode node = JSON.readTree(resumeState);
            JsonNode passed = node.get("passed");
            JsonNode total = node.get("total");
            if (passed != null && passed.isInt() && total != null && total.isInt()) {
                return new Integer[] {passed.intValue(), total.intValue()};
            }
        } catch (Exception ignored) {
            // resume_state không đọc được thì coi như không có tiến độ
        }
        return new Integer[] {null, null};
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
