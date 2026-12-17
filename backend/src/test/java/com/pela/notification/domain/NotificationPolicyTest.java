package com.pela.notification.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalTime;
import org.junit.jupiter.api.Test;

class NotificationPolicyTest {

    static final NotificationPreferences ON = NotificationPreferences.defaults();

    @Test
    void masterSwitchSilencesEverything() {
        NotificationPreferences off = ON.patched(new NotificationPreferences.Patch(false, null, null, null, null, null,
                null, null));
        for (NotificationType t : NotificationType.values()) {
            assertThat(off.allowsPush(t)).isFalse();
            assertThat(ON.allowsPush(t)).isTrue();
        }
        NotificationPreferences noFriends = ON.patched(new NotificationPreferences.Patch(null, null, null, null, null,
                false, null, null));
        assertThat(noFriends.allowsPush(NotificationType.FRIEND_REQUEST)).isFalse();
        assertThat(noFriends.allowsPush(NotificationType.DAILY_REMINDER)).isTrue();
        assertThat(noFriends.remindTime()).isEqualTo(LocalTime.of(20, 0));
    }

    @Test
    void dailyReminderAfterRemindTimeOnlyWhenNotStudied() {
        assertThat(ReminderPolicy.dailyReminderDue(ON, LocalTime.of(19, 59), false)).isFalse();
        assertThat(ReminderPolicy.dailyReminderDue(ON, LocalTime.of(20, 0), false)).isTrue();
        assertThat(ReminderPolicy.dailyReminderDue(ON, LocalTime.of(23, 0), true)).isFalse();
    }

    @Test
    void streakAtRiskNeedsThresholdAndRisk() {
        LocalTime nine = LocalTime.of(21, 0);
        assertThat(ReminderPolicy.streakAtRiskDue(ON, LocalTime.of(21, 30), nine, true)).isTrue();
        assertThat(ReminderPolicy.streakAtRiskDue(ON, LocalTime.of(20, 30), nine, true)).isFalse();
        assertThat(ReminderPolicy.streakAtRiskDue(ON, LocalTime.of(21, 30), nine, false)).isFalse();
    }
}
