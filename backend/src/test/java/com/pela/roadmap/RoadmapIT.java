package com.pela.roadmap;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.support.LearningContentFixture;
import com.pela.support.PostgresIntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-06 GET /roadmap, /roadmap/{topicId}, /home/summary trên cấp B2 dựng riêng cho test. */
@AutoConfigureMockMvc
class RoadmapIT extends PostgresIntegrationTest {

    static UUID firstTopic;
    static UUID secondTopic;

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (RoadmapIT.class) {
            if (firstTopic == null) {
                firstTopic = LearningContentFixture.publishedTopic(jdbc, "B2", 20);
                secondTopic = LearningContentFixture.publishedTopic(jdbc, "B2", 20);
            }
        }
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "rm-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'B2' WHERE user_id = ?", userId);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    @Test
    void roadmapShowsSequentialTopicsForCurrentLevel() throws Exception {
        mvc.perform(as(get("/v1/roadmap")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.level").value("B2"))
                .andExpect(jsonPath("$.topics[?(@.topicId == '" + firstTopic + "')].status").value("available"))
                .andExpect(jsonPath("$.topics[?(@.topicId == '" + secondTopic + "')].lockReason").value("previous_topic"))
                .andExpect(jsonPath("$.topics[0].finalTest.questionCount").value(20))
                .andExpect(jsonPath("$.topics[0].lessons[0].status").value("not_started"));
        mvc.perform(as(get("/v1/roadmap/" + firstTopic)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.finalTest.lockReason").value("lessons_incomplete"));
        mvc.perform(as(get("/v1/roadmap/" + UUID.randomUUID()))).andExpect(status().isNotFound());
        mvc.perform(as(get("/v1/roadmap?level=C2"))).andExpect(jsonPath("$.level").value("C2"));
    }

    @Test
    void homeSummaryCountsWordsAndTopicsAndSuggestsNextLesson() throws Exception {
        jdbc.update("INSERT INTO notification (user_id, type) VALUES (?, 'badge_earned')", userId);
        mvc.perform(as(get("/v1/home/summary")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cefrLevel").value("B2"))
                .andExpect(jsonPath("$.starTotal").value(0))
                .andExpect(jsonPath("$.unreadNotificationCount").value(1))
                .andExpect(jsonPath("$.dueReviewCount").value(0))
                .andExpect(jsonPath("$.vocabulary.done").value(0))
                .andExpect(jsonPath("$.overall.done").value(0))
                .andExpect(jsonPath("$.continueLesson.topicId").value(firstTopic.toString()));

        // SRS 4.2.3: đếm từ của cấp đang ở kho ôn, thẻ chưa vào kho không tính; Topic hoàn thành ÷ Topic của cấp
        java.util.List<UUID> words = jdbc.queryForList("""
                SELECT DISTINCT lv.vocab_id FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                WHERE l.topic_id = ? LIMIT 3
                """, UUID.class, firstTopic);
        for (int i = 0; i < 3; i++) {
            jdbc.update("INSERT INTO review_card (user_id, vocab_id, in_pool) VALUES (?, ?, ?)", userId, words.get(i), i < 2);
        }
        jdbc.update("INSERT INTO topic_progress (user_id, topic_id, status, completed_at) VALUES (?, ?, 'completed', now())",
                userId, firstTopic);
        Integer levelWords = jdbc.queryForObject("""
                SELECT count(DISTINCT lv.vocab_id) FROM lesson_vocab lv
                JOIN lesson l ON l.lesson_id = lv.lesson_id JOIN topic t ON t.topic_id = l.topic_id
                WHERE t.cefr_level = 'B2' AND t.status = 'published' AND l.status = 'published'
                """, Integer.class);
        Integer levelTopics = jdbc.queryForObject(
                "SELECT count(*) FROM topic WHERE cefr_level = 'B2' AND status = 'published'", Integer.class);
        mvc.perform(as(get("/v1/home/summary")))
                .andExpect(jsonPath("$.vocabulary.done").value(2))
                .andExpect(jsonPath("$.vocabulary.total").value(levelWords))
                .andExpect(jsonPath("$.overall.done").value(1))
                .andExpect(jsonPath("$.overall.total").value(levelTopics));
    }

    @Test
    void learnerWithoutLevelGets409() throws Exception {
        jdbc.update("UPDATE users SET cefr_level = NULL WHERE user_id = ?", userId);
        mvc.perform(as(get("/v1/roadmap"))).andExpect(status().isConflict());
    }
}
