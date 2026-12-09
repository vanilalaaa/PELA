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
    void homeSummaryCountsLessonsAndSuggestsNextLesson() throws Exception {
        jdbc.update("INSERT INTO notification (user_id, type) VALUES (?, 'badge_earned')", userId);
        mvc.perform(as(get("/v1/home/summary")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cefrLevel").value("B2"))
                .andExpect(jsonPath("$.starTotal").value(0))
                .andExpect(jsonPath("$.unreadNotificationCount").value(1))
                .andExpect(jsonPath("$.dueReviewCount").value(0))
                .andExpect(jsonPath("$.vocabulary.done").value(0))
                .andExpect(jsonPath("$.continueLesson.topicId").value(firstTopic.toString()));
    }

    @Test
    void learnerWithoutLevelGets409() throws Exception {
        jdbc.update("UPDATE users SET cefr_level = NULL WHERE user_id = ?", userId);
        mvc.perform(as(get("/v1/roadmap"))).andExpect(status().isConflict());
    }
}
