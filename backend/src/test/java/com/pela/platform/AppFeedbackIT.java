package com.pela.platform;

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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Mục 6.2.9: UC-28 đánh giá app, UC-31 báo cáo sự cố, trợ giúp và giới thiệu. */
@AutoConfigureMockMvc
class AppFeedbackIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "fb-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", userId);
    }

    ResultActions call(UUID as, MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(as.toString()))));
    }

    ResultActions postJson(UUID as, String url, String body) throws Exception {
        return call(as, post(url).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void ratingIsStored() throws Exception {
        postJson(userId, "/v1/app-rating", "{\"stars\":2,\"comment\":\" Hơi chậm \",\"appVersion\":\"1.0.0\"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.ratingId").isNotEmpty());
        assertThat(jdbc.queryForObject("SELECT comment FROM app_rating WHERE user_id = ?", String.class, userId))
                .isEqualTo("Hơi chậm");
        postJson(userId, "/v1/app-rating", "{\"stars\":6}").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].field").value("stars"));
    }

    @Test
    void appReportIsIdempotentAndKeepsContext() throws Exception {
        UUID reportId = UUID.randomUUID();
        String body = "{\"reportId\":\"" + reportId + "\",\"category\":\"bug\",\"message\":\"Không nghe được\","
                + "\"source\":\"shake\",\"context\":{\"screen\":\"listening\",\"appVersion\":\"1.0.0\","
                + "\"device\":\"Pixel 7\",\"os\":\"Android 14\"},\"questionId\":\"" + UUID.randomUUID() + "\"}";
        postJson(userId, "/v1/app-reports", body).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("open"));
        postJson(userId, "/v1/app-reports", body).andExpect(status().isOk())
                .andExpect(jsonPath("$.reportId").value(reportId.toString()));
        assertThat(jdbc.queryForObject("SELECT context->>'screen' FROM app_report WHERE report_id = ?", String.class,
                reportId)).isEqualTo("listening");
        assertThat(jdbc.queryForObject("SELECT question_id FROM app_report WHERE report_id = ?", UUID.class, reportId))
                .isNull();
        UUID other = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", other, "fb-" + other + "@example.test");
        postJson(other, "/v1/app-reports", body).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("REPORT_ID_CONFLICT"));
        postJson(userId, "/v1/app-reports", "{\"reportId\":\"" + UUID.randomUUID()
                + "\",\"category\":\"bug\",\"message\":\" \",\"source\":\"settings\"}")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].field").value("message"));
    }

    @Test
    void helpAndAboutFollowLanguage() throws Exception {
        call(userId, get("/v1/settings/help")).andExpect(status().isOk())
                .andExpect(jsonPath("$.lang").value("vi"))
                .andExpect(jsonPath("$.faqs[0].question").isNotEmpty());
        call(userId, get("/v1/settings/help").param("lang", "en")).andExpect(jsonPath("$.lang").value("en"));
        call(userId, get("/v1/settings/about").param("lang", "fr")).andExpect(status().isOk())
                .andExpect(jsonPath("$.lang").value("vi"))
                .andExpect(jsonPath("$.description").isNotEmpty());
    }
}
