package com.pela.notification.domain;

import java.time.LocalTime;

/**
 * Khi nào gửi nhắc học (CI-2, SI-4). Job chạy định kỳ; ngày local đã gửi (reminder_sent) bảo đảm mỗi loại tối đa 1 lần
 * mỗi ngày, nên chỉ cần "đã tới giờ" thay vì đúng một khung giờ.
 */
public final class ReminderPolicy {

    private ReminderPolicy() {
    }

    public static boolean dailyReminderDue(NotificationPreferences prefs, LocalTime localNow, boolean activeToday) {
        return prefs.allowsPush(NotificationType.DAILY_REMINDER) && !activeToday && !localNow.isBefore(prefs.remindTime());
    }

    public static boolean streakAtRiskDue(NotificationPreferences prefs, LocalTime localNow, LocalTime threshold,
            boolean atRisk) {
        return prefs.allowsPush(NotificationType.STREAK_AT_RISK) && atRisk && !localNow.isBefore(threshold);
    }
}
