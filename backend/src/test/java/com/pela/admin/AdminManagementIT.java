package com.pela.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.StoragePort;
import java.util.List;
import java.util.Map;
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

    @MockitoBean
    EmailPort email;

    @MockitoBean
    StoragePort storage;

    @Autowired
    UserAdministrationUseCase administration;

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

    int graceDays() {
        return Integer.parseInt(jdbc.queryForObject(
                "SELECT value #>> '{}' FROM system_setting WHERE setting_key = 'account.deletion_grace_days'", String.class));
    }

    private void stars(String source, UUID sourceId, int minutesAgo) {
        jdbc.update("""
                INSERT INTO star_event (user_id, source, source_id, stars, earned_at, local_date, local_week_start)
                VALUES (?, ?, ?, 2, now() - make_interval(mins => ?), current_date, current_date)
                """, learner, source, sourceId, minutesAgo);
    }

    /** API-76: tên nội dung của từng hoạt động và Final Test đạt / không đạt. */
    @Test
    void activityShowsTitlesAndFinalTestResults() throws Exception {
        UUID topicId = UUID.randomUUID();
        UUID lesson = UUID.randomUUID();
        jdbc.update("INSERT INTO topic (topic_id, cefr_level, name, order_index, status) VALUES (?, 'C2', ?, ?, 'draft')",
                topicId, "Pets " + tag, Math.abs(topicId.hashCode()));
        jdbc.update("INSERT INTO lesson (lesson_id, topic_id, order_index, new_word_count) VALUES (?, ?, 3, 5)", lesson,
                topicId);
        UUID lessonSession = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO lesson_session (session_id, user_id, lesson_id, correct_count, total_count, stars, stars_added,
                                            started_at, completed_at)
                VALUES (?, ?, ?, 1, 1, 2, 2, now(), now())
                """, lessonSession, learner, lesson);
        UUID clip = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO listening_clip (clip_id, topic, title, cefr_level, order_index, audio_url, transcript)
                VALUES (?, ?, 'At the vet', 'C2', 1, 'x.wav', '[]'::jsonb)
                """, clip, "T" + tag);
        UUID listening = UUID.randomUUID();
        jdbc.update("INSERT INTO listening_session (session_id, user_id, clip_id, total_questions) VALUES (?, ?, ?, 1)",
                listening, learner, clip);
        UUID withPrompt = writing("ai_generated", "Describe your pet", null);
        UUID titled = writing("freeform", null, "My cat");
        UUID untitled = writing("freeform", null, null);
        stars("lesson", lessonSession, 1);
        stars("listening", listening, 2);
        stars("writing", withPrompt, 3);
        stars("writing", titled, 4);
        stars("writing", untitled, 5);
        stars("daily", UUID.randomUUID(), 6);
        finalTest(topicId, 1, "submitted", false, 8);
        finalTest(topicId, 2, "submitted", true, 7);
        // Lượt đang làm chưa phải là một hoạt động đã xong
        jdbc.update("""
                INSERT INTO final_test_attempt (user_id, topic_id, attempt_number, status, questions, deadline_at)
                VALUES (?, ?, 3, 'in_progress', '[]'::jsonb, now())
                """, learner, topicId);
        call(admin, get("/v1/admin/users/" + learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.activity[*].source").value(org.hamcrest.Matchers.contains("lesson", "listening",
                        "writing", "writing", "writing", "daily", "final_test", "final_test")))
                .andExpect(jsonPath("$.activity[*].title").value(org.hamcrest.Matchers.contains("Pets " + tag,
                        "At the vet", "Describe your pet", "My cat", null, null, "Pets " + tag, "Pets " + tag)))
                .andExpect(jsonPath("$.activity[0].lessonOrder").value(3))
                .andExpect(jsonPath("$.activity[0].passed").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.activity[6].passed").value(true))
                .andExpect(jsonPath("$.activity[6].stars").value(0))
                .andExpect(jsonPath("$.activity[7].passed").value(false))
                .andExpect(content().string(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("secret essay"))));
    }

    private UUID writing(String source, String prompt, String title) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO writing_submission (submission_id, user_id, prompt_source, prompt_text, title,
                                                submitted_text, word_count, submitted_at)
                VALUES (?, ?, ?, ?, ?, 'secret essay', 50, now())
                """, id, learner, source, prompt, title);
        return id;
    }

    private void finalTest(UUID topicId, int number, String status, boolean passed, int minutesAgo) {
        jdbc.update("""
                INSERT INTO final_test_attempt (user_id, topic_id, attempt_number, status, score, passed, submitted_at)
                VALUES (?, ?, ?, ?, 50, ?, now() - make_interval(mins => ?))
                """, learner, topicId, number, status, passed, minutesAgo);
    }

    @Test
    void learnersOnlyForAdminsAndSearchIgnoresDiacritics() throws Exception {
        call(learner, get("/v1/admin/users")).andExpect(status().isForbidden());
        call(admin, get("/v1/admin/users").param("q", "pham thi lua " + tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].user.userId").value(learner.toString()))
                .andExpect(jsonPath("$.items[0].lessonsCompleted").value(0))
                .andExpect(jsonPath("$.deletionGraceDays").value(graceDays()));
        call(admin, get("/v1/admin/users").param("q", tag).param("status", "suspended"))
                .andExpect(jsonPath("$.total").value(0));
        call(admin, get("/v1/admin/users").param("limit", "0")).andExpect(status().isUnprocessableEntity());
        // C1b, C2, C15
        call(admin, get("/v1/admin/users").param("q", tag).param("sort", "fullName:asc").param("include", "counts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.counts.active").isNumber())
                .andExpect(jsonPath("$.counts.pending_deletion").isNumber());
        call(admin, get("/v1/admin/users").param("sort", "password:asc")).andExpect(status().isUnprocessableEntity());
        call(admin, get("/v1/admin/users").param("from", "2026-12-10").param("to", "2026-12-01"))
                .andExpect(status().isUnprocessableEntity());
        call(admin, get("/v1/admin/users").param("q", tag).param("from", "2000-01-01").param("to", "2000-01-02"))
                .andExpect(jsonPath("$.total").value(0));
        call(admin, get("/v1/admin/users/" + learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.starTotal").value(0))
                .andExpect(jsonPath("$.allTimeRank").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.reportsAbout.total").value(0))
                .andExpect(jsonPath("$.reportsBy.items").isArray())
                .andExpect(jsonPath("$.deletionGraceDays").value(graceDays()))
                .andExpect(jsonPath("$.activity").isArray());
        // C9: id của Admin → 404 như không tồn tại
        call(admin, get("/v1/admin/users/" + admin)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
    }

    @Test
    void suspendUnsuspendAndDeleteAreLoggedAndRejectAdminTargets() throws Exception {
        UUID second = user("learner", "Second " + tag);
        // Một id: lỗi rõ ràng (C9, C16)
        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + admin + "\"],\"days\":3,\"reason\":\"spam\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("TARGET_IS_ADMIN"));

        // Nhiều id: xử lý từng id, id không hợp lệ vào skipped (C10)
        UUID missing = UUID.randomUUID();
        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\",\"" + second + "\",\""
                + admin + "\",\"" + missing + "\"],\"days\":3,\"reason\":\"spam\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeeded.length()").value(2))
                .andExpect(jsonPath("$.succeeded[0].authSync").value("done"))
                .andExpect(jsonPath("$.skipped.length()").value(2))
                .andExpect(jsonPath("$.skipped[0].reason").value("target_is_admin"))
                .andExpect(jsonPath("$.skipped[1].reason").value("not_found"));
        assertThat(logs("user.suspend", learner)).isEqualTo(1);
        verify(supabase).setBan(eq(learner), eq("72h"));
        // C11: email báo khoá
        verify(email).sendLater(eq("ad-" + learner + "@example.test"), eq("account-suspended-temporary"), anyMap());
        call(learner, get("/v1/me")).andExpect(status().isForbidden());

        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\"],\"days\":5,\"reason\":\"x\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_ALREADY_SUSPENDED"))
                .andExpect(jsonPath("$.error.details.suspendedUntil").isNotEmpty());
        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\",\"" + second
                + "\"],\"days\":5,\"reason\":\"x\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeeded.length()").value(0))
                .andExpect(jsonPath("$.skipped[0].reason").value("already_suspended"));

        json(admin, post("/v1/admin/users/unsuspend"), "{\"userIds\":[\"" + learner + "\"]}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.succeeded[0].after").value("active"));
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
        call(admin, delete("/v1/admin/users/" + second)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_PENDING_DELETION"))
                .andExpect(jsonPath("$.error.details.deletionScheduledAt").isNotEmpty());
        call(admin, delete("/v1/admin/users/" + admin)).andExpect(status().isForbidden());
        call(admin, get("/v1/admin/users").param("q", "second " + tag))
                .andExpect(jsonPath("$.items[0].user.deletionScheduledAt").isNotEmpty());
    }

    @Test
    void adminRenamesTwiceWithoutWaiting() throws Exception {
        // BR-32 chỉ áp dụng cho người học
        for (String name : List.of("Tên Một " + tag, "Tên Hai " + tag)) {
            json(admin, patch("/v1/admin/me"), "{\"fullName\":\"" + name + "\"}")
                    .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value(name));
        }
        assertThat(logs("admin.update_profile", admin)).isEqualTo(2);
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
                .andExpect(jsonPath("$.items[0].detail.changes[0].field").value("fullName"))
                .andExpect(jsonPath("$.items[0].detail.changes[0].after").value("Quản Trị Mới " + tag))
                .andExpect(jsonPath("$.items[0].detail.after").doesNotExist())
                .andExpect(jsonPath("$.items[0].targetLabel").value("Quản Trị Mới " + tag));
    }

    /** API-69, API-70. */
    @Test
    void activityLogFiltersManyTypesAndNamesEachTarget() throws Exception {
        UUID topic = UUID.randomUUID();
        jdbc.update("INSERT INTO topic (topic_id, cefr_level, name, order_index, status) VALUES (?, 'C2', ?, ?, 'draft')",
                topic, "Space " + tag, Math.abs(topic.hashCode()));
        UUID clip = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO listening_clip (clip_id, topic, title, cefr_level, order_index, audio_url, transcript)
                VALUES (?, ?, 'At the zoo', 'C2', 1, 'x.wav', '[]'::jsonb)
                """, clip, "Z" + tag);
        UUID question = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO question_bank (question_id, question_text, question_type, question_purpose, payload, topic,
                                           cefr_level, status, created_by)
                VALUES (?, ?, 'paragraph', 'writing_prompt', '{"min_words":50,"max_words":80}'::jsonb, 'Work', 'B1',
                        'retired', ?)
                """, question, "Describe " + "a very long day ".repeat(10), admin);
        UUID job = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO import_job (job_id, kind, files, total_bytes, status, created_by)
                VALUES (?, 'listening_csv', '[{"path":"p","bytes":1,"filename":"clips.csv"}]'::jsonb, 1, 'failed', ?)
                """, job, admin);
        UUID report = UUID.randomUUID();
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')", report,
                user("learner", "Reporter " + tag), learner);
        String learnerName = jdbc.queryForObject("SELECT full_name FROM users WHERE user_id = ?", String.class, learner);
        log("topic.publish", "topic", topic.toString(), null);
        log("listening_clip.retire", "listening_clip", clip.toString(), null);
        log("question.retire", "question_bank", question.toString(), null);
        log("import.cancel", "import_job", job.toString(), null);
        log("report.ignore", "user_report", report.toString(), null);
        log("app_report.resolve", "app_report", UUID.randomUUID().toString(), null);
        log("topic.delete", "topic", UUID.randomUUID().toString(), "{\"name\":\"Gone\",\"words\":3}");
        log("survey_mapping.update", "survey_level_rule", null, null);

        label("topic.publish").value("Space " + tag);
        label("listening_clip.retire").value("At the zoo");
        label("import.cancel").value("clips.csv");
        label("report.ignore").value(learnerName);
        label("topic.delete").value("Gone");
        label("app_report.resolve").isEmpty();
        label("survey_mapping.update").isEmpty();
        label("question.retire").value(org.hamcrest.Matchers.allOf(org.hamcrest.Matchers.startsWith("Describe a very"),
                org.hamcrest.Matchers.endsWith("…")));
        call(admin, get("/v1/admin/activity-log").param("adminId", admin.toString())
                        .param("actionType", "question.retire, listening_clip.retire,,unknown.type"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[*].actionType").value(
                        org.hamcrest.Matchers.containsInAnyOrder("question.retire", "listening_clip.retire")));
        call(admin, get("/v1/admin/activity-log").param("adminId", admin.toString()).param("actionType", " , "))
                .andExpect(jsonPath("$.total").value(8));
    }

    /** API-83: from/to là ngày theo giờ Việt Nam, tính cả hai đầu. */
    @Test
    void activityLogFiltersByDateRange() throws Exception {
        log("topic.publish", "topic", null, null);
        log("topic.delete", "topic", null, null);
        log("question.retire", "question_bank", null, null);
        at("topic.publish", "2026-03-10T00:00:00+07:00");
        at("topic.delete", "2026-03-12T23:59:59+07:00");
        at("question.retire", "2026-03-13T00:00:00+07:00");

        activityLog("2026-03-10", "2026-03-12").value(2);
        activityLog("2026-03-13", null).value(1);
        activityLog(null, "2026-03-10").value(1);
        call(admin, get("/v1/admin/activity-log").param("adminId", admin.toString()).param("actionType", "topic.delete")
                        .param("from", "2026-03-10").param("to", "2026-03-12"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
    }

    private void at(String type, String time) {
        jdbc.update("UPDATE admin_action_log SET acted_at = ?::timestamptz WHERE admin_id = ? AND action_type = ?", time,
                admin, type);
    }

    private ActivityTotal activityLog(String from, String to) {
        return expected -> {
            var request = get("/v1/admin/activity-log").param("adminId", admin.toString());
            if (from != null) {
                request.param("from", from);
            }
            if (to != null) {
                request.param("to", to);
            }
            call(admin, request).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(expected))
                    .andExpect(jsonPath("$.items.length()").value(expected));
        };
    }

    private interface ActivityTotal {
        void value(int expected) throws Exception;
    }

    private void log(String type, String entity, String id, String detail) {
        jdbc.update("INSERT INTO admin_action_log (admin_id, action_type, target_entity, target_id, detail) "
                + "VALUES (?, ?, ?, ?, ?::jsonb)", admin, type, entity, id, detail);
    }

    private LabelCheck label(String type) {
        return new LabelCheck(type);
    }

    private final class LabelCheck {
        private final String type;

        LabelCheck(String type) {
            this.type = type;
        }

        void value(Object expected) throws Exception {
            var path = jsonPath("$.items[0].targetLabel");
            page().andExpect(expected instanceof org.hamcrest.Matcher<?> m ? path.value(m) : path.value(expected));
        }

        void isEmpty() throws Exception {
            page().andExpect(jsonPath("$.items[0].targetLabel").isEmpty());
        }

        private org.springframework.test.web.servlet.ResultActions page() throws Exception {
            return call(admin, get("/v1/admin/activity-log").param("adminId", admin.toString()).param("actionType", type))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        }
    }

    /** API-33. */
    @Test
    void ignoreBatchHandlesEachReportSeparately() throws Exception {
        UUID open1 = UUID.randomUUID();
        UUID open2 = UUID.randomUUID();
        UUID closed = UUID.randomUUID();
        UUID missing = UUID.randomUUID();
        UUID other = user("learner", "Reporter " + tag);
        UUID third = user("learner", "Third " + tag);
        String insert = "INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')";
        jdbc.update(insert, open1, other, learner);
        jdbc.update(insert, open2, third, learner);
        jdbc.update(insert, closed, learner, other);
        call(admin, post("/v1/admin/reports/" + closed + "/ignore")).andExpect(status().isOk());

        json(admin, post("/v1/admin/reports/ignore-batch"), "{\"reportIds\":[\"" + open1 + "\",\"" + closed + "\",\""
                + missing + "\",\"" + open2 + "\",\"" + open1 + "\"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeeded.length()").value(2))
                .andExpect(jsonPath("$.succeeded[0]").value(open1.toString()))
                .andExpect(jsonPath("$.succeeded[1]").value(open2.toString()))
                .andExpect(jsonPath("$.skipped.length()").value(2))
                .andExpect(jsonPath("$.skipped[0].id").value(closed.toString()))
                .andExpect(jsonPath("$.skipped[0].reason").value("already_closed"))
                .andExpect(jsonPath("$.skipped[1].id").value(missing.toString()))
                .andExpect(jsonPath("$.skipped[1].reason").value("not_found"));
        assertThat(jdbc.queryForObject("SELECT status FROM user_report WHERE report_id = ?", String.class, open2))
                .isEqualTo("dismissed");
        assertThat(logs("report.ignore", open1)).isEqualTo(1);
        assertThat(logs("report.ignore", closed)).isEqualTo(1);
        json(admin, post("/v1/admin/reports/ignore-batch"), "{\"reportIds\":[]}")
                .andExpect(status().isUnprocessableEntity());
        String many = java.util.stream.Stream.generate(() -> "\"" + UUID.randomUUID() + "\"").limit(101)
                .collect(java.util.stream.Collectors.joining(","));
        json(admin, post("/v1/admin/reports/ignore-batch"), "{\"reportIds\":[" + many + "]}")
                .andExpect(status().isUnprocessableEntity());
        call(learner, post("/v1/admin/reports/ignore-batch").contentType(MediaType.APPLICATION_JSON)
                .content("{\"reportIds\":[\"" + open1 + "\"]}")).andExpect(status().isForbidden());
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
                .andExpect(jsonPath("$.reported.userId").value(learner.toString()))
                .andExpect(jsonPath("$.reported.suspendedUntil").value(org.hamcrest.Matchers.nullValue()));
        json(admin, post("/v1/admin/reports/" + r1 + "/ban"), "{\"days\":7,\"reason\":\"spam\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.report.status").value("actioned"))
                .andExpect(jsonPath("$.user.status").value("suspended"))
                .andExpect(jsonPath("$.user.suspendedUntil").isNotEmpty())
                .andExpect(jsonPath("$.closedReportIds.length()").value(2))
                .andExpect(jsonPath("$.authSync").value("done"));
        assertThat(jdbc.queryForObject("SELECT status FROM user_report WHERE report_id = ?", String.class, r2))
                .isEqualTo("actioned");
        assertThat(jdbc.queryForObject("SELECT status FROM users WHERE user_id = ?", String.class, learner))
                .isEqualTo("suspended");
        assertThat(logs("report.ban", r1)).isEqualTo(1);
        // API-74: thời hạn khoá đi kèm người bị báo cáo
        call(admin, get("/v1/admin/reports/" + r1)).andExpect(jsonPath("$.reported.status").value("suspended"))
                .andExpect(jsonPath("$.reported.suspendedUntil").isNotEmpty())
                .andExpect(jsonPath("$.reporter.suspendedUntil").value(org.hamcrest.Matchers.nullValue()));
        json(admin, post("/v1/admin/reports/" + r1 + "/ban"), "{\"days\":7,\"reason\":\"spam\"}")
                .andExpect(status().isConflict());

        UUID r3 = UUID.randomUUID();
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')",
                r3, reporter, other);
        call(admin, post("/v1/admin/reports/" + r3 + "/ignore")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("dismissed"));
        call(admin, get("/v1/admin/reports").param("status", "closed").param("limit", "100")
                        .param("reason", "spam").param("sort", "createdAt:asc").param("include", "counts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.counts.closed").isNumber());
        call(admin, get("/v1/admin/reports").param("reason", "rude")).andExpect(status().isUnprocessableEntity());
        call(admin, get("/v1/admin/users/" + learner))
                .andExpect(jsonPath("$.reportsAbout.total").value(2))
                .andExpect(jsonPath("$.reportsAbout.openCount").value(0))
                .andExpect(jsonPath("$.reportsAbout.items.length()").value(2));
        call(admin, get("/v1/admin/users/" + reporter))
                .andExpect(jsonPath("$.reportsBy.total").value(2));

        // ADR 0012: ban khi đang bị khoá vĩnh viễn → giữ vĩnh viễn, vẫn đóng báo cáo
        jdbc.update("UPDATE users SET suspended_until = NULL WHERE user_id = ?", learner);
        UUID r4 = UUID.randomUUID();
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason) VALUES (?, ?, ?, 'spam')",
                r4, reporter, learner);
        json(admin, post("/v1/admin/reports/" + r4 + "/ban"), "{\"days\":1,\"reason\":\"again\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.suspendedUntil").doesNotExist());
    }

    @Test
    void appReportsRatingsAndDashboard() throws Exception {
        UUID reportId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO app_report (report_id, user_id, category, message, source, context)
                VALUES (?, ?, 'bug', 'crash', 'settings', '{"screen":"home"}')
                """, reportId, learner);
        jdbc.update("INSERT INTO app_rating (user_id, stars, comment) VALUES (?, 4, 'ok')", learner);
        jdbc.update("UPDATE app_report SET screenshot_path = 'reports/shot.png' WHERE report_id = ?", reportId);
        org.mockito.Mockito.when(storage.signedUrl(eq(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET), eq("reports/shot.png"), org.mockito.ArgumentMatchers.any()))
                .thenReturn("https://signed.example.test/shot");
        call(admin, get("/v1/admin/app-reports/" + reportId)).andExpect(status().isOk())
                .andExpect(jsonPath("$.context.screen").value("home"))
                .andExpect(jsonPath("$.reporter.userId").value(learner.toString()))
                .andExpect(jsonPath("$.related").doesNotExist())
                .andExpect(jsonPath("$.screenshot.url").value("https://signed.example.test/shot"));
        call(admin, get("/v1/admin/app-reports").param("category", "bug").param("source", "settings")
                        .param("include", "counts").param("limit", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.counts.open").isNumber());
        call(admin, get("/v1/admin/app-reports").param("source", "email")).andExpect(status().isUnprocessableEntity());
        // K29: Storage lỗi lần đầu → giữ đường dẫn, job dọn thử lại
        doThrow(new StoragePort.StorageException("down", null)).when(storage).delete(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET, "reports/shot.png");
        json(admin, post("/v1/admin/app-reports/" + reportId + "/resolve"), "{\"note\":\"fixed in 1.0.1\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("resolved"))
                .andExpect(jsonPath("$.resolutionNote").value("fixed in 1.0.1"));
        call(admin, post("/v1/admin/app-reports/" + reportId + "/dismiss")).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT screenshot_path FROM app_report WHERE report_id = ?", String.class,
                reportId)).isEqualTo("reports/shot.png");
        call(admin, get("/v1/admin/app-reports/" + reportId)).andExpect(jsonPath("$.screenshot").doesNotExist());
        reset(storage);
        purgeScreenshots();
        assertThat(jdbc.queryForObject("SELECT screenshot_path FROM app_report WHERE report_id = ?", String.class,
                reportId)).isNull();
        assertThat(logs("app_report.resolve", reportId)).isEqualTo(1);
        call(admin, get("/v1/admin/app-ratings").param("range", "year")).andExpect(status().isOk())
                .andExpect(jsonPath("$.trend.length()").value(12))
                .andExpect(jsonPath("$.trend[11].count").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.summary.count").isNumber())
                .andExpect(jsonPath("$.summary.distribution.4").isNumber());
        call(admin, get("/v1/admin/dashboard").param("range", "month")).andExpect(status().isOk())
                .andExpect(jsonPath("$.newLearnerSeries.length()").value(30))
                .andExpect(jsonPath("$.totalLearners").isNumber())
                .andExpect(jsonPath("$.learnersByLevel.A2").isNumber())
                .andExpect(jsonPath("$.pendingAuthSync").isNumber());
        call(admin, get("/v1/admin/dashboard").param("range", "year"))
                .andExpect(jsonPath("$.newLearnerSeries.length()").value(12));
        call(admin, get("/v1/admin/dashboard").param("range", "day")).andExpect(status().isUnprocessableEntity());
    }

    com.fasterxml.jackson.databind.JsonNode body(MockHttpServletRequestBuilder r) throws Exception {
        return new com.fasterxml.jackson.databind.ObjectMapper().readTree(call(admin, r).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
    }

    static void assertGrew(com.fasterxml.jackson.databind.JsonNode before, com.fasterxml.jackson.databind.JsonNode after,
            String field, long by) {
        assertThat(after.at(field).asLong() - before.at(field).asLong()).as(field).isEqualTo(by);
    }

    /** API-71: DB dùng chung giữa các test nên so chênh lệch trước và sau khi thêm dữ liệu. */
    @Test
    void dashboardComparesWithPreviousPeriod() throws Exception {
        var week = body(get("/v1/admin/dashboard").param("range", "week"));
        var month = body(get("/v1/admin/dashboard").param("range", "month"));
        var year = body(get("/v1/admin/dashboard").param("range", "year"));
        assertThat(week.at("/previous/newLearnerSeries")).hasSize(7);
        assertThat(month.at("/previous/newLearnerSeries")).hasSize(30);
        assertThat(year.at("/previous/newLearnerSeries")).hasSize(12);
        for (var d : List.of(week, month, year)) {
            assertThat(java.time.LocalDate.parse(d.at("/previous/to").asText()).plusDays(1))
                    .isEqualTo(java.time.LocalDate.parse(d.at("/from").asText()));
            assertThat(d.at("/previous/newLearnerSeries/0/period").asText()).isEqualTo(d.at("/previous/from").asText());
        }

        // Một người đăng ký đúng ngày cuối của kỳ tuần trước; một người từ 40 ngày trước, nay chờ xoá; một người 40 ngày.
        UUID lastWeek = user("learner", "Tuần Trước");
        UUID old = user("learner", "Tháng Trước");
        UUID leaving = user("learner", "Chờ Xoá");
        jdbc.update("UPDATE users SET created_at = ((?::date + time '23:30') AT TIME ZONE 'Asia/Ho_Chi_Minh') WHERE user_id = ?",
                week.at("/previous/to").asText(), lastWeek);
        jdbc.update("UPDATE users SET created_at = now() - interval '40 days' WHERE user_id IN (?, ?)", old, leaving);
        jdbc.update("UPDATE users SET status = 'pending_deletion' WHERE user_id = ?", leaving);

        // old: Lesson 1 xong 40 ngày trước rồi làm lại hôm nay (không tính là mới); Lesson 2 xong lần đầu hôm nay.
        UUID topic = UUID.randomUUID();
        jdbc.update("INSERT INTO topic (topic_id, cefr_level, name, order_index, status) VALUES (?, 'C2', ?, ?, 'published')",
                topic, "Dash " + tag, 5000 + new java.util.Random().nextInt(100000));
        for (int i = 1; i <= 2; i++) {
            UUID lesson = UUID.randomUUID();
            jdbc.update("INSERT INTO lesson (lesson_id, topic_id, order_index, new_word_count, status) VALUES (?, ?, ?, 5, 'published')",
                    lesson, topic, i);
            jdbc.update("INSERT INTO lesson_progress (user_id, lesson_id, status, completed_at) VALUES (?, ?, 'completed', now())",
                    old, lesson);
            for (int daysAgo : i == 1 ? new int[] {40, 0} : new int[] {0}) {
                jdbc.update("""
                        INSERT INTO lesson_session (session_id, user_id, lesson_id, correct_count, total_count, stars,
                            stars_added, started_at, completed_at)
                        VALUES (gen_random_uuid(), ?, ?, 5, 5, 5, 0, now() - make_interval(days => ?), now() - make_interval(days => ?))
                        """, old, lesson, daysAgo, daysAgo);
            }
        }
        jdbc.update("""
                INSERT INTO user_stats (user_id, lessons_completed) VALUES (?, 2)
                ON CONFLICT (user_id) DO UPDATE SET lessons_completed = 2
                """, old);

        var after = body(get("/v1/admin/dashboard").param("range", "week"));
        jdbc.update("DELETE FROM topic WHERE topic_id = ?", topic); // Topic published còn lại sẽ khoá Lesson của test khác
        assertGrew(week, after, "/previous/newLearners", 1);
        assertGrew(week, after, "/previous/newLearnerSeries/6/count", 1);
        assertGrew(week, after, "/newLearners", 0);
        assertGrew(week, after, "/previous/totalLearners", 1);
        assertGrew(week, after, "/lessonsCompleted", 2);
        assertGrew(week, after, "/previous/lessonsCompleted", 1);
    }

    /** API-72: lọc số sao, kỳ tuần, người đánh giá. */
    @Test
    void ratingsFilterByStarsAndShowReviewer() throws Exception {
        var before = body(get("/v1/admin/app-ratings").param("range", "week").param("stars", "2"));
        assertThat(before.at("/trend")).hasSize(7);
        UUID gone = user("learner", "Đã Xoá");
        jdbc.update("INSERT INTO app_rating (user_id, stars, comment, created_at) VALUES (?, 2, 'slow', now() + interval '1 second')", learner);
        jdbc.update("INSERT INTO app_rating (user_id, stars, comment, created_at) VALUES (?, 2, 'bye', now() + interval '2 seconds')", gone);
        jdbc.update("INSERT INTO app_rating (user_id, stars, created_at) VALUES (?, 5, now() + interval '3 seconds')", learner);
        jdbc.update("DELETE FROM auth.users WHERE id = ?", gone);

        var after = body(get("/v1/admin/app-ratings").param("range", "week").param("stars", "2"));
        assertGrew(before, after, "/total", 2);
        assertGrew(before, after, "/summary/count", 3);
        assertThat(after.at("/items/0/comment").asText()).isEqualTo("bye");
        assertThat(after.at("/items/0/reviewer").isNull()).isTrue();
        assertThat(after.at("/items/1/reviewer/userId").asText()).isEqualTo(learner.toString());
        assertThat(after.at("/items/1/reviewer/fullName").asText()).isEqualTo("Phạm Thị Lụa " + tag);
        assertThat(after.at("/items/1/reviewer").has("email")).isFalse();
        after.at("/items").forEach(i -> assertThat(i.at("/stars").asInt()).isEqualTo(2));

        for (String bad : List.of("0", "6")) {
            call(admin, get("/v1/admin/app-ratings").param("stars", bad)).andExpect(status().isUnprocessableEntity());
        }
        call(admin, get("/v1/admin/app-ratings").param("range", "day")).andExpect(status().isUnprocessableEntity());
        call(learner, get("/v1/admin/app-ratings").param("stars", "2")).andExpect(status().isForbidden());
    }

    @Autowired
    com.pela.platform.application.port.in.AppFeedbackAdminUseCase feedback;

    void purgeScreenshots() {
        feedback.purgeClosedScreenshots();
    }

    /** API-85: learner tạo bằng SQL không có trong Supabase Auth. */
    @Test
    void accountMissingInSupabaseAuthIsNotLeftInTheQueue() throws Exception {
        SupabaseAuthException missing = new SupabaseAuthException(SupabaseAuthException.Reason.USER_NOT_FOUND, "404");
        doThrow(missing).when(supabase).setBan(eq(learner), anyString());
        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\"],\"days\":1,\"reason\":\"x\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeeded[0].authSync").value("done"));
        call(learner, get("/v1/me")).andExpect(status().isForbidden());
        assertThat(pendingBans()).isZero();

        // Tác vụ kẹt từ trước khi sửa cũng được dọn ở lần thử lại kế tiếp
        jdbc.update("INSERT INTO auth_ban_sync (user_id, action, attempts, next_attempt_at) "
                + "VALUES (?, 'unban', 5, now() - interval '1 minute')", learner);
        administration.retryAuthSync();
        assertThat(pendingBans()).isZero();
    }

    private Integer pendingBans() {
        return jdbc.queryForObject("SELECT count(*) FROM auth_ban_sync WHERE user_id = ?", Integer.class, learner);
    }

    @Test
    void failedSupabaseBanIsQueuedAndRetried() throws Exception {
        doThrow(new RuntimeException("supabase down")).when(supabase).setBan(eq(learner), anyString());
        json(admin, post("/v1/admin/users/suspend"), "{\"userIds\":[\"" + learner + "\"],\"permanent\":true,\"reason\":\"x\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeeded[0].authSync").value("pending"));
        verify(email).sendLater(anyString(), eq("account-suspended-permanent"), anyMap());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auth_ban_sync WHERE user_id = ?", Integer.class, learner))
                .isEqualTo(1);
        // Chưa đến hạn thử lại
        jdbc.update("UPDATE auth_ban_sync SET next_attempt_at = now() - interval '1 minute' WHERE user_id = ?", learner);
        administration.retryAuthSync();
        assertThat(jdbc.queryForObject("SELECT attempts FROM auth_ban_sync WHERE user_id = ?", Integer.class, learner))
                .isEqualTo(1);
        reset(supabase);
        jdbc.update("UPDATE auth_ban_sync SET next_attempt_at = now() - interval '1 minute' WHERE user_id = ?", learner);
        administration.retryAuthSync();
        verify(supabase).setBan(learner, "876000h");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auth_ban_sync WHERE user_id = ?", Integer.class, learner))
                .isZero();
    }
}
