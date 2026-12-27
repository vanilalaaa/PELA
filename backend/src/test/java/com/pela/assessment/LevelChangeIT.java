package com.pela.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.support.Concurrently;
import com.pela.support.LearningContentFixture;
import com.pela.support.PostgresIntegrationTest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-25 / BR-28 với DB thật; Level-Up lên C1 dùng Topic C1 tạo trong test. */
@AutoConfigureMockMvc
class LevelChangeIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static boolean contentReady;

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (LevelChangeIT.class) {
            if (!contentReady) {
                LearningContentFixture.publishedTopic(jdbc, "C1", 22);
                contentReady = true;
            }
        }
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "lvl-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'A2' WHERE user_id = ?", userId);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    JsonNode startLevelUp(String target) throws Exception {
        return JSON.readTree(mvc.perform(as(post("/v1/level-up-tests")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetLevel\":\"" + target + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    String answers(UUID attemptId, int correct) throws Exception {
        JsonNode questions = JSON.readTree(jdbc.queryForObject(
                "SELECT questions::text FROM level_up_attempt WHERE attempt_id = ?", String.class, attemptId));
        StringBuilder sb = new StringBuilder("{\"answers\":[");
        for (int i = 0; i < questions.size(); i++) {
            JsonNode q = questions.get(i);
            sb.append(i == 0 ? "" : ",").append("{\"questionId\":\"").append(q.get("questionId").asText())
                    .append("\",\"answer\":").append(JSON.writeValueAsString(i < correct
                            ? q.get("correctAnswer").asText() : "nope")).append("}");
        }
        return sb.append("]}").toString();
    }

    @Test
    void optionsShowDirectionsAndConfig() throws Exception {
        mvc.perform(as(get("/v1/level-change/options")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentLevel").value("A2"))
                .andExpect(jsonPath("$.levels.length()").value(5))
                .andExpect(jsonPath("$.levels[0].level").value("A1"))
                .andExpect(jsonPath("$.levels[0].direction").value("down"))
                .andExpect(jsonPath("$.levels[1].direction").value("up"))
                .andExpect(jsonPath("$.testConfig.questionCount").value(20))
                .andExpect(jsonPath("$.nextAttemptAt").doesNotExist());
    }

    @Test
    void startingTwiceAtOnceReturnsTheSameAttempt() throws Exception {
        List<String> ids = Concurrently.run(4, i -> () -> startLevelUp("C1").get("attemptId").asText());

        assertThat(ids).containsOnly(ids.get(0));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM level_up_attempt WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(1);
    }

    @Test
    void passingLevelUpCompletesIntermediateLevelsWithoutReviewCards() throws Exception {
        JsonNode started = startLevelUp("C1");
        assertThat(started.get("questions").size()).isEqualTo(20);
        UUID attemptId = UUID.fromString(started.get("attemptId").asText());
        assertThat(startLevelUp("C1").get("resumed").asBoolean()).isTrue();
        mvc.perform(as(post("/v1/level-up-tests")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetLevel\":\"B1\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("LEVEL_UP_CONFLICT"));

        mvc.perform(as(post("/v1/level-up-tests/" + attemptId + "/submit")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(attemptId, 16)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.cefrLevel").value("C1"))
                .andExpect(jsonPath("$.correctCount").value(16));

        assertThat(jdbc.queryForList("SELECT cefr_level || ':' || status FROM level_progress WHERE user_id = ? "
                + "ORDER BY cefr_level", String.class, userId))
                .containsExactly("A1:completed", "A2:completed", "B1:completed", "B2:completed", "C1:unlocked", "C2:locked");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ?", Integer.class, userId))
                .isZero();
    }

    @Test
    void failingBlocksNewAttemptsForCooldown() throws Exception {
        UUID attemptId = UUID.fromString(startLevelUp("C1").get("attemptId").asText());
        mvc.perform(as(post("/v1/level-up-tests/" + attemptId + "/submit")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(attemptId, 15)))
                .andExpect(jsonPath("$.passed").value(false))
                .andExpect(jsonPath("$.cefrLevel").value("A2"))
                .andExpect(jsonPath("$.nextAttemptAt").isString());

        mvc.perform(as(post("/v1/level-up-tests")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetLevel\":\"C1\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("COOLDOWN_ACTIVE"))
                .andExpect(jsonPath("$.error.details.nextAttemptAt").isString());

        // Hết 7 ngày thì thi lại được
        jdbc.update("UPDATE level_up_attempt SET submitted_at = now() - interval '7 days 1 minute' WHERE attempt_id = ?",
                attemptId);
        startLevelUp("C1");
    }

    @Test
    void moveDownNeedsNoTestAndRejectsUpwardTargets() throws Exception {
        mvc.perform(as(post("/v1/level-change/down")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetLevel\":\"A1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cefrLevel").value("A1"));
        mvc.perform(as(post("/v1/level-change/down")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetLevel\":\"B2\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_TARGET_LEVEL"));
        mvc.perform(as(post("/v1/level-up-tests")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetLevel\":\"C2\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("LEVEL_UP_UNAVAILABLE"));
    }

    @Test
    void learnerWithoutLevelGets409() throws Exception {
        jdbc.update("UPDATE users SET cefr_level = NULL WHERE user_id = ?", userId);
        mvc.perform(as(get("/v1/level-change/options"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ONBOARDING_INCOMPLETE"));
    }
}
