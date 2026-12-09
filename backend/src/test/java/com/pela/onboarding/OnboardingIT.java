package com.pela.onboarding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

/** UC-02 với dữ liệu khảo sát V16 thật. */
@AutoConfigureMockMvc
class OnboardingIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "onb-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", userId);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    static String body(String level) {
        return "{\"occupation\":\"university\",\"learningGoals\":[\"travel\",\"certificate\"],"
                + "\"interests\":[\"tech\",\"food\"],\"dailyGoalMinutes\":20,\"selfAssessedLevel\":"
                + (level == null ? "null" : "\"" + level + "\"") + "}";
    }

    @Test
    void surveyListsFiveQuestionsAndStatusStartsPending() throws Exception {
        mvc.perform(as(get("/v1/onboarding/survey")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions.length()").value(5))
                .andExpect(jsonPath("$.questions[1].field").value("learning_goals"))
                .andExpect(jsonPath("$.questions[1].maxChoices").value(3))
                .andExpect(jsonPath("$.answers").doesNotExist())
                .andExpect(jsonPath("$.status.onboardingStatus").value("surveyPending"));
        mvc.perform(as(get("/v1/me"))).andExpect(jsonPath("$.onboardingStatus").value("surveyPending"));
    }

    @Test
    void orientedAboveA1NeedsPlacementAndOrientationIsKept() throws Exception {
        mvc.perform(as(post("/v1/onboarding/survey")).contentType(MediaType.APPLICATION_JSON).content(body("B1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orientedLevel").value("B1"))
                .andExpect(jsonPath("$.nextStep").value("placement"))
                .andExpect(jsonPath("$.status.onboardingStatus").value("placementPending"));

        // Sửa hồ sơ sau đó không đổi cấp định hướng (BR-19)
        mvc.perform(as(post("/v1/onboarding/survey")).contentType(MediaType.APPLICATION_JSON).content(body("C2")))
                .andExpect(jsonPath("$.orientedLevel").value("B1"));
        assertThat(jdbc.queryForObject("SELECT self_assessed_level FROM learner_profile WHERE user_id = ?",
                String.class, userId)).isEqualTo("C2");
        mvc.perform(as(get("/v1/me")))
                .andExpect(jsonPath("$.onboardingStatus").value("placementPending"))
                .andExpect(jsonPath("$.orientedLevel").value("B1"))
                .andExpect(jsonPath("$.cefrLevel").doesNotExist());
    }

    @Test
    void orientedA1SkipsPlacement() throws Exception {
        mvc.perform(as(post("/v1/onboarding/survey")).contentType(MediaType.APPLICATION_JSON).content(body(null)))
                .andExpect(jsonPath("$.orientedLevel").value("A1"))
                .andExpect(jsonPath("$.nextStep").value("done"));
        assertThat(jdbc.queryForObject("SELECT cefr_level FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("A1");
        assertThat(jdbc.queryForList("SELECT cefr_level || ':' || status FROM level_progress WHERE user_id = ? "
                + "ORDER BY cefr_level", String.class, userId))
                .containsExactly("A1:unlocked", "A2:locked", "B1:locked", "B2:locked", "C1:locked", "C2:locked");
    }

    @Test
    void invalidAnswersAre422WithFields() throws Exception {
        mvc.perform(as(post("/v1/onboarding/survey")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"occupation\":\"pilot\",\"learningGoals\":[],\"dailyGoalMinutes\":7}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[?(@.field == 'occupation')]").exists())
                .andExpect(jsonPath("$.error.details[?(@.field == 'dailyGoalMinutes')]").exists());
    }
}
