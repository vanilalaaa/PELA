package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.support.PostgresIntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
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

    @MockitoBean
    StoragePort storage;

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

    private static final String BUCKET = StoragePort.APP_REPORT_SCREENSHOTS_BUCKET;
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1};

    private String uploadPath(UUID as) throws Exception {
        when(storage.signedUploadUrl(eq(BUCKET), anyString())).thenReturn("https://storage.test/upload?token=t");
        String body = postJson(as, "/v1/app-reports/screenshot-upload", "{\"contentType\":\"image/png\",\"bytes\":2097152}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.uploadUrl").value("https://storage.test/upload?token=t"))
                .andExpect(jsonPath("$.expiresAt").isNotEmpty()).andReturn().getResponse().getContentAsString();
        return new ObjectMapper().readTree(body).path("path").asText();
    }

    private ResultActions reportWith(UUID as, UUID reportId, String path) throws Exception {
        return postJson(as, "/v1/app-reports", "{\"reportId\":\"" + reportId + "\",\"category\":\"bug\",\"message\":\"m\","
                + "\"source\":\"shake\",\"screenshotPath\":\"" + path + "\"}");
    }

    private String storedPath(UUID reportId) {
        return jdbc.queryForList("SELECT screenshot_path FROM app_report WHERE report_id = ?", String.class, reportId)
                .stream().findFirst().orElse("no report");
    }

    /** UC-31, SEC-7: ảnh vào bucket riêng tư, chỉ gắn được ảnh của chính mình và mỗi ảnh một báo cáo. */
    @Test
    void screenshotIsAttachedOnlyByItsOwnerAndOnlyOnce() throws Exception {
        String path = uploadPath(userId);
        assertThat(path).startsWith(userId + "/").endsWith(".png");
        when(storage.download(BUCKET, path)).thenReturn(PNG);
        UUID other = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", other, "fb-" + other + "@example.test");
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", other);
        for (String bad : new String[] {path, other + "/../" + path, other + "/a.png", "uploads/x.png"}) {
            reportWith(other, UUID.randomUUID(), bad).andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.details[0].field").value("screenshotPath"));
        }

        UUID reportId = UUID.randomUUID();
        reportWith(userId, reportId, path).andExpect(status().isOk());
        assertThat(storedPath(reportId)).isEqualTo(path);
        // Gửi lại cùng báo cáo vẫn là một; báo cáo khác không dùng lại ảnh này
        reportWith(userId, reportId, path).andExpect(status().isOk());
        reportWith(userId, UUID.randomUUID(), path).andExpect(status().isUnprocessableEntity());
        verify(storage, never()).delete(anyString(), anyString());
    }

    @Test
    void screenshotTypeAndSizeAreCheckedBeforeAndAfterUpload() throws Exception {
        for (String body : new String[] {"{\"contentType\":\"image/webp\",\"bytes\":10}", "{\"bytes\":10}",
                "{\"contentType\":\"image/png\",\"bytes\":2097153}", "{\"contentType\":\"image/png\"}"}) {
            postJson(userId, "/v1/app-reports/screenshot-upload", body).andExpect(status().isUnprocessableEntity());
        }
        // Khai đúng nhưng tải lên tệp khác: từ chối và xoá tệp
        String fake = uploadPath(userId);
        when(storage.download(BUCKET, fake)).thenReturn("<html>".getBytes());
        reportWith(userId, UUID.randomUUID(), fake).andExpect(status().isUnprocessableEntity());
        verify(storage).delete(BUCKET, fake);
        String big = uploadPath(userId);
        when(storage.download(BUCKET, big)).thenReturn(java.util.Arrays.copyOf(PNG, 2 * 1024 * 1024 + 1));
        reportWith(userId, UUID.randomUUID(), big).andExpect(status().isUnprocessableEntity());
        verify(storage).delete(BUCKET, big);
        // Storage lỗi: vẫn nhận báo cáo
        String unchecked = uploadPath(userId);
        when(storage.download(BUCKET, unchecked)).thenThrow(new StoragePort.StorageException("down", null));
        UUID reportId = UUID.randomUUID();
        reportWith(userId, reportId, unchecked).andExpect(status().isOk());
        assertThat(storedPath(reportId)).isEqualTo(unchecked);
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
