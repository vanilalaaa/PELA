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

    /**
     * Mỗi dòng là một Lesson; Topic chưa có Lesson phát hành vẫn có một dòng với lesson_id null. Lượt Final Test chỉ đếm
     * trong chu kỳ hiện tại của topic_progress.
     */
    private static final String LEVEL = """
            SELECT t.topic_id, t.cefr_level, t.name, t.order_index AS topic_order,
                   tp.status AS topic_status, tp.unlock_cycle, tp.stars_earned_since_lock, tp.locked_at, tp.completed_at,
                   COALESCE(a.attempts, 0) AS attempts,
                   l.lesson_id, l.order_index AS lesson_order, l.new_word_count,
                   lp.status AS lesson_status, lp.stars_earned, lp.resume_state::text AS resume_state
            FROM topic t
            LEFT JOIN topic_progress tp ON tp.topic_id = t.topic_id AND tp.user_id = :user
            LEFT JOIN (SELECT topic_id, unlock_cycle, count(*) AS attempts FROM final_test_attempt
                       WHERE user_id = :user GROUP BY topic_id, unlock_cycle) a
                   ON a.topic_id = t.topic_id AND a.unlock_cycle = COALESCE(tp.unlock_cycle, 1)
            LEFT JOIN lesson l ON l.topic_id = t.topic_id AND l.status = 'published'
            LEFT JOIN lesson_progress lp ON lp.lesson_id = l.lesson_id AND lp.user_id = :user
            WHERE t.status = 'published' AND t.cefr_level = %s
            ORDER BY t.order_index, t.topic_id, l.order_index
            """;
    private static final String BY_LEVEL = LEVEL.formatted(":level");
    private static final String BY_TOPIC = LEVEL.formatted(
            "(SELECT cefr_level FROM topic WHERE topic_id = :topic AND status = 'published')");
    private static final String BY_LESSON = LEVEL.formatted("""
            (SELECT pt.cefr_level FROM lesson pl JOIN topic pt ON pt.topic_id = pl.topic_id AND pt.status = 'published'
             WHERE pl.lesson_id = :lesson AND pl.status = 'published')""");

    @Override
    public LevelContent level(UUID userId, CefrLevel level) {
        return read(BY_LEVEL, new MapSqlParameterSource("user", userId).addValue("level", level.name()))
                .orElseGet(() -> new LevelContent(level, List.of(), Map.of(), Map.of(), Map.of(), Map.of()));
    }

    @Override
    public Optional<LevelContent> levelOfTopic(UUID userId, UUID topicId) {
        return read(BY_TOPIC, new MapSqlParameterSource("user", userId).addValue("topic", topicId));
    }

    @Override
    public Optional<LevelContent> levelOfLesson(UUID userId, UUID lessonId) {
        return read(BY_LESSON, new MapSqlParameterSource("user", userId).addValue("lesson", lessonId));
    }

    private Optional<LevelContent> read(String sql, MapSqlParameterSource params) {
        Map<UUID, RoadmapTopic> topics = new LinkedHashMap<>();
        Map<UUID, List<RoadmapLesson>> lessons = new HashMap<>();
        Map<UUID, TopicProgress> topicProgress = new HashMap<>();
        Map<UUID, LessonProgress> lessonProgress = new HashMap<>();
        Map<UUID, Integer> attempts = new HashMap<>();
        named.query(sql, params, rs -> {
            UUID topicId = rs.getObject("topic_id", UUID.class);
            if (!topics.containsKey(topicId)) {
                topics.put(topicId, new RoadmapTopic(topicId, CefrLevel.of(rs.getString("cefr_level")),
                        rs.getString("name"), rs.getInt("topic_order")));
                attempts.put(topicId, rs.getInt("attempts"));
                if (rs.getString("topic_status") != null) {
                    topicProgress.put(topicId, new TopicProgress(topicId, rs.getString("topic_status"),
                            rs.getInt("unlock_cycle"), rs.getInt("stars_earned_since_lock"),
                            instant(rs.getTimestamp("locked_at")), instant(rs.getTimestamp("completed_at"))));
                }
            }
            UUID lessonId = rs.getObject("lesson_id", UUID.class);
            if (lessonId == null) {
                return;
            }
            lessons.computeIfAbsent(topicId, k -> new ArrayList<>()).add(new RoadmapLesson(lessonId, topicId,
                    rs.getInt("lesson_order"), rs.getInt("new_word_count")));
            if (rs.getString("lesson_status") != null) {
                Integer[] progress = progress(rs.getString("resume_state"));
                lessonProgress.put(lessonId, new LessonProgress(lessonId, rs.getString("lesson_status"),
                        (Integer) rs.getObject("stars_earned"), progress[0], progress[1]));
            }
        });
        if (topics.isEmpty()) {
            return Optional.empty();
        }
        List<RoadmapTopic> ordered = List.copyOf(topics.values());
        return Optional.of(new LevelContent(ordered.getFirst().level(), ordered, lessons, topicProgress, lessonProgress,
                attempts));
    }

    @Override
    public List<RoadmapTopic> publishedTopics(CefrLevel level) {
        return jdbc.query("SELECT topic_id, cefr_level, name, order_index FROM topic "
                        + "WHERE cefr_level = ? AND status = 'published' ORDER BY order_index",
                (rs, i) -> new RoadmapTopic(rs.getObject(1, UUID.class), CefrLevel.of(rs.getString(2)), rs.getString(3),
                        rs.getInt(4)), level.name());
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
