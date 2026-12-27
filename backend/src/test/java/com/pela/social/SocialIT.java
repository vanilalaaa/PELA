package com.pela.social;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.support.PostgresIntegrationTest;
import java.nio.file.Files;
import java.nio.file.Path;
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

/** Mục 6.2.8: UC-04 (hồ sơ), UC-05 (bạn bè), UC-26 (chặn, báo cáo), BR-31, SAF-2. */
@AutoConfigureMockMvc
class SocialIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    com.pela.social.application.port.in.UserReportAdminUseCase reportAdmin;

    /** DI-7: chỉ xoá báo cáo đã đóng quá 365 ngày; báo cáo đang mở giữ lại dù cũ. */
    @Test
    void closedReportsAreDeletedAfterTheRetentionPeriod() {
        String tag = UUID.randomUUID().toString().substring(0, 8);
        UUID reporter = user("Purge A " + tag, "purgea" + tag);
        UUID target = user("Purge B " + tag, "purgeb" + tag);
        UUID old = UUID.randomUUID();
        UUID recent = UUID.randomUUID();
        UUID open = UUID.randomUUID();
        String closed = """
                INSERT INTO user_report (report_id, reporter_id, target_id, reason, status, created_at, resolved_at)
                VALUES (?, ?, ?, 'spam', 'dismissed', now() - interval '500 days', now() - CAST(? AS interval))
                """;
        jdbc.update(closed, old, reporter, target, "366 days");
        jdbc.update(closed, recent, reporter, target, "364 days");
        jdbc.update("INSERT INTO user_report (report_id, reporter_id, target_id, reason, created_at) "
                + "VALUES (?, ?, ?, 'spam', now() - interval '500 days')", open, reporter, target);

        assertThat(reportAdmin.purgeClosed()).isEqualTo(1);

        assertThat(jdbc.queryForList("SELECT report_id FROM user_report WHERE target_id = ?", UUID.class, target))
                .containsExactlyInAnyOrder(recent, open);
    }

    UUID alice;
    UUID bob;
    UUID carol;
    String tag;

    @BeforeEach
    void setUp() {
        tag = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        alice = user("Nguyễn Thị Ánh " + tag, "alice" + tag);
        bob = user("Trần Đức Bình " + tag, "bob" + tag);
        carol = user("Lê Văn Cường " + tag, "carol" + tag);
    }

    UUID user(String fullName, String username) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "so-" + id + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'A1', full_name = ?, username = ? WHERE user_id = ?",
                fullName, username, id);
        return id;
    }

    ResultActions call(UUID as, MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(as.toString()))));
    }

    ResultActions postJson(UUID as, String url, String body) throws Exception {
        return call(as, post(url).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    JsonNode json(ResultActions r) throws Exception {
        return JSON.readTree(r.andReturn().getResponse().getContentAsString());
    }

    UUID sendRequest(UUID from, UUID to) throws Exception {
        return UUID.fromString(json(postJson(from, "/v1/friends/requests", "{\"userId\":\"" + to + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.relation").value("outgoing"))).get("requestId").asText());
    }

    int friendsCount(UUID userId) {
        return jdbc.queryForObject("SELECT friends_count FROM user_stats WHERE user_id = ?", Integer.class, userId);
    }

    void respond(UUID as, UUID requestId, String action) throws Exception {
        postJson(as, "/v1/friends/requests/" + requestId + "/respond", "{\"action\":\"" + action + "\"}")
                .andExpect(status().isOk());
    }

    @Test
    void searchIgnoresDiacriticsAndExcludesSelfAndUnavailable() throws Exception {
        call(alice, get("/v1/friends/search").param("q", "duc binh " + tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].userId").value(bob.toString()))
                .andExpect(jsonPath("$.items[0].relation").value("none"))
                .andExpect(jsonPath("$.items[0].email").doesNotExist());
        call(alice, get("/v1/friends/search").param("q", tag))
                .andExpect(jsonPath("$.items.length()").value(2));
        jdbc.update("UPDATE users SET status = 'pending_deletion', deletion_requested_at = now() WHERE user_id = ?", carol);
        call(alice, get("/v1/friends/search").param("q", tag))
                .andExpect(jsonPath("$.items.length()").value(1));
        call(alice, get("/v1/profile/" + carol)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
        call(alice, get("/v1/friends/search").param("q", " a ")).andExpect(status().isUnprocessableEntity());
    }

    @Test
    void requestAcceptListAndUnfriend() throws Exception {
        UUID requestId = sendRequest(alice, bob);
        postJson(alice, "/v1/friends/requests", "{\"userId\":\"" + bob + "\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REQUEST_PENDING"));
        call(bob, get("/v1/friends/requests"))
                .andExpect(jsonPath("$.incoming[0].requestId").value(requestId.toString()))
                .andExpect(jsonPath("$.incoming[0].user.userId").value(alice.toString()))
                .andExpect(jsonPath("$.outgoing.length()").value(0));
        call(bob, get("/v1/profile/me")).andExpect(jsonPath("$.pendingRequestCount").value(1));
        // Người gửi không chấp nhận được lời mời của chính mình
        postJson(alice, "/v1/friends/requests/" + requestId + "/respond", "{\"action\":\"accept\"}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("REQUEST_ACTION_NOT_ALLOWED"));
        // K12: người nhận không huỷ được; lời mời vẫn còn
        postJson(bob, "/v1/friends/requests/" + requestId + "/respond", "{\"action\":\"cancel\"}")
                .andExpect(status().isForbidden());
        postJson(alice, "/v1/friends/requests/" + requestId + "/respond", "{\"action\":\"reject\"}")
                .andExpect(status().isForbidden());
        // Người thứ ba không biết lời mời tồn tại
        postJson(carol, "/v1/friends/requests/" + requestId + "/respond", "{\"action\":\"accept\"}")
                .andExpect(status().isNotFound());
        respond(bob, requestId, "accept");
        postJson(alice, "/v1/friends/requests", "{\"userId\":\"" + bob + "\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("ALREADY_FRIENDS"));
        call(alice, get("/v1/friends")).andExpect(jsonPath("$.items[0].userId").value(bob.toString()))
                .andExpect(jsonPath("$.items[0].relation").value("friend"));
        call(alice, get("/v1/profile/me"))
                .andExpect(jsonPath("$.friendCount").value(1))
                .andExpect(jsonPath("$.username").value("alice" + tag))
                .andExpect(jsonPath("$.featuredBadges").isArray());
        call(bob, get("/v1/profile/" + alice)).andExpect(jsonPath("$.relation").value("friend"))
                .andExpect(jsonPath("$.starTotal").doesNotExist());
        // UC-13: cả hai được tính bạn và đạt huy hiệu Kết bạn 1
        for (UUID u : new UUID[] {alice, bob}) {
            assertThat(friendsCount(u)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM user_badge ub JOIN badge b USING (badge_id) "
                    + "WHERE ub.user_id = ? AND b.category = 'social' AND b.tier = 1", Integer.class, u)).isEqualTo(1);
        }
        call(alice, delete("/v1/friends/" + bob)).andExpect(status().isNoContent());
        assertThat(friendsCount(alice)).isZero();
        assertThat(friendsCount(bob)).isZero();
        call(bob, get("/v1/friends")).andExpect(jsonPath("$.items.length()").value(0));
    }

    /** V29: dữ liệu có trước khi bộ đếm được nối. */
    @Test
    void backfillMigrationRestoresCounters() throws Exception {
        respond(bob, sendRequest(alice, bob), "accept");
        jdbc.update("DELETE FROM user_stats WHERE user_id = ?", alice);
        jdbc.update("UPDATE user_stats SET friends_count = 0 WHERE user_id = ?", bob);
        UUID vocab = UUID.randomUUID();
        jdbc.update("INSERT INTO vocabulary (vocab_id, word, meaning) VALUES (?, ?, 'nghĩa')", vocab,
                "social-" + vocab);
        jdbc.update("INSERT INTO review_card (user_id, vocab_id, status) VALUES (?, ?, 'review')", bob, vocab);

        jdbc.execute(Files.readString(Path.of("../db/migrations/V29__backfill_badge_counters.sql")));

        assertThat(friendsCount(alice)).isEqualTo(1);
        assertThat(friendsCount(bob)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT words_mastered FROM user_stats WHERE user_id = ?", Integer.class, bob))
                .isEqualTo(1);
    }

    @Test
    void mutualRequestBecomesFriendshipAndCancelWorks() throws Exception {
        sendRequest(alice, bob);
        postJson(bob, "/v1/friends/requests", "{\"userId\":\"" + alice + "\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.relation").value("friend"));
        Integer rows = jdbc.queryForObject("SELECT count(*) FROM friendship WHERE user_id IN (?, ?)", Integer.class,
                alice, bob);
        assertThat(rows).isEqualTo(1);

        UUID toCarol = sendRequest(alice, carol);
        respond(alice, toCarol, "cancel");
        call(carol, get("/v1/friends/requests")).andExpect(jsonPath("$.incoming.length()").value(0));
        postJson(alice, "/v1/friends/requests/" + toCarol + "/respond", "{\"action\":\"cancel\"}")
                .andExpect(status().isNotFound());
        UUID again = sendRequest(alice, carol);
        respond(carol, again, "reject");
        postJson(carol, "/v1/friends/requests/" + again + "/respond", "{\"action\":\"accept\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REQUEST_NOT_PENDING"));
        call(bob, get("/v1/friends/requests/x")).andExpect(status().is4xxClientError());
    }

    @Test
    void blockRemovesFriendshipAndHidesBothWays() throws Exception {
        UUID requestId = sendRequest(alice, bob);
        respond(bob, requestId, "accept");
        sendRequest(carol, alice);

        Integer before = jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ?", Integer.class, bob);
        call(alice, post("/v1/users/" + bob + "/block")).andExpect(status().isNoContent());
        call(alice, post("/v1/users/" + bob + "/block")).andExpect(status().isNoContent());
        call(alice, get("/v1/friends")).andExpect(jsonPath("$.items.length()").value(0));
        call(bob, get("/v1/profile/" + alice)).andExpect(status().isNotFound());
        call(alice, get("/v1/profile/" + bob)).andExpect(status().isNotFound());
        call(bob, get("/v1/friends/search").param("q", "anh " + tag)).andExpect(jsonPath("$.items.length()").value(0));
        postJson(bob, "/v1/friends/requests", "{\"userId\":\"" + alice + "\"}").andExpect(status().isNotFound());
        call(alice, get("/v1/users/blocked")).andExpect(jsonPath("$.items[0].userId").value(bob.toString()));
        // Người bị chặn không nhận thông báo nào
        Integer notes = jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ?", Integer.class, bob);
        assertThat(notes).isEqualTo(before);

        call(alice, delete("/v1/users/" + bob + "/block")).andExpect(status().isNoContent());
        call(bob, get("/v1/profile/" + alice)).andExpect(status().isOk()).andExpect(jsonPath("$.relation").value("none"));
        call(alice, get("/v1/friends")).andExpect(jsonPath("$.items.length()").value(0));
        call(alice, get("/v1/friends/requests")).andExpect(jsonPath("$.incoming.length()").value(1));
        call(alice, post("/v1/users/" + alice + "/block")).andExpect(status().isUnprocessableEntity());
    }

    @Test
    void suspendedOrLeavingFriendIsHiddenEverywhereAndReturns() throws Exception {
        // K11, SAF-2
        respond(bob, sendRequest(alice, bob), "accept");
        respond(carol, sendRequest(alice, carol), "accept");
        jdbc.update("UPDATE users SET status = 'suspended' WHERE user_id = ?", bob);
        jdbc.update("UPDATE users SET status = 'pending_deletion', deletion_requested_at = now() WHERE user_id = ?", carol);
        call(alice, get("/v1/friends")).andExpect(jsonPath("$.items.length()").value(0));
        call(alice, get("/v1/profile/me")).andExpect(jsonPath("$.friendCount").value(0));
        call(alice, get("/v1/friends/search").param("q", tag)).andExpect(jsonPath("$.items.length()").value(0));
        call(alice, get("/v1/leaderboard").param("scope", "friends").param("period", "all_time"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries.length()").value(1))
                .andExpect(jsonPath("$.entries[0].userId").value(alice.toString()));
        // Quan hệ không bị xoá: mở khoá thì hiện lại
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", bob);
        call(alice, get("/v1/friends")).andExpect(jsonPath("$.items.length()").value(1));
        call(alice, get("/v1/leaderboard").param("scope", "friends").param("period", "all_time"))
                .andExpect(jsonPath("$.entries.length()").value(2));
    }

    @Test
    void unfriendingNonFriendIsSilent() throws Exception {
        // K11: không phải bạn → 204, không đụng lời mời đang chờ
        sendRequest(alice, bob);
        call(alice, delete("/v1/friends/" + bob)).andExpect(status().isNoContent());
        call(alice, delete("/v1/friends/" + UUID.randomUUID())).andExpect(status().isNoContent());
        call(bob, get("/v1/friends/requests")).andExpect(jsonPath("$.incoming.length()").value(1));
    }

    @Test
    void blockAlwaysSucceedsSoItDoesNotRevealBeingBlocked() throws Exception {
        // K13: đã bị người kia chặn, bị đình chỉ, id lạ → cùng 204
        call(bob, post("/v1/users/" + alice + "/block")).andExpect(status().isNoContent());
        jdbc.update("UPDATE users SET status = 'suspended' WHERE user_id = ?", carol);
        call(alice, post("/v1/users/" + bob + "/block")).andExpect(status().isNoContent());
        call(alice, post("/v1/users/" + carol + "/block")).andExpect(status().isNoContent());
        call(alice, post("/v1/users/" + UUID.randomUUID() + "/block")).andExpect(status().isNoContent());
        call(alice, get("/v1/users/blocked")).andExpect(jsonPath("$.items.length()").value(2));
        // Chặn khi đang bị đình chỉ vẫn có hiệu lực sau khi mở khoá
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", carol);
        call(carol, get("/v1/profile/" + alice)).andExpect(status().isNotFound());
    }

    @Test
    void closedReportAllowsNewOneAndOldIdStillReturnsStoredResult() throws Exception {
        // K14: chỉ báo cáo đang mở mới chặn báo cáo mới
        UUID first = UUID.randomUUID();
        String body = "{\"reportId\":\"" + first + "\",\"userId\":\"" + bob + "\",\"reason\":\"spam\"}";
        postJson(alice, "/v1/reports", body).andExpect(status().isOk());
        jdbc.update("UPDATE user_report SET status = 'dismissed', resolved_at = now() WHERE report_id = ?", first);
        postJson(alice, "/v1/reports", body).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("dismissed"));
        postJson(alice, "/v1/reports", body.replace(first.toString(), UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("open"));
    }

    @Test
    void reportAnswersTheSameWhateverTheTargetState() throws Exception {
        // K34: bình thường, đã chặn mình, bị đình chỉ, chờ xoá → cùng mã và cùng thân phản hồi (trừ id, thời điểm)
        UUID blocker = user("Blocker " + tag, "blocker" + tag);
        UUID leaving = user("Leaving " + tag, "leaving" + tag);
        call(blocker, post("/v1/users/" + alice + "/block")).andExpect(status().isNoContent());
        jdbc.update("UPDATE users SET status = 'suspended' WHERE user_id = ?", carol);
        jdbc.update("UPDATE users SET status = 'pending_deletion', deletion_requested_at = now() WHERE user_id = ?",
                leaving);
        java.util.Set<String> first = new java.util.HashSet<>();
        java.util.Set<String> again = new java.util.HashSet<>();
        for (UUID target : java.util.List.of(bob, blocker, carol, leaving)) {
            first.add(reportShape(target));
            again.add(reportShape(target));
            call(alice, post("/v1/users/" + target + "/block")).andExpect(status().isNoContent());
            call(alice, delete("/v1/users/" + target + "/block")).andExpect(status().isNoContent());
        }
        assertThat(first).hasSize(1);
        assertThat(first.iterator().next()).startsWith("200 ");
        assertThat(again).hasSize(1);
        assertThat(again.iterator().next()).startsWith("409 ").contains("REPORT_ALREADY_OPEN");

        UUID admin = user("Admin " + tag, "admin" + tag);
        jdbc.update("UPDATE users SET role = 'admin' WHERE user_id = ?", admin);
        assertThat(reportShape(admin)).isEqualTo(reportShape(UUID.randomUUID())).startsWith("404 ");
        assertThat(reportShape(alice)).startsWith("422 ").contains("CANNOT_REPORT_SELF");
        // UC-29 E1: tài khoản bị xoá hẳn thì không còn báo cáo chờ xử lý
        jdbc.update("DELETE FROM auth.users WHERE id = ?", leaving);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_report WHERE target_id = ?", Integer.class, leaving))
                .isZero();
    }

    String reportShape(UUID target) throws Exception {
        UUID reportId = UUID.randomUUID();
        var res = postJson(alice, "/v1/reports", "{\"reportId\":\"" + reportId + "\",\"userId\":\"" + target
                + "\",\"reason\":\"spam\"}").andReturn().getResponse();
        return res.getStatus() + " " + res.getContentAsString().replace(reportId.toString(), "<id>")
                .replaceAll("\"createdAt\":\"[^\"]+\"", "\"createdAt\":\"<at>\"");
    }

    @Test
    void reportIsIdempotentAndOneOpenPerPair() throws Exception {
        call(alice, get("/v1/reports/reasons"))
                .andExpect(jsonPath("$.items.length()").value(5))
                .andExpect(jsonPath("$.items[4].code").value("other"))
                .andExpect(jsonPath("$.items[4].requiresNote").value(true));
        UUID reportId = UUID.randomUUID();
        String body = "{\"reportId\":\"" + reportId + "\",\"userId\":\"" + bob + "\",\"reason\":\"spam\"}";
        postJson(alice, "/v1/reports", body).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("open"));
        postJson(alice, "/v1/reports", body).andExpect(status().isOk())
                .andExpect(jsonPath("$.reportId").value(reportId.toString()));
        postJson(alice, "/v1/reports", "{\"reportId\":\"" + UUID.randomUUID() + "\",\"userId\":\"" + bob
                + "\",\"reason\":\"impersonation\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REPORT_ALREADY_OPEN"));
        postJson(alice, "/v1/reports", "{\"reportId\":\"" + UUID.randomUUID() + "\",\"userId\":\"" + carol
                + "\",\"reason\":\"other\"}")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].field").value("note"));
        postJson(bob, "/v1/reports", body).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("REPORT_ID_CONFLICT"));
        Integer count = jdbc.queryForObject("SELECT count(*) FROM user_report WHERE reporter_id = ?", Integer.class, alice);
        assertThat(count).isEqualTo(1);
    }
}
