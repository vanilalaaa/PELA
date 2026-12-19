package com.pela.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.support.LearningContentFixture;
import com.pela.support.PostgresIntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-03 / BR-19 với DB thật; đề sinh từ Topic A2 đã phát hành. */
@AutoConfigureMockMvc
class PlacementTestIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static boolean contentReady;

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (PlacementTestIT.class) {
            if (!contentReady) {
                LearningContentFixture.publishedTopic(jdbc, "A2", 20);
                contentReady = true;
            }
        }
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "plc-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", userId);
    }

    void oriented(String level) {
        jdbc.update("INSERT INTO survey_response (user_id, answers, oriented_level) VALUES (?, '{}', ?)", userId, level);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    JsonNode start() throws Exception {
        return JSON.readTree(mvc.perform(as(post("/v1/placement-test/start")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    /** Đáp án: đúng cho {@code correct} câu đầu, sai cho phần còn lại. */
    String answers(UUID attemptId, int correct) throws Exception {
        JsonNode questions = JSON.readTree(jdbc.queryForObject(
                "SELECT questions::text FROM placement_test_attempt WHERE attempt_id = ?", String.class, attemptId));
        StringBuilder sb = new StringBuilder("{\"answers\":[");
        for (int i = 0; i < questions.size(); i++) {
            JsonNode q = questions.get(i);
            String answer = i < correct ? q.get("correctAnswer").asText() : "zzz-wrong";
            sb.append(i == 0 ? "" : ",").append("{\"answerId\":\"").append(UUID.randomUUID())
                    .append("\",\"questionId\":\"").append(q.get("questionId").asText())
                    .append("\",\"answer\":").append(JSON.writeValueAsString(answer)).append("}");
        }
        return sb.append("]}").toString();
    }

    @Test
    void passPlacesAtOrientedLevelAndCompletesLowerLevels() throws Exception {
        oriented("B1");
        JsonNode started = start();
        assertThat(started.get("testedLevel").asText()).isEqualTo("A2");
        assertThat(started.get("questions").size()).isEqualTo(15);
        assertThat(started.get("questions").get(0).has("correctAnswer")).isFalse();
        UUID attemptId = UUID.fromString(started.get("attemptId").asText());

        // Mở lại: trả đúng lượt cũ
        JsonNode again = start();
        assertThat(again.get("attemptId").asText()).isEqualTo(attemptId.toString());
        assertThat(again.get("resumed").asBoolean()).isTrue();

        String body = answers(attemptId, 12);
        mvc.perform(as(post("/v1/placement-test/" + attemptId + "/submit")).contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.score").value(80))
                .andExpect(jsonPath("$.correctCount").value(12))
                .andExpect(jsonPath("$.placedLevel").value("B1"));
        // Gửi lại: idempotent
        mvc.perform(as(post("/v1/placement-test/" + attemptId + "/submit")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(attemptId, 0)))
                .andExpect(jsonPath("$.placedLevel").value("B1"))
                .andExpect(jsonPath("$.correctCount").value(12));

        assertThat(jdbc.queryForObject("SELECT cefr_level FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("B1");
        assertThat(jdbc.queryForList("SELECT cefr_level || ':' || status FROM level_progress WHERE user_id = ? "
                + "ORDER BY cefr_level", String.class, userId))
                .startsWith("A1:completed", "A2:completed", "B1:unlocked", "B2:locked");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM answer_log WHERE user_id = ? AND context_type = 'placement'",
                Integer.class, userId)).isEqualTo(15);
        mvc.perform(as(get("/v1/placement-test/" + attemptId + "/result"))).andExpect(jsonPath("$.passed").value(true));

        // BR-19: chỉ một lần
        mvc.perform(as(post("/v1/placement-test/start"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PLACEMENT_ALREADY_TAKEN"));
        mvc.perform(as(get("/v1/me"))).andExpect(jsonPath("$.onboardingStatus").value("done"));
    }

    @Test
    void failFallsBackByTierTable() throws Exception {
        oriented("B1");
        UUID attemptId = UUID.fromString(start().get("attemptId").asText());
        mvc.perform(as(post("/v1/placement-test/" + attemptId + "/submit")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(attemptId, 11)))
                .andExpect(jsonPath("$.passed").value(false))
                .andExpect(jsonPath("$.score").value(73))
                .andExpect(jsonPath("$.placedLevel").value("A1"));
    }

    @Test
    void abandonedAttemptIsGradedAsExpired() throws Exception {
        oriented("B1");
        UUID attemptId = UUID.fromString(start().get("attemptId").asText());
        jdbc.update("UPDATE placement_test_attempt SET deadline_at = now() - interval '1 minute' WHERE attempt_id = ?",
                attemptId);
        mvc.perform(as(get("/v1/placement-test/" + attemptId + "/result")))
                .andExpect(jsonPath("$.status").value("expired"))
                .andExpect(jsonPath("$.placedLevel").value("A1"));
    }

    @Test
    void startFromBeginningAndGuards() throws Exception {
        mvc.perform(as(post("/v1/placement-test/start"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("SURVEY_REQUIRED"));
        oriented("B2");
        mvc.perform(as(post("/v1/placement-test/start-from-beginning")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cefrLevel").value("A1"));
        mvc.perform(as(post("/v1/placement-test/start"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PLACEMENT_NOT_REQUIRED"));
        mvc.perform(as(get("/v1/placement-test/" + UUID.randomUUID() + "/result"))).andExpect(status().isNotFound());
    }

    @Test
    void missingContentIs503() throws Exception {
        oriented("A2");
        // DB test dùng chung: IT khác có thể đã phát hành Topic A1, nên tạm gỡ rồi trả lại
        var publishedA1 = jdbc.queryForList(
                "SELECT topic_id FROM topic WHERE cefr_level = 'A1' AND status = 'published'", UUID.class);
        publishedA1.forEach(t -> jdbc.update("UPDATE topic SET status = 'draft' WHERE topic_id = ?", t));
        try {
            mvc.perform(as(post("/v1/placement-test/start"))).andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.error.code").value("PLACEMENT_UNAVAILABLE"));
        } finally {
            publishedA1.forEach(t -> jdbc.update("UPDATE topic SET status = 'published' WHERE topic_id = ?", t));
        }
    }
}
