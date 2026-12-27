package com.pela.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.notification.application.port.in.SendRemindersUseCase;
import com.pela.notification.application.port.out.PushPort;
import com.pela.notification.application.port.out.PushPort.PushMessage;
import com.pela.support.MutableClock;
import com.pela.support.PostgresIntegrationTest;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Mục 6.2.9: UC-27 cài đặt, thiết bị, hộp thông báo; job nhắc học theo giờ local (CI-2, SI-4). */
@AutoConfigureMockMvc
@Import(NotificationIT.FixedClock.class)
class NotificationIT extends PostgresIntegrationTest {

    /** 20:30 giờ Việt Nam, Thứ Năm 03/12/2026. */
    static final Instant EVENING = Instant.parse("2026-12-03T13:30:00Z");
    /** 21:30 giờ Việt Nam. */
    static final Instant LATE = Instant.parse("2026-12-03T14:30:00Z");
    static final LocalDate TODAY = LocalDate.of(2026, 12, 3);

    @TestConfiguration
    static class FixedClock {
        @Bean
        @Primary
        MutableClock notificationTestClock() {
            return new MutableClock(EVENING);
        }

        @Bean
        @Primary
        RecordingPush recordingPush() {
            return new RecordingPush();
        }
    }

    /** Ghi lại push thay cho FCM. */
    static class RecordingPush implements PushPort {
        final List<PushMessage> sent = new CopyOnWriteArrayList<>();

        @Override
        public void send(PushMessage message) {
            sent.add(message);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    @Autowired
    SendRemindersUseCase reminders;

    @Autowired
    RecordingPush push;

    @Autowired
    com.pela.notification.application.port.in.PurgeNotificationsUseCase purge;

    @Autowired
    com.pela.notification.application.port.out.DevicePort devices;

    @Autowired
    RecordAchievementUseCase achievements;

    @Autowired
    com.pela.shared.application.port.out.TransactionPort tx;

    UUID userId;

    @BeforeEach
    void setUp() {
        clock.set(EVENING);
        push.sent.clear();
        userId = user();
    }

    UUID user() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "nt-" + id + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'A1' WHERE user_id = ?", id);
        jdbc.update("INSERT INTO user_device (device_id, user_id, platform, push_token) VALUES (?, ?, 'android', ?)",
                "d-" + id, id, "tok-" + id);
        return id;
    }

    List<PushMessage> pushes(UUID user, String type) {
        return push.sent.stream().filter(m -> m.type().equals(type) && m.tokens().contains("tok-" + user)).toList();
    }

    ResultActions call(UUID as, MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(as.toString()))));
    }

    ResultActions json(UUID as, MockHttpServletRequestBuilder r, String body) throws Exception {
        return call(as, r.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    int count(UUID user, String type) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ? AND type = ?",
                Integer.class, user, type);
        return n == null ? 0 : n;
    }

    @Test
    void settingsDefaultThenPatch() throws Exception {
        call(userId, get("/v1/settings/notifications")).andExpect(status().isOk())
                .andExpect(jsonPath("$.masterEnabled").value(true))
                .andExpect(jsonPath("$.remindTime").value("20:00"));
        json(userId, patch("/v1/settings/notifications"), "{\"remindTime\":\"07:30\",\"friendRequest\":false}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remindTime").value("07:30"))
                .andExpect(jsonPath("$.friendRequest").value(false))
                .andExpect(jsonPath("$.dailyReminder").value(true));
        call(userId, get("/v1/settings/notifications")).andExpect(jsonPath("$.remindTime").value("07:30"));
        json(userId, patch("/v1/settings/notifications"), "{\"remindTime\":\"25:99\"}")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].field").value("remindTime"));
    }

    @Test
    void devicesRegisterReassignAndRemove() throws Exception {
        String device = "dev-" + userId;
        json(userId, put("/v1/devices/" + device), "{\"platform\":\"android\",\"pushToken\":\"tok-1\"}")
                .andExpect(status().isNoContent());
        json(userId, put("/v1/devices/" + device), "{\"platform\":\"web\"}")
                .andExpect(status().isUnprocessableEntity());
        UUID other = user();
        json(other, put("/v1/devices/" + device), "{\"platform\":\"android\",\"pushToken\":\"tok-2\"}")
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT user_id FROM user_device WHERE device_id = ?", UUID.class, device))
                .isEqualTo(other);
        // Người không còn sở hữu thiết bị không xoá được
        call(userId, delete("/v1/devices/" + device)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_device WHERE device_id = ?", Integer.class, device))
                .isEqualTo(1);
        call(other, delete("/v1/devices/" + device)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_device WHERE device_id = ?", Integer.class, device))
                .isZero();
    }

    @Test
    void friendRequestLandsInInboxAndCanBeRead() throws Exception {
        UUID sender = user();
        json(sender, post("/v1/friends/requests"), "{\"userId\":\"" + userId + "\"}").andExpect(status().isOk());
        call(userId, get("/v1/notifications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.unreadCount").value(1))
                .andExpect(jsonPath("$.items[0].type").value("friend_request"))
                .andExpect(jsonPath("$.items[0].payload.fromUserId").value(sender.toString()));
        call(userId, get("/v1/home/summary")).andExpect(jsonPath("$.unreadNotificationCount").value(1));
        json(userId, post("/v1/notifications/read"), "{\"all\":true}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.unreadCount").value(0));
        json(userId, post("/v1/notifications/read"), "{}").andExpect(status().isUnprocessableEntity());
        call(userId, get("/v1/notifications").param("limit", "101")).andExpect(status().isUnprocessableEntity());

        // K15, UC-27 A1: tắt công tắc chỉ tắt push, hộp thư vẫn có
        assertThat(pushes(userId, "friend_request")).hasSize(1);
        UUID quiet = user();
        json(quiet, patch("/v1/settings/notifications"), "{\"friendRequest\":false}").andExpect(status().isOk());
        UUID silent = user();
        json(silent, patch("/v1/settings/notifications"), "{\"masterEnabled\":false}").andExpect(status().isOk());
        for (UUID u : List.of(quiet, silent)) {
            json(sender, post("/v1/friends/requests"), "{\"userId\":\"" + u + "\"}").andExpect(status().isOk());
            assertThat(count(u, "friend_request")).isEqualTo(1);
            assertThat(pushes(u, "friend_request")).isEmpty();
        }
    }

    /** Người gửi lời mời được báo khi bên kia chấp nhận, kể cả chấp nhận bằng cách mời lại; push theo công tắc lời mời. */
    @Test
    void acceptedRequestNotifiesTheRequester() throws Exception {
        UUID accepter = user();
        UUID crossing = user();
        for (UUID u : List.of(accepter, crossing)) {
            json(userId, post("/v1/friends/requests"), "{\"userId\":\"" + u + "\"}").andExpect(status().isOk());
        }
        UUID requestId = jdbc.queryForObject("SELECT friendship_id FROM friendship WHERE user_id = ? AND friend_id = ?",
                UUID.class, userId, accepter);
        json(accepter, post("/v1/friends/requests/" + requestId + "/respond"), "{\"action\":\"accept\"}")
                .andExpect(status().isOk());
        // Hộp thư còn có huy hiệu Kết bạn vừa nhận
        String accepted = "$.items[?(@.type == 'friend_accepted')]";
        call(userId, get("/v1/notifications"))
                .andExpect(jsonPath(accepted + ".payload.requestId").value(requestId.toString()))
                .andExpect(jsonPath(accepted + ".actor.userId").value(accepter.toString()));
        assertThat(pushes(userId, "friend_accepted")).hasSize(1);
        assertThat(count(accepter, "friend_accepted")).isZero();

        json(userId, patch("/v1/settings/notifications"), "{\"friendRequest\":false}").andExpect(status().isOk());
        json(crossing, post("/v1/friends/requests"), "{\"userId\":\"" + userId + "\"}").andExpect(status().isOk());
        assertThat(count(userId, "friend_accepted")).isEqualTo(2);
        assertThat(pushes(userId, "friend_accepted")).hasSize(1);
    }

    @Test
    void iosDevicesGetNoPushAndClearedTokensAreSkipped() throws Exception {
        jdbc.update("INSERT INTO user_device (device_id, user_id, platform, push_token) VALUES (?, ?, 'ios', 'apns')",
                "ios-" + userId, userId);
        assertThat(devices.pushTokens(userId)).containsExactly("tok-" + userId);
        devices.clearToken("tok-" + userId);
        assertThat(devices.pushTokens(userId)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_device WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(2);
    }

    @Test
    void notificationsOlderThanNinetyDaysArePurged() {
        insertNotification("old", EVENING.minus(java.time.Duration.ofDays(91)));
        insertNotification("kept", EVENING.minus(java.time.Duration.ofDays(89)));
        purge.purgeExpired();
        assertThat(jdbc.queryForList("SELECT dedupe_key FROM notification WHERE user_id = ?", String.class, userId))
                .containsExactly("kept");
    }

    private void insertNotification(String key, Instant at) {
        jdbc.update("INSERT INTO notification (user_id, type, dedupe_key, created_at) VALUES (?, 'new_content', ?, ?)",
                userId, key, java.sql.Timestamp.from(at));
    }

    @Test
    void inboxShowsCurrentProfileAndHidesBlockedSuspendedOrDeletedActors() throws Exception {
        UUID sender = user();
        UUID other = user();
        jdbc.update("UPDATE users SET full_name = 'Tên Cũ' WHERE user_id = ?", sender);
        json(sender, post("/v1/friends/requests"), "{\"userId\":\"" + userId + "\"}").andExpect(status().isOk());
        // K18: push ghi tên lúc gửi; hộp thư chỉ lưu id, tên lấy lúc xem
        assertThat(pushes(userId, "friend_request").getFirst().data()).containsEntry("actorName", "Tên Cũ");
        assertThat(jdbc.queryForObject("SELECT payload::text FROM notification WHERE user_id = ?", String.class, userId))
                .doesNotContain("Tên");
        jdbc.update("UPDATE users SET full_name = 'Tên Mới' WHERE user_id = ?", sender);
        call(userId, get("/v1/notifications"))
                .andExpect(jsonPath("$.items[0].actor.userId").value(sender.toString()))
                .andExpect(jsonPath("$.items[0].actor.fullName").value("Tên Mới"));

        json(other, post("/v1/friends/requests"), "{\"userId\":\"" + userId + "\"}").andExpect(status().isOk());
        jdbc.update("UPDATE users SET status = 'suspended' WHERE user_id = ?", sender);
        call(userId, get("/v1/notifications"))
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.unreadCount").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].actor.userId").value(other.toString()));
        call(userId, get("/v1/home/summary")).andExpect(jsonPath("$.unreadNotificationCount").value(1));
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", sender);
        call(userId, get("/v1/notifications")).andExpect(jsonPath("$.total").value(2));

        // Người kia chặn mình cũng ẩn
        call(other, post("/v1/users/" + userId + "/block")).andExpect(status().isNoContent());
        call(userId, get("/v1/notifications")).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].actor.userId").value(sender.toString()));
        jdbc.update("DELETE FROM users WHERE user_id = ?", sender);
        call(userId, get("/v1/notifications")).andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.unreadCount").value(0));
    }

    @Test
    void badgeNotificationWaitsForOuterCommitAndIsDroppedOnRollback() {
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> tx.inTransaction(() -> {
            assertThat(achievements.wordsMasteredChanged(userId, () -> 100_000)).isNotEmpty();
            throw new IllegalStateException("later step failed");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(count(userId, "badge_earned")).isZero();
        assertThat(pushes(userId, "badge_earned")).isEmpty();

        int earned = tx.inTransaction(() -> {
            int n = achievements.wordsMasteredChanged(userId, () -> 100_000).size();
            assertThat(count(userId, "badge_earned")).isZero();
            return n;
        });
        assertThat(count(userId, "badge_earned")).isEqualTo(earned);
    }

    @Test
    void badgeAlwaysLandsInInboxAndPushFollowsMasterSwitch() throws Exception {
        UUID muted = user();
        json(muted, patch("/v1/settings/notifications"), "{\"masterEnabled\":false}").andExpect(status().isOk());
        for (UUID u : List.of(userId, muted)) {
            List<UUID> earned = achievements.wordsMasteredChanged(u, () -> 100_000);
            assertThat(earned).isNotEmpty();
            assertThat(count(u, "badge_earned")).isEqualTo(earned.size());
            // Gọi lại không báo lần nữa
            achievements.wordsMasteredChanged(u, () -> 100_001);
            assertThat(count(u, "badge_earned")).isEqualTo(earned.size());
            assertThat(pushes(u, "badge_earned")).hasSize(u.equals(muted) ? 0 : earned.size());
        }
        call(muted, get("/v1/notifications")).andExpect(jsonPath("$.items[0].payload.badgeId").exists())
                .andExpect(jsonPath("$.items[0].actor").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    void dailyReminderOncePerLocalDayForThoseWhoHaveNotStudied() throws Exception {
        UUID studied = user();
        jdbc.update("INSERT INTO streak_day (user_id, local_date, kind) VALUES (?, ?, 'active')", studied, TODAY);
        UUID later = user();
        json(later, patch("/v1/settings/notifications"), "{\"remindTime\":\"22:00\"}").andExpect(status().isOk());
        UUID muted = user();
        json(muted, patch("/v1/settings/notifications"), "{\"masterEnabled\":false}").andExpect(status().isOk());

        reminders.sendDailyReminders();
        reminders.sendDailyReminders();
        assertThat(pushes(userId, "daily_reminder")).hasSize(1);
        assertThat(pushes(studied, "daily_reminder")).isEmpty();
        assertThat(pushes(later, "daily_reminder")).isEmpty();
        assertThat(pushes(muted, "daily_reminder")).isEmpty();
        // K15: nhắc chỉ là push, không vào hộp thư
        assertThat(count(userId, "daily_reminder")).isZero();
        // Ngày local hôm sau nhắc lại
        clock.set(EVENING.plus(java.time.Duration.ofDays(1)));
        reminders.sendDailyReminders();
        assertThat(pushes(userId, "daily_reminder")).hasSize(2);
    }

    @Test
    void streakAtRiskAfterThresholdOnlyWhenStreakWouldBreak() {
        jdbc.update("INSERT INTO streak (user_id, current_streak, longest_streak, last_active_date) VALUES (?, 3, 3, ?)",
                userId, TODAY.minusDays(1));
        UUID safe = user();
        jdbc.update("INSERT INTO streak (user_id, current_streak, longest_streak, last_active_date) VALUES (?, 4, 4, ?)",
                safe, TODAY);
        jdbc.update("INSERT INTO streak_day (user_id, local_date, kind) VALUES (?, ?, 'active')", safe, TODAY);

        reminders.notifyStreakAtRisk();
        assertThat(pushes(userId, "streak_at_risk")).isEmpty();
        clock.set(LATE);
        reminders.notifyStreakAtRisk();
        reminders.notifyStreakAtRisk();
        assertThat(pushes(userId, "streak_at_risk")).hasSize(1);
        assertThat(pushes(safe, "streak_at_risk")).isEmpty();
        assertThat(count(userId, "streak_at_risk")).isZero();
    }
}
