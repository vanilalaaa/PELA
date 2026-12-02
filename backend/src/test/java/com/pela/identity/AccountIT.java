package com.pela.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.identity.application.port.out.SupabaseAuthPort;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-04 với bảng users thật; Supabase Auth và Storage được mock. */
@AutoConfigureMockMvc
class AccountIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @MockitoBean
    SupabaseAuthPort supabase;

    @MockitoBean
    StoragePort storage;

    UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES (?, ?, '{\"full_name\":\"Account IT\"}')",
                userId, email());
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", userId);
        when(storage.signedUrl(eq(StoragePort.AVATARS_BUCKET), anyString(), any()))
                .thenAnswer(inv -> "https://signed.example.test/" + inv.getArgument(1));
    }

    String email() {
        return "acc-" + userId + "@example.test";
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request) {
        return request.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    @Test
    void viewAndRenameWithCooldowns() throws Exception {
        mvc.perform(as(get("/v1/account")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email()))
                .andExpect(jsonPath("$.fullName").value("Account IT"))
                .andExpect(jsonPath("$.fullNameChangeableAt").doesNotExist());

        String uname = "u" + userId.toString().substring(0, 8);
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\" New Name \",\"username\":\"" + uname.toUpperCase() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("New Name"))
                .andExpect(jsonPath("$.username").value(uname))
                .andExpect(jsonPath("$.fullNameChangeableAt").isString())
                .andExpect(jsonPath("$.usernameChangeableAt").isString());

        // BR-32: đổi lại ngay bị chặn, giữ nguyên giá trị cũ
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Again\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PROFILE_CHANGE_COOLDOWN"))
                .andExpect(jsonPath("$.error.details.field").value("fullName"));
        // Gửi lại đúng giá trị hiện tại không tính là đổi
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"New Name\"}"))
                .andExpect(status().isOk());

        // Hết thời gian chờ tên (10 ngày) nhưng username (30 ngày) vẫn chờ
        jdbc.update("UPDATE users SET full_name_changed_at = now() - interval '10 days 1 second', "
                + "username_changed_at = now() - interval '29 days' WHERE user_id = ?", userId);
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Third\",\"username\":\"other_name\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.details.field").value("username"));
        assertThat(jdbc.queryForObject("SELECT full_name FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("New Name");
    }

    @Test
    void usernameMustBeValidAndUnique() throws Exception {
        UUID other = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", other, "other-" + other + "@example.test");
        String taken = "t" + other.toString().substring(0, 8);
        jdbc.update("UPDATE users SET username = ? WHERE user_id = ?", taken, other);

        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + taken.toUpperCase() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("USERNAME_TAKEN"));
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"bad name!\"}"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void storedAvatarPathIsReturnedAsSignedUrl() throws Exception {
        jdbc.update("UPDATE users SET avatar_url = ? WHERE user_id = ?", userId + "/a.jpg", userId);
        mvc.perform(as(get("/v1/account")))
                .andExpect(jsonPath("$.avatarUrl").value("https://signed.example.test/" + userId + "/a.jpg"));
    }
}
