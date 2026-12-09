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

import com.pela.notification.application.port.in.SendRemindersUseCase;
import com.pela.support.MutableClock;
import com.pela.support.PostgresIntegrationTest;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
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
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    @Autowired
    SendRemindersUseCase reminders;

    UUID userId;

    @BeforeEach
    void setUp() {
        clock.set(EVENING);
        userId = user();
    }

    UUID user() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "nt-" + id + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'A1' WHERE user_id = ?", id);
        return id;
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

        // Tắt lời mời kết bạn thì không tạo thông báo
        UUID quiet = user();
        json(quiet, patch("/v1/settings/notifications"), "{\"friendRequest\":false}").andExpect(status().isOk());
        json(sender, post("/v1/friends/requests"), "{\"userId\":\"" + quiet + "\"}").andExpect(status().isOk());
        assertThat(count(quiet, "friend_request")).isZero();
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
        assertThat(count(userId, "daily_reminder")).isEqualTo(1);
        assertThat(count(studied, "daily_reminder")).isZero();
        assertThat(count(later, "daily_reminder")).isZero();
        assertThat(count(muted, "daily_reminder")).isZero();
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
        assertThat(count(userId, "streak_at_risk")).isZero();
        clock.set(LATE);
        reminders.notifyStreakAtRisk();
        reminders.notifyStreakAtRisk();
        assertThat(count(userId, "streak_at_risk")).isEqualTo(1);
        assertThat(count(safe, "streak_at_risk")).isZero();
    }
}
