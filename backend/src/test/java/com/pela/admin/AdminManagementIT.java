package com.pela.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.identity.application.port.out.SupabaseAuthPort;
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

/** Lô G: UC-16, UC-17, UC-20, UC-29, UC-30, BR-33, BR-35. Supabase Auth được mock. */
@AutoConfigureMockMvc
class AdminManagementIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @MockitoBean
    SupabaseAuthPort supabase;

    UUID admin;
    UUID learner;
    String tag;

    @BeforeEach
    void setUp() {
        tag = UUID.randomUUID().toString().substring(0, 8);
        admin = user("admin", "Quản Trị " + tag);
        learner = user("learner", "Phạm Thị Lụa " + tag);
    }

    UUID user(String role, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "ad-" + id + "@example.test");
        jdbc.update("UPDATE users SET role = ?, status = 'active', cefr_level = 'A2', full_name = ? WHERE user_id = ?",
                role, name, id);
        return id;
    }

    ResultActions call(UUID as, MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(as.toString()))));
    }

    ResultActions json(UUID as, MockHttpServletRequestBuilder r, String body) throws Exception {
        return call(as, r.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    int logs(String action, UUID target) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM admin_action_log WHERE action_type = ? AND target_id = ?",
                Integer.class, action, target.toString());
        return n == null ? 0 : n;
    }

    @Test
    void learnersOnlyForAdminsAndSearchIgnoresDiacritics() throws Exception {
        call(learner, get("/v1/admin/users")).andExpect(status().isForbidden());
        call(admin, get("/v1/admin/users").param("q", "pham thi lua " + tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].user.userId").value(learner.toString()))
                .andExpect(jsonPath("$.items[0].lessonsCompleted").value(0));
        call(admin, get("/v1/admin/users").param("q", tag).param("status", "suspended"))
                .andExpect(jsonPath("$.total").value(0));
        call(admin, get("/v1/admin/users").param("limit", "0")).andExpect(status().isUnprocessableEntity());
        call(admin, get("/v1/admin/users/" + learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.starTotal").value(0))
                .andExpect(jsonPath("$.reports").isArray());
    }

    @Test
    void suspendUnsuspendAndDeleteAreLoggedAndRejectAdminTargets() throws Exception {
        UUID second = user("learner", "Second " + tag);
        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\",\"" + admin
                + "\"],\"days\":3,\"reason\":\"spam\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("TARGET_IS_ADMIN"));
        assertThat(jdbc.queryForObject("SELECT status FROM users WHERE user_id = ?", String.class, learner))
                .isEqualTo("active");

        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\",\"" + second
                + "\"],\"days\":3,\"reason\":\"spam\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2));
        assertThat(logs("user.suspend", learner)).isEqualTo(1);
        verify(supabase).setBan(eq(learner), eq("72h"));
        call(learner, get("/v1/me")).andExpect(status().isForbidden());

        json(admin, post("/v1/admin/users/unsuspend"), "{\"userIds\":[\"" + learner + "\"]}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].after").value("active"));
        verify(supabase).setBan(eq(learner), eq("none"));
        call(learner, get("/v1/me")).andExpect(status().isOk());
        json(admin, post("/v1/admin/users/unsuspend"), "{\"userIds\":[\"" + learner + "\"]}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("NOT_SUSPENDED"));

        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner
                + "\"],\"permanent\":true,\"reason\":\"abuse\"}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT suspended_until IS NULL FROM users WHERE user_id = ?", Boolean.class,
                learner)).isTrue();

        call(admin, delete("/v1/admin/users/" + second)).andExpect(status().isOk())
                .andExpect(jsonPath("$.after").value("pending_deletion"))
                .andExpect(jsonPath("$.deletionScheduledAt").isNotEmpty());
        assertThat(logs("user.delete", second)).isEqualTo(1);
        call(admin, delete("/v1/admin/users/" + second)).andExpect(status().isConflict());
        call(admin, delete("/v1/admin/users/" + admin)).andExpect(status().isForbidden());
    }

    @Test
    void adminDirectoryProfileAndActivityLog() throws Exception {
        json(admin, patch("/v1/admin/me"), "{\"fullName\":\"Quản Trị Mới " + tag + "\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("Quản Trị Mới " + tag));
        call(admin, get("/v1/admin/admins").param("q", "quan tri moi " + tag))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].email").isNotEmpty());
        call(admin, get("/v1/admin/admins/" + admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.recentActions[0].actionType").value("admin.update_profile"));
        call(admin, get("/v1/admin/admins/" + learner)).andExpect(status().isNotFound());
        call(admin, get("/v1/admin/activity-log").param("adminId", admin.toString())
                        .param("actionType", "admin.update_profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].adminName").value("Quản Trị Mới " + tag))
                .andExpect(jsonPath("$.items[0].detail.after.fullName").value("Quản Trị Mới " + tag));
    }

    @Test
    void banClosesAllOpenReportsAboutTarget() throws Exception {
        UUID r1 = UUID.randomUUID();
        UUID r2 = UUID.randomUUID();
        UUID other = user("learner", "Reporter " + tag);
        UUID reporter = user("learner", "Reporter2 " + tag);
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')",
                r1, reporter, learner);
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')",
                r2, other, learner);
        call(admin, get("/v1/admin/reports/" + r1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.openReportsAboutReported").value(2))
                .andExpect(jsonPath("$.reported.userId").value(learner.toString()));
        json(admin, post("/v1/admin/reports/" + r1 + "/ban"), "{\"days\":7,\"reason\":\"spam\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("actioned"))
                .andExpect(jsonPath("$.action").value("ban_temporary"));
        assertThat(jdbc.queryForObject("SELECT status FROM user_report WHERE report_id = ?", String.class, r2))
                .isEqualTo("actioned");
        assertThat(jdbc.queryForObject("SELECT status FROM users WHERE user_id = ?", String.class, learner))
                .isEqualTo("suspended");
        assertThat(logs("report.ban", r1)).isEqualTo(1);
        json(admin, post("/v1/admin/reports/" + r1 + "/ban"), "{\"days\":7,\"reason\":\"spam\"}")
                .andExpect(status().isConflict());

        UUID r3 = UUID.randomUUID();
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')",
                r3, reporter, other);
        call(admin, post("/v1/admin/reports/" + r3 + "/ignore")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("dismissed"));
        call(admin, get("/v1/admin/reports").param("status", "closed").param("limit", "100"))
                .andExpect(status().isOk());
        call(admin, get("/v1/admin/users/" + learner)).andExpect(jsonPath("$.reports.length()").value(2));
    }

    @Test
    void appReportsRatingsAndDashboard() throws Exception {
        UUID reportId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO app_report (report_id, user_id, category, message, source, context)
                VALUES (?, ?, 'bug', 'crash', 'settings', '{"screen":"home"}')
                """, reportId, learner);
        jdbc.update("INSERT INTO app_rating (user_id, stars, comment) VALUES (?, 4, 'ok')", learner);
        call(admin, get("/v1/admin/app-reports/" + reportId)).andExpect(status().isOk())
                .andExpect(jsonPath("$.context.screen").value("home"));
        json(admin, post("/v1/admin/app-reports/" + reportId + "/resolve"), "{\"note\":\"fixed in 1.0.1\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("resolved"))
                .andExpect(jsonPath("$.resolutionNote").value("fixed in 1.0.1"));
        call(admin, post("/v1/admin/app-reports/" + reportId + "/dismiss")).andExpect(status().isConflict());
        assertThat(logs("app_report.resolve", reportId)).isEqualTo(1);
        call(admin, get("/v1/admin/app-ratings")).andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.count").isNumber())
                .andExpect(jsonPath("$.summary.distribution.4").isNumber());
        call(admin, get("/v1/admin/dashboard").param("range", "month")).andExpect(status().isOk())
                .andExpect(jsonPath("$.newLearnerSeries.length()").value(30))
                .andExpect(jsonPath("$.totalLearners").isNumber())
                .andExpect(jsonPath("$.learnersByLevel.A2").isNumber());
        call(admin, get("/v1/admin/dashboard").param("range", "year"))
                .andExpect(jsonPath("$.newLearnerSeries.length()").value(12));
        call(admin, get("/v1/admin/dashboard").param("range", "day")).andExpect(status().isUnprocessableEntity());
    }
}
